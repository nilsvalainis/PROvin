/**
 * e.csdd.lv / Vienotās pieteikšanās (vpm.viss.gov.lv, latvija.lv) lapu atpazīšana bez pārlūka.
 * Tīras funkcijas; testi: lib/ecsdd-relay.test.ts repo saknē.
 *
 * Pārbaudīts 23.10.2026 (bez pieteikšanās):
 *  - e.csdd.lv "Autorizēties visām darbībām" -> https://e.csdd.lv/simplesaml/ -> vpm.viss.gov.lv/LVP.STS/Account/Login
 *    (ķeksītis name="agree" + pogas `.js--vpm-auth-button`, Smart-ID = data-url ar scheme=smartid)
 *    -> vpm.viss.gov.lv/VPM.IdP.SmartId/... (lauks #identity-number "Personas kods", poga #ok "Autentificēties").
 *  - "Autorizēties uzziņai" / "Reģistrētiem lietotājiem" (e-pasts + parole) vairs nav: lapa piedāvā tikai
 *    "Autorizēties visām darbībām". Tāpēc serveris var pieteikties tikai ar Vienoto pieteikšanos.
 *  - Lapas pēc pieteikšanās (ielogots sākums, tadati rezultāts) vēl nav redzētas - atpazīšana ir teksta bāzēta.
 *  - 23.11.2026: Smart-ID adapteris pēc personas koda rāda koda lapu, ko vecā atpazīšana sajauca ar metodes izvēli.
 *    SSO soļi tagad ir `viss-sso.mjs` (identisks LTAB relejā).
 */
import { classifySso, isSsoHost } from "./viss-sso.mjs";

export { extractVerificationCode, isSsoHost, looksLikeSsoFailure } from "./viss-sso.mjs";

export const ECSDD_HOME_URL = "https://e.csdd.lv/";
export const ECSDD_SSO_URL = "https://e.csdd.lv/simplesaml/";
export const ECSDD_TADATI_URL = "https://e.csdd.lv/tadati/";

/** Galvenā loga navigācija tikai uz šiem hostiem (pārējo bloķē). */
export function isAllowedHost(host) {
  const h = String(host ?? "").toLowerCase();
  return (
    isEcsddHost(h) ||
    isSsoHost(h) ||
    // Smart-ID ikonas / skripti pieteikšanās lapā
    h.endsWith(".smart-id.com") ||
    h.endsWith(".sk.ee")
  );
}

export function isEcsddHost(host) {
  return String(host ?? "").toLowerCase() === "e.csdd.lv";
}

/** Numurzīme vai VIN tādā formā, kā to pieņem e.csdd meklēšanas lauks `rn`. */
export function normalizeQuery(raw) {
  return String(raw ?? "").trim().toUpperCase().replace(/[\s-]/g, "");
}

/** `vin` (17 zīmes, bez I/O/Q) | `plate` (LV numurzīme 2-8 zīmes ar burtu) | null. */
export function queryKind(raw) {
  const q = normalizeQuery(raw);
  if (/^[A-HJ-NPR-Z0-9]{17}$/.test(q) && /\d/.test(q)) return "vin";
  if (/^[A-Z0-9]{2,8}$/.test(q) && /[A-Z]/.test(q)) return "plate";
  return null;
}

/** Personas kods tikai formāta pārbaudei, nekad netiek logots. */
export function isValidPersonalCode(raw) {
  return /^\d{6}-?\d{5}$/.test(String(raw ?? "").trim());
}

/** Žurnālā nekad: personas kodi (arī bez defises) un env noslēpumi. */
export function redact(text, secrets = []) {
  let out = String(text ?? "");
  for (const s of secrets) {
    const v = String(s ?? "").trim();
    if (v.length >= 6) out = out.split(v).join("***");
    const digits = v.replace(/\D/g, "");
    if (digits.length === 11) out = out.split(digits).join("***");
  }
  return out.replace(/\b\d{6}-?\d{5}\b/g, "***");
}

/** Rīgas stunda (0-23). */
export function rigaHour(date = new Date()) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Riga", hour: "2-digit", hourCycle: "h23" }).format(date));
}

