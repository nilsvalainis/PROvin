/**
 * Dīlera datu pārklājuma prognoze (Nila «jā» 27.11.2026): cik ticams, ka OneAuto / CheckThisReg /
 * auto-records.com dos servisa vēsturi konkrētai markai un gadu grupai.
 *
 * Bāze - statiska tabula no izpētes 27.11 (tikai agregāti: ar_datiem/kopā pa avotiem, markām un
 * gadu grupām; nekādu VIN). Dinamiskā daļa - Blob agregāts (lib/dealer-coverage-store.ts), ko papildina
 * katra pabeigta dīlera ielase; abas saskaita kopā.
 *
 * Formula: p = (ar_datiem + 4·p₀) / (kopā + 4). Markai p₀ = avota kopējais trāpījums, gadu grupai
 * p₀ = markas izlīdzinātais p. Sliekšņi: augsta ≥75%, vidēja 45-74%, zema <45%,
 * «nav zināms» - <2 novērojumi markai šajā avotā.
 *
 * Tīrs modulis (bez server-only) - lieto gan UI, gan serveris.
 */

import { vinModelYears } from "@/lib/vin-decode";

export const DEALER_FORECAST_SOURCES = ["oneauto", "checkthisreg", "autorecords"] as const;
export type DealerForecastSource = (typeof DEALER_FORECAST_SOURCES)[number];

export const DEALER_FORECAST_SOURCE_LABEL: Record<DealerForecastSource, string> = {
  oneauto: "OneAuto",
  checkthisreg: "CheckThisReg",
  autorecords: "auto-records",
};

export const DEALER_FORECAST_YEAR_GROUPS = ["le2012", "2013-2016", "2017-2019", "2020+"] as const;
export type DealerForecastYearGroup = (typeof DEALER_FORECAST_YEAR_GROUPS)[number];

export const DEALER_FORECAST_YEAR_GROUP_LABEL: Record<DealerForecastYearGroup, string> = {
  le2012: "≤2012",
  "2013-2016": "2013-2016",
  "2017-2019": "2017-2019",
  "2020+": "2020+",
};

export type DealerForecastLevel = "augsta" | "vidēja" | "zema" | "nav zināms";

/** [ar_datiem, kopā] */
export type DealerCoverageCell = readonly [number, number];
type SourceCells = Partial<Record<DealerForecastSource, DealerCoverageCell>>;
type MakeStats = { all: SourceCells; years?: Partial<Record<DealerForecastYearGroup, SourceCells>> };

/** Avota kopējais trāpījums izpētē 02.12 (visas markas, arī «Cita»): p₀. «Ar datiem» - bez «tikai kampaņu» VIN. */
export const DEALER_FORECAST_STATIC_TOTALS: Record<DealerForecastSource, DealerCoverageCell> = {
  oneauto: [210, 351],
  checkthisreg: [44, 66],
  autorecords: [47, 58],
};

/**
 * Izpēte 02.12.2026 (uzdevumi/dilera-parklajums-2026-12-02.md, 4.1-4.3): [ar_datiem, kopā] pa avotiem.
 * Gadu grupas - tikai ar ≥2 VIN avotā. «Tikai kampaņu/garantijas» VIN skaitās kā «nav datu».
 */
