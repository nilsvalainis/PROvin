// iriss-waybill-worker loģika (bez IO), testi: lib/iriss-waybill-auto.test.ts, lib/iriss-waybill-csdd-sync.test.ts.
// STINGRI: worker NEKAD neanulē ("Anulēt") un nespiež "Paziņot klientam". Pats nepārtrauc ("Pārtraukt") aktīvu pavadzīmi,
// izņemot aizstāšanu (Nils 20.11, A): stop.js - TIKAI ja (1) lietotājs apstiprināja aizstāt tieši šo pavadzīmi
// (serveris: auto.replace + replaceWaybillNo), (2) tā ir zināma šīs firmas numuriem un (3) CSDD šim numuram ir tieši šī
// viena aktīva pavadzīme. Vispirms «Pārtraukt» vecajai, pārbaude CSDD, ka tā vairs nav aktīva, tikai tad jaunā.
// Poga «Pārtraukt» (22.12, action stop_waybill): tas pats stop.js tikai lietotāja apstiprinātajai pavadzīmei, bez jaunas.
// Neskaidrs rezultāts pēc Saglabāt vai «Pārtraukt» = darbs apstājas, automātiski nekad neatkārto (22.12).
// annul.js aizstāšanā netiek lietots nekad (arī ar IRISS_WAYBILL_ANNUL_LIVE=1). Citi skripti tiek atteikti pirms spawn.

import { parseCsddRepresentative, parseWaybillAddress, parseWaybillOffice, waybillAddressText } from "./csdd-address-core.mjs";
import { parseCsddModelChoice } from "./csdd-models-core.mjs";
import { isCsddSyncWindow } from "./csdd-sync-schedule.mjs";

export const ALLOWED_SCRIPTS = Object.freeze({ fill: "refill.js", save: "save.js", sync: "sync.js" });
/** Atsevišķi: tikai ar opts.annulEnabled (IRISS_WAYBILL_ANNUL_LIVE=1). processJob to NElieto. */
export const ANNUL_SCRIPT = "annul.js";
/** Aizstāšana (20.11): CSDD «Pārtraukt» vecajai pavadzīmei. Tikai ar opts.replaceStopEnabled === true. */
export const STOP_SCRIPT = "stop.js";
const FORBIDDEN_SCRIPT_RE = /(p[aā]rtrauk|anul|annul|cancel|terminat|stop|beigt|x\.sh|run\.sh)/i;

/** Soļa nosaukums -> skripta fails. Met kļūdu jebkam ārpus allowlist ("annul" - tikai ar annulEnabled). */
export function resolveWorkerScript(step, opts = {}) {
  if (step === "stop") {
    if (opts.replaceStopEnabled !== true) throw new Error("script_not_allowed:stop");
    return STOP_SCRIPT;
  }
  if (step === "annul") {
    if (opts.annulEnabled !== true) throw new Error("script_not_allowed:annul");
    return ANNUL_SCRIPT;
  }
  if (!Object.prototype.hasOwnProperty.call(ALLOWED_SCRIPTS, step)) throw new Error(`script_not_allowed:${step}`);
  const file = ALLOWED_SCRIPTS[step];
  if (FORBIDDEN_SCRIPT_RE.test(file)) throw new Error(`script_forbidden:${file}`);
  return file;
}

/** Firmas numuri (CSDD sinhronizācijai vienā pieslēgšanās reizē). */
export function platesOfCtx(ctx) {
  const n = Number(String(ctx ?? "").replace(/^ctx/i, ""));
  return Object.keys(PLATE_CTX).filter((p) => PLATE_CTX[p] === n);
}
const PLATE_CTX = { "B193-7": 1, "B762-7": 1, "B192-7": 2 };