/** Rīgas stundu logs [fromHour, toHour) (darba laiks keep-alive; arī Smart-ID automātikas logs, sk. session.mjs). */
export function isWorkHoursRiga(date = new Date(), fromHour = 8, toHour = 20) {
  const h = rigaHour(date);
  return h >= fromHour && h < toHour;
}

const CAPTCHA_RE = /captcha|recaptcha|hcaptcha|neesmu\s+robots|i'?m\s+not\s+a\s+robot/i;
const LOGGED_OUT_RE = /autoriz[eē]ties\s+vis[aā]m\s+darb[iī]b[aā]m|izv[eē]lieties\s+pieteik[sš]an[aā]s\s+veidu|var\s+izmantot\s+tikai\s+re[gģ]istr[eē]ti\s+lietot[aā]ji/i;
const LOGOUT_CONTROL_RE = /\b(iziet|izrakst[iī]ties|beigt\s+darbu|atteikties|log\s*out)\b/i;
const NOT_FOUND_RE =
  /(transportl[iī]dzeklis|ieraksts|dati)\s+(nav\s+atrast|netika\s+atrast)|nav\s+atrasts|netika\s+atrasts|nav\s+(re[gģ]istr[eē]ts|datu)|nepareizs\s+(re[gģ]istr[aā]cijas\s+)?numurs|nekorekt/i;
/**
 * 17.12.2026: auto pēc NUMURU SALĪDZINĀŠANAS, bet vēl nav reģistrēts - e.csdd rāda rezultātu lapu ar
 * «Tehniskie dati» + «Reģistrācijas statuss: nav reģistrēts» + «Marka, modelis:». Tas ir ATRASTS auto
 * (agrāk NOT_FOUND_RE «nav reģistrēts» to sajauca ar «neatrada»; visi 11 debug snapshoti kopš 23.11 bija šie).
 */
const TADATI_PANEL_RESULT_RE = /re[gģ]istr[aā]cijas\s+statuss\s*:/i;
const TADATI_MAKE_RE = /marka\s*,\s*modelis\s*:/i;
const NOT_REGISTERED_STATUS_RE = /re[gģ]istr[aā]cijas\s+statuss\s*:?\s*nav\s+re[gģ]istr[eē]ts/i;

/** Rezultātu lapa ar tehniskajiem datiem (arī «nav reģistrēts» - numuru salīdzināšana veikta). */
export function isTadatiDataPage(text) {
  const t = String(text ?? "");
  return TADATI_PANEL_RESULT_RE.test(t) && TADATI_MAKE_RE.test(t);
}

/** e.csdd «Reģistrācijas statuss: nav reģistrēts» (auto CSDD reģistrā ir, bet nav reģistrēts). */
export function isNotRegisteredTadati(text) {
  return NOT_REGISTERED_STATUS_RE.test(String(text ?? ""));
}

// --- Īsts auto lauks vai tukša lapa ar palīgtekstu (23.12.2026). Tā pati loģika vietnē: `lib/ecsdd-real-data.ts`. ---
const DATE = String.raw`\d{2}\.\d{2}\.\d{4}`;

/** Etiķetes ar jebkādu teksta vērtību tajā pašā rindā. */
const TEXT_FIELD_RE =
  /^(?:re[gģ]istr[aā]cijas\s+statuss|statuss|marka(?:\s*,?\s*modelis)?|modelis|degvielas\s+veids|kr[aā]sa|p[aā]rbaudes\s+veids)(?:\s*:\s*|\s+)[\p{L}\p{N}*]/iu;
/** Etiķetes ar skaitlisku vērtību. */
const NUMBER_FIELD_RE =
  /^(?:odometra\s+r[aā]d[iī]jums|motora\s+(?:tilpums|maksim[aā]l[aā]\s+jauda)|pilna\s+masa|pa[sš]masa|[iī]pa[sš]nieku\s+skaits)[^\d\n]{0,20}\d/iu;
