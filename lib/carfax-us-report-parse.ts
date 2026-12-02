/**
 * CARFAX ASV (carfax.com «Get American report», drukāts no was.carfax.eu saites) PDF teksta parsētājs.
 *
 * Formāts atšķiras no CARFAX Europe (`carfax-report-parse.ts`): kopsavilkuma pārbaudes (Total Loss,
 * Structural Damage, Airbag, Odometer, Accident, Recall), Title History zīmoli (Damage / Odometer brands),
 * īpašnieku bloki «Owner N» un «Detailed History» tabula Date | Mileage | Source | Comments.
 *
 * Teksta slānī datums, jūdzes un avots salīp vienā rindā: „10/10/20144,707Subaru of Pembroke Pines”
 * (datums MM/DD/YYYY ir fiksēta garuma, tāpēc jūdzes atdala droši). Starp ierakstiem ir dīlera
 * reitingi / tālruņi un lappušu pārrāvumā - īpašnieku kopsavilkuma tabula; tie tiek izlaisti.
 *
 * Rezultāts ir tas pats `CarfaxReport` modelis (market „us”), jūdzes pārrēķinātas km (oriģināls
 * `odometerMiles`), plus `records` - pilni ieraksti ar darbiem dīlera servisa vēsturei.
 */

import {
  autoRecordsServiceWorkRowHasData,
  mergeAutoRecordsServiceWorkRow,
  sortAutoRecordsServiceWorkRows,
  type AutoRecordsServiceWorkRow,
} from "@/lib/auto-records-service-works";
import {
  carfaxDigits,
  emptyCarfaxReport,
  type CarfaxCheckStatus,
  type CarfaxEventKind,
  type CarfaxHistoryEvent,
  type CarfaxOwner,
  type CarfaxReport,
} from "@/lib/carfax-report-parse";

export const CARFAX_US_COUNTRY_LV = "ASV";

const KM_PER_MILE = 1.609344;

/** „62,150” jūdzes → „100021” km (vesels skaitlis). Tukšs, ja nav cipara. */
export function milesToKmDigits(miles: string): string {
  const n = Number(carfaxDigits(miles));
  if (!Number.isFinite(n) || carfaxDigits(miles) === "") return "";
  return String(Math.round(n * KM_PER_MILE));
}

export type CarfaxUsRecord = {
  /** DD.MM.YYYY. */
  date: string;
  /** Jūdzes cipariem, ja ierakstā ir. */
  miles: string;
  /** km (pārrēķināts no jūdzēm). */
  km: string;
  /** Avots, piem. „Valvoline Instant Oil Change” vai „Oregon Motor Vehicle Dept.”. */
  source: string;
  /** Pilsēta, štats, piem. „Portland, OR”. */
  location: string;
  /** Štats (pilns nosaukums), ja zināms. */
  state: string;
  /** Oriģinālie komentāri (angliski). */
  comments: string[];
  /** Komentāri latviski. */
  commentsLv: string[];
  /** Īpašnieka nr. («Owner N»), 0 - nav zināms. */
  owner: number;
  /** Servisa / apkopes ieraksts (nonāk dīlera servisa vēsturē). */
  service: boolean;
  kind: CarfaxEventKind;
};

export type CarfaxUsParseResult = { report: CarfaxReport; records: CarfaxUsRecord[] };

/* ------------------------------------------------------------------ */
/* Atpazīšana                                                           */
/* ------------------------------------------------------------------ */

export function looksLikeCarfaxUsReport(text: string): boolean {
  return (
    /CARFAX/i.test(text) &&
    /Vehicle History Report/i.test(text) &&
    /Detailed History/i.test(text) &&
    /DateMileageSourceComments|Date\s*Mileage\s*Source\s*Comments|Title History|Ownership History/i.test(text)
  );
}

/* ------------------------------------------------------------------ */
/* Palīgfunkcijas                                                       */
/* ------------------------------------------------------------------ */

