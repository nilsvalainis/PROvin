/**
 * 02.12.2026 (Nils): odometra korekcijas aprēķins pierādītai manipulācijai > 20 000 km.
 *
 * Deterministisks (kods, ne AI). Strādā tikai uz kritumu, ko nobraukuma tabula klasificē kā `rollback`
 * (ne ievades kļūda, ne viena avota izlēcējs, ne sludinājums, ne novecojis dokuments) un ko operators nav atcēlis.
 *
 * - Pierādāmā korekcija = augstākais derīgais rādījums pirms krituma - pirmais rādījums pēc krituma.
 * - Aprēķinātā (nepierādāmā) korekcija (Nils 02.12, B) = vidējā gada intensitāte pirms krituma (min. 2 gadi,
 *   min. 3 rādījumi) x laiks no augstākā rādījuma līdz pirmajam rādījumam pēc krituma (posms bez rādījumiem, kurā
 *   auto brauca, bet nobraukums nav fiksēts). Noapaļo līdz 1 000 km, viens skaitlis ar «~».
 *   Tā ir datu interpretācija, nevis pierādījums.
 *   Tikai, ja šis posms ir vismaz 6 mēneši (Nils 03.12); īsākā posmā - tikai pierādāmā. Posmu ierobežo līdz
 *   24 mēnešiem (Nils 03.12): aprēķinātā = intensitāte x min(posms, 24 mēn.).
 * - Aplēstais faktiskais nobraukums = pēdējais rādījums + pierādāmā + aprēķinātā.
 *
 * Teksts klientam bez avotu nosaukumiem (avotus nobraukuma komentārā jau nosauc krituma teikums).
 */
import {
  applyOdometerAnomalyOverrides,
  classifyOdometerAnomalies,
  type ClassifiedOdometerAnomaly,
  type OdometerAnomalyOverride,
} from "@/lib/odometer-anomaly-classify";
import { MILES_TO_KM } from "@/lib/miles-to-km";
import {
  analyzeUnifiedMileageAnomalies,
  isListingMileageSource,
  parseMileageDateForSort,
  parseOdometerKm,
  prepareUnifiedMileageDisplayRows,
  sortMileageChronological,
  type UnifiedMileageRow,
} from "@/lib/unified-mileage";

/** Nila slieksnis: korekciju rēķina tikai, ja pierādāmā daļa ir lielāka par šo. */
export const ODOMETER_CORRECTION_MIN_PROVABLE_KM = 20_000;
/** Aprēķinātajai daļai vajag vismaz tik ilgu vēsturi pirms krituma ... */
export const ODOMETER_CORRECTION_MIN_HISTORY_YEARS = 2;
/** ... un vismaz tik daudz rādījumu šajā periodā (ieskaitot augstāko). */
export const ODOMETER_CORRECTION_MIN_HISTORY_READINGS = 3;
/** Aprēķinātās daļas un intensitātes noapaļošana. */
export const ODOMETER_CORRECTION_ROUND_KM = 1_000;
/**
 * 03.12 (Nils): aprēķināto (provizorisko) daļu rēķina tikai, ja posms starp rādījumu pirms krituma un pirmo rādījumu
 * pēc krituma ir vismaz tik mēnešu. Īsākā posmā rāda tikai pierādīto korekciju (komentārs, faktu lapa un PDF vienādi).
 */
export const ODOMETER_CORRECTION_MIN_GAP_MONTHS = 6;
/** PDF provizoriskās korekcijas un intensitātes km/mēn. noapaļošana. */
export const ODOMETER_CORRECTION_PDF_ROUND_KM = 100;
/** 03.12 (Nils): aprēķinātajā daļā posmu bez rādījumiem ņem ne vairāk kā 24 mēnešus (garāks posms netiek ekstrapolēts). */
export const ODOMETER_CORRECTION_MAX_GAP_MONTHS = 24;
/** Kritums, kura attiecība ~ 1,609, var būt jūdzes / km sajaukums - korekciju nerēķina. */
const MILES_RATIO_TOLERANCE = 0.02;