const DATE_FIELD_RE = new RegExp(
  String.raw`^(?:pirm[aā]s\s+re[gģ]istr[aā]cijas|n[aā]kam[aā]s\s+apskates|iepriek[sš][eē]j[aā]s\s+apskates)\s+datums\s*:?\s*${DATE}`,
  "iu",
);
/** Reģistrācijas numurs / VIN - vērtība ar lielajiem burtiem («Reģistrācijas numurs vai VIN» nav vērtība). */
const PLATE_FIELD_RE = /^[Rr]e[gģ]istr[aā]cijas\s+numurs\s*:?\s*(?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{1,8}(?![\p{L}\p{N}])/u;
const VIN_FIELD_RE = /^(?:VIN|[SŠ]asijas\s+numurs)[^\n]{0,20}?(?<![A-Z0-9])[A-HJ-NPR-Z0-9]{17}(?![A-Z0-9])/u;
/** Nobraukuma tabulas rinda: «24.04.2026  499579» vai «192100- 02.10.2026». */
const MILEAGE_ROW_RE = new RegExp(String.raw`^(?:${DATE}\s+\d{2,7}\b|\d{2,7}\s*-\s*${DATE})`);

const HELP_RE = /lai\s+atrastu\s+[sš]o\s+inform[aā]ciju/i;

/** Vai tekstā ir vismaz viens īsts auto lauks (statuss, numurs, marka, odometrs, datums u.c.). */
export function hasTadatiVehicleData(text) {
  // Etiķete un vērtība atsevišķās rindās («Odometra rādījums:\n499579»): savieno, ja rinda beidzas ar kolu.
  const lines = String(text ?? "")
    .replace(/:[ \t]*\n[ \t]*(?=\S)/g, ": ")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim());
  return lines.some((l) =>
    [TEXT_FIELD_RE, NUMBER_FIELD_RE, DATE_FIELD_RE, PLATE_FIELD_RE, VIN_FIELD_RE, MILEAGE_ROW_RE].some((re) => re.test(l)),
  );
}

/** e.csdd palīgteksts tukšā rezultātu lapā: auto CSDD nav. */
export function isTadatiHelpPage(text) {
  return HELP_RE.test(String(text ?? "")) && !hasTadatiVehicleData(text);
}

const RESULT_RE = /(re[gģ]istr[aā]cijas\s+numurs|marka|tehnisk[aā]\s+apskate|nobraukuma\s+v[eē]sture|odometra\s+r[aā]d[iī]jums)/i;
const PAY_RE = /apmaks|samaks|maks[aā]jum|pirkt|iegād|grozs/i;

export function isPayText(text) {
  return PAY_RE.test(String(text ?? ""));
}

/**
 * snapshot: { host, path, text, inputs:[{label,type,visible,id}], buttons:[{text,visible}], links:[{text,href}],
 *             codeCandidates, digitCandidates, hasAgree, smartIdChoice, smartIdAdapter, hasCaptchaFrame }
 * opts.submitted: vai tadati meklēšana jau iesniegta šajā lapā.
 * snap.accounts: [{id, name}] no "Izvēlies kontu"; snap.hasLogout: #logout ("Iziet") ir lapā (arī paslēpts izvēlnē).
 * Atgriež: captcha | ecsdd_logged_out | ecsdd_logged_in | ecsdd_account_choose | tadati_result | tadati_not_found |
 *          sso_choose | sso_code_input | sso_wait | sso_failed | unknown
 */
