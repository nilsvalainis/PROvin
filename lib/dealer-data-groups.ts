/**
 * Dīlera datu grupas: no pēdējo 90 dienu darbiem pa markai un gada posmam saskaita «ir dati / nav datu».
 * Tikai iekšējai lietošanai (admina statistika, pirmdienas e-pasts) - pārdošanu nebloķē un klientam nerāda.
 * Tīrs modulis (bez I/O). Nolasīšana: lib/dealer-data-groups-load.ts.
 */
import {
  DEALER_FORECAST_YEAR_GROUP_LABEL,
  DEALER_FORECAST_YEAR_GROUPS,
  dealerForecastYearGroup,
  type DealerForecastYearGroup,
} from "@/lib/dealer-coverage-forecast";
import { dealerDataJobHistoryReady, type DealerDataJob } from "@/lib/dealer-data-job-types";

export const DEALER_GROUPS_WINDOW_DAYS = 90;
/** Grupu iezīmē no 5 gadījumiem un tikai, ja bez datiem ir VAIRĀK nekā 80 %. */
export const DEALER_GROUPS_MIN_CASES = 5;
export const DEALER_GROUPS_NO_DATA_SHARE = 0.8;

const DAY_MS = 24 * 60 * 60 * 1000;

/** `data` = ir dati, `none` = avots apstiprināja, ka datu nav, `open` = vēl nav iznākuma (neskaita). */
export type DealerOutcome = "data" | "none" | "open";

/** Viens darbs indeksā. Bez VIN un personas datiem (`k` - VIN jaucējvērtība). */
export type DealerOutcomeEntry = {
  /** Darba faila versija: kamēr tā nemainās, failu vairs nelasa. */
  v: string;
  /** Darba izveides laiks (ISO). */
  at: string;
  k: string;
  make: string | null;
  year: number | null;
  r: DealerOutcome;
  /** Nauda atgriezta. */
  refunded?: true;
};

export type DealerOutcomeIndex = {
  v: 1;
  updatedAt: string;
  /** Cik mainītu darbu vēl nav nolasīti (pirmajā palaišanā to ir vairāk, nekā nolasa vienā reizē). */
  pending: number;
  entries: Record<string, DealerOutcomeEntry>;
};

export function emptyDealerOutcomeIndex(): DealerOutcomeIndex {
  return { v: 1, updatedAt: "", pending: 0, entries: {} };
}

export function parseDealerOutcomeIndex(raw: unknown): DealerOutcomeIndex {
  const o = raw as Partial<DealerOutcomeIndex> | null;
  if (!o || typeof o !== "object" || o.v !== 1 || !o.entries || typeof o.entries !== "object") return emptyDealerOutcomeIndex();
  const entries: Record<string, DealerOutcomeEntry> = {};
  for (const [id, e] of Object.entries(o.entries)) {
    if (!e || typeof e !== "object" || typeof e.v !== "string" || !Number.isFinite(Date.parse(e.at))) continue;
    if (e.r !== "data" && e.r !== "none" && e.r !== "open") continue;
    entries[id] = {
      v: e.v,
      at: e.at,
      k: typeof e.k === "string" ? e.k : "",
      make: typeof e.make === "string" && e.make ? e.make : null,
      year: typeof e.year === "number" && Number.isFinite(e.year) ? e.year : null,
      r: e.r,
      ...(e.refunded === true ? { refunded: true as const } : {}),
    };
  }
  return {
    v: 1,
    updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : "",
    pending: typeof o.pending === "number" && o.pending > 0 ? Math.trunc(o.pending) : 0,
    entries,
  };
}

/** Tehniska kļūda vai «Nav VIN» nav «datu nav» - tādus darbus statistikā neskaita. */
export function dealerOutcomeOfJob(job: Pick<DealerDataJob, "status" | "error">): DealerOutcome {
  if (job.status === "no_data") return "none";
  return dealerDataJobHistoryReady(job) ? "data" : "open";
}

export function isWithinDealerGroupsWindow(atMs: number, nowMs: number): boolean {
  return Number.isFinite(atMs) && nowMs - atMs <= DEALER_GROUPS_WINDOW_DAYS * DAY_MS;
}

export type DealerDataGroup = {
  make: string | null;
  yearGroup: DealerForecastYearGroup | null;
  withData: number;
  noData: number;
  total: number;
  /** Bez datiem, 0..1. */
  noDataShare: number;
  flagged: boolean;
};

export function buildDealerDataGroups(
  entries: Iterable<Pick<DealerOutcomeEntry, "at" | "make" | "year" | "r">>,
  nowMs: number,
): DealerDataGroup[] {
  const by = new Map<string, DealerDataGroup>();
  for (const e of entries) {
    if (e.r === "open" || !isWithinDealerGroupsWindow(Date.parse(e.at), nowMs)) continue;
    const yearGroup = e.make ? dealerForecastYearGroup(e.year) : null;
    const key = `${e.make ?? ""}|${yearGroup ?? ""}`;
    const g = by.get(key) ?? { make: e.make, yearGroup, withData: 0, noData: 0, total: 0, noDataShare: 0, flagged: false };
    if (e.r === "none") g.noData += 1;
    else g.withData += 1;
    by.set(key, g);
  }
  const yearRank = (g: DealerDataGroup) => (g.yearGroup ? DEALER_FORECAST_YEAR_GROUPS.indexOf(g.yearGroup) : 99);
  return [...by.values()]
    .map((g) => {
      const total = g.withData + g.noData;
      // Veseli skaitļi: 4 no 5 ir tieši 80 % (neiezīmē), bez peldošā komata kļūdas.
      const over = g.noData * 100 > total * Math.round(DEALER_GROUPS_NO_DATA_SHARE * 100);
      return {
        ...g,
        total,
        noDataShare: g.noData / total,
        // Bez markas vai gada tas nav posms, par ko var lemt.
        flagged: Boolean(g.make && g.yearGroup) && total >= DEALER_GROUPS_MIN_CASES && over,
      };
    })
    .sort(
      (a, b) =>
        Number(b.flagged) - Number(a.flagged) ||
        b.noData - a.noData ||
        b.noDataShare - a.noDataShare ||
        (a.make ?? "").localeCompare(b.make ?? "", "lv") ||
        yearRank(a) - yearRank(b),
    );
}

/** Kur datu visbiežāk nav (e-pasta rindai): zināma marka un gads, vismaz viens gadījums bez datiem. */
export function topNoDataGroups(groups: readonly DealerDataGroup[], limit = 3): DealerDataGroup[] {
  return groups
    .filter((g) => g.make && g.yearGroup && g.noData > 0)
    .sort((a, b) => b.noData - a.noData || b.noDataShare - a.noDataShare)
    .slice(0, limit);
}

export function dealerDataGroupLabel(g: Pick<DealerDataGroup, "make" | "yearGroup">): string {
  if (!g.make) return "Marka nav zināma";
  return `${g.make} ${g.yearGroup ? DEALER_FORECAST_YEAR_GROUP_LABEL[g.yearGroup] : "(gads nav zināms)"}`;
}
