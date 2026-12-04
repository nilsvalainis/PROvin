/**
 * CARFAX atskaite klientam (04.12, Nils: «atkal kaut kādi tulkojumi trūkst»).
 *
 * Viena vieta visiem CARFAX angļu frāzēm -> latviski (LV/EN/RU/DE: LV teksts šeit, citas valodas -
 * `CARFAX_CLIENT_TERMS` / `CARFAX_CLIENT_RULES`, ko lieto `client-report-lv-terms-i18n`):
 * vēstures notikumi, apskates defekti, ātrās pārbaudes (RDW u.c.), tehnisko datu vērtības.
 * Nezināma frāze nekad netiek rādīta kā tīrs angļu teksts: tulkots apraksts + oriģināls iekavās.
 *
 * `repairCarfaxReport` sakārto JAU SAGLABĀTUS ierakstus renderēšanas laikā (vecie dati ar angļu tekstu,
 * sadalītiem teikumiem, dubultu īpašnieku numerāciju, «13 248 l/100km»). Idempotents.
 */
import { countryNameLvAccusative, countryNameLvGenitive, ISO2_TO_LV_NAME, normalizeCountryNameLv } from "@/lib/country-names-lv";

export type CarfaxEventKindLike =
  | "manufactured" | "registered" | "first_traffic" | "owner" | "inspection" | "leasing" | "insured" | "damage"
  | "total_loss" | "insurance_claim" | "salvage" | "airbag" | "odometer" | "listing" | "import" | "service" | "other";

type Tr = { en: string; ru: string; de: string };
const t = (en: string, ru: string, de: string): Tr => ({ en, ru, de });

/** «the Netherlands» -> «Nīderlande»; «Sweden» -> «Zviedrija». */
export function carfaxCountryLv(raw: string): string {
  const x = raw.replace(/[.,;]+$/, "").replace(/^the\s+/i, "").trim();
  if (!x || /^the$/i.test(raw.trim()) || /^EU country$/i.test(x)) return "";
  return normalizeCountryNameLv(x) || x;
}

// ---------------------------------------------------------------------------------------------
// Apskates defekti (NL APK u.c.): angļu frāze -> latviešu

const DEFECTS: Array<[RegExp, string]> = [
  [/^low beam (?:is )?incorrectly adjusted$/i, "tuvās gaismas nepareizi noregulētas"],
  [/^(?:dipped|low) beam (?:not working|defective|inoperative)$/i, "tuvās gaismas nedarbojas"],
  [/^high beam (?:is )?incorrectly adjusted$/i, "tālās gaismas nepareizi noregulētas"],
  [/^(?:high|main) beam (?:not working|defective|inoperative)$/i, "tālās gaismas nedarbojas"],
  [/^head ?(?:light|lamp)s? (?:incorrectly adjusted|misaligned)$/i, "priekšējie lukturi nepareizi noregulēti"],
  [/^head ?(?:light|lamp)s? (?:not working|defective|damaged)$/i, "priekšējie lukturi nedarbojas vai bojāti"],
  [/^(?:tail|rear|brake|fog|position|indicator|turn signal) ?(?:light|lamp)s? (?:not working|defective|inoperative|damaged)$/i, "apgaismojuma ierīce nedarbojas vai bojāta"],
  [/^tire pressure not at correct value$/i, "riepu spiediens neatbilst normai"],
  [/^tyre pressure not at correct value$/i, "riepu spiediens neatbilst normai"],
  [/^(?:tire|tyre)s? (?:worn|tread (?:depth )?(?:too low|insufficient)|profile insufficient)$/i, "riepu protektors nodilis"],
  [/^(?:tire|tyre)s? (?:damaged|defective)$/i, "riepas bojātas"],
  [/^brakes? (?:defective|worn|insufficient|ineffective|not working)$/i, "bremžu sistēmas defekts"],
  [/^brake (?:discs?|pads?) (?:worn|defective)$/i, "bremžu diski vai kluči nodiluši"],
  [/^brake (?:fluid|hose|pipe|line)s? (?:leaking|damaged|defective)$/i, "bremžu šķidruma vai cauruļu defekts"],
  [/^exhaust (?:system )?(?:leaking|leak|defective|damaged)$/i, "izplūdes sistēmas defekts"],
  [/^emissions? (?:too high|exceeded|not within limits)$/i, "izplūdes gāzu rādītāji pārsniedz normu"],
  [/^passed emissions inspection$/i, "izturēta izplūdes gāzu pārbaude"],
  [/^failed emissions inspection$/i, "neizturēta izplūdes gāzu pārbaude"],
  [/^steering (?:play|defective|worn|loose)$/i, "stūres mehānisma defekts"],
  [/^(?:suspension|shock absorbers?|dampers?) (?:worn|defective|leaking|damaged)$/i, "balstiekārtas vai amortizatoru defekts"],
  [/^(?:wind ?screen|windshield) (?:cracked|damaged|defective)$/i, "vējstikls bojāts"],
  [/^(?:wind ?screen|windshield) wipers? (?:worn|defective|not working)$/i, "stikla tīrītāji nodiluši vai nedarbojas"],
  [/^seat ?belts? (?:defective|damaged|worn|not working)$/i, "drošības jostas defekts"],
  [/^horn (?:not working|defective)$/i, "skaņas signāls nedarbojas"],
  [/^(?:rear ?view )?mirror (?:damaged|missing|defective)$/i, "spogulis bojāts vai trūkst"],
  [/^(?:oil|fluid|fuel) leak(?:age)?$/i, "šķidruma noplūde"],
  [/^(?:corrosion|rust)(?: .*)?$/i, "korozija"],
  [/^(?:licen[cs]e|number) plate (?:lighting|light) (?:not working|defective)$/i, "numurzīmes apgaismojums nedarbojas"],
  [/^wheel (?:bearing )?(?:play|worn|defective|damaged)$/i, "riteņa vai gultņa defekts"],
  [/^(?:warning|check engine|abs|airbag) (?:light|lamp|indicator) (?:on|lit|active)$/i, "brīdinājuma indikators ir ieslēgts"],
];