export function classifySnapshot(snap, opts = {}) {
  const host = String(snap?.host ?? "");
  const text = String(snap?.text ?? "");
  const buttons = (snap?.buttons ?? []).filter((b) => b.visible !== false);
  const links = snap?.links ?? [];
  if (CAPTCHA_RE.test(text) || snap?.hasCaptchaFrame) return "captcha";

  if (isSsoHost(host)) return classifySso(snap);

  if (isEcsddHost(host)) {
    // Pēc pieteikšanās (vai /?userlist=true): "Izvēlies kontu" - privātpersona + juridiskās personas.
    if ((snap?.accounts ?? []).length > 0 && (snap?.accountSwitch || /izv[eē]lies\s+kontu/i.test(text))) return "ecsdd_account_choose";
    const hasLogout =
      Boolean(snap?.hasLogout) ||
      buttons.some((b) => LOGOUT_CONTROL_RE.test(b.text)) ||
      links.some((l) => LOGOUT_CONTROL_RE.test(String(l.text ?? "")) || /logout|action=exit|iziet/i.test(String(l.href ?? "")));
    if (!hasLogout && LOGGED_OUT_RE.test(text)) return "ecsdd_logged_out";
    if (opts.submitted) {
      // Dati lapā ir svarīgāki par «nav reģistrēts» / «Nav datu» sadaļās.
      if (isTadatiDataPage(text)) return "tadati_result";
      if (NOT_FOUND_RE.test(text) || isTadatiHelpPage(text)) return "tadati_not_found";
      if (RESULT_RE.test(text) && /\b[A-HJ-NPR-Z0-9]{17}\b|\b\d{2}\.\d{2}\.\d{4}\b/.test(text)) return "tadati_result";
    }
    if (hasLogout) return "ecsdd_logged_in";
    return "unknown";
  }
  return "unknown";
}