function formatRiga(iso) {
  const ms = Date.parse(iso || "");
  if (!Number.isFinite(ms)) return "";
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Riga", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  );
  return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}`;
}

/** Skaidrs teksts lietotājam: numurs CSDD aizņemts, jaunā nav izveidota. */
export function plateBusyText(plate, active) {
  const list = active
    .map((a) => `${a.waybillNo}${a.brandModel ? ` ${a.brandModel}` : ""}${a.validUntil ? `, līdz ${formatRiga(a.validUntil)}` : ""}`)
    .join("; ");
  return `Numurs ${plate} CSDD aizņemts (${list}). Jaunā pavadzīme nav izveidota. Ja vajag jaunu - nosūti vēlreiz un apstiprini aizstāšanu.`;
}

const PLATES = { B1937: "iriss", B7627: "iriss", B1927: "dzintarzeme" };
const ROUTE_FROM = "Tukums, Rīgas iela";
const ROUTE_TO = "Tukuma CSDD";
const MAX_HOURS = 48; // CSDD max
const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;
const WAYBILL_NO_RE = /^P\d{5,6}$/;
/** Komersanta pārstāvis pēc firmas (kā lib/iriss-waybill-create.ts WAYBILL_REPRESENTATIVES). "Cits" -> Aivars. */
/** Salīdzina bez diakritikas (normName): "Taivo Batiņš" (vecie pieprasījumi) = "Taivo Batins" (CSDD saraksts). */
const REPRESENTATIVES = { iriss: ["nils valainis"], dzintarzeme: ["taivo batins"] };
/** Noklusējuma pārstāvis, ja darbā tas nav norādīts (Nils 23.10): ĪRISS - Nils Valainis, Dzintarzeme Auto - Taivo Batins. */
export const DEFAULT_REPRESENTATIVE = Object.freeze({ iriss: "Nils Valainis", dzintarzeme: "Taivo Batins" });

/** Darba pārstāvis vai firmas (pēc numura) noklusējums. */
export function jobRepresentative(job) {
  const own = String(job?.representative || "").replace(/\s+/g, " ").trim();
  if (own) return own;
  return DEFAULT_REPRESENTATIVE[PLATES[compact(job?.vehicle?.plate)]] || "";
}

function compact(plate) {
  return String(plate || "").toUpperCase().replace(/[\s-]/g, "");
}

function norm(s) {
  return String(s || "").toLocaleLowerCase("lv").replace(/\s+/g, " ").trim();
}

function normName(s) {
  return norm(String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
}

/**
 * Lokāla (otrā) pārbaude pēc servera klasifikācijas (lib/iriss-waybill-auto.ts): ja kaut kas neatbilst, darbu neaiztiek.
 * Plūsmas: "tradeAct" (pieņemts auto, VIN + pārstāvis, bez maršruta) vai "new" (noklusējuma maršruts). Laiks 1..48 h (CSDD max).
 */
export function localStandardCheck(job, nowMs = Date.now(), opts = {}) {
  if (job?.action === "stop_waybill") return localStopCheck(job, opts);
  if (!job || job.action !== "create_waybill") return { ok: false, reason: "nav create_waybill" };
  if (!job.auto || job.auto.standard !== true) return { ok: false, reason: "serveris: nestandarta" };
  const replace = job.auto.replace;
  if (replace) {
    // Aizstāšana (Nils 20.11): «Pārtraukt» vecajai, tad jaunā. NEatkarīgi no annulEnabled (annul.js netiek lietots).
    if (opts.replaceStopEnabled !== true) return { ok: false, reason: "aizstāšana izslēgta" };
    const no = String(replace.waybillNo || "").toUpperCase();
    if (!WAYBILL_NO_RE.test(no)) return { ok: false, reason: "nav pārtraucamās pavadzīmes numura" };
    // Lietotāja apstiprinātais numurs (pieprasījumā) un servera klasifikācija sakrīt.
    if (String(job.replaceWaybillNo || "").toUpperCase() !== no) return { ok: false, reason: "aizstājamā pavadzīme nesakrīt" };
    // Vecā pavadzīme zināma šīs firmas numuriem (CSDD momentuzņēmums + indekss). Numurzīmi pārbauda CSDD sync un stop.js.
    const known = Array.isArray(job.knownWaybills) ? job.knownWaybills.map((x) => String(x).toUpperCase()) : [];
    if (!known.includes(no)) return { ok: false, reason: "aizstājamā pavadzīme nav zināma" };
  } else if (job.plateBusy === true || job.confirmBusy === true) return { ok: false, reason: "numurs aizņemts" };
  const plate = compact(job.vehicle?.plate);
  // j31: B192-7 (SIA Dzintarzeme Auto, ne ĪRISS) nekad automātiski - otrā pārbaude, pat ja serveris kļūdaini atzīmētu standarta.
  if (plate === "B1927") return { ok: false, reason: "B192 - tikai ar roku" };
  if (!PLATES[plate]) return { ok: false, reason: "numurs nav sarakstā" };
  if (compact(job.auto.plate) !== plate) return { ok: false, reason: "numurs nesakrīt" };
  const hours = job.validHours;
  if (!Number.isInteger(hours) || hours < 1 || hours > MAX_HOURS) return { ok: false, reason: "nederīgs laiks" };
  const until = Date.parse(job.validUntil || "");
  if (Number.isFinite(until) && until <= nowMs) return { ok: false, reason: "termiņš beidzies" };
  const brand = String(job.vehicle?.brandModel || "").trim();
  if (!brand) return { ok: false, reason: "nav auto" };
  const c = norm(job.comment_untrusted);
  if (c && c !== "tukums") {
    const m = /^b?\s?(\d{3})(?:\s?-\s?7)?\s+uz\s+(.+)$/u.exec(c);
    if (!m || m[1] !== plate.slice(1, 4) || m[2] !== norm(brand)) return { ok: false, reason: "komentārs" };
  }
  const company = PLATES[plate];
  // Izvēlēts pārstāvis: tikai ĪRISS numuriem; ka tāds CSDD ir, pārbauda adapteris formā.
  const rep = job.csddRepresentative == null ? null : parseCsddRepresentative(job.csddRepresentative);
  if (job.csddRepresentative != null && (!rep || company !== "iriss" || normName(job.representative) !== normName(rep.name))) return { ok: false, reason: "cits pārstāvis" };
  if (job.tradeAct === true) {
    if (job.auto.flow !== "tradeAct") return { ok: false, reason: "plūsma nesakrīt" };
    if (!VIN_RE.test(String(job.vehicle?.vin || "").trim().toUpperCase())) return { ok: false, reason: "aktam vajag VIN" };
    if (!rep && !REPRESENTATIVES[company].includes(normName(jobRepresentative(job)))) return { ok: false, reason: "cits pārstāvis" };
    return { ok: true, company, flow: "tradeAct" };
  }
  if (job.auto.flow !== "new") return { ok: false, reason: "plūsma nesakrīt" };
  if (!routeOk(job)) return { ok: false, reason: "cits maršruts" };
  if (job.csddModel != null && !parseCsddModelChoice(job.csddModel)) return { ok: false, reason: "nederīga modeļa izvēle" };
  return { ok: true, company, flow: "new" };
}

/** Noklusējuma maršruts vai no CSDD kataloga izvēlēta adrese un nodaļa. Lietotājam rādītais teksts ir tieši šīs izvēles teksts. */
function routeOk(job) {
  const address = job.address == null ? null : parseWaybillAddress(job.address);
  const office = job.office == null ? null : parseWaybillOffice(job.office);
  const fromOk = job.address == null ? job.routeFrom === ROUTE_FROM : Boolean(address) && job.routeFrom === waybillAddressText(address);
  const toOk = job.office == null ? job.routeTo === ROUTE_TO : Boolean(office) && job.routeTo === office.name;
  return fromOk && toOk;
}

/** Poga «Pārtraukt»: numurs, numurzīme un servera klasifikācija. Ka tā ir īstā pavadzīme uz šīs zīmes, pārbauda stop.js CSDD. */
function localStopCheck(job, opts) {
  if (job.auto?.standard !== true || job.auto.flow !== "stop") return { ok: false, reason: "serveris: nestandarta" };
  if (opts.replaceStopEnabled !== true) return { ok: false, reason: "pārtraukšana izslēgta" };
  if (!WAYBILL_NO_RE.test(String(job.waybillNo || "").toUpperCase())) return { ok: false, reason: "nav pārtraucamās pavadzīmes numura" };
  const plate = compact(job.vehicle?.plate);
  if (plate === "B1927") return { ok: false, reason: "B192 - tikai ar roku" };
  if (!PLATES[plate] || compact(job.auto.plate) !== plate) return { ok: false, reason: "numurs nesakrīt" };
  return { ok: true, company: PLATES[plate], flow: "stop" };
}

/** stop.js ievade pogai «Pārtraukt» (derīgums un auto šim solim nav vajadzīgi, bet ievades formāts ir kopīgs). */
function stopOnlyInput(job, nowMs) {
  return {
    jobId: job.id,
    plate: job.vehicle.plate,
    brandModel: job.vehicle.brandModel || "-",
    ctx: job.auto.ctx,
    validFrom: new Date(nowMs).toISOString(),
    validUntil: new Date(nowMs + 3_600_000).toISOString(),
    validHours: 1,
    flow: "new",
    stopOnly: true,
    replaceWaybillNo: String(job.waybillNo).toUpperCase(),
  };
}

/** Ko skripts saņem (bez komentāra teksta: tas nav vajadzīgs standarta darbam). */
export function scriptInput(job) {
  const flow = job.tradeAct === true ? "tradeAct" : "new";
  return {
    jobId: job.id,
    plate: job.vehicle.plate,
    brandModel: job.vehicle.brandModel,
    vin: job.vehicle.vin || "",
    company: job.auto.company,
    ctx: job.auto.ctx,
    // Akta pavadzīmei maršruta/pilsētas nav (Nils 23.10): tikai laiks + pārstāvis. Ja akta forma tomēr prasa adresi,
    // adapteris atsakās pirms Saglabāt (darbs Aivaram), nevis liek fiksētu maršrutu.
    routeFrom: flow === "tradeAct" ? "" : job.routeFrom,
    routeTo: flow === "tradeAct" ? "" : job.routeTo,
    validFrom: job.validFrom,
    validUntil: job.validUntil,
    validHours: job.validHours,
    flow,
    representative: flow === "tradeAct" ? jobRepresentative(job) : "",
    // "tradeAct": akts pēc VIN -> "Noformēt pavadzīmi" (ja akta nav - kļūda pirms Saglabāt, darbs Aivaram).
    // "new": jauna pavadzīme; ja VIN tomēr ir tirdzniecības aktā - kļūda (Aivaram).
    preferTradeAct: flow === "tradeAct",
    // Iepriekš zināmie CSDD numuri (serveris), lai pārbaude CSDD sāktos no tiem.
    knownWaybills: Array.isArray(job.knownWaybills) ? job.knownWaybills.slice(0, 12) : [],
    // Izvēle no CSDD kataloga (adapteris to pārbauda formā); bez tās - teksts un noklusējuma maršruts, kā līdz šim.
    ...(flow === "new" && job.csddModel ? { csddModel: job.csddModel } : {}),
    ...(flow === "new" && job.address ? { address: job.address } : {}),
    ...(flow === "new" && job.office ? { office: job.office } : {}),
    ...(job.csddRepresentative ? { csddRepresentative: job.csddRepresentative } : {}),
  };
}

/** sync.js ievade vienai firmai. */
export function syncInput(ctx, known = [], closed = []) {
  const n = Number(String(ctx ?? "").replace(/^ctx/i, ""));
  return { jobId: `sync-ctx${n}`, ctx: n, plates: platesOfCtx(n), known: known.slice(0, 12), ...(closed.length ? { closed } : {}) };
}

/** sync.js rezultāti -> Vercel momentuzņēmums (POST /api/iriss/aivars/waybill-plates). */
export function plateSnapshot(results, nowIso = new Date().toISOString()) {
  const plates = [];
  for (const r of results) {
    for (const p of r?.platesChecked || []) {
      plates.push({
        plate: p,
        ok: r.ok === true,
        checkedAt: nowIso,
        active: r.ok === true ? (r.plates?.[p] || []).map((a) => ({
          waybillNo: String(a.waybillNo || ""),
          validUntil: String(a.validUntil || ""),
          brandModel: String(a.brandModel || "").slice(0, 80),
        })) : [],
        error: r.ok === true ? "" : String(r.error || "").slice(0, 160),
      });
    }
  }
  return { source: "csdd", syncedAt: nowIso, plates };
}

/** Aizpildītie lauki pirms Saglabāt sakrīt ar darbu (save.js pārbauda vēlreiz). */
export function verifyFilledFields(job, fields) {
  const want = { plate: compact(job.vehicle.plate), validHours: Number(job.validHours) };
  const got = { plate: compact(fields?.plate), validHours: Number(fields?.validHours) };
  const bad = Object.keys(want).filter((k) => want[k] !== got[k]);
  return bad.length ? { ok: false, reason: `lauki nesakrīt: ${bad.join(", ")}` } : { ok: true };
}

export function formatTimings(marks) {
  const order = ["created", "claim", "vpnUp", "filled", "saved", "pdf", "result"];
  const out = {};
  let prev = null;
  for (const key of order) {
    if (!Number.isFinite(marks[key])) continue;
    out[key] = prev == null ? 0 : Math.round((marks[key] - prev) / 1000);
    prev = marks[key];
  }
  const total = Number.isFinite(marks.result) && Number.isFinite(marks.created) ? Math.round((marks.result - marks.created) / 1000) : null;
  // queuedSec (20.11): cik ilgi pieprasījums gaidīja rindā (izveide -> claim); null, ja darbs nav paņemts.
  const queued = Number.isFinite(marks.claim) && Number.isFinite(marks.created) ? Math.round((marks.claim - marks.created) / 1000) : null;
  return { stepsSec: out, totalSec: total, queuedSec: queued };
}

/**
 * VPN aizņemts cilvēkam: Nils nospieda "Man vajag VPN" / pieslēdzās ar to pašu kontu (vpn-ctl /status blocked)
 * vai stop pieprasījums vēl tiek apstrādāts. Tad worker darbu NEŅEM (bez claim) un VPN neaiztiek.
 */
export function vpnBusyForHuman(status) {
  if (!status || typeof status !== "object") return true;
  // Hold režīmā (Nils 23.10) pavadzīmes pieprasījums pieslēdzas arī pēc atslēgšanas/izmešanas: vpn-ctl dod blockedForWaybill.
  const blocked = typeof status.blockedForWaybill === "boolean" ? status.blockedForWaybill : status.blocked === true;
  return blocked || status.stopPending === true;
}

/** IRISS_WAYBILL_REPLACE_STOP: aizstāšana ar «Pārtraukt» ieslēgta pēc noklusējuma (Nils 20.11, A); "0" - izslēgta (darbs Aivaram). */
export function replaceStopEnabled(raw) {
  const v = String(raw ?? "").trim().toLowerCase();
  return !(v === "0" || v === "false" || v === "no");
}

/** IRISS_CSDD_SYNC_PERIODIC: periodiskā sinhronizācija noklusējumā IZSLĒGTA (22.12: >90% CSDD pieslēgšanos); "1" - ieslēdz. */
export function csddPeriodicSyncEnabled(raw) {
  return String(raw ?? "").trim() === "1";
}

/**
 * Periodiska CSDD numuru sinhronizācija (tikai lasa), kamēr VPN jau ir ieslēgts. Pati VPN NEKAD neieslēdz.
 * Tikai dienā 08:00-19:00 Rīgas laikā (csdd-sync-schedule.mjs); naktī neko nedara.
 * deps: { vpnStatus, runScript, api, now, log, accountBlocked? }, known: {ctx1:[], ctx2:[]}. Atgriež {outcome, plates?}.
 * accountBlocked(ctx) -> iemesls, ja CSDD konts apturēts (csdd-login-guard.cjs): tad šai firmai skripts (pārlūks) netiek
 * palaists; ja apturētas abas - arī VPN netiek skatīts. Otra firma strādā kā parasti.
 */
export async function periodicPlateSync(deps, known = {}) {
  if (!isCsddSyncWindow(deps.now())) return { outcome: "night" };
  const blockedReason = (ctx) => deps.accountBlocked?.(ctx) || "";
  const allBlocked = [1, 2].every(blockedReason);
  if (!allBlocked) {
    const vpn = await deps.vpnStatus().catch(() => null);
    if (!vpn || vpn.vpn !== "up") return { outcome: "vpn_down" };
  }
  const results = [];
  for (const ctx of [1, 2]) {
    const blocked = blockedReason(ctx);
    if (blocked) {
      results.push({ ok: false, error: blocked, platesChecked: platesOfCtx(ctx) });
      continue;
    }
    try {
      results.push({ platesChecked: platesOfCtx(ctx), ...(await deps.runScript("sync", syncInput(ctx, known[`ctx${ctx}`] || []))) });
    } catch (err) {
      results.push({ ok: false, error: err instanceof Error ? err.message.slice(0, 120) : "sync", platesChecked: platesOfCtx(ctx) });
    }
  }
  const snapshot = plateSnapshot(results, new Date(deps.now()).toISOString());
  await deps.api.plates(snapshot);
  deps.log("plates_synced", { ok: results.map((r) => r?.ok === true), busy: snapshot.plates.filter((p) => p.active.length).map((p) => p.plate) });
  return { outcome: allBlocked ? "suspended" : "synced", plates: snapshot.plates };
}

/** Rezultāts serverim, kad jaunās pavadzīmes nav vai tas nav zināms. `outcome` - mašīnai, `errorReason` - cilvēkam. */
const sentence = (s) => `${String(s || "kļūda").trim().replace(/[.\s]+$/, "")}.`;
const failure = (outcome, errorReason, extra = {}) => ({ ok: false, outcome, errorReason: errorReason.slice(0, 480), by: "auto", ...extra });

/** Kas cilvēkam jāpārbauda pēc neskaidra «Saglabāt». seen: numuram CSDD tagad derīgie numuri; null - nav nolasīts. */
function unknownSaveText({ plate, brandModel, reason, seen }) {
  const now =
    seen == null
      ? ""
      : seen.length
        ? ` CSDD numuram tagad ir derīga ${seen.join(", ")} - visticamāk tā ir šī.`
        : " Pārbaudot tūlīt pēc tam, CSDD derīgu pavadzīmi nerādīja, bet tas nav pierādījums.";
  return (
    `NAV ZINĀMS, vai pavadzīme ir izveidota. Pārbaudi CSDD, vai numuram ${displayPlate(plate)} ir derīga pavadzīme${brandModel ? ` (${brandModel})` : ""}. ` +
    `Ja ir - jaunu neveido, ja nav - izveido jaunu pieprasījumu. Automātika neatkārto.${now} Iemesls: ${sentence(reason)}`
  );
}

function stoppedNotCreatedText({ plate, replaceNo, reason }) {
  return (
    `STEIDZAMI: ${replaceNo} ir pārtraukta, jaunā NAV izveidota - numuram ${displayPlate(plate)} šobrīd nav derīgas pavadzīmes. ` +
    `Spied «Atkārtot» vai izraksti CSDD ar roku. Iemesls: ${sentence(reason)}`
  );
}

function unknownStopText({ no, reason, withNew }) {
  return `NAV ZINĀMS, vai ${no} ir pārtraukta. Pārbaudi CSDD.${withNew ? " Jaunā pavadzīme NAV izveidota." : ""} Automātika neatkārto. Iemesls: ${sentence(reason)}`;
}

/**
 * Paņemts darbs, kura rezultāts serverim nav nosūtīts (worker avarēja vai tika pārstartēts): ko drīkst apgalvot, zinot tikai
 * diskā ierakstīto. CSDD nepieslēdzas un neko neatkārto.
 */
export function recoveredResult(rec, ledger) {
  const reason = "serviss apstājās darba vidū";
  const plate = rec.plate;
  const save = ledger.read(rec.id);
  const stop = ledger.readStop(rec.id);
  if (rec.stopNo) {
    if (stop?.done) return { ok: true, waybillNo: rec.stopNo, by: "auto" };
    if (stop?.started) return failure("unknown", unknownStopText({ no: rec.stopNo, reason }));
    return failure("not_created", `${rec.stopNo} NAV pārtraukta: ${sentence(reason)} Spied «Atkārtot».`);
  }
  if (save?.state === "saved" && save.waybillNo) return { ok: true, waybillNo: save.waybillNo, pdfPath: save.pdfPath || "", by: "auto" };
  if (save?.state === "saving" && save.clicked) return failure("unknown", unknownSaveText({ plate, brandModel: rec.brandModel, reason, seen: null }));
  // Saglabāt nav spiests (ieraksts diskā ir pirms klikšķa): atbrīvo, lai cilvēks drīkst spiest «Atkārtot».
  if (save?.state === "saving") ledger.abortSave(rec.id, reason);
  if (stop?.done) return failure("stopped_not_created", stoppedNotCreatedText({ plate, replaceNo: rec.replaceNo, reason }));
  if (stop?.started) return failure("unknown", unknownStopText({ no: rec.replaceNo, reason, withNew: true }));
  return failure("not_created", `Pavadzīme NAV izveidota: ${sentence(reason)}${rec.replaceNo ? ` Vecā ${rec.replaceNo} paliek spēkā.` : ""} Spied «Atkārtot».`);
}

/** Rezultāts serverim ar PDF. PDF nav nolasāms -> numuru sūta tāpat (pavadzīme CSDD ir). */
async function sendResult(id, body, deps) {
  const { pdfPath = "", ...rest } = body;
  const pdfBase64 = pdfPath ? await deps.readPdfBase64(pdfPath).catch(() => "") : "";
  await deps.api.result(id, body.ok ? { ...rest, pdfBase64 } : rest);
}

/**
 * Pēc restarta un ik minūti: nosūta rezultātus, ko serveris nav apstiprinājis. deps: { journal, api: {status, result}, readPdfBase64, log }.
 * Darbu, ko serverī jau pabeidza vai pārņēma cilvēks, ar kļūdu nepārraksta; izdotu pavadzīmi ziņo vienmēr (patiesība).
 */
export async function recoverJobs(deps) {
  let left = 0;
  for (const rec of deps.journal.openJobs()) {
    try {
      const server = await deps.api.status(rec.id);
      const body = rec.result || recoveredResult(rec, deps.journal);
      const held = server?.status === "in_progress" && server.pickedBy === "auto";
      if (server && server.status !== "issued" && (body.ok || held)) {
        await sendResult(rec.id, body, deps);
        deps.log("job_recovered", { id: rec.id, ok: body.ok, outcome: body.outcome || "", waybillNo: body.waybillNo || "" });
      }
      deps.journal.markJobSent(rec.id);
    } catch (err) {
      left += 1;
      deps.log("job_recover_failed", { id: rec.id, err: err instanceof Error ? err.message : "error" });
    }
  }
  return left;
}

/**
 * Viena darba apstrāde. deps: { api, vpnStatus, vpnLease, vpnRelease, runScript, readPdfBase64, now, log, dryRun, replaceStopEnabled, journal?, fillInSave? }.
 * fillInSave (siltais pārlūks, 22.12): save.js pats aizpilda, pārbauda un tieši pirms Saglabāt pajautā (beforeSave: lietotājs nav
 * atcēlis). Atsevišķs refill.js solis to pašu darīja divreiz (~8 s): save.js pirms Saglabāt numuru pārbauda vēlreiz, un forma aizveras.
 * Modelis nav drošs -> not_created ar `choice` (kandidāti cilvēkam); vecā pavadzīme vēl nav aiztikta.
 * UI redz reālos soļus: claim (serveris: "claimed") -> stage vpn -> checking -> [annulling] -> filling -> saving -> pdf -> result.
 * - checking: numura statuss no CSDD (sync.js, arī ar roku izrakstītās) tieši pirms darba; momentuzņēmums uz Vercel.
 *   Aizņemts un nav apstiprināta aizstāšana -> result ok:false ar skaidru tekstu (jaunā nav izveidota).
 * - annulling (UI: «Pārtrauc iepriekšējo pavadzīmi CSDD»): tikai auto.replace + replaceStopEnabled + CSDD aizņem tieši
 *   apstiprinātā pavadzīme -> stop.js (vispirms atrod visu jaunajai, tad «Pārtraukt», nekad annul.js / «Anulēt») -> sync -> jaunā.
 * - pēc rezultāta: vēlreiz sync, ja darbs CSDD kaut ko darīja - UI uzreiz redz patieso numura stāvokli. Pirms VPN release.
 * Rezultāti (22.12), katrs pabeidz darbu un neko automātiski neatkārto:
 *   issued | not_created (pierādīts) | unknown (var būt izveidota vai pārtraukta) | stopped_not_created (vecā pārtraukta, jaunās nav).
 * journal (createLedger): rezultāts ir diskā pirms sūtīšanas; ja serveris neatbild vai worker avarē, to nosūta recoverJobs.
 * VPN lease vienmēr tiek atbrīvots (finally).
 */
export async function processJob(job, deps) {
  const marks = { created: Date.parse(job.createdAt) };
  // annulEnabled processJob nelieto nekad: aizstāšana vienmēr ir «Pārtraukt» (stop.js).
  const check = localStandardCheck(job, deps.now(), { replaceStopEnabled: deps.replaceStopEnabled === true });
  // j16: nekad kluss "Gaida" - ja automātika darbu neņem, pieprasījumā paliek iemesls.
  const tellQueued = (text) => deps.api.event(job.id, { kind: "message", text, by: "auto" }).catch(() => {});
  if (!check.ok) {
    deps.log("skip_nonstandard", { id: job.id, reason: check.reason });
    if (!deps.dryRun) await tellQueued(`Automātika darbu neņēma (${check.reason}). Jāizdara cilvēkam CSDD.`);
    return { outcome: "skipped", reason: check.reason };
  }
  if (deps.dryRun) {
    deps.log("dry_run_would_process", { id: job.id, plate: job.vehicle.plate, flow: check.flow });
    return { outcome: "dry_run" };
  }
  const stopNo = check.flow === "stop" ? String(job.waybillNo).toUpperCase() : "";
  const replaceNo = job.auto.replace ? String(job.auto.replace.waybillNo).toUpperCase() : "";
  const plate = String(job.vehicle.plate || "").toUpperCase();
  const { brandModel = "" } = job.vehicle;
  const startJournal = () => deps.journal?.startJob(job.id, { plate, brandModel, replaceNo, stopNo });
  /** Rezultāts: vispirms diskā, tad serverim. Neizdevās nosūtīt -> paliek recoverJobs (nekad nemet kļūdu). */
  const finish = async (body) => {
    deps.journal?.setJobResult(job.id, body);
    try {
      await sendResult(job.id, body, deps);
      deps.journal?.markJobSent(job.id);
    } catch (err) {
      deps.log("result_pending", { id: job.id, err: err instanceof Error ? err.message : "error" });
    }
  };
  /** CSDD konts apturēts (csdd-login-guard.cjs): skaidrs iemesls pieprasītājam; "" - drīkst. */
  const accountBlocked = () => deps.accountBlocked?.(job.auto.ctx) || "";
  const notDone = stopNo ? `${stopNo} NAV pārtraukta.` : "Pavadzīme NAV izveidota.";
  const blockedBefore = accountBlocked();
  if (blockedBefore) {
    if (!(await deps.api.claim(job.id))) return { outcome: "not_claimed" };
    startJournal();
    deps.log("account_suspended", { id: job.id });
    await finish(failure("not_created", `${blockedBefore} ${notDone}`));
    return { outcome: "account_suspended" };
  }
  // Ja Nils lieto VPN - neko nedara: neņem darbu un neieslēdz VPN (nākamajā reizē mēģinās vēlreiz).
  if (deps.vpnStatus) {
    const vpn = await deps.vpnStatus().catch(() => null);
    if (vpnBusyForHuman(vpn)) {
      deps.log("vpn_busy_skip", { id: job.id, vpnCtl: vpn ? "ok" : "unreachable" });
      // Tikai vienreiz uz darbu (worker atkārto ik 10 s).
      if (deps.vpnBusyNotified && !deps.vpnBusyNotified.has(job.id)) {
        deps.vpnBusyNotified.add(job.id);
        await tellQueued(vpn ? "Automātika gaida: CSDD VPN šobrīd lieto Nils." : "Automātika gaida: CSDD VPN vadība neatbild.");
      }
      return { outcome: "vpn_busy" };
    }
  }
  const claimed = await deps.api.claim(job.id);
  if (!claimed) {
    deps.log("not_claimed", { id: job.id });
    return { outcome: "not_claimed" };
  }
  startJournal();
  marks.claim = deps.now();
  deps.log("claimed", { id: job.id, queuedSec: formatTimings(marks).queuedSec });
  const stage = (name) => deps.api.event(job.id, { kind: "message", stage: name, by: "auto" }).catch(() => "");
  /** 07.11: lietotājs darbu atcēla (Atcelt pieprasījumu) - pirms CSDD Saglabāt neturpinām. */
  const cancelledError = () => {
    const err = new Error("lietotājs atcēla pieprasījumu");
    err.cancelled = true;
    return err;
  };
  let saveStarted = false;
  /** «Pārtraukt»: "" - nav sākts vai droši nekas nav pārtraukts; "unknown" - nav zināms; "done" - pārtraukta. */
  let stopState = "";
  let leased = false;
  /** CSDD darbība (stop/fill/save) sākta: pēc rezultāta numuru sinhronizē vēlreiz. */
  let touchedCsdd = false;
  /** Šajā darbā nolasītās pārtrauktās un beigušās pavadzīmes: nākamie soļi to kartītes vairs neatver. */
  let closed = [];
  /** Jautājums cilvēkam no skripta (modelis jāizvēlas). */
  let choice = null;
  /** Solis beidzies (arī taimauts): novēlots save.js vairs nedrīkst spiest Saglabāt. */
  let ended = false;
  /** CSDD numura statuss (tikai lasa) + momentuzņēmums Vercel. */
  const syncPlate = async ({ company = false } = {}) => {
    const res = await deps.runScript("sync", { ...syncInput(job.auto.ctx, job.knownWaybills || [], closed), ...(company ? { company } : {}) });
    if (res?.ok && Array.isArray(res.closed)) closed = res.closed;
    const at = new Date(deps.now()).toISOString();
    if (deps.api.plates) await deps.api.plates({ ...plateSnapshot([res], at), ...(res?.company ? { company: { ...res.company, readAt: at } } : {}) }).catch(() => {});
    if (!res?.ok) throw new Error(`CSDD numura statusu nevarēja nolasīt${res?.error ? `: ${res.error}` : ""}`);
    return res.plates?.[displayPlate(plate)] || [];
  };
  /** stop.js: jebkura kļūda bez nothingStopped (arī taimauts) = nav zināms. */
  const runStopScript = async (input, no) => {
    if ((await stage("annulling")) === "cancelled") throw cancelledError();
    touchedCsdd = true;
    stopState = "unknown";
    const stopped = await deps.runScript("stop", input);
    if (stopped?.ok === false && stopped.nothingStopped === true) {
      stopState = "";
      choice = stopped.choice || null;
    }
    if (!stopped?.ok) throw new Error(stopped?.error || "kļūda");
    if (String(stopped.waybillNo || no).toUpperCase() !== no) throw new Error(`pārtraukta nav ${no} - pārbaudi CSDD`);
    stopState = "done";
    marks.stopped = deps.now();
  };
  try {
    await stage("vpn");
    leased = true;
    await deps.vpnLease();
    marks.vpnUp = deps.now();
    if (stopNo) {
      await runStopScript(stopOnlyInput(job, deps.now()), stopNo);
      await finish({ ok: true, waybillNo: stopNo, by: "auto" });
      deps.log("stopped", { id: job.id, waybillNo: stopNo });
      return { outcome: "stopped", waybillNo: stopNo };
    }
    await stage("checking");
    let active = await syncPlate();
    if (active.length) {
      if (!replaceNo) {
        deps.log("plate_busy", { id: job.id, plate, active: active.map((a) => a.waybillNo) });
        // activeWaybillNo: serveris piedāvā «Pārrakstīt» («Pārtraukt» darbs, tad jauna) - worker pats neko nepārtrauc.
        await finish(failure("not_created", plateBusyText(displayPlate(plate), active), { activeWaybillNo: active[0].waybillNo }));
        return { outcome: "plate_busy", active: active.map((a) => a.waybillNo) };
      }
      if (active.length !== 1 || active[0].waybillNo !== replaceNo) {
        const text = `Numuru ${displayPlate(plate)} CSDD aizņem ${active.map((a) => a.waybillNo).join(", ")}, nevis apstiprinātā ${replaceNo}. Neko nepārtraucu, jaunā pavadzīme nav izveidota.`;
        await finish(failure("not_created", text, { activeWaybillNo: active[0].waybillNo }));
        return { outcome: "plate_busy_other", active: active.map((a) => a.waybillNo) };
      }
      // 1. solis: stop.js atrod visu jaunajai un tikai tad «Pārtraukt» vecajai, nekad «Anulēt».
      await runStopScript({ ...scriptInput(job), replaceWaybillNo: replaceNo }, replaceNo);
      // 2. solis: CSDD pārbaude - vecā vairs nav aktīva (momentuzņēmums uz Vercel: vecā atzīmēta kā pārtraukta).
      active = await syncPlate();
      if (active.length) throw new Error(`pēc pārtraukšanas numurs joprojām aizņemts (${active.map((a) => a.waybillNo).join(", ")})`);
      await deps.api.event(job.id, { kind: "message", text: `Iepriekšējā pavadzīme ${replaceNo} CSDD pārtraukta. Izraksta jauno.`, by: "auto" }).catch(() => {});
    }
    if ((await stage("filling")) === "cancelled") throw cancelledError();
    const input = { ...scriptInput(job), ...(closed.length ? { closedWaybills: closed } : {}) };
    touchedCsdd = true;
    const busyResult = async (busy) => {
      await finish(failure("not_created", plateBusyText(displayPlate(plate), [busy]), { activeWaybillNo: busy.waybillNo }));
      return { outcome: "plate_busy", active: [busy.waybillNo] };
    };
    const startSaving = async () => {
      if (ended || (await stage("saving")) === "cancelled" || ended) return false;
      // No šejienes jebkas bez skaidra outcome "not_created" (arī taimauts, sabojāta atbilde) ir nezināms rezultāts.
      saveStarted = true;
      marks.filled = deps.now();
      return true;
    };
    if (!deps.fillInSave) {
      const filled = await deps.runScript("fill", input);
      if (filled?.busy?.waybillNo && stopState !== "done") return await busyResult(filled.busy);
      choice = filled?.choice || null;
      if (!filled?.ok) throw new Error(filled?.error || "forma netika aizpildīta");
      const verified = verifyFilledFields(job, filled.fields);
      if (!verified.ok) throw new Error(verified.reason);
      if (!(await startSaving())) throw cancelledError();
    }
    const saved = await deps.runScript("save", input, deps.fillInSave ? { beforeSave: startSaving } : undefined);
    // Agrāks šī darba Saglabāt ar neskaidru rezultātu: nezināms arī tad, ja šoreiz līdz klikšķim netika.
    if (saved?.outcome === "unknown") saveStarted = true;
    if (saved?.ok === false && saved.outcome === "not_created") {
      saveStarted = false;
      if (saved.cancelled) throw cancelledError();
      if (saved.busy?.waybillNo && stopState !== "done") return await busyResult(saved.busy);
      choice = saved.choice || choice;
    }
    if (!saved?.ok || !saved.waybillNo) throw new Error(saved?.error || "Saglabāt neizdevās");
    marks.saved = deps.now();
    await stage("pdf");
    marks.pdf = deps.now();
    await finish({ ok: true, waybillNo: saved.waybillNo, pdfPath: saved.pdfPath || "", by: "auto", ...(saved.csddModel ? { csddModel: saved.csddModel } : {}) });
    marks.result = deps.now();
    const timings = formatTimings(marks);
    deps.log("issued", { id: job.id, waybillNo: saved.waybillNo, flow: check.flow, ...timings });
    const replaced = stopState === "done";
    const doneText = replaced
      ? `Aizstāta: ${replaceNo} pārtraukta, jaunā ${saved.waybillNo} automātiski izrakstīta ${timings.totalSec ?? "?"} s laikā.`
      : `Automātiski izrakstīta ${timings.totalSec ?? "?"} s laikā.`;
    await deps.api.event(job.id, { kind: "message", text: doneText, by: "auto" }).catch(() => {});
    return { outcome: "issued", waybillNo: saved.waybillNo, timings, stoppedWaybillNo: replaced ? replaceNo : "" };
  } catch (err) {
    ended = true;
    const reason = (err instanceof Error ? err.message : String(err)).slice(0, 200);
    deps.log("job_failed", { id: job.id, reason, saveStarted, stopState, ...formatTimings(marks) });
    if (err && err.cancelled && !saveStarted) {
      // Atcelts: rezultātu nesūta (statuss jau "cancelled"); VPN atbrīvo finally.
      const text = stopState === "done" ? `Atcelts. Iepriekšējā ${replaceNo} CSDD jau pārtraukta, jaunā NAV izveidota.` : `Atcelts. ${notDone}`;
      deps.journal?.markJobSent(job.id);
      await deps.api.event(job.id, { kind: "message", text, by: "auto" }).catch(() => {});
      return { outcome: "cancelled" };
    }
    const blocked = accountBlocked();
    if (saveStarted) {
      // Pirms ziņas cilvēkam nolasa, kas numuram CSDD ir tagad - tikai norāde, nevis pierādījums.
      const seen = blocked ? null : await syncPlate().then((a) => a.map((x) => x.waybillNo), () => null);
      touchedCsdd = false;
      await finish(failure("unknown", unknownSaveText({ plate, brandModel, reason, seen })));
      return { outcome: "unknown", reason };
    }
    const why = blocked || reason;
    if (stopState === "unknown") {
      await finish(failure("unknown", unknownStopText({ no: stopNo || replaceNo, reason: why, withNew: !stopNo })));
      return { outcome: "unknown", reason };
    }
    if (stopState === "done") {
      await finish(failure("stopped_not_created", stoppedNotCreatedText({ plate, replaceNo, reason: why }), choice ? { choice } : {}));
      return { outcome: "stopped_not_created", reason };
    }
    const text = stopNo ? `${stopNo} NAV pārtraukta: ${sentence(why)}` : `Pavadzīme NAV izveidota: ${sentence(why)}${replaceNo ? ` Vecā ${replaceNo} paliek spēkā.` : ""}`;
    await finish(failure("not_created", text, choice ? { choice } : {}));
    return { outcome: blocked ? "account_suspended" : "not_created", reason };
  } finally {
    // Sync pēc rezultāta (numurs tagad aizņemts / pārtraukts / nemainīts) - kamēr VPN vēl ir mūsu.
    if (touchedCsdd && Number.isFinite(marks.vpnUp) && !accountBlocked()) {
      // Rezultāts jau nosūtīts: tajā pašā pieslēgumā vēl viena lapa - brīvās apliecības un numurzīmju derīgums.
      await syncPlate({ company: true }).catch((e) => deps.log("post_sync_failed", { id: job.id, err: e instanceof Error ? e.message : "error" }));
    }
    if (leased && deps.vpnRelease) {
      await deps.vpnRelease().catch((e) => deps.log("vpn_release_failed", { id: job.id, err: e instanceof Error ? e.message : "error" }));
    }
  }
}

/**
 * CSDD drošinātājs apturēja kontu -> ziņa serverim (tas Nilam sūta push un e-pastu) vienreiz uz katru apturēšanu (22.12).
 * Neizdevās nosūtīt -> atkārto ZIŅOJUMU ik ALERT_RETRY_MS; pieslēgšanos šis nekad neizraisa (tikai lasa stāvokļa failu).
 * Ar roku apturētu (kind manual) neziņo. guard: csdd-login-guard.cjs createLoginGuard. post(alert) -> true, ja serveris apstiprina.
 */
export const ALERT_RETRY_MS = 60_000;
export function createAccountAlerts({ guard, post, log, now = () => Date.now(), accounts = ["IRISS", "DZA"] }) {
  const delivered = new Set();
  const nextTry = new Map();
  return async function tick() {
    for (const account of accounts) {
      if (guard.check(account).status !== "stopped") continue;
      const st = guard.read(account);
      const key = `${account}|${st.at}`;
      if (st.kind === "manual" || delivered.has(key) || now() < (nextTry.get(key) ?? 0)) continue;
      try {
        if ((await post({ account, kind: st.kind, at: st.at, text: st.pageText || "" })) !== true) throw new Error("serveris neapstiprināja");
        delivered.add(key);
        log("account_alert_sent", { konts: account });
      } catch (err) {
        nextTry.set(key, now() + ALERT_RETRY_MS);
        log("account_alert_failed", { konts: account, err: err instanceof Error ? err.message : "error" });
      }
    }
  };
}

/** "B1937" -> "B193-7". */
function displayPlate(raw) {
  const c = String(raw || "").toUpperCase().replace(/[\s-]/g, "");
  return Object.keys(PLATE_CTX).find((p) => p.replace("-", "") === c) || String(raw || "");
}

/** Vai API atbilde/kļūda ir pārejoša (5xx vai tīkla kļūda/timeout) - tādu drīkst atkārtot vienreiz. */
export function isTransientApiFailure(result, err) {
  if (err) return true;
  const s = Number(result?.status);
  return Number.isFinite(s) && s >= 500 && s <= 599;
}

/**
 * Tikai LASOŠIEM API izsaukumiem (piem. pending): 5xx vai tīkla kļūda -> pagaida delayMs (nokl. 2 s) un mēģina VIENREIZ vēl.
 * Otrā mēģinājuma rezultāts (vai kļūda) tiek atgriezts/mests kā ir. 2xx/4xx netiek atkārtoti.
 * doCall: () => Promise<{status, data}>.
 */
export async function callWithOneRetry(doCall, opts = {}) {
  const delayMs = Number.isFinite(opts.delayMs) ? opts.delayMs : 2_000;
  const sleep = opts.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  let first;
  let firstErr = null;
  try {
    first = await doCall();
  } catch (err) {
    firstErr = err || new Error("network_error");
  }
  if (!isTransientApiFailure(first, firstErr)) return first;
  opts.onRetry?.({ status: first?.status, err: firstErr instanceof Error ? firstErr.message : firstErr ? String(firstErr) : "" });
  await sleep(delayMs);
  return doCall();
}