const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

export const ODOMETER_CORRECTION_FACTS_HEADER = "Odometra korekcija (deterministisks aprēķins)";
export const ODOMETER_CORRECTION_INTERPRETATION_NOTE = "Tā ir datu interpretācija, nevis pierādījums.";

export type OdometerCorrectionPoint = { date: string; km: number; source: string };

export type OdometerCorrectionEstimate = {
  /** Kāpēc aprēķinātās daļas nav (`null`, ja ir). */
  skippedReason: null | "short_gap" | "short_history" | "few_readings" | "no_rate" | "too_small" | "multiple_drops";
  /** Vidējā intensitāte pirms krituma, km gadā (neapaļota). */
  ratePerYearKm: number | null;
  /** Intensitātes periods: bāzes rādījums -> augstākais rādījums. */
  rateFrom: OdometerCorrectionPoint | null;
  rateYears: number | null;
  rateReadings: number;
  /** Gadi no augstākā rādījuma līdz pirmajam rādījumam pēc krituma (posms bez rādījumiem). */
  gapYears: number;
  /** Aprēķinā izmantotais posms: min(`gapYears`, 24 mēn.). */
  countedGapYears: number;
  /** Aprēķinātā korekcija = intensitāte x `countedGapYears`, noapaļota līdz 1 000 km; 0, ja nav. */
  estimatedKm: number;
};

export type OdometerCorrection = {
  /** Augstākais derīgais rādījums pirms krituma. */
  high: OdometerCorrectionPoint;
  /** Pirmais rādījums pēc krituma. */
  firstAfter: OdometerCorrectionPoint;
  /** Pēdējais rādījums (aplēses bāze). */
  last: OdometerCorrectionPoint;
  /** Lielākais kritums, mērīts pret augstāko rādījumu tajā pašā secībā. */
  provableKm: number;
  /** 23.12: pārējo lielo kritumu summa (katrs savā secībā) - ieskaitīta faktiskajā nobraukumā. */
  otherDropsKm?: number;
  estimate: OdometerCorrectionEstimate;
  /** Pēdējais + pierādāmā + aprēķinātā (aprēķinātā daļa noapaļota, kopsumma noapaļota līdz 1 000, ja ir aprēķinātā). */
  estimatedActualKm: number;
  /** Vairāk nekā viens kritums > 20 000 km - aprēķināto daļu nerāda (nav viennozīmīgas bāzes). */
  multipleDrops: boolean;
};

type Pt = { row: UnifiedMileageRow; km: number; t: number };

function pointOf(p: Pt): OdometerCorrectionPoint {
  const r = p.row as UnifiedMileageRow & { sourceLabels?: string[] };
  return { date: p.row.date, km: p.km, source: r.sourceLabels?.join(" + ") ?? p.row.sourceLabel };
}

function roundTo(n: number, step: number): number {
  return Math.round(n / step) * step;
}

function looksLikeMilesMix(highKm: number, afterKm: number, high: UnifiedMileageRow, after: UnifiedMileageRow): boolean {
  if (high.unit === "mi" || after.unit === "mi") return true;
  if (afterKm <= 0) return false;
  return Math.abs(highKm / afterKm - MILES_TO_KM) / MILES_TO_KM <= MILES_RATIO_TOLERANCE;
}

/** Faktu lapas apstiprināts kritums (forenzika + tabula) - sākuma un beigu km. */
export type ConfirmedOdometerDrop = { fromKm: number; toKm: number };

/** `isConfirmedDrop` no apstiprināto kritumu saraksta (sakrīt sākuma vai beigu km) - faktu lapa un PDF vienādi. */
export function isConfirmedOdometerDrop(
  drops: readonly ConfirmedOdometerDrop[],
): (a: ClassifiedOdometerAnomaly) => boolean {
  return (a) => drops.some((b) => b.toKm === a.toKm || b.fromKm === a.fromKm);
}

