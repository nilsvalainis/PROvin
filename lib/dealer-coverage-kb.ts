/**
 * Dīlera datu zināšanu bāze (Nila uzdevums 02.12.2026): pēc VIN (WMI -> marka, 10. zīme -> gads drošām
 * markām, vai CSDD gads) pasaka, no kura gada ražotājam ir labākais dīlera ierakstu pārklājums, kādi
 * ieraksti parasti ir (apkopes, remonti, garantija, atsaukumi, nobraukums) un īsu tekstu klientam.
 *
 * Avoti: reālā pieredze (pasūtījumi, OneAuto, auto-records, CheckThisReg, vecie auditi Dropbox) - anonīmi
 * novērojumi `data/dealer-coverage-kb-baseline.json` (VIN jaucējvērtība, marka, gads, iznākums, ierakstu
 * skaits, vecākā ieraksta gads, tipi) + piegādātāju deklarācijas (DEALER_KB_SUPPLIER zemāk).
 * Ģenerētā bāze: `data/dealer-coverage-kb.json` (buildDealerCoverageKb). Ikmēneša pārrēķins:
 * /api/cron/dealer-coverage-refresh (Blob) + scripts/dealer-coverage-refresh.ts (repo fails, PR).
 *
 * Klienta teksti bez procentiem un bez avotu nosaukumiem; ja paraugs mazs (<3 VIN) - mazāk konkrēti.
 * Tīrs modulis (bez server-only): lieto mājas lapa, admin un serveris.
 */
import kbJson from "@/data/dealer-coverage-kb.json";
import {
  DEALER_FORECAST_MAKE_GROUP,
  dealerForecastMakeFromText,
  dealerForecastMakeFromVin,
  dealerForecastYearFrom,
  dealerForecastYearFromVin,
} from "@/lib/dealer-coverage-forecast";
import { dealerDataUnavailableForMake } from "@/lib/dealer-data-availability";

/* ---------------- Tipi ---------------- */

/** Iznākums vienam VIN: full - ir apkopes; partial - vizītes/nobraukums bez darbu saraksta vai tips nezināms;
 * workshop - tikai garantijas/kampaņu/remonta piezīmes bez apkopēm; none - datu nav. */
export type DealerKbResult = "full" | "partial" | "workshop" | "none";
export const DEALER_KB_RESULTS: readonly DealerKbResult[] = ["full", "partial", "workshop", "none"];

export type DealerKbType =
  | "maintenance"
  | "repair"
  | "warranty"
  | "recall"
  | "mileage"
  | "delivery"
  | "inspection"
  | "damage"
  | "software"
  | "other";
export const DEALER_KB_TYPES: readonly DealerKbType[] = [
  "maintenance", "repair", "warranty", "recall", "mileage", "delivery", "inspection", "damage", "software", "other",
];

export const DEALER_KB_TYPE_LABEL_LV: Record<DealerKbType, string> = {
  maintenance: "apkopes/eļļa",
  repair: "remonti",
  warranty: "garantija",
  recall: "atsaukumi/kampaņas",
  mileage: "vizītes/nobraukums",
  delivery: "piegāde (PDI)",
  inspection: "tehniskā apskate",
  damage: "bojājumi/virsbūve",
  software: "programmatūra",
  other: "citi",
};

/** Anonīms novērojums (viens VIN). k - sha256(VIN) pirmās 12 hex. d - novērojuma mēnesis YYYY-MM. */
export type DealerKbObservation = {
  k: string;
  make: string;
  year: number | null;
  res: DealerKbResult;
  n: number;
  first: number | null;
  types: DealerKbType[];
  d: string;
  /** true - bija TIEŠI apkopes ieraksts (ne PDI/informatīvs/tikai nobraukums). Vecajos novērojumos nav - tad types ∋ maintenance. */
  svc?: boolean;
};

/** Vai novērojumā ir tiešs apkopes ieraksts. */
export const dealerKbHasService = (o: DealerKbObservation): boolean => o.svc ?? (o.res !== "none" && o.types.includes("maintenance"));

/** Kopas statistika (marka vai marka × gadi). */
export type DealerKbCell = {
  /** VIN skaits */
  n: number;
  /** ar datiem (full + partial) */
  data: number;
  /** tikai garantija/kampaņas */
  workshop: number;
  /** ar TIEŠIEM apkopju ierakstiem (ne PDI, ne tikai nobraukums) - Nila 03.12 */
  svc: number;
  /** ierakstu skaita mediāna VIN ar datiem */
  medRecords: number | null;
  /** tipu daļa (0..1) starp VIN ar jebkādiem ierakstiem (data + workshop) */
  types: Partial<Record<DealerKbType, number>>;
};

export type DealerKbLevel = "high" | "medium" | "low" | "workshop" | "unknown";

export type DealerKbMake = DealerKbCell & {
  level: DealerKbLevel;
  /** Modeļa gads, no kura pārklājums augsts (≥75%, ≥3 VIN; pirmie 3 gadi arī ≥75%). null - tāda gada nav. */
  bestFromYear: number | null;
  /** true - pārklājums augsts arī vecākiem auto: no bestFromYear (≤ pirms 10 gadiem) un ≥3 tādiem 10+ g. veciem auto ≥75%. */
  allYears: boolean;
  /** VIN no bestFromYear un jaunāki / vecāki par to. */
  fromSet: DealerKbCell | null;
  olderSet: DealerKbCell | null;
  /** Vecākā ieraksta kalendārais gads (otrais mazākais, lai viens izņēmums neizkropļo; ≥2 VIN ar datumiem). */
  oldestRecordYear: number | null;
  /** Vecākais modeļa gads, kuram bija dati (otrais vecākais, ≥2 VIN). */
  oldestModelYearWithData: number | null;
  /**
   * Vecākais modeļa gads, no kura APKOPJU ieraksti ir parasti (Nila 03.12): VIN ar gadu ≥ Y apkopes ≥ 60% (≥3 VIN)
   * UN pirmie 3 gadi [Y, Y+2] ≥ 50% (≥3 VIN). null - tāda gada nav. undefined - vecā bāze bez apkopju datiem.
   */
  svcFromYear?: number | null;
  /** true - Y ir vismaz 12 gadus vecs un 10+ g. veciem auto (no Y) apkopes arī ≥ 60% (≥3 VIN). */
  svcAllYears?: boolean;
  /** VIN ar modeļa gadu < svcFromYear (vecākie auto: cik ar apkopēm / tikai nobraukums / nekā). */
  svcOlderSet?: DealerKbCell | null;
  /** [ieraksti sākas jauna auto vecumā (≤1 g.), VIN ar zināmu vecumu] */
  fromNew: [number, number];
  /** Pēdējo 90 dienu novērojumi: [ar datiem, kopā] - avota krituma pazīme (Volvo 10.2026). */
  recent: [number, number];
  years: Partial<Record<DealerKbYearGroup, DealerKbCell>>;
};