export const DEALER_FORECAST_STATIC: Readonly<Record<string, MakeStats>> = {
  "BMW": { all: { oneauto: [106, 109], checkthisreg: [20, 20], autorecords: [24, 24] }, years: { "le2012": { oneauto: [57, 58], checkthisreg: [9, 9], autorecords: [10, 10] }, "2013-2016": { oneauto: [20, 20], checkthisreg: [2, 2], autorecords: [5, 5] }, "2017-2019": { oneauto: [16, 17], checkthisreg: [3, 3], autorecords: [4, 4] }, "2020+": { oneauto: [10, 10], checkthisreg: [3, 3] } } },
  "Audi": { all: { oneauto: [23, 54], checkthisreg: [4, 14], autorecords: [1, 7] }, years: { "le2012": { oneauto: [0, 18], autorecords: [0, 2] }, "2013-2016": { oneauto: [6, 17], checkthisreg: [1, 10], autorecords: [0, 4] }, "2017-2019": { oneauto: [9, 10] }, "2020+": { oneauto: [8, 9], checkthisreg: [2, 2] } } },
  "Volkswagen": { all: { oneauto: [18, 39], checkthisreg: [6, 8], autorecords: [4, 5] }, years: { "le2012": { oneauto: [1, 12] }, "2013-2016": { oneauto: [3, 11], checkthisreg: [0, 2] }, "2017-2019": { oneauto: [7, 7], checkthisreg: [2, 2] }, "2020+": { oneauto: [7, 9], checkthisreg: [4, 4], autorecords: [3, 3] } } },
  "Mercedes-Benz": { all: { oneauto: [25, 34], checkthisreg: [4, 9], autorecords: [9, 13] }, years: { "le2012": { oneauto: [12, 15], checkthisreg: [1, 2], autorecords: [0, 2] }, "2013-2016": { oneauto: [4, 4], checkthisreg: [1, 2], autorecords: [4, 5] }, "2017-2019": { oneauto: [3, 3] }, "2020+": { oneauto: [3, 4] } } },
  "Volvo": { all: { oneauto: [2, 29], autorecords: [7, 7] }, years: { "le2012": { oneauto: [1, 11], autorecords: [2, 2] }, "2013-2016": { oneauto: [1, 7] }, "2017-2019": { oneauto: [0, 3], autorecords: [3, 3] }, "2020+": { oneauto: [0, 8] } } },
  "Skoda": { all: { oneauto: [12, 14], checkthisreg: [4, 4] }, years: { "2017-2019": { oneauto: [4, 4], checkthisreg: [2, 2] }, "2020+": { oneauto: [7, 8], checkthisreg: [2, 2] } } },
  "Opel": { all: { oneauto: [5, 9], checkthisreg: [0, 1], autorecords: [2, 2] }, years: { "le2012": { oneauto: [2, 4] }, "2017-2019": { oneauto: [1, 3] }, "2020+": { oneauto: [2, 2] } } },
  "Toyota": { all: { oneauto: [5, 9] }, years: { "2013-2016": { oneauto: [2, 2] }, "2020+": { oneauto: [2, 3] } } },
  "Renault": { all: { oneauto: [3, 8], checkthisreg: [3, 3] }, years: { "le2012": { oneauto: [1, 2], checkthisreg: [2, 2] }, "2017-2019": { oneauto: [1, 2] }, "2020+": { oneauto: [1, 3] } } },
  "Kia": { all: { oneauto: [0, 6] }, years: { "2017-2019": { oneauto: [0, 2] }, "2020+": { oneauto: [0, 2] } } },
  "Ford": { all: { oneauto: [0, 4] }, years: { "le2012": { oneauto: [0, 3] } } },
  "Porsche": { all: { oneauto: [3, 4] } },
  "Tesla": { all: { oneauto: [0, 4] } },
  "Hyundai": { all: { oneauto: [0, 3] } },
  "Lexus": { all: { oneauto: [2, 3] } },
  "Mitsubishi": { all: { oneauto: [0, 3] }, years: { "2013-2016": { oneauto: [0, 2] } } },
  "Peugeot": { all: { oneauto: [0, 3] } },
  "Alfa Romeo": { all: { oneauto: [1, 2] }, years: { "2017-2019": { oneauto: [1, 2] } } },
  "Jaguar": { all: { oneauto: [1, 2], checkthisreg: [0, 1] } },
  "Jeep": { all: { oneauto: [0, 2] } },
  "Citroen": { all: { oneauto: [0, 1] } },
  "Honda": { all: { oneauto: [0, 1], checkthisreg: [0, 1] } },
  "Isuzu": { all: { oneauto: [0, 1] } },
  "Iveco": { all: { oneauto: [0, 1] } },
  "Land Rover": { all: { oneauto: [1, 1], checkthisreg: [1, 1] } },
  "MAN": { all: { oneauto: [0, 1] } },
  "Mazda": { all: { oneauto: [1, 1] } },
  "Nissan": { all: { oneauto: [1, 1] } },
  "SEAT": { all: { oneauto: [1, 1], checkthisreg: [2, 2] } },
  "Smart": { all: { checkthisreg: [0, 2] } },
};

/* ---------------- Markas normalizācija ---------------- */

/** Markas aizstājvārdi (lielie burti, bez diakritikas, vārdu virknes) -> tabulas nosaukums. */
const MAKE_ALIASES: ReadonlyArray<readonly [string, readonly (readonly string[])[]]> = [
  ["BMW", [["BMW"]]],
  ["MINI", [["MINI"]]],
  ["Alpina", [["ALPINA"]]],
  ["Audi", [["AUDI"]]],
  ["Mercedes-Benz", [["MERCEDES"], ["MERCEDESBENZ"], ["MB"]]],
  ["Volkswagen", [["VOLKSWAGEN"], ["VW"]]],
  ["Volvo", [["VOLVO"]]],
  ["Skoda", [["SKODA"]]],
  ["SEAT", [["SEAT"]]],
  ["Cupra", [["CUPRA"]]],
  ["Opel", [["OPEL"], ["VAUXHALL"]]],
  ["Toyota", [["TOYOTA"]]],
  ["Kia", [["KIA"]]],
  ["Renault", [["RENAULT"]]],
  ["Dacia", [["DACIA"]]],
  ["Tesla", [["TESLA"]]],
  ["Porsche", [["PORSCHE"]]],
  ["Ford", [["FORD"]]],
  ["Peugeot", [["PEUGEOT"]]],
  ["Jeep", [["JEEP"]]],
  ["Mitsubishi", [["MITSUBISHI"]]],
  ["Hyundai", [["HYUNDAI"]]],
  ["Smart", [["SMART"]]],
  ["Mazda", [["MAZDA"]]],
  ["Lexus", [["LEXUS"]]],
  ["Isuzu", [["ISUZU"]]],
  ["Jaguar", [["JAGUAR"]]],
  ["Land Rover", [["LAND", "ROVER"], ["LANDROVER"], ["RANGE", "ROVER"]]],
  ["Honda", [["HONDA"]]],
  ["Nissan", [["NISSAN"]]],
  ["MAN", [["MAN"]]],
  ["Alfa Romeo", [["ALFA", "ROMEO"], ["ALFA"]]],
  ["Iveco", [["IVECO"]]],
  ["Citroen", [["CITROEN"]]],
  ["Fiat", [["FIAT"]]],
  ["Subaru", [["SUBARU"]]],
  ["Suzuki", [["SUZUKI"]]],
];

