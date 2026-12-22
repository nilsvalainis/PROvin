// refill.js / save.js loģika (bez Playwright), testi: lib/iriss-waybill-scripts.test.ts.
// STINGRI: tikai pavadzīmes aizpilde un saglabāšana (jauna vai no tirdzniecības akta "Noformēt pavadzīmi"). Nekādas pārtraukšanas, anulēšanas vai beigšanas:
// - pogas/saites ar tādu nozīmi netiek spiestas nekad (isClickAllowed), dialogi ar tādu tekstu tiek noraidīti;
// - tīklā pieprasījumi ar tādiem vārdiem adresē/saturā tiek pārtraukti (isRequestForbidden);
// - "Saglabāt" drīkst spiest tikai save.js, vienreiz uz darbu (atomisks ledger lock), nekad refill.js.

import fs from "node:fs";
import path from "node:path";
import { parseCsddRepresentative, parseWaybillAddress, parseWaybillOffice } from "./csdd-address-core.mjs";
import { parseCsddModelChoice } from "./csdd-models-core.mjs";

/** Pārtraukt / anulēt / beigt / dzēst / atcelt. Elementu ar tādu tekstu, value, id, name, title vai onclick nespiež nekad. */
export const FORBIDDEN_ACTION_RE =
  /p[aā]rtrauk|partrauk|anul|annul|beigt|beidz|termin[aā]t|terminat|dz[eē]s|delete|remove|cancel|atcel|nonem|noņem|izbeig|stop|pazi[nņ]ot|notify/i;

/** Tīklā: pieprasījums ar šiem vārdiem adresē vai saturā nekad netiek sūtīts. */
export const FORBIDDEN_REQUEST_RE = /p[aā]rtrauk|partrauk|anul|annul|termin[aā]t|terminat|izbeig|beigt/i;

/** Saglabāšanas nozīmes vadīklas. refill.js tās nespiež nekad; save.js - tikai vienu reizi. */
export const SAVE_ACTION_RE = /saglab|save|apstiprin|iesniegt|iesūt|iesut|submit|confirm/i;

/** Vienīgā poga pārtraukšanas fāzē (CSDD pavadzīmes kartīte -> lapv_par -> "Pārtraukt!"). */
export const ANNUL_BUTTON_RE = /^p[aā]rtraukt!?$/i;
/** Arī pārtraukšanas fāzē nekad: dzēšana, akta anulēšana u.c. */
export const ANNUL_NEVER_RE = /anul|annul|dz[eē]s|delete|remove|lapt_|pazi[nņ]ot|notify/i;

/** PDF/drukas vadīklas (tikai pēc saglabāšanas). */
export const PDF_ACTION_RE = /druk|pdf|lejupiel|izdruk|print|download/i;

const JOB_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
/** Tāpat kā serverī (WAYBILL_VALID_MAX_HOURS, CSDD max). */
const MAX_VALID_HOURS = 48;
const SAME_PLATE_WINDOW_MS = 30 * 60 * 1000;

function decodeSafe(s) {
  try {
    return decodeURIComponent(String(s).replace(/\+/g, " "));
  } catch {
    return String(s);
  }
}

/**
 * Vai elementu drīkst spiest dotajā fāzē.
 * @param {{ text?: string, value?: string, id?: string, name?: string, title?: string, ariaLabel?: string, onclick?: string, href?: string }} el
 * @param {"login" | "fill" | "save" | "pdf" | "annul"} phase
 */
export function isClickAllowed(el, phase) {
  const parts = [el.text, el.value, el.id, el.name, el.title, el.ariaLabel, el.onclick, el.href].filter(Boolean).join(" ");
  // Pārtraukšanas fāze (tikai annul.js, sk. ANNUL_BUTTON_RE): drīkst TIKAI CSDD pogu "Pārtraukt!", nekas cits.
  if (phase === "annul") {
    const label = String(el.text || el.value || "").trim();
    return ANNUL_BUTTON_RE.test(label) && !ANNUL_NEVER_RE.test(parts)
      ? { allowed: true, reason: "annul" }
      : { allowed: false, reason: "annul_phase_not_annul" };
  }
  if (FORBIDDEN_ACTION_RE.test(parts)) return { allowed: false, reason: "forbidden_label" };
  // Pieslēgšanās poga var saukties arī "Apstiprināt"; šajā fāzē cita klikšķa nav.
  if (phase === "login") return { allowed: true, reason: "login" };
  const isSave = SAVE_ACTION_RE.test(parts);
  if (phase === "save") return isSave ? { allowed: true, reason: "save" } : { allowed: false, reason: "save_phase_not_save" };
  if (phase === "pdf") return PDF_ACTION_RE.test(parts) && !isSave ? { allowed: true, reason: "pdf" } : { allowed: false, reason: "pdf_phase_not_pdf" };
  if (isSave) return { allowed: false, reason: "save_outside_save_phase" };
  return { allowed: true, reason: phase };
}

/**
 * Vai tīkla pieprasījums nedrīkst iziet (pārtraukšana/anulēšana adresē vai saturā).
 * Izņēmums tikai pārtraukšanas fāzē (annul.js) un tikai uz CSDD adresi (`allowAnnulOrigin`).
 */