export const DEALER_KB_YEAR_GROUPS = ["le2008", "2009-2012", "2013-2016", "2017-2019", "2020+"] as const;
export type DealerKbYearGroup = (typeof DEALER_KB_YEAR_GROUPS)[number];
export const DEALER_KB_YEAR_GROUP_LABEL: Record<DealerKbYearGroup, string> = {
  le2008: "≤2008",
  "2009-2012": "2009-2012",
  "2013-2016": "2013-2016",
  "2017-2019": "2017-2019",
  "2020+": "2020+",
};

export type DealerCoverageKb = {
  v: 1;
  generatedAt: string;
  /** Īss apraksts, no kā ģenerēts. */
  basis: string;
  total: DealerKbCell;
  makes: Record<string, DealerKbMake>;
};

/* ---------------- Piegādātāju deklarācijas (publiskās lapas, izpēte 02.12.2026) ---------------- */

export type DealerKbSupplierClaim = "full" | "workshop" | "none";

/**
 * full - kāds piegādātājs publiski sola pilnu servisa vēsturi (OneAuto: Audi, BMW, Mercedes, JLR, Toyota, VW
 * «no 2012 MY»; CheckThisReg 14 zīmoli; auto-records saraksts); workshop - tikai darbnīcas piezīmes
 * (garantija/atsaukumi: OneAuto Citroen, Peugeot, Renault, Volvo); none - neviens nav nosaucis.
 */
export const DEALER_KB_SUPPLIER: Readonly<Record<string, { claim: DealerKbSupplierClaim; note: string }>> = {
  BMW: { claim: "full", note: "OneAuto pilna (EU no 2012 MY), CheckThisReg, auto-records" },
  "Mercedes-Benz": { claim: "full", note: "OneAuto pilna, CheckThisReg, auto-records" },
  Audi: { claim: "full", note: "OneAuto pilna (no 2012 MY), CheckThisReg, auto-records" },
  Volkswagen: { claim: "full", note: "OneAuto pilna (no 2012 MY), CheckThisReg, auto-records" },
  Skoda: { claim: "full", note: "CheckThisReg; VW koncerna sistēma" },
  SEAT: { claim: "full", note: "CheckThisReg; VW koncerna sistēma" },
  "Land Rover": { claim: "full", note: "OneAuto, CheckThisReg; auto-records tikai 2010+" },
  Jaguar: { claim: "full", note: "OneAuto, CheckThisReg, auto-records" },
  Toyota: { claim: "full", note: "OneAuto pilna" },
  Smart: { claim: "full", note: "CheckThisReg" },
  Honda: { claim: "full", note: "CheckThisReg" },
  Opel: { claim: "full", note: "auto-records" },
  Renault: { claim: "workshop", note: "OneAuto tikai darbnīcas piezīmes; CheckThisReg pilna (UK)" },
  Dacia: { claim: "workshop", note: "OneAuto tikai darbnīcas piezīmes; CheckThisReg (UK)" },
  Volvo: { claim: "workshop", note: "OneAuto tikai darbnīcas piezīmes; auto-records (kopš 10.2026 nedod)" },
  Peugeot: { claim: "workshop", note: "OneAuto tikai darbnīcas piezīmes" },
  Citroen: { claim: "workshop", note: "OneAuto tikai darbnīcas piezīmes" },
  Porsche: { claim: "none", note: "OneAuto VIN Lookup nav; publiski nav nosaukts" },
  Ford: { claim: "none", note: "publiski nav nosaukts" },
  Kia: { claim: "none", note: "publiski nav nosaukts" },
  Hyundai: { claim: "none", note: "publiski nav nosaukts" },
  Tesla: { claim: "none", note: "nav dīleru tīkla; publiski nav" },
  Nissan: { claim: "none", note: "publiski nav nosaukts" },
  Mazda: { claim: "none", note: "publiski nav nosaukts" },
};

/* ---------------- Aprēķins ---------------- */

export const DEALER_KB_MIN_N = 3;
export const DEALER_KB_HIGH = 0.75;
export const DEALER_KB_MEDIUM = 0.45;
const RECENT_DAYS = 90;

export function dealerKbYearGroup(year: number | null | undefined): DealerKbYearGroup | null {
  if (year == null || !Number.isFinite(year)) return null;
  if (year <= 2008) return "le2008";
  if (year <= 2012) return "2009-2012";
  if (year <= 2016) return "2013-2016";
  if (year <= 2019) return "2017-2019";
  return "2020+";
}

const hasData = (o: DealerKbObservation) => o.res === "full" || o.res === "partial";
const hasSvc = (o: DealerKbObservation) => dealerKbHasService(o);

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function dealerKbCell(obs: readonly DealerKbObservation[]): DealerKbCell {
  const withAny = obs.filter((o) => o.res !== "none");
  const types: Partial<Record<DealerKbType, number>> = {};
  for (const t of DEALER_KB_TYPES) {
    const c = withAny.filter((o) => o.types.includes(t)).length;
    if (c) types[t] = Math.round((c / withAny.length) * 100) / 100;
  }
  return {
    n: obs.length,
    data: obs.filter(hasData).length,
    workshop: obs.filter((o) => o.res === "workshop").length,
    svc: obs.filter(hasSvc).length,
    medRecords: median(obs.filter(hasData).map((o) => o.n).filter((n) => n > 0)),
    types,
  };
}

export function dealerKbLevel(c: DealerKbCell | null | undefined): DealerKbLevel {
  if (!c || c.n < DEALER_KB_MIN_N) return "unknown";
  if (c.workshop >= 2 && c.workshop >= c.data) return "workshop";
  const p = c.data / c.n;
  if (p >= DEALER_KB_HIGH) return "high";
  if (p >= DEALER_KB_MEDIUM) return "medium";
  return "low";
}