/** Markas bez savas statistikas -> grupas marka (MINI/Alpina = BMW, Cupra = SEAT, Dacia = Renault). */
export const DEALER_FORECAST_MAKE_GROUP: Readonly<Record<string, string>> = {
  MINI: "BMW",
  Alpina: "BMW",
  Cupra: "SEAT",
  Dacia: "Renault",
};

/** VIN WMI -> marka (tikai, ja pasūtījumā nav markas teksta). */
const WMI_MAKE: Readonly<Record<string, string>> = {
  WBA: "BMW", WBS: "BMW", WBY: "BMW", WMW: "MINI",
  WAU: "Audi", WUA: "Audi", TRU: "Audi",
  WDD: "Mercedes-Benz", WDB: "Mercedes-Benz", WDC: "Mercedes-Benz", WDF: "Mercedes-Benz",
  W1K: "Mercedes-Benz", W1N: "Mercedes-Benz", W1V: "Mercedes-Benz",
  WVW: "Volkswagen", WV1: "Volkswagen", WV2: "Volkswagen", WVG: "Volkswagen",
  YV1: "Volvo", YV2: "Volvo", YV3: "Volvo", YV4: "Volvo", LVY: "Volvo", LYV: "Volvo", "7JR": "Volvo",
  TMB: "Skoda", VSS: "SEAT",
  W0L: "Opel", W0V: "Opel",
  VF1: "Renault", VF2: "Renault", VF6: "Renault", VF8: "Renault", UU1: "Dacia", UU3: "Dacia",
  VF3: "Peugeot", VR3: "Peugeot",
  "5YJ": "Tesla", "7SA": "Tesla", LRW: "Tesla", XP7: "Tesla",
  WP0: "Porsche", WP1: "Porsche",
  WF0: "Ford", WF1: "Ford",
  SAL: "Land Rover", SAJ: "Jaguar",
  JTD: "Toyota", JTE: "Toyota", JTM: "Toyota", JTN: "Toyota", SB1: "Toyota", NMT: "Toyota",
  KNA: "Kia", KNE: "Kia", U5Y: "Kia",
  KMH: "Hyundai", TMA: "Hyundai", NLH: "Hyundai",
  JMZ: "Mazda", JMB: "Mitsubishi", JHM: "Honda", SHH: "Honda", SHS: "Honda",
  SJN: "Nissan", JN1: "Nissan", WME: "Smart", ZAR: "Alfa Romeo",
};

/** Markas, kuru Eiropas VIN 10. zīme droši kodē modeļa gadu (izpēte 27.11; BMW/Mercedes - nē). */
const VIN_YEAR_SAFE_MAKES = new Set([
  "Audi", "Volkswagen", "Skoda", "SEAT", "Cupra", "Porsche", "Volvo", "Opel", "Land Rover", "Honda", "Ford",
]);

function normWords(s: string): string[] {
  return s
    .toUpperCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
}

/** Marka no teksta («MERCEDES-BENZ E 220», «VW Golf», «Škoda»); agrākā atbilsme uzvar. */
export function dealerForecastMakeFromText(text: string | null | undefined): string | null {
  const words = normWords(text ?? "");
  if (!words.length) return null;
  let best: { make: string; at: number } | null = null;
  for (const [make, seqs] of MAKE_ALIASES) {
    for (const seq of seqs) {
      for (let i = 0; i + seq.length <= words.length; i++) {
        if (seq.every((w, j) => words[i + j] === w)) {
          if (!best || i < best.at) best = { make, at: i };
          break;
        }
      }
    }
  }
  return best?.make ?? null;
}

export function dealerForecastMakeFromVin(vin: string | null | undefined): string | null {
  const v = (vin ?? "").trim().toUpperCase();
  return v.length >= 3 ? (WMI_MAKE[v.slice(0, 3)] ?? null) : null;
}