export function isRequestForbidden(req, phase = "", allowAnnulOrigin = "") {
  const url = decodeSafe(req.url || "");
  const body = decodeSafe(req.postData || "");
  const hit = FORBIDDEN_REQUEST_RE.test(url) || FORBIDDEN_REQUEST_RE.test(body);
  if (!hit) return false;
  if (phase === "annul" && allowAnnulOrigin && url.startsWith(allowAnnulOrigin) && !/dz[eē]s|delete/i.test(`${url} ${body}`)) return false;
  return true;
}

/** Pārlūka dialogs: apstiprina tikai save fāzē un tikai, ja tekstā nav pārtraukšanas/anulēšanas; pārtraukšanas fāzē - CSDD apstiprinājumu. */
export function dialogDecision(message, phase) {
  if (phase === "annul") return /dz[eē]s|delete/i.test(String(message || "")) ? "dismiss" : "accept";
  if (FORBIDDEN_ACTION_RE.test(String(message || ""))) return "dismiss";
  return phase === "save" ? "accept" : "dismiss";
}

export function compactPlate(plate) {
  return String(plate || "").toUpperCase().replace(/[\s-]/g, "");
}

function normText(s) {
  return String(s || "").toLocaleLowerCase("lv").replace(/\s+/g, " ").trim();
}

/** Tikai derīgi pavadzīmju numuri. */
const numbers = (list, max) => (Array.isArray(list) ? list.map((x) => String(x).toUpperCase()).filter((x) => /^P\d{5,6}$/.test(x)).slice(0, max) : []);

/** IRISS_JOB_JSON -> pārbaudīts darbs. Met kļūdu, ja kaut kas trūkst (pirms jebkādas pārlūka darbības). */
export function parseJobInput(raw) {
  let j;
  try {
    j = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    throw new Error("IRISS_JOB_JSON nav derīgs JSON");
  }
  if (!j || typeof j !== "object") throw new Error("IRISS_JOB_JSON trūkst");
  if (!JOB_ID_RE.test(String(j.jobId || ""))) throw new Error("jobId nederīgs");
  const plate = compactPlate(j.plate);
  if (!/^[A-Z]\d{3,4}\d$/.test(plate)) throw new Error("numurs nederīgs");
  const brandModel = String(j.brandModel || "").trim();
  if (!brandModel) throw new Error("nav auto");
  const validHours = Number(j.validHours);
  if (!Number.isInteger(validHours) || validHours <= 0 || validHours > MAX_VALID_HOURS) throw new Error("derīgums nederīgs");
  const from = Date.parse(j.validFrom);
  const until = Date.parse(j.validUntil);
  if (!Number.isFinite(from) || !Number.isFinite(until) || until <= from) throw new Error("datumi nederīgi");
  if (Math.abs((until - from) / 3_600_000 - validHours) > 0.5) throw new Error("datumi nesakrīt ar derīgumu");
  // Serveris sūta "ctx1"/"ctx2" (lib/iriss-waybill-auto.ts), vecāka ievade - 1/2.
  const ctx = Number(String(j.ctx ?? "").replace(/^ctx/i, ""));
  if (ctx !== 1 && ctx !== 2) throw new Error("ctx nederīgs");
  const flow = j.flow === "tradeAct" ? "tradeAct" : "new";
  const vin = String(j.vin || "").trim().toUpperCase();
  const representative = String(j.representative || "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (flow === "tradeAct" && !/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) throw new Error("aktam vajag VIN");
  if (flow === "tradeAct" && !representative) throw new Error("aktam vajag pārstāvi");
  // Izvēle no CSDD kataloga: dota, bet nederīga -> kļūda, nekad klusi noklusējums (citādi dokumentā būtu cita adrese vai modelis).
  const chosen = (key, parse, what, act = false) => {
    if (j[key] == null || (flow === "tradeAct" && !act)) return null;
    const v = parse(j[key]);
    if (!v) throw new Error(`${what} nederīga`);
    return v;
  };
  return {
    jobId: String(j.jobId),
    plate: String(j.plate).trim(),
    brandModel,
    vin,
    company: String(j.company || ""),
    ctx,
    routeFrom: String(j.routeFrom || "").trim(),
    routeTo: String(j.routeTo || "").trim(),
    validFrom: new Date(from).toISOString(),
    validUntil: new Date(until).toISOString(),
    validHours,
    flow,
    representative: flow === "tradeAct" ? representative : "",
    preferTradeAct: flow === "tradeAct" || (Boolean(j.preferTradeAct) && Boolean(vin)),
    // Lietotājs apstiprināja: "anulēt iepriekšējo un izveidot jaunu" - TIKAI šis numurs (annul.js).
    replaceWaybillNo: /^P\d{5,6}$/.test(String(j.replaceWaybillNo || "").toUpperCase()) ? String(j.replaceWaybillNo).toUpperCase() : "",
    // Tikai «Pārtraukt» (poga «Pārtraukt»), jauna pavadzīme netiek rakstīta - to arī nepārbauda.
    stopOnly: j.stopOnly === true,
    // Iepriekš zināmie CSDD numuri (sinhronizācija), lai pārbaudītu arī tos.
    knownWaybills: numbers(j.knownWaybills, 12),
    // Šajā pašā darbā jau nolasītas kā pārtrauktas vai beigušās (tādas vairs nekļūst derīgas): kartītes vēlreiz neatver.
    closedWaybills: numbers(j.closedWaybills, 40),
    csddModel: chosen("csddModel", parseCsddModelChoice, "modeļa izvēle"),
    address: chosen("address", parseWaybillAddress, "adrese"),
    office: chosen("office", parseWaybillOffice, "CSDD nodaļa"),
    csddRepresentative: chosen("csddRepresentative", parseCsddRepresentative, "pārstāvja izvēle", true),
  };
}

/** sync.js ievade: {ctx, plates?, known?} -> šīs firmas numuri (tikai lasa CSDD). */
export function parseSyncInput(raw, platesForCtx) {
  let j;
  try {
    j = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    throw new Error("IRISS_JOB_JSON nav derīgs JSON");
  }
  const ctx = Number(String(j?.ctx ?? "").replace(/^ctx/i, ""));
  if (ctx !== 1 && ctx !== 2) throw new Error("ctx nederīgs");
  const own = platesForCtx(ctx);
  const want = Array.isArray(j.plates) && j.plates.length ? j.plates.map(compactPlate) : own.map(compactPlate);
  const plates = own.filter((p) => want.includes(compactPlate(p)));
  if (!plates.length) throw new Error("nav numuru sinhronizācijai");
  const known = numbers(j.known, 12);
  const jobId = JOB_ID_RE.test(String(j.jobId || "")) ? String(j.jobId) : `sync-${ctx}`;
  return { jobId, ctx, plates, known, closed: numbers(j.closed, 40), company: j.company === true, plate: plates[0], brandModel: "-", flow: "new", representative: "" };
}

/** Datums Rīgas laikā formā "dd.MM.yyyy HH:mm" (vai cits formāts ar tiem pašiem marķieriem). */
export function formatRigaDate(iso, format = "dd.MM.yyyy HH:mm") {
  const d = new Date(iso);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Riga",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return format
    .replace("yyyy", parts.year)
    .replace("MM", parts.month)
    .replace("dd", parts.day)
    .replace("HH", parts.hour)
    .replace("mm", parts.minute);
}

/** "dd.MM.yyyy HH:mm" Rīgas laikā -> ms (lai no formas datumiem aprēķinātu derīgumu). */
export function parseRigaDate(s) {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}):(\d{2}))?/.exec(String(s || "").trim());
  if (!m) return Number.NaN;
  const [, dd, mm, yyyy, hh = "00", mi = "00"] = m;
  const guessUtc = Date.UTC(+yyyy, +mm - 1, +dd, +hh, +mi);
  // Rīgas nobīde (2 vai 3 h) konkrētajā brīdī.
  const shown = formatRigaDate(new Date(guessUtc).toISOString());
  const back = /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/.exec(shown);
  const shownUtc = Date.UTC(+back[3], +back[2] - 1, +back[1], +back[4], +back[5]);
  return guessUtc - (shownUtc - guessUtc);
}