/**
 * Mazākais modeļa gads Y: VIN ar gadu ≥ Y pārklājums ≥75% (≥3 VIN) UN pirmie 3 gadi [Y, Y+2] arī ≥75%
 * (ja tur ≥2 VIN) - lai jaunāko gadu pārsvars neievelk vājos gadus (VW 2014-2016).
 */
function bestFromRaw(dated: readonly DealerKbObservation[]): number | null {
  const years = [...new Set(dated.map((o) => o.year as number))].sort((a, b) => a - b);
  const rate = (s: readonly DealerKbObservation[]) => s.filter(hasData).length / s.length;
  for (const y of years) {
    const s = dated.filter((o) => (o.year as number) >= y);
    if (s.length < DEALER_KB_MIN_N) return null;
    const w = s.filter((o) => (o.year as number) <= y + 2);
    if (rate(s) >= DEALER_KB_HIGH && (w.length < 2 || rate(w) >= DEALER_KB_HIGH)) return y;
  }
  return null;
}

/** Apkopju slieksnis (Nils 03.12): «parasti» = vismaz 60% VIN ar tiešu apkopes ierakstu; sākuma logā ≥ 50%. */
export const DEALER_KB_SVC_MIN = 0.6;
export const DEALER_KB_SVC_WINDOW_MIN = 0.5;
/** Konkrēts «no X. gada» tikai markai ar ≥15 VIN ar zināmu gadu; klientam konkrēts teikums tikai ≥8 VIN. */
export const DEALER_KB_SVC_MIN_DATED = 15;
export const DEALER_KB_SVC_MIN_CLAIM = 8;

/** Vecākais gads Y: ≥Y apkopes ≥60% (≥3 VIN) un [Y, Y+2] ≥50% (≥3 VIN; mazs logs neskaitās - viens vecs izņēmums negroza). */
function svcFromRaw(dated: readonly DealerKbObservation[]): number | null {
  const years = [...new Set(dated.map((o) => o.year as number))].sort((a, b) => a - b);
  const rate = (x: readonly DealerKbObservation[]) => x.filter(hasSvc).length / x.length;
  for (const y of years) {
    const rest = dated.filter((o) => (o.year as number) >= y);
    if (rest.length < DEALER_KB_MIN_N) return null;
    const w = dated.filter((o) => (o.year as number) >= y && (o.year as number) <= y + 2);
    if (w.length < DEALER_KB_MIN_N) continue;
    if (rate(rest) >= DEALER_KB_SVC_MIN && rate(w) >= DEALER_KB_SVC_WINDOW_MIN) return y;
  }
  return null;
}

/** «Vecs auto» - 10+ gadus vecs: šādiem VIN jābūt ≥3 ar ≥75% datiem, lai teiktu «arī vecākiem auto». */
const OLD_CAR_AGE = 10;

function monthsAgo(d: string, now: Date): number {
  const m = /^(\d{4})-(\d{2})/.exec(d);
  if (!m) return Infinity;
  return (now.getTime() - Date.UTC(Number(m[1]), Number(m[2]) - 1, 15)) / 86400000;
}

export function buildDealerKbMake(obs: readonly DealerKbObservation[], now = new Date()): DealerKbMake {
  const cell = dealerKbCell(obs);
  const dated = obs.filter((o) => o.year != null);
  const minYear = dated.length ? Math.min(...dated.map((o) => o.year as number)) : null;
  const raw = bestFromRaw(dated);
  // rādāmais gads - vecākais gads ≥ raw, kuram tiešām bija dati (Skoda: raw 2012, dati no 2016)
  const dataYears = dated.filter(hasData).map((o) => o.year as number).sort((a, b) => a - b);
  const y = raw == null ? null : (dataYears.find((x) => x >= raw) ?? raw);
  // «arī vecākiem auto»: pārklājums no Y augsts un starp tiem ≥3 auto, kas vecāki par 10 gadiem, arī ≥75%
  const oldCut = now.getUTCFullYear() - OLD_CAR_AGE;
  const old = dated.filter((o) => (o.year as number) <= oldCut && (raw === minYear || (y != null && (o.year as number) >= y)));
  const allYears = y != null && y <= oldCut && old.length >= DEALER_KB_MIN_N && old.filter(hasData).length / old.length >= DEALER_KB_HIGH;
  const svcY = dated.length >= DEALER_KB_SVC_MIN_DATED ? svcFromRaw(dated) : null;
  const svcOld = dated.filter((o) => (o.year as number) <= oldCut && svcY != null && (o.year as number) >= svcY);
  const svcAllYears = svcY != null && svcY <= oldCut - 2 && svcOld.length >= DEALER_KB_MIN_N && svcOld.filter(hasSvc).length / svcOld.length >= DEALER_KB_SVC_MIN;
  const fromSet = y != null ? dealerKbCell(dated.filter((o) => (o.year as number) >= y)) : null;
  const olderObs = y != null ? dated.filter((o) => (o.year as number) < y) : [];
  const firsts = obs.filter((o) => o.res !== "none" && o.first != null).map((o) => o.first as number).sort((a, b) => a - b);
  const ages = obs.filter((o) => hasData(o) && o.year != null && o.first != null).map((o) => (o.first as number) - (o.year as number));
  const recent = obs.filter((o) => monthsAgo(o.d, now) <= RECENT_DAYS);
  const years: Partial<Record<DealerKbYearGroup, DealerKbCell>> = {};
  for (const g of DEALER_KB_YEAR_GROUPS) {
    const s = dated.filter((o) => dealerKbYearGroup(o.year) === g);
    if (s.length) years[g] = dealerKbCell(s);
  }
  return {
    ...cell,
    level: dealerKbLevel(cell),
    bestFromYear: y,
    allYears,
    fromSet,
    olderSet: olderObs.length ? dealerKbCell(olderObs) : null,
    oldestRecordYear: firsts.length >= 2 ? firsts[1] : null,
    // otrais vecākais (viens izņēmums neizkropļo)
    oldestModelYearWithData: dataYears.length >= 2 ? dataYears[1] : null,
    svcFromYear: svcY,
    svcAllYears,
    svcOlderSet: svcY != null ? (dated.some((o) => (o.year as number) < svcY) ? dealerKbCell(dated.filter((o) => (o.year as number) < svcY)) : null) : null,
    fromNew: [ages.filter((a) => a <= 1).length, ages.length],
    recent: [recent.filter(hasData).length, recent.length],
    years,
  };
}