/** Gads no teksta («2015-03-12», «12.03.2015», «2015») vai skaitļa. */
export function dealerForecastYearFrom(value: number | string | null | undefined): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 1950 && value <= 2100 ? Math.trunc(value) : null;
  const m = /(?:^|\D)((?:19|20)\d{2})(?:\D|$)/.exec((value ?? "").trim());
  return m ? Number(m[1]) : null;
}

/** Modeļa gads pēc VIN 10. zīmes - tikai markām, kur tas ir drošs (jaunākais iespējamais gads). */
export function dealerForecastYearFromVin(vin: string | null | undefined, make: string | null, now = new Date()): number | null {
  const v = (vin ?? "").trim().toUpperCase();
  if (v.length !== 17 || !make || !VIN_YEAR_SAFE_MAKES.has(make)) return null;
  return vinModelYears(v[9], now)[0] ?? null;
}

export function dealerForecastYearGroup(year: number | null | undefined): DealerForecastYearGroup | null {
  if (year == null || !Number.isFinite(year)) return null;
  if (year <= 2012) return "le2012";
  if (year <= 2016) return "2013-2016";
  if (year <= 2019) return "2017-2019";
  return "2020+";
}

/* ---------------- Dinamiskais agregāts (Blob) ---------------- */

/**
 * Blob agregāts: atslēga `${marka}|${gadu grupa | "all"}|${avots}` -> [ar_datiem, kopā].
 * Marka «?» - nezināma (skaitās tikai avota kopsummā p₀). Bez VIN un personas datiem.
 */
export type DealerCoverageCounts = Readonly<Record<string, DealerCoverageCell>>;

export type DealerCoverageAggregate = {
  v: 1;
  updatedAt: string;
  counts: Record<string, [number, number]>;
  /** Jau ieskaitīto pasūtījumu+avotu jaucējvērtības (16 hex), lai atkārtota ielase neskaitās divreiz. */
  seen: string[];
};

export const DEALER_COVERAGE_SEEN_CAP = 5000;
export const DEALER_COVERAGE_UNKNOWN_MAKE = "?";

export function emptyDealerCoverageAggregate(): DealerCoverageAggregate {
  return { v: 1, updatedAt: "", counts: {}, seen: [] };
}

function cellOf(raw: unknown): [number, number] | null {
  if (!Array.isArray(raw) || raw.length !== 2) return null;
  const a = Number(raw[0]);
  const n = Number(raw[1]);
  if (!Number.isInteger(a) || !Number.isInteger(n) || a < 0 || n < 0 || a > n) return null;
  return [a, n];
}

export function parseDealerCoverageAggregate(raw: unknown): DealerCoverageAggregate {
  const out = emptyDealerCoverageAggregate();
  if (!raw || typeof raw !== "object") return out;
  const o = raw as Record<string, unknown>;
  if (typeof o.updatedAt === "string") out.updatedAt = o.updatedAt;
  if (o.counts && typeof o.counts === "object") {
    for (const [k, v] of Object.entries(o.counts as Record<string, unknown>)) {
      const c = cellOf(v);
      if (c && k.split("|").length === 3) out.counts[k] = c;
    }
  }
  if (Array.isArray(o.seen)) out.seen = o.seen.filter((s): s is string => typeof s === "string" && /^[0-9a-f]{16}$/.test(s)).slice(-DEALER_COVERAGE_SEEN_CAP);
  return out;
}

export function dealerCoverageKey(make: string, group: DealerForecastYearGroup | "all", source: DealerForecastSource): string {
  return `${make}|${group}|${source}`;
}

/**
 * Pieskaita vienu iznākumu (idempotenti pēc `seenId`). Marka - tabulas nosaukums (pēc grupas),
 * vai null (nezināma). Gadu grupa - ja zināma.
 */
export function applyDealerCoverageOutcome(
  agg: DealerCoverageAggregate,
  outcome: {
    seenId: string;
    source: DealerForecastSource;
    make: string | null;
    yearGroup: DealerForecastYearGroup | null;
    hasData: boolean;
    at?: string;
  },
): { next: DealerCoverageAggregate; changed: boolean } {
  if (agg.seen.includes(outcome.seenId)) return { next: agg, changed: false };
  const counts = { ...agg.counts };
  const bump = (key: string) => {
    const [a, n] = counts[key] ?? [0, 0];
    counts[key] = [a + (outcome.hasData ? 1 : 0), n + 1];
  };
  const make = outcome.make || DEALER_COVERAGE_UNKNOWN_MAKE;
  bump(dealerCoverageKey(make, "all", outcome.source));
  if (outcome.make && outcome.yearGroup) bump(dealerCoverageKey(make, outcome.yearGroup, outcome.source));
  const seen = [...agg.seen, outcome.seenId].slice(-DEALER_COVERAGE_SEEN_CAP);
  return { next: { v: 1, updatedAt: outcome.at ?? new Date().toISOString(), counts, seen }, changed: true };
}