const fold = (t) =>
  String(t ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
const COMPANY_RE = /sabiedr[iī]ba|\bSIA\b|\bAS\b|akciju|"|„|biedr[iī]ba|nodibin[aā]jums|kooperat|\bIK\b|\bZS\b|komersant/i;

/**
 * Kuru kontu izvēlēties lapā "Izvēlies kontu". pref: "person" (noklusējums; privātpersonas konts = id "1" vai
 * pirmais, kas nav uzņēmums) vai nosaukuma fragments (piem. "ĪRISS"; bez garumzīmju/reģistra atšķirības).
 * Atgriež indeksu `accounts` masīvā vai -1 (prasītais konts nav sarakstā - nekad neizvēlamies citu).
 */
export function pickAccountIndex(accounts, pref = "person") {
  const list = accounts ?? [];
  const want = fold(pref) || "person";
  if (want === "person" || want === "privatpersona") {
    const byId = list.findIndex((a) => String(a.id) === "1" && !COMPANY_RE.test(String(a.name ?? "")));
    if (byId >= 0) return byId;
    return list.findIndex((a) => !COMPANY_RE.test(String(a.name ?? "")));
  }
  const hits = list.map((a, i) => (fold(a.name).includes(want) ? i : -1)).filter((i) => i >= 0);
  return hits.length === 1 ? hits[0] : -1;
}

/**
 * `tadati` akordeona paneļi (pārlūkā savākti: [{title, rows: [[šūna, ...]]}], arī aizvērtie) -> raw teksts
 * tādā pašā formā kā Nila ielīmējums: "Tehniskie dati\nPārbaudes veids:\tPamatpārbaude\n...".
 */
export function formatTadatiPanels(panels, footer = "", secrets = []) {
  const out = [];
  // 17.12: nereģistrētam auto (numuru salīdzināšana) ekspluatācijas nodokli neņem - virsraksts paliek, rindas nē.
  const notRegistered = (panels ?? []).some((p) =>
    (p?.rows ?? []).some((r) => isNotRegisteredTadati((r ?? []).map((c) => String(c ?? "")).join(" "))),
  );
  for (const p of panels ?? []) {
    const title = String(p?.title ?? "").replace(/\s+/g, " ").trim();
    const dropRows = notRegistered && TAX_PANEL_RE.test(title);
    const rows = (dropRows ? [] : p?.rows ?? [])
      .map((r) => (r ?? []).map((c) => String(c ?? "").replace(/\s+/g, " ").trim()))
      .filter((r) => r.some(Boolean))
      .map((r) => r.join("\t").replace(/\t+$/, ""));
    if (!title && !rows.length) continue;
    if (out.length) out.push("");
    if (title) out.push(title);
    out.push(...rows);
  }
  if (!out.length) return "";
  const foot = String(footer ?? "").replace(/\s+/g, " ").trim();
  if (foot) out.push("", foot);
  const lines = out.map((l) => {
    const m = l.match(PERSON_LINE_RE);
    return m && m[4].trim() ? `${m[1]}${m[2]} ***` : l;
  });
  return redact(lines.join("\n"), secrets).slice(0, 60_000);
}

const TAX_PANEL_RE = /ekspluat[aā]cijas\s+nodoklis/i;

/** Rindas ar personas datiem (vārds, adrese) tadati tekstā aizvieto ar `Etiķete ***`. */
const PERSON_LINE_RE =
  /^(\s*)(Īpašnieks|Ipasnieks|Turētājs|Turetajs|Valdītājs|Lietotājs|Pilnvarotā\s+persona|Pilnvarotais|Adrese|Deklarētā\s+adrese|Personas\s+kods|Vārds,?\s+uzvārds)\b(?!\s*(skaits|maiņ|main))(.*)$/i;

const MENU_LINES = new Set(
  [
    "Tehniskā apskate",
    "Transportlīdzekļu reģistrācija",
    "Maksājumi",
    "Vadītāja apliecības un dokumenti",
    "Sodi un pārkāpumi",
    "CSDD eksāmeni un kursi",
    "Kravas automobiļu sertifikācija",
  ].map((s) => s.toLowerCase()),
);

/** Lapas apakšējā izvēlne (tā pati visās e.csdd lapās) nav auto dati. */
function trimTrailingMenu(lines) {
  const out = [...lines];
  while (out.length && (out[out.length - 1].trim() === "" || MENU_LINES.has(out[out.length - 1].trim().toLowerCase()))) out.pop();
  return out;
}

/**
 * e.csdd `tadati` lapas teksts -> raw teksts CSDD blokam (tāds pats kā Nila ielīmējums).
 * Izmet galveni/kājeni, personas kodus un personu rindas. Atgriež "" ja nav ko atgriezt.
 */
export function extractTadatiText(fullText, secrets = []) {
  let t = String(fullText ?? "").replace(/\r/g, "").replace(/ /g, " ");
  // Kājene sākas ar "Tehniskais atbalsts" (sk. e.csdd lapas). Galvene beidzas pirms pirmā datu lauka.
  const footer = t.search(/\n\s*Tehniskais atbalsts\s*\n/i);
  if (footer > 0) t = t.slice(0, footer);
  // «Tehniskie dati» virsraksts ir datu sākums, ja tas ir pirms citiem laukiem (nereģistrēta auto lapa: citādi
  // «Reģistrācijas statuss» tiktu nogriezts līdz «statuss»).
  const techHead = t.search(/(^|\n)[ \t]*Tehniskie dati[ \t]*(\n|$)/i);
  const firstField = t.search(/(Reģistrācijas numurs|Reģistrācijas statuss|Marka|Statuss|Transportlīdzekļa)/i);
  const start = techHead >= 0 && (firstField < 0 || techHead < firstField) ? techHead : firstField;
  if (start > 0) t = t.slice(start);
  let srcLines = t.split("\n");
  if (isNotRegisteredTadati(t)) {
    // Ekspluatācijas nodokli nereģistrētam auto neņem: rindas līdz nākamajam virsrakstam / kājenei izmet.
    const out = [];
    let inTax = false;
    for (const l of srcLines) {
      if (TAX_PANEL_RE.test(l)) {
        inTax = true;
        out.push(l);
        continue;
      }
      if (inTax && (/^\s*Informācija sagatavota/i.test(l) || /^\s*(Tehniskie dati|Būtiski bojājumi|Nobraukums ārvalstīs|Nobraukuma vēsture)/i.test(l))) inTax = false;
      if (!inTax) out.push(l);
    }
    srcLines = out;
  }
  const lines = trimTrailingMenu(srcLines)
    .map((l) => l.replace(/[ \t]+$/g, ""))
    .map((l) => {
      const m = l.match(PERSON_LINE_RE);
      return m && m[4].trim() ? `${m[1]}${m[2]} ***` : l;
    })
    .filter((l, i, arr) => !(l.trim() === "" && (arr[i - 1] ?? "").trim() === ""));
  return redact(lines.join("\n").trim(), secrets).slice(0, 60_000);
}