/** Marka -> grupa (MINI = BMW u.c.), kā prognozē. */
export function dealerKbMakeKey(make: string | null | undefined): string | null {
  if (!make) return null;
  return DEALER_FORECAST_MAKE_GROUP[make] ?? make;
}

export function buildDealerCoverageKb(
  obs: readonly DealerKbObservation[],
  opts: { now?: Date; basis?: string } = {},
): DealerCoverageKb {
  const now = opts.now ?? new Date();
  const byMake = new Map<string, DealerKbObservation[]>();
  for (const o of obs) {
    const m = dealerKbMakeKey(o.make);
    if (!m) continue;
    const arr = byMake.get(m) ?? [];
    arr.push(o);
    byMake.set(m, arr);
  }
  const makes: Record<string, DealerKbMake> = {};
  for (const [m, list] of [...byMake.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))) {
    makes[m] = buildDealerKbMake(list, now);
  }
  return { v: 1, generatedAt: now.toISOString(), basis: opts.basis ?? "", total: dealerKbCell(obs), makes };
}

const RES_RANK: Record<DealerKbResult, number> = { full: 4, partial: 3, workshop: 2, none: 1 };

/** Divu novērojumu sapludināšana (tas pats VIN no bāzes un no jauna pasūtījuma). */
export function mergeDealerKbObservations(a: DealerKbObservation, b: DealerKbObservation): DealerKbObservation {
  const better = RES_RANK[b.res] > RES_RANK[a.res] || (RES_RANK[b.res] === RES_RANK[a.res] && b.n > a.n) ? b : a;
  const firsts = [a.first, b.first].filter((x): x is number => x != null);
  return {
    ...better,
    year: a.year ?? b.year,
    n: Math.max(a.n, b.n),
    first: firsts.length ? Math.min(...firsts) : null,
    types: better.res === "none" ? [] : [...new Set([...a.types, ...b.types])].sort(),
    d: a.d > b.d ? a.d : b.d,
    ...(a.svc !== undefined || b.svc !== undefined ? { svc: dealerKbHasService(a) || dealerKbHasService(b) } : {}),
  };
}

export function mergeDealerKbObservationLists(...lists: readonly (readonly DealerKbObservation[])[]): DealerKbObservation[] {
  const m = new Map<string, DealerKbObservation>();
  for (const list of lists) {
    for (const o of list) {
      const cur = m.get(o.k);
      m.set(o.k, cur ? mergeDealerKbObservations(cur, o) : o);
    }
  }
  return [...m.values()];
}

/* ---------------- Ieraksta tipi no teksta (OneAuto service_actions, pasūtījuma dīlera rindas) ---------------- */

const TYPE_RX: ReadonlyArray<readonly [DealerKbType, RegExp]> = [
  ["delivery", /delivery|\bPDI\b|pre-?delivery|auslieferung|pirmspārdošan|piegād/i],
  ["recall", /recall|campaign|aktion|rappel|r[üu]ckruf|\bTSB\b|\bQB\b|kampaņ|atsauk|field fix|technical service bulletin/i],
  ["warranty", /warrant|garanti|kulanz|goodwill|claim|pretenzij/i],
  [
    "maintenance",
    /\boil\b|\böl|oel|motoröl|inspection service|inspektion|wartung|service (a|b|1|2)\b|filter|filtr|brake fluid|bremsfl|bremžu šķidr|spark plug|z[üu]ndkerz|svec|vidange|entretien|tagliando|huolto|maintenance|eļļ|apkop|serviss|servisa darbi|scheduled/i,
  ],
  ["inspection", /T[ÜU]V|HU ?\/ ?AU|\bHU\b|\bMOT\b|DEKRA|tehniskā apskate|hauptuntersuchung|contrôle technique/i],
  ["damage", /accident|damage|unfall|sch[äa]den|bojāj|virsbūv|krāsošan|lackier|body ?shop|karosserie|carrosserie|avārij/i],
  ["repair", /repair|replace|reparatur|ersetz|erneuer|austausch|remont|nomain|réparation|remplacement|instandsetz|defekt|diagnos/i],
  ["software", /software|programm|flash|update|atjaunin|codier|kodēš/i],
];

export function dealerKbTypesOfText(text: string | null | undefined): DealerKbType[] {
  const t = text ?? "";
  return TYPE_RX.filter(([, rx]) => rx.test(t)).map(([k]) => k);
}

export type DealerKbRecord = { date: string; types: DealerKbType[]; hasActions: boolean; service?: boolean };

/** Iznākums pēc ierakstiem (tie paši likumi kā izpētē 02.12/03.12). */
export function dealerKbResultOf(recs: readonly DealerKbRecord[]): DealerKbResult {
  if (!recs.length) return "none";
  const real = recs.filter((r) => !r.types.includes("delivery"));
  if (!real.length) return "partial";
  if (real.some((r) => r.types.includes("maintenance"))) return "full";
  if (real.some((r) => !r.hasActions)) return "partial";
  return "workshop";
}

/* ---------------- Ieteikums pēc VIN ---------------- */

export const DEALER_KB: DealerCoverageKb = kbJson as unknown as DealerCoverageKb;

/** Ford Eiropas VIN 10. zīme nav gads - tad gadu neņem (tikai CSDD). */
const VIN_YEAR_SKIP = new Set(["Ford"]);

export type DealerKbLang = "lv" | "en" | "de" | "ru";
function langOf(locale: string | null | undefined): DealerKbLang {
  return locale === "en" || locale === "de" || locale === "ru" ? locale : "lv";
}

/** Vecāko auto situācija: mil - bieži tikai nobraukums; rare - apkopes retāk; none - ieraksti bieži netiek atrasti; few - maz pieredzes. */
export type DealerKbOlderVariant = "mil" | "rare" | "none" | "few";

type HintCase =
  | { c: "svcAll"; y: number }
  | { c: "svcFrom"; y: number }
  | { c: "svcOlder"; y: number; o: number | null; v: DealerKbOlderVariant }
  | { c: "svcGood" }
  | { c: "svcMedium" }
  | { c: "svcMil" }
  | { c: "all"; oldest: number | null }
  | { c: "from"; y: number }
  | { c: "older"; y: number; workshop: boolean }
  | { c: "olderFew"; y: number }
  | { c: "fromUnknownYear"; y: number; olderFew: boolean }
  | { c: "medium" }
  | { c: "mediumWorkshop" }
  | { c: "low" }
  | { c: "workshop" }
  | { c: "fewFull" }
  | { c: "fewWorkshop" }
  | { c: "few" };