/* ---------------- Prognoze ---------------- */

export const DEALER_FORECAST_PRIOR_WEIGHT = 4;
export const DEALER_FORECAST_HIGH = 0.75;
export const DEALER_FORECAST_MEDIUM = 0.45;
export const DEALER_FORECAST_MIN_N = 2;

export function dealerForecastLevel(p: number, n: number): DealerForecastLevel {
  if (n < DEALER_FORECAST_MIN_N) return "nav zināms";
  if (p >= DEALER_FORECAST_HIGH) return "augsta";
  if (p >= DEALER_FORECAST_MEDIUM) return "vidēja";
  return "zema";
}

function smooth(a: number, n: number, p0: number): number {
  return (a + DEALER_FORECAST_PRIOR_WEIGHT * p0) / (n + DEALER_FORECAST_PRIOR_WEIGHT);
}

function addCells(x: DealerCoverageCell | undefined, y: DealerCoverageCell | undefined): [number, number] {
  return [(x?.[0] ?? 0) + (y?.[0] ?? 0), (x?.[1] ?? 0) + (y?.[1] ?? 0)];
}

export type DealerForecastRow = {
  source: DealerForecastSource;
  label: string;
  /** 0..1 (izlīdzināts). */
  p: number;
  level: DealerForecastLevel;
  /** Novērojumi tajā līmenī, no kura ņemts p. */
  n: number;
  /** Ar datiem tajā pašā līmenī. */
  hits: number;
  /** «year» - marka + gadu grupa; «make» - marka; «prior» - tikai avota vidējais (marka nav zināma / nav datu). */
  scope: "year" | "make" | "prior";
};

export type DealerForecast = {
  /** Atpazītā marka (piem. «MINI»); null, ja nav zināma. */
  make: string | null;
  /** Marka, kuras statistika lietota (MINI -> BMW); null, ja nav. */
  statsMake: string | null;
  year: number | null;
  yearGroup: DealerForecastYearGroup | null;
  rows: DealerForecastRow[];
  /** Ieteicamā secība: 1. avots, ja tam nav datu - 2., tad 3. */
  order: DealerForecastSource[];
};

export type DealerForecastInput = {
  make?: string | null;
  /** Markas teksti (CSDD marka, «Marka, modelis» u.c.) - pirmais atpazītais uzvar. */
  makeTexts?: readonly (string | null | undefined)[];
  /** CSDD izlaiduma / 1. reģistrācijas gads; ja nav - VIN 10. zīme (tikai drošām markām). */
  year?: number | string | null;
  vin?: string | null;
  now?: Date;
};

function statsCells(make: string, group: DealerForecastYearGroup | "all", source: DealerForecastSource, dyn: DealerCoverageCounts | null): [number, number] {
  const st = DEALER_FORECAST_STATIC[make];
  const base = group === "all" ? st?.all[source] : st?.years?.[group]?.[source];
  return addCells(base, dyn?.[dealerCoverageKey(make, group, source)]);
}

function hasStats(make: string, dyn: DealerCoverageCounts | null): boolean {
  if (DEALER_FORECAST_STATIC[make]) return true;
  if (!dyn) return false;
  return DEALER_FORECAST_SOURCES.some((s) => (dyn[dealerCoverageKey(make, "all", s)]?.[1] ?? 0) > 0);
}

/** Avota p₀: statiskā kopsumma + visi dinamiskie «all» ieraksti (arī nezināmām markām). */
export function dealerForecastPrior(source: DealerForecastSource, dyn: DealerCoverageCounts | null = null): number {
  let [a, n] = DEALER_FORECAST_STATIC_TOTALS[source];
  if (dyn) {
    for (const [key, cell] of Object.entries(dyn)) {
      const parts = key.split("|");
      if (parts[1] === "all" && parts[2] === source) {
        a += cell[0];
        n += cell[1];
      }
    }
  }
  return n > 0 ? a / n : 0.5;
}

/** Marka no ievades: tiešā marka -> teksti -> VIN WMI (tikai, ja tekstu nav). */
export function resolveDealerForecastMake(input: DealerForecastInput): string | null {
  const direct = dealerForecastMakeFromText(input.make ?? "");
  if (direct) return direct;
  const texts = (input.makeTexts ?? []).map((t) => (t ?? "").trim()).filter(Boolean);
  for (const t of texts) {
    const m = dealerForecastMakeFromText(t);
    if (m) return m;
  }
  if (!texts.length && !(input.make ?? "").trim()) return dealerForecastMakeFromVin(input.vin);
  return null;
}