export type ComputeOdometerCorrectionOptions = {
  /** Operatora lēmumi (atceltais kritums korekciju nedod). */
  overrides?: OdometerAnomalyOverride[] | null;
  /** Papildu filtrs (piem. tikai faktu lapas „Kritums”, kas sakrīt ar forenziku). */
  isConfirmedDrop?: (a: ClassifiedOdometerAnomaly) => boolean;
  /** Jaunākais apstiprinātais rādījums (tas pats, ko rāda PDF un faktu lapa); citādi jaunākais derīgais. */
  latest?: { date: string; km: number; source?: string } | null;
};

/**
 * Odometra korekcija pierādītai manipulācijai > 20 000 km. `null`, ja tādas nav.
 * `rows` - savāktās nobraukuma rindas (tās pašas, ko tabulai; funkcija pati apvieno kā tabula).
 */
export function computeOdometerCorrection(
  rows: UnifiedMileageRow[],
  opts: ComputeOdometerCorrectionOptions = {},
): OdometerCorrection | null {
  const display = prepareUnifiedMileageDisplayRows(rows);
  const rollbacks = applyOdometerAnomalyOverrides(classifyOdometerAnomalies(display), opts.overrides).filter(
    (a) => a.class === "rollback" && (opts.isConfirmedDrop ? opts.isConfirmedDrop(a) : true),
  );
  if (rollbacks.length === 0) return null;

  const analysis = analyzeUnifiedMileageAnomalies(display);
  const excluded = (r: UnifiedMileageRow) =>
    analysis.chartExcludeSourceOrders.has(r.sourceOrder) ||
    analysis.dataEntryErrorSourceOrders.has(r.sourceOrder) ||
    analysis.staleDocumentSourceOrders.has(r.sourceOrder) ||
    (analysis.typoSpikeSourceOrders?.has(r.sourceOrder) ?? false) ||
    isListingMileageSource(r) ||
    r.visitOdometer === true;
  const pts: Pt[] = [];
  for (const r of sortMileageChronological(display)) {
    const km = parseOdometerKm(r.odometer);
    if (km == null || !Number.isFinite(r.sortableTime) || excluded(r)) continue;
    pts.push({ row: r, km, t: r.sortableTime });
  }

  type Cand = { high: Pt; after: Pt; provable: number };
  const cands: Cand[] = [];
  // 23.12 (BMW 530d): augstāko rādījumu meklē TAJĀ secībā - no iepriekšējā krituma, ne no visas vēstures. Citādi otrs
  // kritums (169 214 -> 17 168) tika mērīts pret 282 000 km pirms jau konstatētas korekcijas.
  let segmentStart = Number.NEGATIVE_INFINITY;
  let previousHigh: Pt | null = null;
  const drops = rollbacks
    .map((a) => pts.find((p) => p.row.sourceOrder === a.sourceOrder))
    .filter((p): p is Pt => p != null)
    .sort((a, b) => a.t - b.t);
  for (const after of drops) {
    let high: Pt | null = null;
    for (const p of pts) {
      if (p.t >= after.t) break;
      if (p.t >= segmentStart && (!high || p.km >= high.km)) high = p;
    }
    segmentStart = after.t;
    if (!high) continue;
    // Secība starpā atgriezusies vecajā līmenī (avoti mijas) - tas ir tas pats kritums, nevis vēl viens.
    const sameLevel: boolean = previousHigh != null && high.km >= previousHigh.km;
    previousHigh = high;
    const provable = high.km - after.km;
    if (provable <= ODOMETER_CORRECTION_MIN_PROVABLE_KM) continue;
    if (looksLikeMilesMix(high.km, after.km, high.row, after.row)) continue;
    if (sameLevel) {
      const last = cands[cands.length - 1];
      if (last && last.provable >= provable) continue;
      cands.pop();
    }
    cands.push({ high, after, provable });
  }
  if (cands.length === 0) return null;
  const best = cands.reduce((m, c) => (c.provable > m.provable ? c : m));
  const multipleDrops = cands.length > 1;
  const otherDropsKm = cands.reduce((n, c) => n + c.provable, 0) - best.provable;

  // Pēdējais rādījums: jaunākais apstiprinātais (ja dots un pēc krituma), citādi jaunākais derīgais.
  const after = best.after;
  let last: Pt = pts.filter((p) => p.t >= after.t).reduce((m, p) => (p.t > m.t || (p.t === m.t && p.km > m.km) ? p : m), after);
  if (opts.latest) {
    const lt = parseMileageDateForSort(opts.latest.date);
    if (Number.isFinite(lt) && lt >= after.t && opts.latest.km >= after.km) {
      last = {
        row: { ...last.row, date: opts.latest.date, sourceLabel: opts.latest.source ?? last.row.sourceLabel },
        km: opts.latest.km,
        t: lt,
      };
    }
  }

  const high = best.high;
  const gapYears = Math.max(0, (after.t - high.t) / YEAR_MS);
  const estimate: OdometerCorrectionEstimate = {
    skippedReason: null,
    ratePerYearKm: null,
    rateFrom: null,
    rateYears: null,
    rateReadings: 0,
    gapYears,
    countedGapYears: Math.min(gapYears, ODOMETER_CORRECTION_MAX_GAP_MONTHS / 12),
    estimatedKm: 0,
  };

  // Intensitāte "līdzīgā periodā": tikpat garš periods pirms augstākā rādījuma kā posms bez rādījumiem (min. 2 gadi).
  const before = pts.filter((p) => p.t <= high.t);
  const windowMs = Math.max(ODOMETER_CORRECTION_MIN_HISTORY_YEARS, gapYears) * YEAR_MS;
  const windowStart = high.t - windowMs;
  const atOrBefore = before.filter((p) => p.t <= windowStart);
  const base = atOrBefore.length > 0 ? atOrBefore[atOrBefore.length - 1]! : before[0];
  if (gapYears * 12 < ODOMETER_CORRECTION_MIN_GAP_MONTHS) {
    estimate.skippedReason = "short_gap";
  } else if (!base || base === high) {
    estimate.skippedReason = "short_history";
  } else {
    const years = (high.t - base.t) / YEAR_MS;
    const readings = before.filter((p) => p.t >= base.t).length;
    estimate.rateFrom = pointOf(base);
    estimate.rateYears = years;
    estimate.rateReadings = readings;
    const rate = years > 0 ? (high.km - base.km) / years : 0;
    if (years < ODOMETER_CORRECTION_MIN_HISTORY_YEARS) estimate.skippedReason = "short_history";
    else if (readings < ODOMETER_CORRECTION_MIN_HISTORY_READINGS) estimate.skippedReason = "few_readings";
    else if (!(rate > 0)) estimate.skippedReason = "no_rate";
    else {
      estimate.ratePerYearKm = rate;
      const hidden = roundTo(rate * estimate.countedGapYears, ODOMETER_CORRECTION_ROUND_KM);
      if (multipleDrops || hidden < ODOMETER_CORRECTION_ROUND_KM) {
        estimate.skippedReason = multipleDrops ? "multiple_drops" : "too_small";
      } else {
        estimate.estimatedKm = hidden;
      }
    }
  }

  const sum = last.km + best.provable + otherDropsKm + estimate.estimatedKm;
  return {
    high: pointOf(high),
    firstAfter: pointOf(after),
    last: pointOf(last),
    provableKm: best.provable,
    ...(otherDropsKm > 0 ? { otherDropsKm } : {}),
    estimate,
    estimatedActualKm: estimate.estimatedKm > 0 ? roundTo(sum, ODOMETER_CORRECTION_ROUND_KM) : sum,
    multipleDrops,
  };
}