const US_STATES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado",
  CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky",
  LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire",
  NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota",
  OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
  SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
  WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", PR: "Puerto Rico",
};
const STATE_NAMES = new Set(Object.values(US_STATES).map((s) => s.toLowerCase()));
/** Garākie vispirms - „West Virginia” pirms „Virginia”. */
const STATE_SPLIT_RE = new RegExp(
  `(${Object.values(US_STATES)
    .sort((a, b) => b.length - a.length)
    .map((s) => s.replace(/ /g, "\\s"))
    .join("|")})`,
  "g",
);

function isStateName(raw: string): boolean {
  return STATE_NAMES.has(raw.trim().toLowerCase());
}

const CITY_RE = /^[A-Z][A-Za-z .'-]*, ([A-Z]{2})$/;
const PHONE_RE = /^\(?\d{3}\)?[-. ]\d{3}-\d{4}$/;
const NOISE_RE =
  /^(-|DateMileageSourceComments|Date|Mileage|Source|Comments|\d\.\d \/ 5\.0.*|.*Verified Reviews|.*Customer Favorites|Low mileage!.*|than the industry average.*|miles per year\.?|Personal Vehicle|Commercial Vehicle|Lease Vehicle|Rental Vehicle|Fleet Vehicle|Government Vehicle|[\d,]+\s*mi\/yr)$/i;
const RECORD_RE = /^(\d{2})\/(\d{2})\/(\d{4})(.*)$/;
const END_RE = /^(Hmm, we haven't|Have Questions\?|Glossary$|Follow Us:)/i;
/** Lappušu pārrāvumā starp ierakstiem iespiežas īpašnieku kopsavilkuma tabula. */
const SUMMARY_START_RE = /^Year purchased$/i;
const SUMMARY_LAST_LABEL_RE = /^Last reported odometer reading$/i;

/** Komentāri latviski (pēc jēgas). Nezināmie paliek oriģinālā. */
const COMMENT_LV: Array<[RegExp, string | ((m: RegExpMatchArray) => string)]> = [
  [/^Vehicle serviced$/i, "Apkope"],
  [/^Pre-delivery inspection completed$/i, "pirmspārdošanas pārbaude"],
  [/^Recommended maintenance performed$/i, "veikta ieteiktā apkope"],
  [/^Maintenance inspection completed$/i, "apkopes pārbaude"],
  [/^Multi-point inspection completed$/i, "vispārējā tehniskā pārbaude"],
  [/^Oil and filter changed$/i, "eļļas un filtra maiņa"],
  [/^Oil changed$/i, "eļļas maiņa"],
  [/^Fluids? checked$/i, "šķidrumu pārbaude"],
  [/^Fluids? (?:changed|flushed|replaced)$/i, "šķidrumu maiņa"],
  [/^Trim checked$/i, "apdares pārbaude"],
  [/^Exhaust system checked$/i, "izplūdes sistēmas pārbaude"],
  [/^Fuel system checked$/i, "degvielas sistēmas pārbaude"],
  [/^Tires? rotated$/i, "riepu rotācija"],
  [/^Tires? (?:replaced|installed)$/i, "riepu maiņa"],
  [/^Tires? checked$/i, "riepu pārbaude"],
  [/^Tires? balanced$|^Wheels? balanced$/i, "riteņu balansēšana"],
  [/^(?:Wheel )?alignment (?:performed|checked)$|^Four wheel alignment performed$/i, "riteņu ģeometrijas regulēšana"],
  [/^Brakes? checked$/i, "bremžu pārbaude"],
  [/^Brake pads? replaced$/i, "bremžu kluču maiņa"],
  [/^Brakes? (?:serviced|replaced)$/i, "bremžu remonts"],
  [/^Battery replaced$/i, "akumulatora maiņa"],
  [/^Battery checked$|^Battery\/charging system checked$/i, "akumulatora pārbaude"],
  [/^Air filter replaced$|^Engine air filter replaced$/i, "gaisa filtra maiņa"],
  [/^Cabin air filter replaced(?:\/cleaned)?$/i, "salona filtra maiņa"],
  [/^Spark plugs? replaced$/i, "aizdedzes sveču maiņa"],
  [/^Wiper(?:s| blades?)? replaced$/i, "tīrītāju slotiņu maiņa"],
  [/^Coolant (?:changed|flushed|replaced)$/i, "dzesēšanas šķidruma maiņa"],
  [/^Transmission (?:fluid )?(?:serviced|changed|flushed)$/i, "transmisijas eļļas maiņa"],
  [/^Belts? (?:checked|replaced)$/i, "siksnu pārbaude / maiņa"],
  [/^Lights? checked$/i, "apgaismojuma pārbaude"],
  [/^Steering\/suspension checked$|^Suspension checked$/i, "stūres / balstiekārtas pārbaude"],
  [/^Engine checked$/i, "dzinēja pārbaude"],
  [/^Car washed\/cleaned$|^Vehicle washed\/detailed$|^Vehicle washed$/i, "mazgāšana"],
  [/^(?:Manufacturer )?recall (?:performed|completed)$|^Recall performed$/i, "ražotāja atsaukuma darbi"],
  [/^Vehicle sold$/i, "Pārdots"],
  [/^Vehicle purchase reported$/i, "Ziņots par pirkumu"],
  [/^Registration issued or renewed$/i, "Reģistrācija izsniegta / atjaunota"],
  [/^Registration updated when owner moved the vehicle to a new location$/i, "Reģistrācija atjaunota (īpašnieks pārcēlās)"],
  [/^Titled or registered as personal vehicle$/i, "Reģistrēts kā personīgais auto"],
  [/^Titled or registered as (?:a )?(.+)$/i, (m) => `Reģistrēts kā: ${m[1]}`],
  [/^Title issued or updated$/i, "Īpašuma apliecība (title) izsniegta / atjaunota"],
  [/^First owner reported$/i, "Ziņots pirmais īpašnieks"],
  [/^New owner reported$/i, "Ziņots jauns īpašnieks"],
  [/^Vehicle color noted as (.+)$/i, (m) => `Krāsa: ${colorLv(m[1]!)}`],
  [/^Odometer reading reported$/i, "Ziņots odometra rādījums"],
  [/^Passed (?:emissions|safety|emissions or safety) inspection$/i, "Izmešu / drošības pārbaude izturēta"],
  [/^Failed (?:emissions|safety|emissions or safety) inspection$/i, "Izmešu / drošības pārbaude NEIZTURĒTA"],
  [/^Emissions (?:or safety )?inspection performed$/i, "Izmešu pārbaude veikta"],
  [/^Vehicle offered for sale$/i, "Piedāvāts pārdošanā"],
  [/^Listed as a dealer vehicle$/i, "Dīlera piedāvājumā"],
  [/^Vehicle exported(?: to (.+))?$/i, (m) => (m[1] ? `Eksportēts uz: ${m[1]}` : "Eksportēts")],
  [/^Accident reported(.*)$/i, (m) => `Ziņots par negadījumu${m[1] ? ` ${m[1].trim()}` : ""}`],
  [/^Damage reported(.*)$/i, (m) => `Ziņots par bojājumu${m[1] ? ` ${m[1].trim()}` : ""}`],
  [/^Total loss (?:vehicle|reported).*$/i, "Ziņots par pilnīgu bojāeju (total loss)"],
  [/^Airbags? deployed.*$/i, "Nostrādājuši drošības spilveni"],
];

const COLOR_LV: Record<string, string> = {
  silver: "sudraba",
  black: "melna",
  white: "balta",
  gray: "pelēka",
  grey: "pelēka",
  blue: "zila",
  red: "sarkana",
  green: "zaļa",
  brown: "brūna",
  beige: "bēša",
  gold: "zelta",
  yellow: "dzeltena",
  orange: "oranža",
};

function colorLv(raw: string): string {
  return COLOR_LV[raw.trim().toLowerCase()] ?? raw.trim();
}

export function carfaxUsCommentLv(raw: string): string {
  const t = raw.trim();
  for (const [re, lv] of COMMENT_LV) {
    const m = t.match(re);
    if (m) return typeof lv === "string" ? lv : lv(m);
  }
  return t;
}

const SERVICE_COMMENT_RE =
  /^(Vehicle serviced|Pre-delivery inspection|Recommended maintenance|Maintenance inspection|Multi-point inspection|Oil (?:and filter )?changed|Tires?|Brakes?|Battery|Air filter|Cabin air filter|Spark plug|Coolant|Transmission|(?:Manufacturer )?recall (?:performed|completed))/i;

function recordKind(comments: string[]): CarfaxEventKind {
  const j = comments.join(" | ");
  if (/total loss/i.test(j)) return "total_loss";
  if (/salvage|junk|rebuilt/i.test(j)) return "salvage";
  if (/airbag/i.test(j)) return "airbag";
  if (/accident|damage reported/i.test(j)) return "damage";
  if (/(?:first|new) owner reported/i.test(j)) return "owner";
  if (/exported/i.test(j)) return "import";
  if (/offered for sale|dealer vehicle/i.test(j)) return "listing";
  if (/vehicle serviced|maintenance|oil (?:and filter )?changed/i.test(j)) return "service";
  if (/inspection/i.test(j)) return "inspection";
  if (/title issued|registration issued|titled or registered|purchase reported/i.test(j)) return "registered";
  if (/odometer reading/i.test(j)) return "odometer";
  return "other";
}

function usDateToLv(mm: string, dd: string, yyyy: string): string {
  return `${dd}.${mm}.${yyyy}`;
}

/* ------------------------------------------------------------------ */
/* Sadaļas                                                              */
/* ------------------------------------------------------------------ */

function parseHeader(lines: string[], report: CarfaxReport): void {
  const basedIdx = lines.findIndex((l) => /CARFAX Vehicle History Report is based/i.test(l));
  const titleLine = lines.slice(0, basedIdx > 0 ? basedIdx : 6).find((l) => /^(19|20)\d{2}\s+[A-Z]/.test(l));
  if (titleLine) {
    report.vehicleTitle = titleLine;
    report.modelYear = titleLine.slice(0, 4);
  }
  const joined = lines.join("\n");
  const vin = joined.match(/VIN:\s*([A-HJ-NPR-Z0-9]{17})/i);
  if (vin) report.vin = vin[1]!.toUpperCase();
  const asOf = joined.match(/available as of (\d{1,2})\/(\d{1,2})\/(\d{2,4}) at (\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
  if (asOf) {
    const year = asOf[3]!.length === 2 ? `20${asOf[3]}` : asOf[3]!;
    let h = Number(asOf[4]);
    if (asOf[6]?.toUpperCase() === "PM" && h < 12) h += 12;
    if (asOf[6]?.toUpperCase() === "AM" && h === 12) h = 0;
    report.reportCreatedAt = `${asOf[2]!.padStart(2, "0")}.${asOf[1]!.padStart(2, "0")}.${year} ${String(h).padStart(2, "0")}:${asOf[5]}`;
  }
  report.vehicle.push({ label: "Tirgus", value: "ASV (CARFAX USA)" });
  const odo = lines.find((l) => /^[\d,]+\s*mi\s*\|\s*VIN:/i.test(l));
  if (odo) {
    const mi = carfaxDigits(odo.split("|")[0]!);
    if (mi) {
      report.vehicle.push({ label: "Pēdējais odometrs", value: `${Number(mi).toLocaleString("lv-LV").replace(/\s/g, " ")} mi (${Number(milesToKmDigits(mi)).toLocaleString("lv-LV").replace(/\s/g, " ")} km)` });
      report.mileageCheck.lastReadingKm = milesToKmDigits(mi);
    }
  }
  const spec = lines.find((l) => /\|/.test(l) && /(Door|Wagon|Sedan|Utility|Coupe|Pickup|Van|Convertible|Hatchback)/i.test(l) && !/VIN:/i.test(l));
  if (spec) {
    const parts = spec.split("|").map((x) => x.trim()).filter(Boolean);
    const labels = ["Virsbūve", "Dzinējs", "Degviela", "Piedziņa"];
    parts.slice(0, 4).forEach((p, i) => {
      const lv = i === 2 && /gasoline/i.test(p) ? "benzīns" : i === 2 && /diesel/i.test(p) ? "dīzelis" : i === 3 && /all wheel|awd|4wd|four wheel/i.test(p) ? "pilnpiedziņa" : p;
      report.vehicle.push({ label: labels[i]!, value: lv });
    });
  }
  const svc = joined.match(/^(\d+) Service History Records?$/im);
  if (svc) report.vehicle.push({ label: "Servisa ieraksti", value: svc[1]! });
  const own = joined.match(/^(\d+) Previous Owners?$/im);
  if (own) report.vehicle.push({ label: "Iepriekšējie īpašnieki", value: own[1]! });
  const last = joined.match(/^Last Owned in (.+)$/im);
  if (last) report.vehicle.push({ label: "Pēdējais štats", value: last[1]!.trim() });
  const det = joined.match(/^(\d+) Detailed Records? Available$/im);
  if (det) report.vehicle.push({ label: "Detalizēti ieraksti", value: det[1]! });
}

/** Kopsavilkuma pārbaudes un Title History zīmoli. */
const US_CHECKS: Array<{ title: string; titleLv: string; okRe: RegExp }> = [
  { title: "Total Loss", titleLv: "Pilnīga bojāeja (total loss)", okRe: /No Issues Reported/i },
  { title: "Structural Damage", titleLv: "Konstrukcijas bojājumi", okRe: /No Issues Reported/i },
  { title: "Airbag Deployment", titleLv: "Drošības spilveni", okRe: /No Issues Reported/i },
  { title: "Odometer Check", titleLv: "Odometra pārbaude", okRe: /No Issues Indicated/i },
  { title: "Accident / Damage", titleLv: "Negadījumi / bojājumi", okRe: /No Issues Reported/i },
  { title: "Manufacturer Recall", titleLv: "Ražotāja atsaukumi", okRe: /No Recalls Reported/i },
  { title: "Damage Brands", titleLv: "Title zīmoli: bojājumi (Salvage, Junk, Rebuilt, Fire, Flood, Hail, Lemon)", okRe: /No Problem/i },
  { title: "Odometer Brands", titleLv: "Title zīmoli: odometrs (Not Actual Mileage, Exceeds Mechanical Limits)", okRe: /No Problem/i },
];

const OK_TEXT_LV: Record<string, string> = {
  "Total Loss": "Nav ziņots par pilnīgu bojāeju",
  "Structural Damage": "Nav ziņots par konstrukcijas bojājumiem",
  "Airbag Deployment": "Nav ziņots par drošības spilvenu nostrādi",
  "Odometer Check": "Nav odometra attīšanas pazīmju",
  "Accident / Damage": "Nav ziņots par negadījumiem vai bojājumiem",
  "Manufacturer Recall": "Nav ziņots par atvērtiem atsaukumiem",
  "Damage Brands": "Nav bojājumu zīmolu",
  "Odometer Brands": "Nav odometra zīmolu",
};

function parseChecks(lines: string[], report: CarfaxReport): void {
  const stop = lines.findIndex((l) => /^Detailed History$/i.test(l));
  const head = stop > 0 ? lines.slice(0, stop) : lines;
  for (const c of US_CHECKS) {
    const i = head.findIndex((l) => l.toLowerCase() === c.title.toLowerCase());
    if (i < 0) continue;
    // Virsraksts → (skaidrojums / zīmolu saraksts) → statuss (katram īpašniekam kolonnā, salipis).
    const window = head.slice(i + 1, i + 4);
    const statusLine = window.find((l) => /(No Issues|No Recalls|No Problem|Reported|Problem|Brand|Indicated|Recall)/i.test(l) && !/to CARFAX\.?$/i.test(l)) ?? "";
    const explain = window.find((l) => /CARFAX\.?$/i.test(l)) ?? "";
    // Labs tikai, ja visa rinda sastāv no „labā” statusa atkārtojumiem (viena kolonna katram īpašniekam).
    const okOnly = statusLine && statusLine.replace(new RegExp(c.okRe.source, "gi"), "").trim() === "";
    const status: CarfaxCheckStatus = !statusLine ? "unavailable" : okOnly ? "ok" : "attention";
    report.quickChecks.push({
      title: c.title,
      titleLv: c.titleLv,
      status,
      text: [explain, statusLine].filter(Boolean).join(" · "),
      textLv: status === "ok" ? OK_TEXT_LV[c.title] ?? "Kārtībā" : status === "unavailable" ? "Nav datu" : `Jāpārbauda: ${statusLine}`,
    });
  }
}

type OwnerHead = { index: number; purchaseYear: string; type: string; milesPerYear: string };

function ownerTypeLv(raw: string): string {
  const t = raw.toLowerCase();
  if (t.startsWith("personal")) return "privātpersona";
  if (t.startsWith("commercial")) return "uzņēmums";
  if (t.startsWith("lease")) return "līzinga kompānija";
  if (t.startsWith("rental")) return "nomas kompānija";
  if (t.startsWith("fleet")) return "autoparks (fleet)";
  if (t.startsWith("government")) return "valsts iestāde";
  return raw.trim();
}

function lengthOfOwnershipLv(raw: string): string {
  return raw
    .replace(/(\d+)\s*yrs?\.?/i, (_, n) => `${n} g.`)
    .replace(/(\d+)\s*mo\.?/i, (_, n) => `${n} mēn.`)
    .trim();
}

/** Kopsavilkuma tabula (kolonnas salipušas): gadi, ilgums, štati. */
function parseOwnershipSummary(lines: string[]): { years: string[]; lengths: string[]; states: string[] } {
  const out = { years: [] as string[], lengths: [] as string[], states: [] as string[] };
  const at = (re: RegExp) => {
    const i = lines.findIndex((l) => re.test(l));
    return i >= 0 ? lines[i + 1] ?? "" : "";
  };
  out.years = at(/^Year purchased$/i).match(/(?:19|20)\d{2}/g) ?? [];
  out.lengths = at(/^Estimated length of ownership$/i).match(/\d+\s*yrs?\.(?:\s*\d+\s*mo\.)?|\d+\s*mo\./gi) ?? [];
  out.states = at(/^Owned in the following states\/provinces$/i).match(STATE_SPLIT_RE) ?? [];
  return out;
}

function parseDetailedHistory(lines: string[]): { records: CarfaxUsRecord[]; owners: OwnerHead[] } {
  const start = lines.findIndex((l) => /^Detailed History$/i.test(l));
  if (start < 0) return { records: [], owners: [] };
  const records: CarfaxUsRecord[] = [];
  const owners: OwnerHead[] = [];
  let owner = 0;
  let cur: (CarfaxUsRecord & { _expectAgency: boolean }) | null = null;
  let skipSummary = false;
  let skipNextValue = false;
  const flush = () => {
    if (cur) {
      const { _expectAgency, ...r } = cur;
      void _expectAgency;
      r.commentsLv = r.comments.map(carfaxUsCommentLv);
      r.kind = recordKind(r.comments);
      r.service = r.comments.some((c) => SERVICE_COMMENT_RE.test(c));
      records.push(r);
    }
    cur = null;
  };
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]!;
    if (END_RE.test(line)) break;
    if (skipSummary) {
      if (skipNextValue) {
        skipNextValue = false;
        skipSummary = false;
        continue;
      }
      if (SUMMARY_LAST_LABEL_RE.test(line)) skipNextValue = true;
      continue;
    }
    if (SUMMARY_START_RE.test(line)) {
      skipSummary = true;
      continue;
    }
    const oh = line.match(/^Owner (\d+)$/i);
    if (oh) {
      flush();
      owner = Number(oh[1]);
      owners.push({ index: owner, purchaseYear: "", type: "", milesPerYear: "" });
      continue;
    }
    const head = owners[owners.length - 1];
    if (!cur && head) {
      const py = line.match(/^Purchased:\s*((?:19|20)\d{2})/i);
      if (py) {
        head.purchaseYear = py[1]!;
        continue;
      }
      const ty = line.match(/^(Personal|Commercial|Lease|Rental|Fleet|Government) Vehicle$/i);
      if (ty) {
        head.type = ty[1]!;
        continue;
      }
      const mpy = line.match(/^([\d,]+)\s*mi\/yr$/i);
      if (mpy) {
        head.milesPerYear = carfaxDigits(mpy[1]!);
        continue;
      }
    }
    const rec = line.match(RECORD_RE);
    if (rec) {
      flush();
      const rest = rec[4]!.trim();
      const mm = rest.match(/^([\d,]+)(?![\d,])\s*(.*)$/);
      const miles = mm ? carfaxDigits(mm[1]!) : "";
      const source = (mm ? mm[2]! : rest).trim();
      cur = {
        date: usDateToLv(rec[1]!, rec[2]!, rec[3]!),
        miles,
        km: miles ? milesToKmDigits(miles) : "",
        source,
        location: "",
        state: isStateName(source) ? source : "",
        comments: [],
        commentsLv: [],
        owner,
        service: false,
        kind: "other",
        _expectAgency: isStateName(source),
      };
      continue;
    }
    if (!cur) continue;
    if (PHONE_RE.test(line) || NOISE_RE.test(line)) continue;
    const city = line.match(CITY_RE);
    if (city && !cur.location && cur.comments.length === 0) {
      cur.location = line;
      if (!cur.state) cur.state = US_STATES[city[1]!] ?? "";
      cur._expectAgency = false;
      continue;
    }
    if (cur._expectAgency && cur.comments.length === 0) {
      cur.source = `${cur.source} ${line}`.trim();
      cur._expectAgency = false;
      continue;
    }
    cur.comments.push(line);
  }
  flush();
  return { records, owners };
}

function recordToEvent(r: CarfaxUsRecord): CarfaxHistoryEvent {
  const [first, ...rest] = r.commentsLv;
  let eventLv = first ?? "Ieraksts";
  if (r.service) {
    const works = r.commentsLv.filter((c) => c !== "Apkope");
    eventLv = works.length > 0 ? `Apkope: ${works.join(", ")}` : "Apkope";
  } else if (rest.length > 0) {
    eventLv = [first, ...rest].join("; ");
  }
  const where = [r.source, r.location].filter(Boolean).join(", ");
  return {
    date: r.date,
    odometerKm: r.km,
    ...(r.miles ? { odometerMiles: r.miles } : {}),
    event: [r.source, ...r.comments].filter(Boolean).join(" | "),
    eventLv,
    country: CARFAX_US_COUNTRY_LV,
    details: [where, r.miles ? `${Number(r.miles).toLocaleString("lv-LV").replace(/\s/g, " ")} mi` : ""].filter(Boolean),
    kind: r.kind,
  };
}

/* ------------------------------------------------------------------ */
/* Publiskais API                                                       */
/* ------------------------------------------------------------------ */

function usLines(text: string): string[] {
  return text
    .replace(/\r/g, "")
    .replace(/ /g, " ")
    .replace(/[’‘]/g, "'")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

export function parseCarfaxUsReportText(text: string, opts?: { now?: Date }): CarfaxUsParseResult | null {
  if (!looksLikeCarfaxUsReport(text)) return null;
  const lines = usLines(text);
  const report = emptyCarfaxReport();
  report.market = "us";
  report.parsedAt = (opts?.now ?? new Date()).toISOString();
  parseHeader(lines, report);
  parseChecks(lines, report);
  const { records, owners } = parseDetailedHistory(lines);
  const summary = parseOwnershipSummary(lines);
  report.owners = owners.map((o, i): CarfaxOwner => {
    const own = records.filter((r) => r.owner === o.index);
    const state = summary.states[i] || own.find((r) => r.state)?.state || "";
    return {
      index: o.index,
      country: state ? `${CARFAX_US_COUNTRY_LV} (${state})` : CARFAX_US_COUNTRY_LV,
      purchaseYear: o.purchaseYear || summary.years[i] || "",
      lengthOfUse: summary.lengths[i] ? lengthOfOwnershipLv(summary.lengths[i]!) : "",
      ownerType: o.type ? ownerTypeLv(o.type) : "",
    };
  });
  report.history = records.map(recordToEvent);
  const damageEvents = report.history.filter((e) => e.kind === "damage" || e.kind === "total_loss");
  report.noDamageReported =
    damageEvents.length === 0 && report.quickChecks.some((c) => c.title === "Accident / Damage" && c.status === "ok");
  const lastWithKm = [...records].reverse().find((r) => r.km);
  if (lastWithKm) {
    report.mileageCheck.lastReadingDate = lastWithKm.date;
    if (!report.mileageCheck.lastReadingKm) report.mileageCheck.lastReadingKm = lastWithKm.km;
  }
  const odo = report.quickChecks.find((c) => c.title === "Odometer Check");
  if (odo) {
    report.mileageCheck.status = odo.status;
    report.mileageCheck.statusLv = odo.textLv;
  }
  return { report, records };
}

/**
 * Servisa ieraksti → dīlera servisa vēstures rindas (kā citām ASV apkopēm): km odometrs, vieta ar «ASV»,
 * darbi latviski, oriģinālās jūdzes iekavās.
 */
export function carfaxUsServiceWorks(records: readonly CarfaxUsRecord[]): AutoRecordsServiceWorkRow[] {
  return records
    .filter((r) => r.service)
    .map((r) => {
      const works = r.commentsLv.filter((c) => c !== "Apkope");
      const text = works.length > 0 ? `Apkope: ${works.join(", ")}` : "Apkope";
      const miles = r.miles ? ` (${Number(r.miles).toLocaleString("lv-LV").replace(/\s/g, " ")} mi)` : "";
      return {
        date: r.date,
        odometer: r.km,
        location: [r.source, r.location, CARFAX_US_COUNTRY_LV].filter(Boolean).join(", "),
        works: `${text}${miles}`,
      };
    });
}

/**
 * CARFAX ASV apkopes → dīlera bloka `serviceWorks`: tā pati vizīte (datums + km) netiek dublēta,
 * operatora rindas paliek. `added` - cik jaunu rindu.
 */
export function mergeCarfaxUsServiceWorks(
  existing: readonly AutoRecordsServiceWorkRow[],
  records: readonly CarfaxUsRecord[],
): { rows: AutoRecordsServiceWorkRow[]; added: number } {
  let rows = existing.filter(autoRecordsServiceWorkRowHasData);
  const before = rows.length;
  for (const row of carfaxUsServiceWorks(records)) rows = mergeAutoRecordsServiceWorkRow(rows, row);
  rows = sortAutoRecordsServiceWorkRows(rows);
  return { rows, added: Math.max(0, rows.length - before) };
}