/** Statistikas marka: pati marka, ja tai ir dati; citādi grupa (MINI -> BMW). */
export function dealerForecastStatsMake(make: string | null, dyn: DealerCoverageCounts | null = null): string | null {
  if (!make) return null;
  if (hasStats(make, dyn)) return make;
  const parent = DEALER_FORECAST_MAKE_GROUP[make];
  if (parent && hasStats(parent, dyn)) return parent;
  return null;
}

/** Ieskaitīšanai (Blob): marka pēc grupas (MINI -> BMW), lai papildina to pašu statistiku, ko UI lasa. */
export function dealerForecastRecordMake(make: string | null): string | null {
  if (!make) return null;
  return DEALER_FORECAST_STATIC[make] ? make : (DEALER_FORECAST_MAKE_GROUP[make] ?? make);
}

/** p atšķirība, ko uzskata par vienādu (tad CheckThisReg pirms auto-records - bez datiem atmaksā). */
const DEALER_FORECAST_TIE = 0.02;

function rankOthers(rows: DealerForecastRow[]): DealerForecastRow[] {
  const known = (r: DealerForecastRow) => (r.level === "nav zināms" ? 0 : 1);
  const tie = (r: DealerForecastRow) => (r.source === "checkthisreg" ? 0 : 1);
  return [...rows].sort((x, y) => {
    if (known(y) !== known(x)) return known(y) - known(x);
    if (Math.abs(y.p - x.p) >= DEALER_FORECAST_TIE) return y.p - x.p;
    return tie(x) - tie(y);
  });
}

/**
 * Ieteicamā secība (izpēte 27.11): OneAuto pirmais (bez datiem netiek iekasēts), izņemot, ja markai
 * OneAuto ir «zema» un kāds cits avots «augsta» (piem. Volvo -> auto-records). Pārējie - pēc p.
 */
function recommendOrder(rows: DealerForecastRow[], makeLevel: Record<DealerForecastSource, DealerForecastLevel>): DealerForecastSource[] {
  const one = rows.find((r) => r.source === "oneauto")!;
  const others = rankOthers(rows.filter((r) => r.source !== "oneauto"));
  const strongOther = others.find((r) => makeLevel[r.source] === "augsta");
  if (makeLevel.oneauto === "zema" && strongOther) {
    return [strongOther.source, "oneauto", ...others.filter((r) => r !== strongOther).map((r) => r.source)];
  }
  return [one.source, ...others.map((r) => r.source)];
}

export function forecastDealerCoverage(input: DealerForecastInput, dyn: DealerCoverageCounts | null = null): DealerForecast {
  const now = input.now ?? new Date();
  const make = resolveDealerForecastMake(input);
  const statsMake = dealerForecastStatsMake(make, dyn);
  const year =
    dealerForecastYearFrom(input.year ?? null) ?? dealerForecastYearFromVin(input.vin, make, now);
  const yearGroup = dealerForecastYearGroup(year);

  const makeLevel = {} as Record<DealerForecastSource, DealerForecastLevel>;
  const rows: DealerForecastRow[] = DEALER_FORECAST_SOURCES.map((source) => {
    const p0 = dealerForecastPrior(source, dyn);
    const label = DEALER_FORECAST_SOURCE_LABEL[source];
    if (!statsMake) {
      makeLevel[source] = "nav zināms";
      return { source, label, p: p0, level: "nav zināms", n: 0, hits: 0, scope: "prior" };
    }
    const [ma, mn] = statsCells(statsMake, "all", source, dyn);
    const pMake = smooth(ma, mn, p0);
    makeLevel[source] = dealerForecastLevel(pMake, mn);
    if (yearGroup) {
      const [ya, yn] = statsCells(statsMake, yearGroup, source, dyn);
      if (yn >= DEALER_FORECAST_MIN_N) {
        const p = smooth(ya, yn, pMake);
        return { source, label, p, level: dealerForecastLevel(p, yn), n: yn, hits: ya, scope: "year" };
      }
    }
    return { source, label, p: pMake, level: makeLevel[source], n: mn, hits: ma, scope: mn > 0 ? "make" : "prior" };
  });
  const order = recommendOrder(rows, makeLevel);
  const sorted = order.map((s) => rows.find((r) => r.source === s)!);
  return { make, statsMake, year, yearGroup, rows: sorted, order };
}

/** Īsā forma: forecast("BMW", 2015) -> rindas (ieteicamajā secībā) + secība. */
export function forecast(make: string | null | undefined, year?: number | string | null, dyn: DealerCoverageCounts | null = null): DealerForecast {
  return forecastDealerCoverage({ make: make ?? "", year: year ?? null }, dyn);
}

/** Nākamais avots pēc OneAuto «datu nav» (pirmais ne-OneAuto ieteicamajā secībā). */
export function dealerForecastNextAfterOneautoNoData(fc: DealerForecast): DealerForecastSource | null {
  return fc.order.find((s) => s !== "oneauto") ?? null;
}