/** Vērtības, ko ievadīt formā. */
export function formValues(input, dateFormat) {
  return {
    plate: input.plate,
    brandModel: input.brandModel,
    vin: input.vin,
    routeFrom: input.routeFrom,
    routeTo: input.routeTo,
    validFrom: formatRigaDate(input.validFrom, dateFormat),
    validUntil: formatRigaDate(input.validUntil, dateFormat),
    validHours: String(input.validHours),
  };
}

/** No formas nolasītie lauki -> {plate, validHours, ...}. Derīgums no lauka vai no datumiem. */
export function normalizeFields(raw, mode) {
  const r = raw || {};
  let validHours = Number(String(r.validHours ?? "").replace(/[^\d.]/g, ""));
  if (!Number.isFinite(validHours) || validHours <= 0) {
    const from = parseRigaDate(r.validFrom);
    const until = parseRigaDate(r.validUntil);
    validHours = Number.isFinite(from) && Number.isFinite(until) ? Math.round((until - from) / 3_600_000) : 0;
  }
  return {
    plate: compactPlate(r.plate),
    validHours,
    brandModel: String(r.brandModel || "").trim(),
    vin: String(r.vin || "").trim().toUpperCase(),
    routeFrom: String(r.routeFrom || "").trim(),
    routeTo: String(r.routeTo || "").trim(),
    validFrom: String(r.validFrom || "").trim(),
    validUntil: String(r.validUntil || "").trim(),
    mode,
  };
}

/** Formā nolasītais pret darbu. Tukšs lauks (forma to nerāda) netiek salīdzināts, izņemot numuru un derīgumu. */
export function compareFields(input, fields) {
  const bad = [];
  if (fields.plate !== compactPlate(input.plate)) bad.push("plate");
  if (fields.validHours !== input.validHours) bad.push("validHours");
  if (fields.vin && input.vin && fields.vin !== input.vin) bad.push("vin");
  if (fields.brandModel.startsWith("?") || (fields.brandModel && !normText(fields.brandModel).includes(normText(input.brandModel).split(" ")[0]))) bad.push("brandModel");
  // «?» sākumā = adapteris pierādīja, ka nesakrīt (arī tad, ja darbā CSDD nodaļas nav, bet formā tā ir).
  if (fields.routeFrom.startsWith("?")) bad.push("routeFrom");
  if (fields.routeTo.startsWith("?")) bad.push("routeTo");
  if (bad.includes("routeFrom") || bad.includes("routeTo")) return bad;
  if (fields.routeFrom && input.routeFrom && normText(fields.routeFrom) !== normText(input.routeFrom)) bad.push("routeFrom");
  if (fields.routeTo && input.routeTo && normText(fields.routeTo) !== normText(input.routeTo)) bad.push("routeTo");
  return bad;
}