/** Apskates defekta frāze latviski ("" = nav zināma). */
export function carfaxDefectLv(raw: string): string {
  const s = raw.trim().replace(/[.;]+$/, "");
  for (const [re, lv] of DEFECTS) if (re.test(s)) return lv;
  return "";
}

// ---------------------------------------------------------------------------------------------
// Vēstures notikumi

export type CarfaxEventTr = { kind: CarfaxEventKindLike; lv: string; country: string };

type Rule = { re: RegExp; kind: CarfaxEventKindLike; lv: (m: RegExpMatchArray) => string; country?: (m: RegExpMatchArray) => string };

const USE_LV: Array<[RegExp, string]> = [
  [/^personal(?: vehicle| use| car)?$/i, "Lietots kā personīgais auto"],
  [/^(?:a )?personal vehicle$/i, "Lietots kā personīgais auto"],
  [/^(?:a )?company car$/i, "Lietots kā uzņēmuma auto"],
  [/^(?:a )?(?:lease|leased) (?:car|vehicle)$/i, "Lietots kā līzinga auto"],
  [/^(?:a )?(?:rental|hire) (?:car|vehicle)$/i, "Lietots kā nomas auto"],
  [/^(?:a )?(?:taxi|cab)$/i, "Lietots kā taksometrs"],
  [/^(?:a )?(?:driving school|learner) (?:car|vehicle)$/i, "Lietots kā mācību auto"],
  [/^(?:a )?(?:police|emergency|ambulance) (?:car|vehicle)$/i, "Lietots kā operatīvais transports"],
  [/^(?:a )?(?:demo|demonstration|dealer) (?:car|vehicle)$/i, "Lietots kā demonstrācijas auto"],
  [/^(?:a )?(?:commercial|business) (?:vehicle|car)$/i, "Lietots komerciāli"],
];