/** Ievade no pasūtījuma avotu blokiem (CSDD API marka + gads, CSDD forma). */
export type DealerForecastBlocksLike = {
  csdd?: {
    makeModel?: string;
    firstRegistration?: string;
    registry?: { data?: { make?: string; year?: string; firstRegistrationIso?: string } };
  } | null;
} | null | undefined;

export function dealerForecastInputFromBlocks(blocks: DealerForecastBlocksLike, vin: string | null | undefined): DealerForecastInput {
  const r = blocks?.csdd?.registry?.data;
  const year =
    dealerForecastYearFrom(r?.year) ??
    dealerForecastYearFrom(r?.firstRegistrationIso) ??
    dealerForecastYearFrom(blocks?.csdd?.firstRegistration) ??
    null;
  return {
    makeTexts: [r?.make ?? "", blocks?.csdd?.makeModel ?? ""].filter((s) => s.trim()),
    year,
    vin: vin ?? "",
  };
}

/* ---------------- Kopējā prognoze (jebkurš avots), izpēte 02.12 ---------------- */

/**
 * Kopējās prognozes līmenis: «tikai kampaņas» - avots parasti dod tikai garantijas/kampaņu ierakstus,
 * «nav pieejams» - markas dati pašlaik nav pieejami (lib/dealer-data-availability.ts).
 */
export type DealerOverallLevel = DealerForecastLevel | "tikai kampaņas" | "nav pieejams";

/** [VIN, ar datiem, tikai kampaņas/garantija, prognoze] */
export type DealerOverallCell = readonly [number, number, number, DealerOverallLevel];

/**
 * Izpēte 02.12.2026 (uzdevumi/dilera-parklajums-prognoze-2026-12-02.csv, ar Dropbox /_PROv auditiem):
 * jebkurš avots (labākais rezultāts VIN). Volvo šeit «zema» - pašreizējo nepieejamību nosaka
 * DEALER_DATA_UNAVAILABLE_MAKES, lai to var ieslēgt atpakaļ vienā vietā.
 */
export const DEALER_COVERAGE_OVERALL: Readonly<
  Record<string, { all: DealerOverallCell; years?: Partial<Record<DealerForecastYearGroup, DealerOverallCell>> }>