/** Pavadzīmes numurs no teksta pēc saglabāšanas. */
export function extractWaybillNo(text, re) {
  const rx = re || /pavadz[iī]m[eē]s?\s*(?:nr\.?|numurs)\s*[:.]?\s*([A-Z0-9][A-Z0-9/-]{2,})/i;
  const m = rx.exec(String(text || ""));
  return m ? m[1].trim() : "";
}

/**
 * Darbu žurnāls (idempotence). Viens fails uz darbu `<dir>/<jobId>.json` + atomisks lock `<jobId>.save.lock` (open "wx").
 * Stāvokļi: filled -> saving (clicked:false) -> saving (clicked:true) -> saved | not_created. Ja Saglabāt nospiests un rezultāts
 * nav zināms, lock paliek: atkārtota save.js atsakās. not_created (pierādīts) lock noņem - cilvēks drīkst spiest «Atkārtot».
 * `<jobId>.job.json`: paņemtais darbs un tā rezultāts, līdz serveris to apstiprinājis (22.12, avārija vai servera 500).
 */
export function createLedger(dir, fsImpl = fs, now = () => Date.now()) {
  fsImpl.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = (id) => path.join(dir, `${id}.json`);
  const lock = (id) => path.join(dir, `${id}.save.lock`);
  const read = (id) => {
    try {
      return JSON.parse(fsImpl.readFileSync(file(id), "utf8"));
    } catch {
      return null;
    }
  };
  const write = (id, rec) => {
    const tmp = `${file(id)}.tmp`;
    fsImpl.writeFileSync(tmp, JSON.stringify({ ...rec, jobId: id, at: new Date(now()).toISOString() }), { mode: 0o600 });
    fsImpl.renameSync(tmp, file(id));
  };
  const hasLock = (id) => fsImpl.existsSync(lock(id));
  /** Pārtraukšanas ieraksti (`<jobId>.annul.json`, `<jobId>.stop.json`) - atsevišķi no saglabāšanas ieraksta. */
  const readSide = (id, kind) => {
    try {
      return JSON.parse(fsImpl.readFileSync(path.join(dir, `${id}.${kind}.json`), "utf8"));
    } catch {
      return null;
    }
  };
  const writeSide = (id, kind, rec) => {
    const f = path.join(dir, `${id}.${kind}.json`);
    fsImpl.writeFileSync(`${f}.tmp`, JSON.stringify({ ...rec, jobId: id, at: new Date(now()).toISOString() }), { mode: 0o600 });
    fsImpl.renameSync(`${f}.tmp`, f);
  };

  return {
    read,
    hasLock,
    markFilled(id, data) {
      const prev = read(id);
      if (prev && (prev.state === "saving" || prev.state === "saved")) throw new Error("darbs jau saglabāšanā");
      write(id, { ...data, state: "filled" });
    },
    /** Cits darbs ar to pašu numuru saglabāts pēdējās 30 min -> nesaglabājam (dublikāta aizsardzība). */
    recentSameplate(id, plate, ignoreNos = []) {
      const want = compactPlate(plate);
      const names = fsImpl.readdirSync(dir);
      // Paša pārtrauktās pavadzīmes numuru vairs neaizņem (05.12: vecā pārtraukta, sargs to vēl skaitīja, jaunā netika izrakstīta).
      const stopped = new Set(ignoreNos.filter(Boolean));
      for (const name of names) {
        const m = /^([A-Za-z0-9_-]+)\.stop\.json$/.exec(name);
        const st = m ? readSide(m[1], "stop") : null;
        // Tikai šīs pašas numurzīmes: P007xx ir abām firmām, un tās ir dažādas pavadzīmes.
        if (st?.done && st.waybillNo && compactPlate(st.plate) === want) stopped.add(st.waybillNo);
      }
      for (const name of names) {
        if (!/^[A-Za-z0-9_-]+\.json$/.test(name) || name === `${id}.json`) continue;
        const rec = read(name.slice(0, -5));
        if (!rec || compactPlate(rec.plate) !== want) continue;
        if (rec.state !== "saved" && !(rec.state === "saving" && rec.clicked)) continue;
        if (rec.waybillNo && stopped.has(rec.waybillNo)) continue;
        if (now() - Date.parse(rec.at) < SAME_PLATE_WINDOW_MS) return rec;
      }
      return null;
    },
    /** Atomiski: tikai viens save.js uz darbu. Met kļūdu, ja lock jau ir. */
    beginSave(id, data) {
      let fd;
      try {
        fd = fsImpl.openSync(lock(id), "wx", 0o600);
      } catch {
        throw new Error("saglabāšana šim darbam jau sākta");
      }
      fsImpl.writeSync(fd, String(now()));
      fsImpl.closeSync(fd);
      write(id, { ...(read(id) || {}), ...data, state: "saving", clicked: false });
    },
    /** Tieši pirms klikšķa uz Saglabāt (sinhroni uz diska). */
    markClicking(id) {
      write(id, { ...read(id), state: "saving", clicked: true });
    },
    markSaved(id, data) {
      write(id, { ...read(id), ...data, state: "saved" });
    },
    readAnnul(id) {
      return readSide(id, "annul");
    },
    writeAnnul(id, rec) {
      writeSide(id, "annul", rec);
    },
    /** stop.js (20.11 aizstāšana): «Pārtraukt» vecajai pavadzīmei, vienreiz uz darbu (`<jobId>.stop.json`). */
    readStop(id) {
      return readSide(id, "stop");
    },
    writeStop(id, rec) {
      writeSide(id, "stop", rec);
    },
    /** Paņemtais darbs (`<jobId>.job.json`): {plate, brandModel, validHours, replaceNo, stopNo}. */
    startJob(id, data) {
      writeSide(id, "job", { ...data, startedAt: new Date(now()).toISOString(), sent: false });
    },
    /** Rezultāts pirms sūtīšanas serverim (bez PDF satura, tikai ceļš). */
    setJobResult(id, result) {
      writeSide(id, "job", { ...readSide(id, "job"), result, sent: false });
    },
    markJobSent(id) {
      writeSide(id, "job", { ...readSide(id, "job"), sent: true });
    },
    /** Darbi, kuru rezultātu serveris vēl nav apstiprinājis. */
    openJobs() {
      return fsImpl
        .readdirSync(dir)
        .map((name) => /^([A-Za-z0-9_-]+)\.job\.json$/.exec(name)?.[1])
        .filter(Boolean)
        .map((id) => ({ ...readSide(id, "job"), id }))
        .filter((rec) => rec.sent === false);
    },
    /** Kļūda pirms klikšķa vai pierādīts (provenNotCreated): drīkst mēģināt vēlreiz (lock noņem). Citādi pēc klikšķa lock paliek. */
    abortSave(id, error, { provenNotCreated = false } = {}) {
      const rec = read(id) || {};
      if (rec.clicked && !provenNotCreated) {
        write(id, { ...rec, error });
        return;
      }
      write(id, { ...rec, state: rec.clicked ? "not_created" : "filled", clicked: false, error });
      try {
        fsImpl.unlinkSync(lock(id));
      } catch {
        // nav lock
      }
    },
  };
}