/** Posms bez rādījumiem garāks par 24 mēn. - aprēķinātajā daļā ņemti tikai 24 mēn. */
export function odometerCorrectionGapCapped(e: Pick<OdometerCorrectionEstimate, "gapYears" | "countedGapYears">): boolean {
  return e.countedGapYears < e.gapYears - 1e-9;
}

function kmLv(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function yearOf(date: string): string {
  const m = date.match(/(\d{4})\s*$/) ?? date.match(/^(\d{4})/);
  return m ? m[1]! : date;
}

/**
 * Klienta teksts (latviski, tikai km, īsā defise, bez avotu nosaukumiem). Nobraukuma komentārā to ieliek burtiski
 * kā atsevišķu rindkopu - skaitļus AI nepārrēķina.
 */
export function formatOdometerCorrectionClientTextLv(c: OdometerCorrection): string {
  const parts: string[] = [
    `Pierādāmā odometra korekcija: vismaz ${kmLv(c.provableKm)} km (augstākais rādījums pirms krituma ${kmLv(c.high.km)} km ${c.high.date}, pirmais rādījums pēc krituma ${kmLv(c.firstAfter.km)} km ${c.firstAfter.date}).`,
  ];
  const e = c.estimate;
  if (e.estimatedKm > 0 && e.ratePerYearKm != null && e.rateFrom) {
    const rate = Math.max(ODOMETER_CORRECTION_ROUND_KM, roundTo(e.ratePerYearKm, ODOMETER_CORRECTION_ROUND_KM));
    const y1 = yearOf(e.rateFrom.date);
    const y2 = yearOf(c.high.date);
    parts.push(
      `Aprēķinātā korekcija: vēl ~${kmLv(e.estimatedKm)} km. Pirms krituma auto vidēji nobrauca ~${kmLv(rate)} km gadā (${y1 === y2 ? y1 : `${y1}-${y2}`}); ${
        odometerCorrectionGapCapped(e)
          ? `laiks no ${c.high.date} līdz ${c.firstAfter.date}, par kuru rādījumu nav, ir ${Math.round(e.gapYears * 12)} mēneši - aprēķinā ņemti ne vairāk kā ${ODOMETER_CORRECTION_MAX_GAP_MONTHS} mēneši, ar šādu intensitāti tas ir ~${kmLv(e.estimatedKm)} km.`
          : `laikā no ${c.high.date} līdz ${c.firstAfter.date}, par kuru rādījumu nav, ar šādu intensitāti auto būtu nobraucis ~${kmLv(e.estimatedKm)} km.`
      } ${ODOMETER_CORRECTION_INTERPRETATION_NOTE}`,
    );
    parts.push(
      `Aplēstais faktiskais nobraukums: ~${kmLv(c.estimatedActualKm)} km (pēdējais rādījums ${kmLv(c.last.km)} km + pierādāmā korekcija ${kmLv(c.provableKm)} km + aprēķinātā ~${kmLv(e.estimatedKm)} km).`,
    );
  } else {
    parts.push(
      `Aplēstais faktiskais nobraukums: vismaz ${kmLv(c.estimatedActualKm)} km (pēdējais rādījums ${kmLv(c.last.km)} km + pierādāmā korekcija ${kmLv(c.provableKm)} km${c.otherDropsKm ? ` + citi fiksētie samazinājumi ${kmLv(c.otherDropsKm)} km` : ""}).`,
    );
  }
  return parts.join(" ");
}

/** Kanonisko faktu rindas AI uzvednei (iekšēji ar avotiem; klienta teksts gatavs pārkopēšanai). */
export function formatOdometerCorrectionFactLines(c: OdometerCorrection): string[] {
  const e = c.estimate;
  const lines = [
    `${ODOMETER_CORRECTION_FACTS_HEADER} - skaitļus NEPĀRRĒĶINI:`,
    `- Pierādāmā: ${kmLv(c.provableKm)} km = augstākais pirms krituma ${c.high.date} ${kmLv(c.high.km)} km (${c.high.source}) - pirmais pēc krituma ${c.firstAfter.date} ${kmLv(c.firstAfter.km)} km (${c.firstAfter.source})`,
  ];
  if (e.estimatedKm > 0 && e.ratePerYearKm != null && e.rateFrom && e.rateYears != null) {
    lines.push(
      `- Aprēķinātā (nav pierādāma): ~${kmLv(e.estimatedKm)} km = ${kmLv(e.ratePerYearKm)} km gadā (${e.rateFrom.date} ${kmLv(e.rateFrom.km)} km -> ${c.high.date}, ${e.rateYears.toFixed(1)} g., ${e.rateReadings} rādījumi) x ${e.countedGapYears.toFixed(2)} g. (${c.high.date} -> ${c.firstAfter.date}, posms bez rādījumiem${odometerCorrectionGapCapped(e) ? ` ${e.gapYears.toFixed(2)} g., ņemti max ${ODOMETER_CORRECTION_MAX_GAP_MONTHS} mēn.` : ""})`,
    );
  } else {
    lines.push("- Aprēķinātā: nav (par maz datu pirms krituma vai posms bez rādījumiem par īsu) - to NERAKSTI");
  }
  lines.push(
    `- Aplēstais faktiskais nobraukums: ${e.estimatedKm > 0 ? "~" : "vismaz "}${kmLv(c.estimatedActualKm)} km (pēdējais ${c.last.date} ${kmLv(c.last.km)} km)`,
  );
  lines.push(
    `- Nobraukuma komentārā šo tekstu ieliec BURTISKI kā atsevišķu rindkopu uzreiz pēc krituma teikuma (citos laukos neatkārto): «${formatOdometerCorrectionClientTextLv(c)}»`,
  );
  return lines;
}

/** Visi skaitļi, ko validators drīkst redzēt tekstā (nav rādījumi, bet deterministisks aprēķins). */
export function odometerCorrectionKms(c: OdometerCorrection | null | undefined): number[] {
  if (!c) return [];
  const e = c.estimate;
  return [
    c.provableKm,
    c.estimatedActualKm,
    c.high.km,
    c.firstAfter.km,
    c.last.km,
    ...(c.otherDropsKm ? [c.otherDropsKm, c.provableKm + c.otherDropsKm] : []),
    ...(e.estimatedKm > 0 ? [e.estimatedKm] : []),
    ...(e.ratePerYearKm != null ? [roundTo(e.ratePerYearKm, ODOMETER_CORRECTION_ROUND_KM)] : []),
  ];
}

/** Īsais teikums kopsavilkumam: VIENS skaitlis par faktisko nobraukumu, blakus sludinājumā norādītajam. */
export function odometerActualKmSentenceLv(c: OdometerCorrection, listingKm?: number | null): string {
  const actual = kmLv(roundTo(c.estimatedActualKm, ODOMETER_CORRECTION_ROUND_KM));
  const shown = listingKm != null && listingKm < c.estimatedActualKm ? `sludinājumā norādītie ${kmLv(listingKm)} km` : `odometra rādītie ${kmLv(c.last.km)} km`;
  return `Faktiskais nobraukums ir ${c.estimate.estimatedKm > 0 ? "aptuveni" : "vismaz ap"} ${actual} km, nevis ${shown}.`;
}

export type OdometerCorrectionProvisional = {
  /** Pierādāmā + aprēķinātā, noapaļota līdz 100 km (PDF «Provizoriski ≈»). */
  totalKm: number;
  /** Intensitāte pirms krituma, km mēnesī, noapaļota līdz 100 km. */
  ratePerMonthKm: number;
};

/**
 * PDF «Nobraukuma vēsture» provizoriskā korekcija - tie paši skaitļi, ko komentārā (pierādāmā + aprēķinātā), bez
 * jaunas formulas. `null`, ja aprēķinātās daļas nav (posms < 6 mēn., par maz vēstures, vairāki lieli kritumi u.c.).
 */
export function odometerCorrectionProvisional(c: OdometerCorrection | null | undefined): OdometerCorrectionProvisional | null {
  const e = c?.estimate;
  if (!c || !e || e.estimatedKm <= 0 || e.ratePerYearKm == null) return null;
  return {
    totalKm: roundTo(c.provableKm + e.estimatedKm, ODOMETER_CORRECTION_PDF_ROUND_KM),
    ratePerMonthKm: Math.max(ODOMETER_CORRECTION_PDF_ROUND_KM, roundTo(e.ratePerYearKm / 12, ODOMETER_CORRECTION_PDF_ROUND_KM)),
  };
}