export type DealerCoverageHint = {
  make: string;
  year: number | null;
  /** Līmenis šim auto (pēc gada, ja zināms). */
  level: DealerKbLevel;
  bestFromYear: number | null;
  /** Tipiskie ierakstu tipi (klientam rādāmie: apkopes, remonti, garantija, atsaukumi, nobraukums). */
  types: DealerKbType[];
  text: string;
  /** Teksta gadījums (testiem / adminam). */
  case: HintCase["c"];
  stats: DealerKbMake | null;
  supplier: { claim: DealerKbSupplierClaim; note: string } | null;
};

/** Vecākais modeļa gads, kuram dīlera dati atrasti (Nila 03.12 likums: klientam vienmēr vecākais). */
export function dealerKbOldestYear(stats: DealerKbMake): number | null {
  const ys = [stats.oldestModelYearWithData, stats.bestFromYear].filter((x): x is number => typeof x === "number");
  return ys.length ? Math.min(...ys) : null;
}

/** Vecāko auto (gads < «no X») iznākumu sastāvs -> teksta variants. */
export function dealerKbOlderVariant(c: DealerKbCell | null | undefined): DealerKbOlderVariant {
  if (!c || c.n < DEALER_KB_MIN_N) return "few";
  const none = c.n - c.data - c.workshop;
  if (none / c.n >= 0.5) return "none";
  const nonSvcRecords = c.data + c.workshop - c.svc;
  return nonSvcRecords >= c.svc ? "mil" : "rare";
}

const SHOWN_TYPES: readonly DealerKbType[] = ["maintenance", "repair", "warranty", "recall"];

function typicalTypes(c: DealerKbCell | null | undefined): DealerKbType[] {
  if (!c || c.data + c.workshop === 0) return [];
  const out = SHOWN_TYPES.filter((t) => (c.types[t] ?? 0) >= 0.3).slice(0, 3);
  // tikai «nobraukums» vien klientam neko nedod
  return out.length ? [...out, "mileage"] : [];
}

const TYPE_WORD: Record<DealerKbLang, Partial<Record<DealerKbType, string>>> = {
  lv: { maintenance: "apkopes", repair: "remonti", warranty: "garantijas remonti", recall: "atsaukumi", mileage: "nobraukums" },
  en: { maintenance: "services", repair: "repairs", warranty: "warranty repairs", recall: "recalls", mileage: "mileage" },
  de: { maintenance: "Wartungen", repair: "Reparaturen", warranty: "Garantiereparaturen", recall: "Rückrufe", mileage: "Kilometerstand" },
  ru: { maintenance: "ТО", repair: "ремонты", warranty: "гарантийные ремонты", recall: "отзывные кампании", mileage: "пробег" },
};
const AND: Record<DealerKbLang, string> = { lv: "un", en: "and", de: "und", ru: "и" };

function typeList(types: readonly DealerKbType[], lang: DealerKbLang): string {
  const w = types.map((t) => TYPE_WORD[lang][t]).filter((x): x is string => Boolean(x));
  if (w.length <= 1) return w.join("");
  return `${w.slice(0, -1).join(", ")} ${AND[lang]} ${w[w.length - 1]}`;
}