/** Papildu (ārpus pamata `EVENT_RULES`) CARFAX notikumi. */
export const CARFAX_EXTRA_EVENT_RULES: Rule[] = [
  { re: /^Vehicle imported$/i, kind: "import", lv: () => "Importēts" },
  { re: /^First registration abroad$/i, kind: "other", lv: () => "Pirmā reģistrācija ārvalstīs" },
  { re: /^First registration(?: in (.+))?$/i, kind: "registered", lv: () => "Pirmā reģistrācija", country: (m) => m[1] ?? "" },
  { re: /^De-?registered(?: in (.+))?$/i, kind: "other", lv: () => "Noņemts no uzskaites", country: (m) => m[1] ?? "" },
  {
    re: /^De-?registration reason:\s*(.+)$/i,
    kind: "other",
    lv: (m) => {
      const r = m[1]!.trim().toLowerCase();
      const why =
        /export/.test(r) ? "eksports" : /scrap/.test(r) ? "norakstīšana" : /stol/.test(r) ? "zādzība" : /insur|total loss/.test(r) ? "apdrošinātāja lēmums" : /expir|lapse/.test(r) ? "reģistrācijas termiņš beidzies" : /owner|request/.test(r) ? "īpašnieka pieprasījums" : "";
      return why ? `Noņemšanas iemesls: ${why}` : `Noņemšanas iemesls (${m[1]!.trim()})`;
    },
  },
  { re: /^Vehicle for sale$/i, kind: "listing", lv: () => "Piedāvāts pārdošanai" },
  { re: /^Vehicle (?:has been )?sold$/i, kind: "other", lv: () => "Pārdots" },
  { re: /^Vehicle repaired$/i, kind: "other", lv: () => "Veikts remonts" },
  { re: /^Vehicle (?:purchase|bought) reported$/i, kind: "other", lv: () => "Pirkums reģistrēts" },
  { re: /^Used commercially$/i, kind: "other", lv: () => "Lietots komerciāli" },
  {
    re: /^Used as (?:a |an )?(.+)$/i,
    kind: "other",
    lv: (m) => USE_LV.find(([re]) => re.test(m[1]!.trim()))?.[1] ?? `Lietošanas veids (${m[1]!.trim()})`,
  },
  { re: /^Registration renewed$/i, kind: "other", lv: () => "Reģistrācija atjaunota" },
  { re: /^Registration (?:suspended|expired)$/i, kind: "other", lv: () => "Reģistrācija apturēta" },
  { re: /^Mileage (?:reading )?reported$/i, kind: "odometer", lv: () => "Odometra rādījums" },
  { re: /^First owner reported$/i, kind: "owner", lv: () => "Ziņots pirmais īpašnieks" },
  { re: /^Ownership (?:changed|transferred)$/i, kind: "owner", lv: () => "Īpašnieka maiņa" },
  { re: /^Vehicle (?:recalled|recall)$/i, kind: "other", lv: () => "Ražotāja atsaukums" },
  { re: /^Recall (?:reported|campaign)(?: .*)?$/i, kind: "other", lv: () => "Ražotāja atsaukums" },
  { re: /^Vehicle (?:stolen|reported stolen)$/i, kind: "other", lv: () => "Ziņots par zādzību" },
  { re: /^Vehicle recovered$/i, kind: "other", lv: () => "Atrasts pēc zādzības" },
  { re: /^(?:Roadworthiness|MOT|APK|Periodic) (?:inspection|test)(?: in (.+))?$/i, kind: "inspection", lv: () => "Tehniskā apskate", country: (m) => m[1] ?? "" },
  { re: /^Failed inspection(?: in (.+))?$/i, kind: "inspection", lv: () => "Tehniskā apskate (neizturēta)", country: (m) => m[1] ?? "" },
  { re: /^Passed emissions inspection$/i, kind: "inspection", lv: () => "Izturēta izplūdes gāzu pārbaude" },
  { re: /^Vehicle (?:modified|converted)$/i, kind: "other", lv: () => "Veiktas pārbūves" },
  { re: /^Colou?r changed$/i, kind: "other", lv: () => "Mainīta krāsa" },
  { re: /^Engine (?:replaced|changed)$/i, kind: "other", lv: () => "Nomainīts dzinējs" },
  { re: /^Odometer (?:replaced|reset)$/i, kind: "other", lv: () => "Nomainīts vai atiestatīts odometrs" },
];

/** Defekta rinda («Low beam incorrectly adjusted») -> notikums ar latvisku tekstu; citādi null. */
export function carfaxDefectEvent(line: string): CarfaxEventTr | null {
  const d = carfaxDefectLv(line);
  return d ? { kind: "other", lv: `Apskates piezīme: ${d}`, country: "" } : null;
}

/** Zināms papildu notikums vai null. */
export function translateCarfaxExtraEvent(line: string): CarfaxEventTr | null {
  const s = line.trim();
  for (const r of CARFAX_EXTRA_EVENT_RULES) {
    const m = s.match(r.re);
    if (m) return { kind: r.kind, lv: r.lv(m), country: carfaxCountryLv(r.country?.(m) ?? "") };
  }
  return carfaxDefectEvent(s);
}

/** Nezināma notikuma teksts klientam: latvisks apraksts + oriģināls iekavās (nekad tīrs angļu teksts). */
export function carfaxUnknownEventLv(original: string): string {
  return `Cits notikums (${original.trim()})`;
}

/** «Imported from Sweden to the Netherlands» -> «Importēts no Zviedrijas uz Nīderlandi». */
export function carfaxImportLv(from: string, to: string): string {
  const f = countryNameLvGenitive(from) || carfaxCountryLv(from);
  const a = countryNameLvAccusative(to) || carfaxCountryLv(to);
  return `Importēts no ${f} uz ${a}`;
}

// ---------------------------------------------------------------------------------------------
// Ātrā pārbaude

export const CARFAX_QUICK_TITLES_LV: Record<string, string> = {
  "Mileage judgement": "Nobraukuma vērtējums",
  "Mileage judgment": "Nobraukuma vērtējums",
  Inspections: "Tehniskās apskates",
  Imports: "Imports",
  "Structural Damage": "Konstrukcijas bojājumi",
  "Structural damage": "Konstrukcijas bojājumi",
  "Total loss": "Pilnīga bojāeja (total loss)",
  Liens: "Ķīlas",
  Legal: "Juridiskais statuss",
  Mileage: "Nobraukums",
  Stolen: "Zādzība",
  "Identity check": "Norakstīšana",
  Import: "Imports",
  Taxi: "Taksometrs",
  Recalls: "Atsaukumi",
  Damage: "Bojājumi",
  "Commercial use": "Komerclietošana",
  Rental: "Noma",
  Police: "Policija",
  Export: "Eksports",
};