/**
 * Draivera līgums (waybill-driver.mjs vai adapteris uz main.js):
 *   open(input)                          pieslēdzas, izvēlas firmu (ctx), atgriež lapu darbam
 *   findActiveWaybill(input)  (neobl.)   TIKAI LASA: vai šim numuram jau ir aktīva pavadzīme -> {waybillNo} | null
 *   preflightNew(input)       (stop)     viss jaunajai pavadzīmei atrasts (tikai lasa); kļūda = veco nepārtrauc
 *   openFromTradeAct(input) -> boolean   akts pēc VIN -> "Noformēt pavadzīmi"; false, ja akta nav
 *   openNewWaybill(input)                "Jauna pavadzīme"
 *   fillForm(values)                     ievada laukus, NESPIEŽ Saglabāt
 *   readForm() -> raw lauki
 *   formMode() -> "trade_act" | "new" | "" (vai atvērta aizpildīta forma)
 *   clickSave()                          vienīgais Saglabāt klikšķis
 *   readWaybillNo() -> string
 *   downloadPdf(name) -> relatīvs ceļš | ""
 *   close({ keepPage })
 */
async function fillSteps(input, driver, dateFormat) {
  let mode = "new";
  if (input.preferTradeAct && (await driver.openFromTradeAct(input))) mode = "trade_act";
  // Pieņemtam auto nekad neveido jaunu pavadzīmi akta vietā.
  else if (input.flow === "tradeAct") throw new Error("tirdzniecības akts nav atrasts");
  else await driver.openNewWaybill(input);
  await driver.fillForm(formValues(input, dateFormat));
  return mode;
}

/** Kļūda ar jautājumu cilvēkam (adapteris: modelis nav drošs) -> rezultāta lauks `choice`. */
const askOf = (err) => (err?.choice ? { choice: err.choice } : {});

/** refill.js: aizpilda jaunu pavadzīmi, NESPIEŽ Saglabāt. */
export async function runRefill({ input, ledger, driver, dateFormat = undefined, log = () => {} }) {
  const prev = ledger.read(input.jobId);
  if (ledger.hasLock(input.jobId) || prev?.state === "saved") {
    return { ok: false, error: "darbs jau saglabāts vai saglabāšana sākta - vēlreiz nepildu" };
  }
  try {
    await driver.open(input);
    const active = driver.findActiveWaybill ? await driver.findActiveWaybill(input) : null;
    if (active) {
      return {
        ok: false,
        busy: { waybillNo: active.waybillNo || "", validUntil: active.validUntil || "" },
        error: `numuram jau ir aktīva pavadzīme ${active.waybillNo || ""}`.trim(),
      };
    }
    const mode = await fillSteps(input, driver, dateFormat);
    const fields = normalizeFields(await driver.readForm(), mode);
    const bad = compareFields(input, fields);
    if (bad.length) return { ok: false, error: `lauki nesakrīt: ${bad.join(", ")}`, fields };
    ledger.markFilled(input.jobId, { plate: input.plate, mode });
    log("filled", { jobId: input.jobId, mode });
    return { ok: true, fields };
  } catch (err) {
    if (!err?.choice) throw err;
    return { ok: false, error: err.message, ...askOf(err) };
  } finally {
    await driver.close({ keepPage: true }).catch(() => {});
  }
}