const TEXT: Record<DealerKbLang, (h: HintCase, types: string) => string> = {
  lv: (h, t) => {
    switch (h.c) {
      case "svcAll":
        return `Apkopju ieraksti parasti pieejami arī vecākiem auto (no ${h.y}. gada modeļiem).`;
      case "svcFrom":
        return `Apkopju ieraksti parasti pieejami auto no ${h.y}. gada modeļiem.`;
      case "svcOlder": {
        const p = h.o != null ? ` (dati atrasti jau no ${h.o}. gada)` : "";
        const v = { mil: `vecākiem auto${p} bieži ir tikai nobraukuma ieraksti`, rare: `vecākiem auto${p} apkopju ieraksti atrodami retāk`, none: `vecākiem auto${p} ieraksti bieži netiek atrasti`, few: "par vecākiem auto mums vēl maz pieredzes" }[h.v];
        return `Apkopju ieraksti parasti pieejami auto no ${h.y}. gada modeļiem; ${v}.`;
      }
      case "svcGood":
        return "Šim ražotājam apkopju ieraksti parasti ir pieejami.";
      case "svcMedium":
        return "Šim ražotājam apkopju ieraksti ir bieži, bet ne vienmēr.";
      case "svcMil":
        return "Šim ražotājam bieži ir tikai nobraukuma ieraksti, apkopju - retāk.";
      case "all":
        return h.oldest
          ? `Šim ražotājam dīlera ieraksti parasti pieejami arī vecākiem auto (jau no ${h.oldest}. gada modeļiem)${t ? `: ${t}` : ""}.`
          : `Šim ražotājam dīlera ieraksti parasti pieejami arī vecākiem auto${t ? `: ${t}` : ""}.`;
      case "from":
        return `Šim ražotājam dīlera ieraksti parasti pieejami auto no ${h.y}. gada${t ? `: ${t}` : ""}.`;
      case "older":
        return `Šim ražotājam dīlera ieraksti parasti pieejami auto no ${h.y}. gada; vecākiem auto - ${
          h.workshop ? "bieži tikai garantijas remonti un atsaukumi" : "bieži tikai daži ieraksti vai to nav"
        }.`;
      case "olderFew":
        return `Šim ražotājam dīlera ieraksti parasti pieejami auto no ${h.y}. gada; par vecākiem auto mums vēl maz pieredzes.`;
      case "fromUnknownYear":
        return `Šim ražotājam dīlera ieraksti parasti pieejami auto no ${h.y}. gada; ${
          h.olderFew ? "par vecākiem auto mums vēl maz pieredzes" : "vecākiem auto to bieži nav"
        }.`;
      case "medium":
        return `Šim ražotājam dīlera ieraksti ir bieži, bet ne vienmēr${t ? `: ${t}` : ""}.`;
      case "mediumWorkshop":
        return "Šim ražotājam dīlera ieraksti ir bieži, bet nereti tikai garantijas remonti un atsaukumi.";
      case "low":
        return "Šim ražotājam dīlera ieraksti bieži nav pieejami.";
      case "workshop":
        return "Šim ražotājam dīlera datubāzē parasti ir tikai garantijas remonti un atsaukumi, retāk apkopes.";
      case "fewFull":
        return "Šim ražotājam dīlera ieraksti mēdz būt pieejami, bet mūsu pieredze vēl neliela.";
      case "fewWorkshop":
        return "Šim ražotājam dīlera datubāzē mēdz būt galvenokārt garantijas remonti un atsaukumi.";
      case "few":
        return "Par šī ražotāja dīlera ierakstiem mums vēl ir maz pieredzes.";
    }
  },
  en: (h, t) => {
    switch (h.c) {
      case "svcAll":
        return `Service records are usually available for older cars too (from ${h.y} models).`;
      case "svcFrom":
        return `Service records are usually available for cars from model year ${h.y}.`;
      case "svcOlder": {
        const p = h.o != null ? ` (records found as early as ${h.o})` : "";
        const v = { mil: `for older cars${p} there are often only mileage records`, rare: `for older cars${p} service records are less common`, none: `for older cars${p} records are often not found`, few: "we have little experience with older cars yet" }[h.v];
        return `Service records are usually available for cars from model year ${h.y}; ${v}.`;
      }
      case "svcGood":
        return "For this manufacturer, service records are usually available.";
      case "svcMedium":
        return "For this manufacturer, service records are often, but not always, available.";
      case "svcMil":
        return "For this manufacturer, there are often only mileage records and fewer service records.";
      case "all":
        return h.oldest
          ? `For this manufacturer, dealer records are usually available for older cars too (models from as early as ${h.oldest})${t ? `: ${t}` : ""}.`
          : `For this manufacturer, dealer records are usually available for older cars too${t ? `: ${t}` : ""}.`;
      case "from":
        return `For this manufacturer, dealer records are usually available for cars from ${h.y}${t ? `: ${t}` : ""}.`;
      case "older":
        return `For this manufacturer, dealer records are usually available for cars from ${h.y}; for older cars - ${
          h.workshop ? "often only warranty repairs and recalls" : "often only a few records or none"
        }.`;
      case "olderFew":
        return `For this manufacturer, dealer records are usually available for cars from ${h.y}; we have little experience with older cars yet.`;
      case "fromUnknownYear":
        return `For this manufacturer, dealer records are usually available for cars from ${h.y}; ${
          h.olderFew ? "we have little experience with older cars yet" : "older cars often have none"
        }.`;
      case "medium":
        return `For this manufacturer, dealer records are often, but not always, available${t ? `: ${t}` : ""}.`;
      case "mediumWorkshop":
        return "For this manufacturer, dealer records are often available, but frequently only warranty repairs and recalls.";
      case "low":
        return "For this manufacturer, dealer records are often not available.";
      case "workshop":
        return "For this manufacturer, the dealer database usually holds only warranty repairs and recalls, rarely services.";
      case "fewFull":
        return "For this manufacturer, dealer records can be available, but our experience is still limited.";
      case "fewWorkshop":
        return "For this manufacturer, the dealer database tends to hold mainly warranty repairs and recalls.";
      case "few":
        return "We still have little experience with dealer records for this manufacturer.";
    }
  },
  de: (h, t) => {
    switch (h.c) {
      case "svcAll":
        return `Wartungseinträge sind meist auch für ältere Autos verfügbar (ab Baujahr ${h.y}).`;
      case "svcFrom":
        return `Wartungseinträge sind meist ab Baujahr ${h.y} verfügbar.`;
      case "svcOlder": {
        const p = h.o != null ? ` (Einträge schon ab ${h.o} gefunden)` : "";
        const v = { mil: `bei älteren Autos${p} gibt es oft nur Kilometerstände`, rare: `bei älteren Autos${p} sind Wartungseinträge seltener`, none: `bei älteren Autos${p} werden Einträge oft nicht gefunden`, few: "mit älteren Autos haben wir noch wenig Erfahrung" }[h.v];
        return `Wartungseinträge sind meist ab Baujahr ${h.y} verfügbar; ${v}.`;
      }
      case "svcGood":
        return "Bei diesem Hersteller sind Wartungseinträge meist verfügbar.";
      case "svcMedium":
        return "Bei diesem Hersteller sind Wartungseinträge oft, aber nicht immer verfügbar.";
      case "svcMil":
        return "Bei diesem Hersteller gibt es oft nur Kilometerstände und seltener Wartungseinträge.";
      case "all":
        return h.oldest
          ? `Bei diesem Hersteller sind Händlereinträge meist auch für ältere Autos verfügbar (schon ab Baujahr ${h.oldest})${t ? `: ${t}` : ""}.`
          : `Bei diesem Hersteller sind Händlereinträge meist auch für ältere Autos verfügbar${t ? `: ${t}` : ""}.`;
      case "from":
        return `Bei diesem Hersteller sind Händlereinträge meist ab Baujahr ${h.y} verfügbar${t ? `: ${t}` : ""}.`;
      case "older":
        return `Bei diesem Hersteller sind Händlereinträge meist ab Baujahr ${h.y} verfügbar; bei älteren Autos - ${
          h.workshop ? "oft nur Garantiereparaturen und Rückrufe" : "oft nur wenige oder keine Einträge"
        }.`;
      case "olderFew":
        return `Bei diesem Hersteller sind Händlereinträge meist ab Baujahr ${h.y} verfügbar; mit älteren Autos haben wir noch wenig Erfahrung.`;
      case "fromUnknownYear":
        return `Bei diesem Hersteller sind Händlereinträge meist ab Baujahr ${h.y} verfügbar; ${
          h.olderFew ? "mit älteren Autos haben wir noch wenig Erfahrung" : "ältere Autos haben oft keine"
        }.`;
      case "medium":
        return `Bei diesem Hersteller sind Händlereinträge oft, aber nicht immer verfügbar${t ? `: ${t}` : ""}.`;
      case "mediumWorkshop":
        return "Bei diesem Hersteller sind Händlereinträge oft verfügbar, aber häufig nur Garantiereparaturen und Rückrufe.";
      case "low":
        return "Bei diesem Hersteller sind Händlereinträge oft nicht verfügbar.";
      case "workshop":
        return "Bei diesem Hersteller enthält die Händlerdatenbank meist nur Garantiereparaturen und Rückrufe, selten Wartungen.";
      case "fewFull":
        return "Bei diesem Hersteller können Händlereinträge verfügbar sein, unsere Erfahrung ist aber noch gering.";
      case "fewWorkshop":
        return "Bei diesem Hersteller enthält die Händlerdatenbank meist vor allem Garantiereparaturen und Rückrufe.";
      case "few":
        return "Mit Händlereinträgen dieses Herstellers haben wir noch wenig Erfahrung.";
    }
  },
  ru: (h, t) => {
    switch (h.c) {
      case "svcAll":
        return `Записи об обслуживании обычно есть и для старых авто (с моделей ${h.y} года).`;
      case "svcFrom":
        return `Записи об обслуживании обычно есть для авто с ${h.y} года.`;
      case "svcOlder": {
        const p = h.o != null ? ` (записи найдены уже с ${h.o} года)` : "";
        const v = { mil: `у более старых авто${p} часто только записи о пробеге`, rare: `у более старых авто${p} записи об обслуживании встречаются реже`, none: `у более старых авто${p} записи часто не находятся`, few: "по более старым авто у нас пока мало опыта" }[h.v];
        return `Записи об обслуживании обычно есть для авто с ${h.y} года; ${v}.`;
      }
      case "svcGood":
        return "У этого производителя записи об обслуживании обычно есть.";
      case "svcMedium":
        return "У этого производителя записи об обслуживании бывают часто, но не всегда.";
      case "svcMil":
        return "У этого производителя часто только записи о пробеге, записи об обслуживании - реже.";
      case "all":
        return h.oldest
          ? `У этого производителя дилерские записи обычно есть и для старых авто (уже с моделей ${h.oldest} года)${t ? `: ${t}` : ""}.`
          : `У этого производителя дилерские записи обычно есть и для старых авто${t ? `: ${t}` : ""}.`;
      case "from":
        return `У этого производителя дилерские записи обычно есть для авто с ${h.y} года${t ? `: ${t}` : ""}.`;
      case "older":
        return `У этого производителя дилерские записи обычно есть для авто с ${h.y} года; для более старых - ${
          h.workshop ? "часто только гарантийные ремонты и отзывные кампании" : "часто лишь несколько записей или их нет"
        }.`;
      case "olderFew":
        return `У этого производителя дилерские записи обычно есть для авто с ${h.y} года; по более старым авто у нас пока мало опыта.`;
      case "fromUnknownYear":
        return `У этого производителя дилерские записи обычно есть для авто с ${h.y} года; ${
          h.olderFew ? "по более старым авто у нас пока мало опыта" : "у более старых их часто нет"
        }.`;
      case "medium":
        return `У этого производителя дилерские записи бывают часто, но не всегда${t ? `: ${t}` : ""}.`;
      case "mediumWorkshop":
        return "У этого производителя дилерские записи бывают часто, но нередко только гарантийные ремонты и отзывные кампании.";
      case "low":
        return "У этого производителя дилерских записей часто нет.";
      case "workshop":
        return "У этого производителя в дилерской базе обычно только гарантийные ремонты и отзывные кампании, реже ТО.";
      case "fewFull":
        return "У этого производителя дилерские записи бывают, но нашего опыта пока мало.";
      case "fewWorkshop":
        return "У этого производителя в дилерской базе обычно в основном гарантийные ремонты и отзывные кампании.";
      case "few":
        return "По дилерским записям этого производителя у нас пока мало опыта.";
    }
  },
};