/** Zināmie ātrās pārbaudes virsraksti, kas var salipt ar iepriekšējā teksta beigām. */
const QUICK_MULTI_TITLES = ["Structural Damage", "Mileage judgement", "Total loss", "Identity check", "Commercial use"];

export type QuickLv = { lv: string; status: "ok" | "attention" | "unavailable" };

const QUICK_TEXT: Array<[RegExp, (m: RegExpMatchArray) => QuickLv]> = [
  [/RDW (?:cannot|can ?not|could not|is unable to) judge/i, () => ({ lv: "RDW (Nīderlandes valsts reģistrs) nevar novērtēt odometra stāvokli: nepietiek informācijas drošam vērtējumam", status: "unavailable" })],
  [/RDW .*(?:illogical|not logical|inconsistent|unlogical)|(?:illogical|unlogical) (?:odometer|mileage)/i, () => ({ lv: "RDW: odometra rādījumi nav loģiski", status: "attention" })],
  [/RDW .*logical|odometer.*(?:judged|judgement).*logical/i, () => ({ lv: "RDW: odometra rādījumi ir loģiski", status: "ok" })],
  [/^Vehicle imported from (.+)$/i, (m) => ({ lv: `Importēts no ${countryNameLvGenitive(m[1]!) || carfaxCountryLv(m[1]!)}`, status: "attention" })],
  [/^Vehicle imported$/i, () => ({ lv: "Importēts", status: "attention" })],
  [/^No structural damage reported(?: to CARFAX)?\.?$/i, () => ({ lv: "CARFAX nav ziņots", status: "ok" })],
  [/^Structural damage reported(?: to CARFAX)?\.?$/i, () => ({ lv: "CARFAX ziņots par konstrukcijas bojājumu", status: "attention" })],
  [/^No issues reported,?\s*no inspection due in the next (\d+) months?\.?$/i, (m) => ({ lv: `Problēmas nav ziņotas; apskate tuvākajos ${m[1]} mēnešos nav jāveic`, status: "ok" })],
  [/inspection (?:is )?overdue|overdue inspection/i, () => ({ lv: "Tehniskās apskates termiņš beidzies", status: "attention" })],
  [/inspection due (?:in|within) (?:the next )?(\d+) months?/i, (m) => ({ lv: `Tehniskā apskate jāveic tuvāko ${m[1]} mēnešu laikā`, status: "attention" })],
  [/defects? (?:were )?(?:found|reported)/i, () => ({ lv: "Apskatē konstatēti defekti", status: "attention" })],
  [/^Not (?:used|reported) (?:as )?(?:a )?(?:rental|lease)/i, () => ({ lv: "Nav lietots kā nomas auto", status: "ok" })],
  [/^Used as (?:a )?(?:rental|lease)/i, () => ({ lv: "Lietots kā nomas auto", status: "attention" })],
  [/^Not (?:used|reported) (?:as )?(?:a )?(?:police|emergency)/i, () => ({ lv: "Nav lietots kā operatīvais transports", status: "ok" })],
  [/^Not (?:used|reported) (?:as )?(?:a )?(?:commercial|business)/i, () => ({ lv: "Nav lietots komerciāli", status: "ok" })],
  [/^Not (?:reported )?(?:exported|exported abroad)/i, () => ({ lv: "Nav ziņots par eksportu", status: "ok" })],
  [/^Not reported (?:with )?(?:a )?lien/i, () => ({ lv: "Ķīlas nav ziņotas", status: "ok" })],
];

/** Ātrās pārbaudes teksts -> LV; nezināms: apraksts + oriģināls iekavās. */
export function carfaxQuickTextLv(text: string): QuickLv {
  const s = text.replace(/\s+/g, " ").trim();
  for (const [re, fn] of QUICK_TEXT) {
    const m = s.match(re);
    if (m) return fn(m);
  }
  return { lv: `Ziņojums (${s})`, status: "attention" };
}