> = {
  "BMW": { all: [157, 149, 0, "augsta"], years: { "le2012": [78, 74, 0, "augsta"], "2013-2016": [28, 27, 0, "augsta"], "2017-2019": [23, 23, 0, "augsta"], "2020+": [16, 15, 0, "augsta"] } },
  "Audi": { all: [82, 38, 0, "vidēja"], years: { "le2012": [25, 3, 0, "zema"], "2013-2016": [29, 10, 0, "zema"], "2017-2019": [15, 13, 0, "augsta"], "2020+": [13, 12, 0, "augsta"] } },
  "Mercedes-Benz": { all: [61, 40, 0, "vidēja"], years: { "le2012": [20, 13, 0, "vidēja"], "2013-2016": [11, 9, 0, "augsta"], "2017-2019": [9, 7, 0, "vidēja"], "2020+": [7, 5, 0, "vidēja"] } },
  "Volkswagen": { all: [59, 33, 0, "vidēja"], years: { "le2012": [15, 1, 0, "zema"], "2013-2016": [14, 4, 0, "zema"], "2017-2019": [13, 12, 0, "augsta"], "2020+": [17, 16, 0, "augsta"] } },
  "Volvo": { all: [42, 14, 0, "zema"], years: { "le2012": [18, 5, 0, "zema"], "2013-2016": [8, 4, 0, "zema"], "2017-2019": [7, 4, 0, "zema"], "2020+": [9, 1, 0, "zema"] } },
  "Skoda": { all: [24, 17, 0, "vidēja"], years: { "le2012": [1, 0, 0, "nav zināms"], "2013-2016": [1, 1, 0, "nav zināms"], "2017-2019": [10, 6, 0, "vidēja"], "2020+": [12, 10, 0, "augsta"] } },
  "Opel": { all: [12, 9, 1, "vidēja"], years: { "le2012": [4, 3, 1, "vidēja"], "2013-2016": [1, 0, 0, "nav zināms"], "2017-2019": [4, 3, 0, "vidēja"], "2020+": [3, 3, 0, "augsta"] } },
  "Renault": { all: [12, 10, 0, "augsta"], years: { "le2012": [3, 3, 0, "augsta"], "2013-2016": [1, 1, 0, "nav zināms"], "2017-2019": [2, 2, 0, "augsta"], "2020+": [4, 4, 0, "augsta"] } },
  "Toyota": { all: [11, 6, 0, "vidēja"], years: { "le2012": [2, 0, 0, "zema"], "2013-2016": [3, 2, 0, "vidēja"], "2017-2019": [1, 1, 0, "nav zināms"], "2020+": [3, 3, 0, "augsta"] } },
  "Ford": { all: [9, 3, 0, "zema"], years: { "le2012": [3, 0, 0, "zema"], "2013-2016": [3, 1, 0, "zema"], "2020+": [3, 2, 0, "vidēja"] } },
  "Kia": { all: [9, 3, 2, "zema"], years: { "le2012": [1, 0, 0, "nav zināms"], "2017-2019": [3, 2, 0, "vidēja"], "2020+": [2, 1, 1, "vidēja"] } },
  "Porsche": { all: [5, 3, 0, "vidēja"], years: { "le2012": [2, 1, 0, "vidēja"], "2013-2016": [1, 0, 0, "nav zināms"], "2017-2019": [1, 1, 0, "nav zināms"], "2020+": [1, 1, 0, "nav zināms"] } },
  "Tesla": { all: [5, 0, 0, "zema"], years: { "2017-2019": [1, 0, 0, "nav zināms"] } },
  "Lexus": { all: [4, 2, 0, "vidēja"], years: { "le2012": [2, 1, 0, "vidēja"], "2020+": [1, 1, 0, "nav zināms"] } },
  "Mitsubishi": { all: [4, 0, 0, "zema"], years: { "le2012": [1, 0, 0, "nav zināms"], "2013-2016": [2, 0, 0, "zema"], "2020+": [1, 0, 0, "nav zināms"] } },
  "Peugeot": { all: [4, 2, 1, "vidēja"], years: { "2013-2016": [1, 0, 0, "nav zināms"], "2017-2019": [1, 1, 0, "nav zināms"], "2020+": [1, 1, 0, "nav zināms"] } },
  "Hyundai": { all: [3, 0, 0, "zema"] },
  "Jeep": { all: [3, 3, 0, "augsta"], years: { "le2012": [2, 2, 0, "augsta"], "2013-2016": [1, 1, 0, "nav zināms"] } },
  "Land Rover": { all: [3, 3, 0, "augsta"], years: { "2013-2016": [2, 2, 0, "augsta"], "2017-2019": [1, 1, 0, "nav zināms"] } },
  "SEAT": { all: [3, 3, 0, "augsta"], years: { "2017-2019": [1, 1, 0, "nav zināms"], "2020+": [2, 2, 0, "augsta"] } },
  "Alfa Romeo": { all: [2, 2, 0, "augsta"], years: { "2017-2019": [2, 2, 0, "augsta"] } },
  "Jaguar": { all: [2, 1, 0, "vidēja"], years: { "le2012": [1, 0, 0, "nav zināms"], "2017-2019": [1, 1, 0, "nav zināms"] } },
  "Nissan": { all: [2, 1, 0, "vidēja"], years: { "2017-2019": [2, 1, 0, "vidēja"] } },
  "Smart": { all: [2, 0, 0, "zema"], years: { "le2012": [1, 0, 0, "nav zināms"] } },
  "Citroen": { all: [1, 1, 0, "nav zināms"] },
  "Honda": { all: [1, 0, 0, "nav zināms"], years: { "2013-2016": [1, 0, 0, "nav zināms"] } },
  "Isuzu": { all: [1, 0, 0, "nav zināms"], years: { "2017-2019": [1, 0, 0, "nav zināms"] } },
  "Iveco": { all: [1, 0, 0, "nav zināms"], years: { "2020+": [1, 0, 0, "nav zināms"] } },
  "MAN": { all: [1, 0, 0, "nav zināms"] },
  "Mazda": { all: [1, 1, 0, "nav zināms"], years: { "2013-2016": [1, 1, 0, "nav zināms"] } },
};

export type DealerOverallForecast = {
  make: string;
  level: DealerOverallLevel;
  /** «year» - marka + gadu grupa; «make» - tikai marka. */
  scope: "year" | "make";
  n: number;
  hits: number;
  yearGroup: DealerForecastYearGroup | null;
};

/** Kopējā prognoze markai/gadam (gadu grupa, ja tai ir zināms līmenis; citādi marka). Nav tabulā -> null. */
export function dealerOverallForecast(make: string | null | undefined, year: number | null | undefined): DealerOverallForecast | null {
  if (!make) return null;
  const statsMake = DEALER_COVERAGE_OVERALL[make] ? make : DEALER_FORECAST_MAKE_GROUP[make];
  const row = statsMake ? DEALER_COVERAGE_OVERALL[statsMake] : undefined;
  if (!row) return null;
  const yearGroup = dealerForecastYearGroup(year ?? null);
  const yc = yearGroup ? row.years?.[yearGroup] : undefined;
  if (yc && yc[3] !== "nav zināms") {
    return { make, level: yc[3], scope: "year", n: yc[0], hits: yc[1], yearGroup };
  }
  return { make, level: row.all[3], scope: "make", n: row.all[0], hits: row.all[1], yearGroup };
}