/**
 * save.js: pārbauda formu (vajadzības gadījumā aizpilda vēlreiz), vienreiz spiež Saglabāt, nolasa numuru un PDF.
 * ok:false vienmēr ar `outcome` (22.12): "not_created" - pierādīts, ka pavadzīmes nav (Saglabāt nav spiests vai CSDD atteica un
 * pārbaude to apstiprina); "unknown" - var būt izveidota, Saglabāt vairs nedrīkst atkārtot.
 * beforeSave (tikai siltais worker): jautā tieši pirms klikšķa; false -> lietotājs atcēla vai solis jau pārtraukts, Saglabāt nespiež.
 * @returns {Promise<{ ok: boolean, outcome?: "not_created" | "unknown", waybillNo?: string, pdfPath?: any, repeated?: boolean, notCreated?: boolean, error?: any }>}
 */
export async function runSave({ input, ledger, driver, dateFormat = undefined, log = () => {}, beforeSave = null }) {
  const prev = ledger.read(input.jobId);
  if (prev?.state === "saved" && prev.waybillNo) {
    log("already_saved", { jobId: input.jobId, waybillNo: prev.waybillNo });
    return { ok: true, waybillNo: prev.waybillNo, pdfPath: prev.pdfPath || "", repeated: true };
  }
  if (ledger.hasLock(input.jobId)) return { ok: false, outcome: "unknown", error: "saglabāšana šim darbam jau sākta - pārbaudi CSDD, vai pavadzīme izveidota" };
  const other = ledger.recentSameplate(input.jobId, input.plate);
  if (other) return { ok: false, outcome: "not_created", error: recentSameplateText(other) };
  try {
    ledger.beginSave(input.jobId, { plate: input.plate, clicked: false });
  } catch (err) {
    return { ok: false, outcome: "unknown", error: `${err.message} - pārbaudi CSDD, vai pavadzīme izveidota` };
  }
  let clicked = false;
  let notCreated = false;
  try {
    await driver.open(input);
    const active = driver.findActiveWaybill ? await driver.findActiveWaybill(input) : null;
    if (active) {
      const err = new Error(`numuram jau ir aktīva pavadzīme ${active.waybillNo || ""}`.trim());
      err.busy = { waybillNo: active.waybillNo || "", validUntil: active.validUntil || "" };
      throw err;
    }
    // Aizpildīta forma (refill.js) paliek tikai CDP režīmā; citādi numura pārbaude to ir aizvērusi un forma jāpilda šeit.
    let mode = await driver.formMode();
    let raw = mode ? await driver.readForm().catch(() => ({})) : {};
    if (!mode || compareFields(input, normalizeFields(raw, mode)).length) {
      mode = await fillSteps(input, driver, dateFormat);
      raw = await driver.readForm();
    }
    const bad = compareFields(input, normalizeFields(raw, mode));
    if (bad.length) throw new Error(`lauki nesakrīt: ${bad.join(", ")}`);
    log("filled", { jobId: input.jobId, mode });
    if (beforeSave && (await beforeSave()) !== true) {
      const err = new Error("pirms Saglabāt darbs apturēts");
      err.cancelled = true;
      throw err;
    }
    ledger.markClicking(input.jobId);
    clicked = true;
    // Kļūda klikšķa laikā (taimauts) neko nepasaka par CSDD: pavadzīme var būt. Meklē to, bet «nav» no tā nesecina.
    const clickError = await driver.clickSave().then(() => "", (err) => (err instanceof Error ? err.message : String(err)) || "kļūda");
    let waybillNo = clickError ? "" : await driver.readWaybillNo().catch(() => "");
    if (!waybillNo) {
      const v = driver.verifySavedWaybill ? await driver.verifySavedWaybill(input).catch(() => null) : null;
      log("save_verify", { jobId: input.jobId, outcome: v?.outcome || "unknown", clickError: Boolean(clickError) });
      const said = v?.message ? `: ${v.message}` : "";
      if (v?.outcome === "created" && v.waybillNo) waybillNo = v.waybillNo;
      else if (v?.outcome === "not_created" && !clickError) {
        notCreated = true;
        throw new Error(`CSDD pavadzīmi nesaglabāja${said}`);
      } else throw new Error(`Saglabāt nospiests, bet rezultāts nav nolasīts${clickError ? ` (${clickError.slice(0, 80)})` : said}`);
    }
    // Numurs zināms: uzreiz diskā, vēl pirms PDF (avārija PDF laikā nedrīkst to pazaudēt).
    ledger.markSaved(input.jobId, { waybillNo, pdfPath: "", mode });
    let pdfPath = "";
    try {
      pdfPath = await driver.downloadPdf(`${input.jobId}-${waybillNo.replace(/[^A-Za-z0-9-]/g, "_")}`);
    } catch (err) {
      log("pdf_failed", { jobId: input.jobId, err: err instanceof Error ? err.message : String(err) });
    }
    if (pdfPath) ledger.markSaved(input.jobId, { waybillNo, pdfPath, mode });
    log("saved", { jobId: input.jobId, waybillNo, mode });
    return { ok: true, waybillNo, pdfPath, ...(raw.csddModel ? { csddModel: raw.csddModel } : {}) };
  } catch (err) {
    const msg = (err instanceof Error ? err.message : String(err)).slice(0, 240);
    ledger.abortSave(input.jobId, msg, { provenNotCreated: notCreated });
    if (clicked && !notCreated) return { ok: false, outcome: "unknown", error: `${msg} - pārbaudi CSDD` };
    return {
      ok: false,
      outcome: "not_created",
      ...(notCreated ? { notCreated: true } : {}),
      ...(err?.busy ? { busy: err.busy } : {}),
      ...(err?.cancelled ? { cancelled: true } : {}),
      ...askOf(err),
      error: msg,
    };
  } finally {
    await driver.close({ keepPage: false }).catch(() => {});
  }
}