export type DealerCoverageHintInput = {
  vin?: string | null;
  /** Marka no CSDD / virsraksta (ja ir), citādi no VIN WMI. */
  make?: string | null;
  /** Gads no CSDD (pirmā reģ. / modeļa gads), citādi no VIN 10. zīmes drošām markām. */
  year?: number | string | null;
  locale?: string | null;
  now?: Date;
  /** Adminam: arī pašlaik bloķētām markām (Volvo) - statistika jāredz. */
  includeUnavailable?: boolean;
};

/**
 * Ieteikums pēc VIN/markas. null - marka nav zināma, vai marka pašlaik bloķēta (Volvo - tad rāda
 * esošo sarkano brīdinājumu, nevis šo).
 */
export function dealerCoverageHint(input: DealerCoverageHintInput, kb: DealerCoverageKb = DEALER_KB): DealerCoverageHint | null {
  const vin = (input.vin ?? "").trim().toUpperCase();
  const rawMake = dealerForecastMakeFromText(input.make) ?? dealerForecastMakeFromVin(vin);
  const make = dealerKbMakeKey(rawMake);
  if (!make) return null;
  if (!input.includeUnavailable && (dealerDataUnavailableForMake(make) || (rawMake && dealerDataUnavailableForMake(rawMake)))) return null;
  const year =
    dealerForecastYearFrom(input.year ?? null) ??
    (rawMake && !VIN_YEAR_SKIP.has(rawMake) ? dealerForecastYearFromVin(vin, rawMake, input.now) : null);
  const lang = langOf(input.locale);
  const stats = kb.makes[make] ?? null;
  const supplier = DEALER_KB_SUPPLIER[make] ?? null;

  let h: HintCase;
  let level: DealerKbLevel;
  let typesCell: DealerKbCell | null = stats;
  if (!stats || stats.n < DEALER_KB_MIN_N) {
    level = "unknown";
    h = supplier?.claim === "full" ? { c: "fewFull" } : supplier?.claim === "workshop" ? { c: "fewWorkshop" } : { c: "few" };
    typesCell = null;
  } else if (stats.level === "workshop") {
    level = "workshop";
    h = { c: "workshop" };
    typesCell = null;
  } else if (stats.svcFromYear !== undefined) {
    // Nils 03.12: «no X. gada» = vecākais modeļa gads, no kura APKOPJU ieraksti ir parasti (≥60%)
    const Y = stats.svcFromYear;
    const older = stats.svcOlderSet ?? null;
    if (stats.n < DEALER_KB_SVC_MIN_CLAIM) {
      level = "unknown";
      h = supplier?.claim === "full" ? { c: "fewFull" } : supplier?.claim === "workshop" ? { c: "fewWorkshop" } : { c: "few" };
      typesCell = null;
    } else if (Y == null) {
      level = stats.level;
      const rate = stats.svc / stats.n;
      if (rate >= DEALER_KB_HIGH) h = { c: "svcGood" };
      else if (rate >= 0.4) h = { c: "svcMedium" };
      else if (stats.data / stats.n >= 0.4) h = { c: "svcMil" };
      else h = { c: "low" };
      typesCell = null;
    } else if (stats.svcAllYears && !(year != null && year < Y && (older?.n ?? 0) >= DEALER_KB_MIN_N)) {
      level = "high";
      h = { c: "svcAll", y: Y };
      typesCell = stats.fromSet;
    } else if (year != null && year >= Y) {
      level = "high";
      h = { c: "svcFrom", y: Y };
      typesCell = stats.fromSet;
    } else {
      const o = dealerKbOldestYear(stats);
      level = year == null ? stats.level : older && older.n >= DEALER_KB_MIN_N ? dealerKbLevel(older) : "unknown";
      h = { c: "svcOlder", y: Y, o: o != null && o < Y ? o : null, v: dealerKbOlderVariant(older) };
      typesCell = null;
    }
  } else if (
    stats.bestFromYear != null &&
    stats.allYears &&
    !(year != null && year < stats.bestFromYear && (stats.olderSet?.n ?? 0) >= DEALER_KB_MIN_N)
  ) {
    level = "high";
    h = { c: "all", oldest: dealerKbOldestYear(stats) ?? stats.bestFromYear };
  } else if (stats.bestFromYear != null) {
    // Nils 03.12: vienmēr pēc vecākā gada, kurā dati atrasti (ne pēc kvalitātes sliekšņa)
    const y = dealerKbOldestYear(stats) ?? stats.bestFromYear;
    const older = stats.olderSet;
    const olderFew = !older || older.n < DEALER_KB_MIN_N;
    if (year == null) {
      level = stats.level;
      h = { c: "fromUnknownYear", y, olderFew };
      typesCell = null;
    } else if (year >= y) {
      level = "high";
      h = { c: "from", y };
      typesCell = stats.fromSet;
    } else if (olderFew) {
      level = "unknown";
      h = { c: "olderFew", y };
      typesCell = null;
    } else {
      level = dealerKbLevel(older);
      h = { c: "older", y, workshop: Boolean(older && older.workshop >= 2 && older.workshop >= older.data) };
      typesCell = null;
    }
  } else {
    level = stats.level;
    const ws = stats.workshop >= 2 && stats.workshop * 2 >= stats.data;
    h = level === "medium" ? (ws ? { c: "mediumWorkshop" } : { c: "medium" }) : { c: "low" };
    if (h.c !== "medium") typesCell = null;
  }
  const types = typicalTypes(typesCell);
  return {
    make,
    year,
    level,
    bestFromYear: stats?.bestFromYear ?? null,
    types,
    text: TEXT[lang](h, typeList(types, lang)),
    case: h.c,
    stats,
    supplier,
  };
}