/** Salipušas pārbaudes («… judgement. Structural Damage No structural damage …») -> atsevišķas. */
export function splitMergedQuickText(title: string, text: string): Array<{ title: string; text: string }> {
  const out: Array<{ title: string; text: string }> = [];
  let cur = { title, text: text.trim() };
  for (let guard = 0; guard < 6; guard++) {
    const hit = QUICK_MULTI_TITLES.map((tt) => ({ tt, i: cur.text.search(new RegExp(`(?:^|[.!]\\s+)${tt}\\s+(?=\\S)`)) }))
      .filter((x) => x.i > 0)
      .sort((a, b) => a.i - b.i)[0];
    if (!hit) break;
    const m = cur.text.slice(hit.i).match(new RegExp(`^[.!]?\\s*${hit.tt}\\s+([\\s\\S]*)$`))!;
    out.push({ title: cur.title, text: cur.text.slice(0, hit.i + 1).trim() });
    cur = { title: hit.tt, text: m[1]!.trim() };
  }
  out.push(cur);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Tehniskie dati

/** «13.248 l/100km» -> «13,2 l/100 km» (decimālpunkts nav tūkstošu atdalītājs). */
export function carfaxFuelConsumptionLv(raw: string): string {
  const s = raw.trim();
  const spacedThousands = /^(\d{1,2}) (\d{3})\s*l\/100\s*km$/i.exec(s);
  const dec = /^(\d{1,2})[.,](\d{1,3})\s*l\/100\s*km$/i.exec(s);
  const plain = /^(\d{1,2})\s*l\/100\s*km$/i.exec(s);
  const n = spacedThousands ? Number(`${spacedThousands[1]}.${spacedThousands[2]}`) : dec ? Number(`${dec[1]}.${dec[2]}`) : plain ? Number(plain[1]) : NaN;
  if (!Number.isFinite(n)) return s;
  return `${(Math.round(n * 10) / 10).toFixed(1).replace(".", ",")} l/100 km`;
}

/** Vienots vērtību formāts: «3996 cm³» -> «3 996 cm³», «600 hp» -> «600 ZS», «134 g/km» ar atstarpēm. */
export function carfaxTechValueLv(label: string, value: string): string {
  let v = value.trim();
  if (/patēriņš|consumption/i.test(label) || /l\/100\s*km/i.test(v)) v = carfaxFuelConsumptionLv(v);
  v = v.replace(/\b(\d+)\s*hp\b/gi, "$1 ZS");
  v = v.replace(/\b(\d{4,})\s*cm³/g, (_, d: string) => `${d.replace(/\B(?=(\d{3})+(?!\d))/g, " ")} cm³`);
  v = v.replace(/(\d)(g\/km)/g, "$1 $2");
  return v;
}

export function carfaxTechValueIsEmpty(value: string): boolean {
  const v = value.trim().toLowerCase();
  return !v || v === "-" || v === "nav datu" || v === "no data" || v === "n/a" || v === "unknown";
}

// ---------------------------------------------------------------------------------------------
// Tulkojumi EN/RU/DE (LV tekstam, ko ģenerē šis fails)

export const CARFAX_CLIENT_TERMS: Record<string, Tr> = {
  "Nobraukuma vērtējums": t("Mileage assessment", "Оценка пробега", "Laufleistungsbewertung"),
  "Tehniskās apskates": t("Inspections", "Техосмотры", "Prüfungen"),
  "Konstrukcijas bojājumi": t("Structural damage", "Повреждения конструкции", "Strukturschäden"),
  "CARFAX nav ziņots": t("None reported to CARFAX", "В CARFAX не сообщалось", "CARFAX nicht gemeldet"),
  "CARFAX ziņots par konstrukcijas bojājumu": t("Structural damage reported to CARFAX", "В CARFAX сообщено о повреждении конструкции", "Strukturschaden an CARFAX gemeldet"),
  "Ķīlas": t("Liens", "Залоги", "Pfandrechte"),
  "Ķīlas nav ziņotas": t("No liens reported", "О залогах не сообщалось", "Keine Pfandrechte gemeldet"),
  "Juridiskais statuss": t("Legal status", "Юридический статус", "Rechtlicher Status"),
  "Pilnīga bojāeja (total loss)": t("Total loss", "Полная гибель (total loss)", "Totalschaden"),
  "RDW (Nīderlandes valsts reģistrs) nevar novērtēt odometra stāvokli: nepietiek informācijas drošam vērtējumam": t(
    "RDW (Dutch vehicle register) cannot assess the odometer status: not enough information for a reliable assessment",
    "RDW (реестр Нидерландов) не может оценить состояние одометра: недостаточно информации для надёжной оценки",
    "RDW (niederländisches Fahrzeugregister) kann den Kilometerstand nicht bewerten: nicht genügend Informationen für eine verlässliche Bewertung",
  ),
  "RDW: odometra rādījumi nav loģiski": t("RDW: odometer readings are not logical", "RDW: показания одометра нелогичны", "RDW: Kilometerstände sind nicht plausibel"),
  "RDW: odometra rādījumi ir loģiski": t("RDW: odometer readings are logical", "RDW: показания одометра логичны", "RDW: Kilometerstände sind plausibel"),
  "Importēts": t("Imported", "Импортирован", "Importiert"),
  "Pirmā reģistrācija ārvalstīs": t("First registration abroad", "Первая регистрация за рубежом", "Erstzulassung im Ausland"),
  "Noņemts no uzskaites": t("Deregistered", "Снят с учёта", "Abgemeldet"),
  "Noņemšanas iemesls: eksports": t("Deregistration reason: export", "Причина снятия с учёта: экспорт", "Abmeldegrund: Export"),
  "Noņemšanas iemesls: norakstīšana": t("Deregistration reason: scrapping", "Причина снятия с учёта: списание", "Abmeldegrund: Verschrottung"),
  "Noņemšanas iemesls: zādzība": t("Deregistration reason: theft", "Причина снятия с учёта: угон", "Abmeldegrund: Diebstahl"),
  "Noņemšanas iemesls: apdrošinātāja lēmums": t("Deregistration reason: insurer decision", "Причина снятия с учёта: решение страховщика", "Abmeldegrund: Entscheidung des Versicherers"),
  "Noņemšanas iemesls: reģistrācijas termiņš beidzies": t("Deregistration reason: registration expired", "Причина снятия с учёта: срок регистрации истёк", "Abmeldegrund: Zulassung abgelaufen"),
  "Noņemšanas iemesls: īpašnieka pieprasījums": t("Deregistration reason: owner request", "Причина снятия с учёта: просьба владельца", "Abmeldegrund: Wunsch des Halters"),
  "Pārdots": t("Sold", "Продан", "Verkauft"),
  "Veikts remonts": t("Repaired", "Выполнен ремонт", "Repariert"),
  "Pirkums reģistrēts": t("Purchase recorded", "Покупка зарегистрирована", "Kauf erfasst"),
  "Lietots komerciāli": t("Used commercially", "Использовался коммерчески", "Gewerblich genutzt"),
  "Lietots kā personīgais auto": t("Used as a personal vehicle", "Использовался как личный автомобиль", "Als Privatfahrzeug genutzt"),
  "Lietots kā uzņēmuma auto": t("Used as a company car", "Использовался как служебный автомобиль", "Als Firmenwagen genutzt"),
  "Lietots kā līzinga auto": t("Used as a leased car", "Использовался как лизинговый автомобиль", "Als Leasingfahrzeug genutzt"),
  "Lietots kā nomas auto": t("Used as a rental car", "Использовался как арендный автомобиль", "Als Mietwagen genutzt"),
  "Lietots kā mācību auto": t("Used as a driving school car", "Использовался как учебный автомобиль", "Als Fahrschulwagen genutzt"),
  "Lietots kā operatīvais transports": t("Used as an emergency vehicle", "Использовался как служебный транспорт экстренных служб", "Als Einsatzfahrzeug genutzt"),
  "Lietots kā demonstrācijas auto": t("Used as a demonstration car", "Использовался как демонстрационный автомобиль", "Als Vorführwagen genutzt"),
  "Reģistrācija atjaunota": t("Registration renewed", "Регистрация продлена", "Zulassung erneuert"),
  "Reģistrācija apturēta": t("Registration suspended", "Регистрация приостановлена", "Zulassung ausgesetzt"),
  "Ziņots pirmais īpašnieks": t("First owner reported", "Сообщено о первом владельце", "Erster Halter gemeldet"),
  "Īpašnieka maiņa": t("Change of owner", "Смена владельца", "Halterwechsel"),
  "Ražotāja atsaukums": t("Manufacturer recall", "Отзывная кампания производителя", "Herstellerrückruf"),
  "Atrasts pēc zādzības": t("Recovered after theft", "Найден после угона", "Nach Diebstahl wiedergefunden"),
  "Veiktas pārbūves": t("Modifications made", "Выполнены модификации", "Umbauten durchgeführt"),
  "Mainīta krāsa": t("Colour changed", "Изменён цвет", "Farbe geändert"),
  "Nomainīts dzinējs": t("Engine replaced", "Заменён двигатель", "Motor ersetzt"),
  "Nomainīts vai atiestatīts odometrs": t("Odometer replaced or reset", "Одометр заменён или сброшен", "Kilometerzähler ersetzt oder zurückgesetzt"),
  "Izturēta izplūdes gāzu pārbaude": t("Passed emissions inspection", "Проверка выхлопных газов пройдена", "Abgasprüfung bestanden"),
  "Neizturēta izplūdes gāzu pārbaude": t("Failed emissions inspection", "Проверка выхлопных газов не пройдена", "Abgasprüfung nicht bestanden"),
  "Tehniskā apskate (neizturēta)": t("Technical inspection (failed)", "Техосмотр (не пройден)", "Hauptuntersuchung (nicht bestanden)"),
  "Pirmā reģistrācija": t("First registration", "Первая регистрация", "Erstzulassung"),
  "Tehniskās apskates termiņš beidzies": t("Inspection overdue", "Срок техосмотра истёк", "Hauptuntersuchung überfällig"),
  "Apskatē konstatēti defekti": t("Defects found at inspection", "При осмотре выявлены дефекты", "Bei der Prüfung Mängel festgestellt"),
  "Nav lietots kā nomas auto": t("Not used as a rental car", "Не использовался как арендный", "Nicht als Mietwagen genutzt"),
  "Lietots kā nomas auto (norāde)": t("Used as a rental car", "Использовался как арендный", "Als Mietwagen genutzt"),
  "Nav lietots kā operatīvais transports": t("Not used as an emergency vehicle", "Не использовался как транспорт экстренных служб", "Nicht als Einsatzfahrzeug genutzt"),
  "Nav lietots komerciāli": t("Not used commercially", "Не использовался коммерчески", "Nicht gewerblich genutzt"),
  "Nav ziņots par eksportu": t("No export reported", "Об экспорте не сообщалось", "Kein Export gemeldet"),
  "Problēmas nav ziņotas": t("No issues reported", "О проблемах не сообщалось", "Keine Probleme gemeldet"),
};

const DEFECT_TR: Record<string, Tr> = {
  "tuvās gaismas nepareizi noregulētas": t("low beam incorrectly adjusted", "ближний свет неправильно отрегулирован", "Abblendlicht falsch eingestellt"),
  "tuvās gaismas nedarbojas": t("low beam not working", "ближний свет не работает", "Abblendlicht defekt"),
  "tālās gaismas nepareizi noregulētas": t("high beam incorrectly adjusted", "дальний свет неправильно отрегулирован", "Fernlicht falsch eingestellt"),
  "tālās gaismas nedarbojas": t("high beam not working", "дальний свет не работает", "Fernlicht defekt"),
  "priekšējie lukturi nepareizi noregulēti": t("headlights incorrectly adjusted", "фары неправильно отрегулированы", "Scheinwerfer falsch eingestellt"),
  "priekšējie lukturi nedarbojas vai bojāti": t("headlights not working or damaged", "фары не работают или повреждены", "Scheinwerfer defekt oder beschädigt"),
  "apgaismojuma ierīce nedarbojas vai bojāta": t("lighting device not working or damaged", "осветительный прибор не работает или повреждён", "Beleuchtung defekt oder beschädigt"),
  "riepu spiediens neatbilst normai": t("tyre pressure not at correct value", "давление в шинах не соответствует норме", "Reifendruck nicht im Sollbereich"),
  "riepu protektors nodilis": t("tyre tread worn", "протектор шин изношен", "Reifenprofil abgenutzt"),
  "riepas bojātas": t("tyres damaged", "шины повреждены", "Reifen beschädigt"),
  "bremžu sistēmas defekts": t("brake system defect", "дефект тормозной системы", "Defekt der Bremsanlage"),
  "bremžu diski vai kluči nodiluši": t("brake discs or pads worn", "тормозные диски или колодки изношены", "Bremsscheiben oder Beläge verschlissen"),
  "bremžu šķidruma vai cauruļu defekts": t("brake fluid or line defect", "дефект тормозной жидкости или трубок", "Defekt an Bremsflüssigkeit oder Leitungen"),
  "izplūdes sistēmas defekts": t("exhaust system defect", "дефект выхлопной системы", "Defekt der Abgasanlage"),
  "izplūdes gāzu rādītāji pārsniedz normu": t("emissions above limits", "выбросы превышают норму", "Abgaswerte über dem Grenzwert"),
  "izturēta izplūdes gāzu pārbaude": t("passed emissions inspection", "проверка выхлопных газов пройдена", "Abgasprüfung bestanden"),
  "neizturēta izplūdes gāzu pārbaude": t("failed emissions inspection", "проверка выхлопных газов не пройдена", "Abgasprüfung nicht bestanden"),
  "stūres mehānisma defekts": t("steering defect", "дефект рулевого управления", "Defekt der Lenkung"),
  "balstiekārtas vai amortizatoru defekts": t("suspension or shock absorber defect", "дефект подвески или амортизаторов", "Defekt an Fahrwerk oder Stoßdämpfern"),
  "vējstikls bojāts": t("windscreen damaged", "лобовое стекло повреждено", "Windschutzscheibe beschädigt"),
  "stikla tīrītāji nodiluši vai nedarbojas": t("wipers worn or not working", "дворники изношены или не работают", "Scheibenwischer verschlissen oder defekt"),
  "drošības jostas defekts": t("seat belt defect", "дефект ремня безопасности", "Defekt am Sicherheitsgurt"),
  "skaņas signāls nedarbojas": t("horn not working", "звуковой сигнал не работает", "Hupe defekt"),
  "spogulis bojāts vai trūkst": t("mirror damaged or missing", "зеркало повреждено или отсутствует", "Spiegel beschädigt oder fehlt"),
  "šķidruma noplūde": t("fluid leak", "утечка жидкости", "Flüssigkeitsaustritt"),
  "korozija": t("corrosion", "коррозия", "Korrosion"),
  "numurzīmes apgaismojums nedarbojas": t("number plate light not working", "подсветка номерного знака не работает", "Kennzeichenbeleuchtung defekt"),
  "riteņa vai gultņa defekts": t("wheel or bearing defect", "дефект колеса или подшипника", "Defekt an Rad oder Lager"),
  "brīdinājuma indikators ir ieslēgts": t("warning indicator is on", "горит предупреждающий индикатор", "Warnleuchte leuchtet"),
};
for (const [lv, tr] of Object.entries(DEFECT_TR)) CARFAX_CLIENT_TERMS[`Apskates piezīme: ${lv}`] = {
  en: `Inspection note: ${tr.en}`,
  ru: `Примечание осмотра: ${tr.ru}`,
  de: `Prüfhinweis: ${tr.de}`,
};

/** Valstu formu (ģenitīvs / akuzatīvs) -> ISO2, lai «Importēts no Zviedrijas uz Nīderlandi» varētu tulkot. */
let FORM_ISO: Map<string, string> | null = null;
export function carfaxCountryFormIso(word: string): string | null {
  if (!FORM_ISO) {
    FORM_ISO = new Map();
    for (const [iso, name] of Object.entries(ISO2_TO_LV_NAME)) {
      for (const f of [name, countryNameLvGenitive(name), countryNameLvAccusative(name)]) {
        if (f) FORM_ISO.set(f.toLocaleLowerCase("lv"), iso);
      }
    }
  }
  return FORM_ISO.get(word.trim().toLocaleLowerCase("lv")) ?? null;
}

function regionName(iso: string, lang: "en" | "ru" | "de"): string {
  return new Intl.DisplayNames([lang], { type: "region" }).of(iso) ?? iso;
}

type RuleOut = { re: RegExp; to: (m: RegExpMatchArray, lang: "en" | "ru" | "de") => string };

export const CARFAX_CLIENT_RULES: RuleOut[] = [
  {
    re: /^Importēts no (.+?) uz (.+)$/,
    to: (m, l) => {
      const a = carfaxCountryFormIso(m[1]!);
      const b = carfaxCountryFormIso(m[2]!);
      if (!a || !b) return m[0]!;
      const A = regionName(a, l);
      const B = regionName(b, l);
      return l === "en" ? `Imported from ${A} to ${B}` : l === "ru" ? `Импортирован из ${A} в ${B}` : `Importiert von ${A} nach ${B}`;
    },
  },
  {
    re: /^Importēts no (.+)$/,
    to: (m, l) => {
      const a = carfaxCountryFormIso(m[1]!);
      if (!a) return m[0]!;
      const A = regionName(a, l);
      return l === "en" ? `Imported from ${A}` : l === "ru" ? `Импортирован из ${A}` : `Importiert aus ${A}`;
    },
  },
  {
    re: /^Cits notikums \((.+)\)$/,
    to: (m, l) => (l === "en" ? `Other event (${m[1]})` : l === "ru" ? `Другое событие (${m[1]})` : `Weiteres Ereignis (${m[1]})`),
  },
  {
    re: /^Ziņojums \((.+)\)$/,
    to: (m, l) => (l === "en" ? `Notice (${m[1]})` : l === "ru" ? `Сообщение (${m[1]})` : `Hinweis (${m[1]})`),
  },
  {
    re: /^Lietošanas veids \((.+)\)$/,
    to: (m, l) => (l === "en" ? `Use type (${m[1]})` : l === "ru" ? `Вид использования (${m[1]})` : `Nutzungsart (${m[1]})`),
  },
  {
    re: /^(\d+) kW \/ (\d+) ZS$/,
    to: (m, l) => (l === "ru" ? `${m[1]} кВт / ${m[2]} л.с.` : l === "de" ? `${m[1]} kW / ${m[2]} PS` : `${m[1]} kW / ${m[2]} hp`),
  },
  {
    re: /^(\d+(?:,\d)?) ZS$/,
    to: (m, l) => (l === "en" ? `${m[1]} hp` : l === "ru" ? `${m[1]} л.с.` : `${m[1]} PS`),
  },
  {
    re: /^(\d+(?:,\d)?) l\/100 km$/,
    to: (m, l) => (l === "ru" ? `${m[1]} л/100 км` : `${m[1]} l/100 km`),
  },
];