function recentSameplateText(other) {
  return other.waybillNo
    ? `numuram pirms mazāk nekā 30 min izrakstīta ${other.waybillNo}`
    : "numuram pirms mazāk nekā 30 min bija saglabāšana ar nezināmu rezultātu - pārbaudi CSDD";
}

const COMPANY_TIMEOUT_MS = 20_000;

/** Papildu lapa pēc numuru nolasīšanas. Neizdodas vai kavējas -> null; numuru rezultātu tas nekad neietekmē. */
async function readCompany(driver, log) {
  if (!driver.readCompanyInfo) return null;
  let timer = null;
  try {
    const late = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("taimauts")), COMPANY_TIMEOUT_MS);
    });
    const info = await Promise.race([driver.readCompanyInfo(), late]);
    log("company_info", { certificates: info.freeCertificates, plates: info.plates.length });
    return info;
  } catch (err) {
    log("company_info_failed", { err: (err instanceof Error ? err.message : String(err)).slice(0, 120) });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** sync.js: TIKAI LASA aktīvās pavadzīmes šīs firmas numuriem CSDD (arī ar roku izrakstītās). */
export async function runSync({ input, driver, log = () => {} }) {
  try {
    await driver.open(input);
    if (!driver.readActiveWaybills) return { ok: false, error: "draiverim nav readActiveWaybills", platesChecked: input.plates };
    const res = await driver.readActiveWaybills({ plates: input.plates, known: input.known, closed: input.closed });
    log("synced", { ctx: input.ctx, ok: res.ok, checked: res.checked, maxNumber: res.maxNumber });
    const company = input.company && res.ok ? await readCompany(driver, log) : null;
    return { ...res, platesChecked: input.plates, ...(company ? { company } : {}) };
  } finally {
    await driver.close({ keepPage: false }).catch(() => {});
  }
}

/**
 * annul.js: pārtrauc TIKAI lietotāja apstiprināto pavadzīmi (input.replaceWaybillNo) uz input.plate.
 * Vienreiz uz darbu (ledger `<jobId>.annul.json`); atkārtojums atgriež iepriekšējo rezultātu. Saglabāt nespiež.
 */
export async function runAnnul({ input, ledger, driver, log = () => {} }) {
  if (!input.replaceWaybillNo) return { ok: false, error: "nav apstiprināta anulējamā pavadzīme" };
  const prev = ledger.readAnnul(input.jobId);
  if (prev?.done) return { ok: true, repeated: true, waybillNo: prev.waybillNo };
  if (prev?.started) return { ok: false, error: `${prev.waybillNo} pārtraukšana jau sākta - pārbaudi CSDD` };
  if (!driver.annulWaybill) return { ok: false, error: "draiverim nav annulWaybill" };
  try {
    await driver.open(input);
    ledger.writeAnnul(input.jobId, { waybillNo: input.replaceWaybillNo, plate: input.plate, started: true });
    const res = await driver.annulWaybill({ waybillNo: input.replaceWaybillNo, plate: input.plate });
    ledger.writeAnnul(input.jobId, { waybillNo: input.replaceWaybillNo, plate: input.plate, started: true, done: true, ...res });
    log("annulled", { jobId: input.jobId, waybillNo: input.replaceWaybillNo, already: Boolean(res.already) });
    return { ok: true, waybillNo: input.replaceWaybillNo, already: Boolean(res.already) };
  } catch (err) {
    const msg = (err instanceof Error ? err.message : String(err)).slice(0, 200);
    const rec = ledger.readAnnul(input.jobId);
    // Pirms klikšķa (nav atrasts / cits numurs) - drīkst mēģināt vēlreiz; citādi stāvoklis paliek "sākts".
    if (rec && /neko nepārtraucu/.test(msg)) ledger.writeAnnul(input.jobId, { ...rec, started: false, error: msg });
    return { ok: false, error: msg };
  } finally {
    await driver.close({ keepPage: false }).catch(() => {});
  }
}

/**
 * stop.js (Nils 20.11, A): CSDD «Pārtraukt» (lapv_par -> "Pārtraukt!") TIKAI lietotāja apstiprinātajai pavadzīmei
 * input.replaceWaybillNo uz input.plate. Nekad «Anulēt», nekad «Paziņot klientam», Saglabāt nespiež. NE annul.js.
 * Aizstāšanai (22.12) vispirms atrod visu jaunajai pavadzīmei (driver.preflightNew) - ja kaut kā nav, veco neaiztiek.
 * input.stopOnly (poga «Pārtraukt») jauno nepārbauda, jo tās nebūs.
 * Vienreiz uz darbu (ledger `<jobId>.stop.json`); atkārtojums atgriež iepriekšējo rezultātu.
 * ok:false ar nothingStopped:true - droši nekas nav pārtraukts; bez tā - nav zināms, jāpārbauda CSDD.
 */
export async function runStop({ input, ledger, driver, log = () => {} }) {
  const no = String(input.replaceWaybillNo || "").toUpperCase();
  const refuse = (error) => ({ ok: false, nothingStopped: true, error });
  if (!/^P\d{5,6}$/.test(no)) return refuse("nav apstiprinātas pārtraucamās pavadzīmes");
  const prev = ledger.readStop(input.jobId);
  if (prev?.done) return { ok: true, repeated: true, waybillNo: prev.waybillNo };
  if (prev?.started) return { ok: false, error: `${prev.waybillNo} pārtraukšana jau sākta - pārbaudi CSDD` };
  if (!driver.stopWaybill) return refuse("draiverim nav stopWaybill");
  if (!input.stopOnly) {
    if (!driver.preflightNew) return refuse("draiverim nav preflightNew");
    if (ledger.hasLock(input.jobId) || ledger.read(input.jobId)?.state === "saved") return refuse("šim darbam pavadzīme jau saglabāta vai saglabāšana sākta");
    const other = ledger.recentSameplate(input.jobId, input.plate, [no]);
    if (other) return refuse(recentSameplateText(other));
  }
  let started = false;
  try {
    await driver.open(input);
    if (!input.stopOnly) await driver.preflightNew(input);
    ledger.writeStop(input.jobId, { waybillNo: no, plate: input.plate, started: true });
    started = true;
    const res = await driver.stopWaybill({ waybillNo: no, plate: input.plate });
    ledger.writeStop(input.jobId, { waybillNo: no, plate: input.plate, started: true, done: true, ...res });
    log("stopped", { jobId: input.jobId, waybillNo: no, already: Boolean(res.already) });
    return { ok: true, waybillNo: no, already: Boolean(res.already), statusAfter: res.statusAfter || "" };
  } catch (err) {
    const msg = (err instanceof Error ? err.message : String(err)).slice(0, 200);
    // Pirms klikšķa - drīkst mēģināt vēlreiz; citādi stāvoklis paliek "sākts".
    const nothingStopped = !started || err?.nothingStopped === true || /neko nepārtraucu/.test(msg);
    if (started && nothingStopped) ledger.writeStop(input.jobId, { ...ledger.readStop(input.jobId), started: false, error: msg });
    return { ok: false, ...(nothingStopped ? { nothingStopped: true, ...askOf(err) } : {}), error: msg };
  } finally {
    await driver.close({ keepPage: false }).catch(() => {});
  }
}

/** IRISS_WAYBILL_REPLACE_STOP: aizstāšana ar «Pārtraukt» ieslēgta pēc noklusējuma (Nils 20.11); "0" - izslēgta. */
export function replaceStopEnabled(raw) {
  const v = String(raw ?? "").trim().toLowerCase();
  return !(v === "0" || v === "false" || v === "no");
}

/** Kopīgs CLI ietvars: rezultāts vienmēr pēdējā stdout rindā kā JSON; žurnāls uz stderr. */
export async function runCli(step, { env, makeDriver, ledgerDir, dateFormat = undefined, stdout, stderr, platesForCtx = null, beforeSave = null }) {
  const log = (msg, extra = {}) => stderr.write(`${JSON.stringify({ t: new Date().toISOString(), step, msg, ...extra })}\n`);
  let out;
  try {
    if (step === "sync") {
      if (!platesForCtx) throw new Error("sync: nav numuru saraksta");
      const input = parseSyncInput(env.IRISS_JOB_JSON, platesForCtx);
      out = await runSync({ input, driver: await makeDriver("sync"), log });
    } else if (step === "annul") {
      // Divi slēdži: worker (IRISS_WAYBILL_ANNUL_LIVE=1) un šis process (tā pati env). Bez tiem CSDD netiek aiztikts.
      if (env.IRISS_WAYBILL_ANNUL_LIVE !== "1") throw new Error("anulēšana izslēgta (IRISS_WAYBILL_ANNUL_LIVE)");
      const input = parseJobInput(env.IRISS_JOB_JSON);
      out = await runAnnul({ input, ledger: createLedger(ledgerDir), driver: await makeDriver("annul"), log });
    } else if (step === "stop") {
      // Aizstāšana (Nils 20.11): «Pārtraukt» vecajai. NEatkarīgs no IRISS_WAYBILL_ANNUL_LIVE; atslēdzams ar IRISS_WAYBILL_REPLACE_STOP=0.
      if (!replaceStopEnabled(env.IRISS_WAYBILL_REPLACE_STOP)) throw new Error("aizstāšana izslēgta (IRISS_WAYBILL_REPLACE_STOP)");
      const input = parseJobInput(env.IRISS_JOB_JSON);
      out = await runStop({ input, ledger: createLedger(ledgerDir), driver: await makeDriver("stop"), log });
    } else {
      const input = parseJobInput(env.IRISS_JOB_JSON);
      const ledger = createLedger(ledgerDir);
      const driver = await makeDriver(step === "save" ? "save" : "fill");
      out = step === "save" ? await runSave({ input, ledger, driver, dateFormat, log, beforeSave }) : await runRefill({ input, ledger, driver, dateFormat, log });
    }
  } catch (err) {
    out = { ok: false, error: (err instanceof Error ? err.message : String(err)).slice(0, 200) };
  }
  stdout.write(`${JSON.stringify(out)}\n`);
  // Vienmēr 0: worker (execFile) pie cita koda stdout nenolasa; rezultāts ir JSON laukā ok.
  return 0;
}