/**
 * Klienta rindiņa mājas lapā aiz karoga `DEALER_COVERAGE_HINT` (noklusējumā izslēgta; Nils lems par kartīti).
 * Ieslēgt visiem: Vercel env NEXT_PUBLIC_DEALER_COVERAGE_HINT=1 (vajag būvi) vai šeit `true`.
 * Apskatīt bez ieslēgšanas: mājas lapā `?dilera_info=1`.
 */
export const DEALER_COVERAGE_HINT_ENABLED = process.env.NEXT_PUBLIC_DEALER_COVERAGE_HINT === "1";
export const DEALER_COVERAGE_HINT_PREVIEW_PARAM = "dilera_info";

/** Admin detalizētā rinda (adminam drīkst procentus). */
export function dealerCoverageAdminSummary(h: DealerCoverageHint): string {
  const s = h.stats;
  if (!s) return `${h.make}: pieredzes nav${h.supplier ? ` · piegādātāji: ${h.supplier.note}` : ""}`;
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "-");
  const parts = [
    `${h.make}: ${s.n} VIN, ar datiem ${s.data} (${pct(s.data, s.n)})${s.workshop ? `, tikai garantija/kampaņas ${s.workshop}` : ""}`,
  ];
  if (s.bestFromYear != null) {
    parts.push(
      s.allYears
        ? `labs visos gados (vecākais novērotais ${s.bestFromYear})`
        : `labākais no ${s.bestFromYear}: ${s.fromSet?.data ?? 0}/${s.fromSet?.n ?? 0} (${pct(s.fromSet?.data ?? 0, s.fromSet?.n ?? 0)})${
            s.olderSet ? `; vecāki: ${s.olderSet.data}/${s.olderSet.n} (${pct(s.olderSet.data, s.olderSet.n)})` : ""
          }`,
    );
  }
  if (s.svcFromYear !== undefined) {
    parts.push(
      `apkopes ${s.svc}/${s.n} (${pct(s.svc, s.n)}), apkopju ieraksti parasti ${
        s.svcFromYear == null ? "nevienā gadā" : s.svcAllYears ? `visos gados (no ${s.svcFromYear})` : `no ${s.svcFromYear}`
      }${s.svcOlderSet && s.svcFromYear != null ? `; vecākiem: apkopes ${s.svcOlderSet.svc}/${s.svcOlderSet.n}, tikai nobraukums/cits ${s.svcOlderSet.data + s.svcOlderSet.workshop - s.svcOlderSet.svc}, nekā ${s.svcOlderSet.n - s.svcOlderSet.data - s.svcOlderSet.workshop}` : ""}`,
    );
    const yg = DEALER_KB_YEAR_GROUPS.filter((g) => (s.years[g]?.n ?? 0) >= DEALER_KB_MIN_N)
      .map((g) => `${DEALER_KB_YEAR_GROUP_LABEL[g]} ${s.years[g]!.svc}/${s.years[g]!.n}`)
      .join(", ");
    if (yg) parts.push(`apkopes pa gadu grupām: ${yg}`);
  }
  if (s.oldestRecordYear) parts.push(`vecākais ieraksts ${s.oldestRecordYear}`);
  if (s.fromNew[1]) parts.push(`no jauna auto ${pct(s.fromNew[0], s.fromNew[1])}`);
  if (s.medRecords != null) parts.push(`mediāna ${s.medRecords} ier.`);
  const tt = DEALER_KB_TYPES.filter((t) => (s.types[t] ?? 0) >= 0.2)
    .map((t) => `${DEALER_KB_TYPE_LABEL_LV[t]} ${Math.round((s.types[t] ?? 0) * 100)}%`)
    .join(", ");
  if (tt) parts.push(tt);
  if (s.recent[1]) parts.push(`pēdējās 90 d.: ${s.recent[0]}/${s.recent[1]}`);
  if (h.supplier) parts.push(`piegādātāji: ${h.supplier.note}`);
  return parts.join(" · ");
}
