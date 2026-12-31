/**
 * PDF «Nobraukuma vēsture» - maketa v4 variants A (Nila «jā» 03.12):
 * sarkans brīdinājums tikai krituma gadījumā, 4 skaitļi, viens grafiks ar gadu asi, divkolonnu tabula ar starpību.
 *
 * Šeit tikai aprēķini un grafika SVG (bez HTML čaulas) - lai tos var pārbaudīt atsevišķi.
 * Kritumi = `classifyOdometerAnomalies` klase `rollback` ar operatora lēmumiem (tā pati, ko rāda admin),
 * ievades kļūdas = `detectPdfOdometerEntryErrors`, novecojuši dokumenti / sludinājums zem fiksētā / vizītes odometrs =
 * `analyzeUnifiedMileageAnomalies`.
 */
import {
  applyOdometerAnomalyOverrides,
  classifyOdometerAnomalies,
  type ClassifiedOdometerAnomaly,
  type OdometerAnomalyOverride,
} from "@/lib/odometer-anomaly-classify";
import {
  computeOdometerCorrection,
  isConfirmedOdometerDrop,
  odometerCorrectionProvisional,
  type ConfirmedOdometerDrop,
  type OdometerCorrectionProvisional,
} from "@/lib/odometer-correction-estimate";
import { mileageRowDisplayCountry } from "@/lib/mileage-row-country";
import { pdfOdometerEntryErrorSourceOrders } from "@/lib/pdf-odometer-entry-errors";
import {
  analyzeUnifiedMileageAnomalies,
  isListingMileageSource,
  parseChartOdometerKm,
  parseOdometerKm,
  sortMileageChronological,
  type UnifiedMileageAnomalyAnalysis,
  type UnifiedMileageRow,
} from "@/lib/unified-mileage";

export type PdfMileageHistoryModel = {
  analysis: UnifiedMileageAnomalyAnalysis;
  /** Kritumi (rollback, operatora neatcelti), hronoloģiski. Brīdinājums augšā = tieši šie + `activeListingBelow`. */
  drops: ClassifiedOdometerAnomaly[];
  dropOrders: Set<number>;
  /** „Sludinājumā mazāk” (operatora neatcelti, ne izolēti izlēcēji). */
  activeListingBelow: ClassifiedOdometerAnomaly[];
  activeListingOrders: Set<number>;
  entryErrorOrders: Set<number>;
  /** Dzeltenīgas rindas (grafikā nav): dokumenta datums, atcelts karogs, mēneša precizitāte, vizītes odometrs. */
  warnOrders: Set<number>;
  /** Līnijas punkti (hronoloģiski). */
  lineOrders: Set<number>;
  /** Starpība pret iepriekšējo rādījumu (līnija vai kritums, km); nav - pirmajam vai ievades kļūdai. */
  diffBySourceOrder: Map<number, number>;
};

/**
 * Rādījums, kura datums avotā ir tikai mēnesis (carVertical / CheckCar / AutoDNA «12.2021» -> 01.12.2021) un km bieži
 * noapaļoti - pret precīzu dīlera / CSDD dienu tas nav kārtojams līdz dažiem simtiem km.
 */
function isMonthPrecisionReading(r: UnifiedMileageRow): boolean {
  if (r.datePrecision === "month") return true;
  return (
    /carvertical|autodna|checkcar|izsoļu portālu arhīvs|carfax/i.test(r.sourceLabel) &&
    /^0?1\.\d{1,2}\.\d{4}$/.test(r.date.trim())
  );
}

/** Līdz šim mīnusam (km) mēneša precizitātes rādījuma starpība ir noapaļojums, ne kritums. */
const MONTH_PRECISION_NOISE_KM = 500;

/**
 * Viens avots patiesībai PDF nobraukumam (sadaļa + 1. lapas kartīte): sarkans = tikai `drops` un
 * `activeListingBelow`, tie paši ir brīdinājumā. Operatora lēmumi (`overrides`) - kā adminā.
 */
export function buildPdfMileageHistoryModel(
  rows: UnifiedMileageRow[],
  overrides?: OdometerAnomalyOverride[] | null,
): PdfMileageHistoryModel {
  const sorted = sortMileageChronological(rows);
  const analysis = analyzeUnifiedMileageAnomalies(sorted);
  const classified = classifyOdometerAnomalies(sorted);
  const active = applyOdometerAnomalyOverrides(classified, overrides);
  const activeKeys = new Set(active.map((a) => a.sourceOrder + "|" + a.class));
  const drops = active.filter((a) => a.class === "rollback");
  const dropOrders = new Set(drops.map((a) => a.sourceOrder));
  const activeListingBelow = active.filter((a) => a.class === "listing_below");
  const activeListingOrders = new Set(activeListingBelow.map((a) => a.sourceOrder));
  const entryErrorOrders = pdfOdometerEntryErrorSourceOrders(sorted, classified);
  for (const so of [...dropOrders, ...activeListingOrders]) entryErrorOrders.delete(so);

  const warnOrders = new Set<number>(analysis.staleDocumentSourceOrders);
  for (const a of classified) {
    const dismissed = !activeKeys.has(a.sourceOrder + "|" + a.class);
    if (a.class === "date_precision" || ((a.class === "rollback" || a.class === "listing_below") && dismissed)) {
      warnOrders.add(a.sourceOrder);
    }
  }
  for (const r of sorted) if (r.visitOdometer) warnOrders.add(r.sourceOrder);
  for (const so of [...dropOrders, ...activeListingOrders, ...entryErrorOrders]) warnOrders.delete(so);

  // Līnija: izlēcēju / novecojušu dokumentu / sludinājuma pārbaudi atkārto BEZ kritumiem un ievades kļūdām - citādi
  // ticams rādījums blakus kļūdai (piem. CSDD pirms Austrijas rādījuma vai pirms «33 900») izskatās pēc izlēcēja un
  // pazūd no līnijas. Sarkanās rindas un ievades kļūdas tas nemaina.
  const offLine = new Set<number>([...dropOrders, ...activeListingOrders, ...entryErrorOrders, ...warnOrders]);
  const candidates = sorted.filter((r) => !offLine.has(r.sourceOrder));
  const lineAnalysis = analyzeUnifiedMileageAnomalies(candidates);
  const lineOrders = new Set<number>();
  for (const r of candidates) {
    if (parseChartOdometerKm(r.odometer) == null) continue;
    const so = r.sourceOrder;
    if (lineAnalysis.chartExcludeSourceOrders.has(so) || analysis.listingBelowRecordedSourceOrders.has(so)) continue;
    lineOrders.add(so);
  }

  const diffBySourceOrder = new Map<number, number>();
  let prevLineKm: number | null = null;
  let prevMonthPrecision = false;
  /** Pēdējais krituma rādījums, ja sērija vēl nav atgriezusies augstākajā vērtībā. */
  let droppedKm: number | null = null;
  for (const r of sorted) {
    const km = parseChartOdometerKm(r.odometer);
    if (km == null) continue;
    const monthPrecision = isMonthPrecisionReading(r);
    const isDrop = dropOrders.has(r.sourceOrder);
    // 22.12 (BMW F11): pēc krituma skaitīšana turpinās no krituma rādījuma (kā zilā līnija grafikā) - citādi nākamā
    // apskate «+8 600 km» rādīja «-147 000 km». Ja sērija atgriežas virs vecās vērtības (kļūdains bija tikai krituma
    // rādījums), starpība paliek pret to.
    const base: number | null = droppedKm != null && prevLineKm != null && km < prevLineKm ? droppedKm : prevLineKm;
    // 10.12 (BMW E60): mēneša rādījums pret precīzu vizīti deva «-188» / «-4 km», kas izskatās pēc korekcijas -
    // starpību nerāda un skaitīšanu turpina no lielākā rādījuma.
    if (
      base != null && km < base && base - km <= MONTH_PRECISION_NOISE_KM && (monthPrecision || prevMonthPrecision) && !isDrop
    ) {
      continue;
    }
    if (!entryErrorOrders.has(r.sourceOrder) && base != null) diffBySourceOrder.set(r.sourceOrder, km - base);
    if (isListingMileageSource(r)) continue;
    if (isDrop) droppedKm = km;
    else if (lineOrders.has(r.sourceOrder)) {
      prevLineKm = km;
      droppedKm = null;
    } else continue;
    prevMonthPrecision = monthPrecision;
  }
  return {
    analysis,
    drops,
    dropOrders,
    activeListingBelow,
    activeListingOrders,
    entryErrorOrders,
    warnOrders,
    lineOrders,
    diffBySourceOrder,
  };
}

/**
 * Pirmais un pēdējais rādījums: līnijas punkti + kritumi (kritums var būt pats jaunākais rādījums - tad tas ir
 * «pēdējais», 26.11 baneris). Pēdējais - ne sludinājums, ja ir cits.
 */
export function pdfMileageFirstLast(
  rows: UnifiedMileageRow[],
  model: Pick<PdfMileageHistoryModel, "lineOrders" | "dropOrders">,
): { first: UnifiedMileageRow; last: UnifiedMileageRow } | null {
  const pts = sortMileageChronological(rows).filter(
    (r) => model.lineOrders.has(r.sourceOrder) || model.dropOrders.has(r.sourceOrder),
  );
  if (pts.length === 0) return null;
  const official = pts.filter((r) => !isListingMileageSource(r));
  const pick = official.length > 0 ? official : pts;
  return { first: pts[0]!, last: pick[pick.length - 1]! };
}

/** Vidēji gadā pa grafika līniju (no pirmā līdz pēdējam ticamajam līnijas punktam); null, ja periods < 0,5 g. */
export function pdfMileageAveragePerYear(
  rows: UnifiedMileageRow[],
  model: Pick<PdfMileageHistoryModel, "lineOrders">,
): number | null {
  const line = sortMileageChronological(rows).filter((r) => model.lineOrders.has(r.sourceOrder) && !isListingMileageSource(r));
  if (line.length < 2) return null;
  const first = line[0]!;
  const last = line[line.length - 1]!;
  const years = (last.sortableTime - first.sortableTime) / (365.25 * 24 * 3600 * 1000);
  if (!(years >= 0.5)) return null;
  const km = (parseChartOdometerKm(last.odometer) ?? 0) - (parseChartOdometerKm(first.odometer) ?? 0);
  return km > 0 ? Math.round(km / years / 100) * 100 : null;
}

/** Kopsavilkums, ko lieto gan sadaļa, gan 1. lapas kartīte - lai skaitļi nekad neatšķiras. */
export type PdfMileageSummaryFacts = {
  model: PdfMileageHistoryModel;
  first: UnifiedMileageRow | null;
  last: UnifiedMileageRow | null;
  avgKmPerYear: number | null;
  dropCount: number;
  readingCount: number;
};

export function pdfMileageSummaryFacts(
  rows: UnifiedMileageRow[],
  overrides?: OdometerAnomalyOverride[] | null,
): PdfMileageSummaryFacts {
  const model = buildPdfMileageHistoryModel(rows, overrides);
  const fl = pdfMileageFirstLast(rows, model);
  return {
    model,
    first: fl?.first ?? null,
    last: fl?.last ?? null,
    avgKmPerYear: pdfMileageAveragePerYear(rows, model),
    dropCount: model.drops.length,
    readingCount: rows.length,
  };
}

/* ---------------- Krituma brīdinājums (maketa A, Nila «jā» 03.12) ---------------- */

export type PdfMileageDropReading = { km: number; date: string; country: string };

export type PdfMileageDropItem = {
  kind: "rollback" | "listing_below";
  sourceOrder: number;
  /** Pierādītā korekcija (km, pozitīvs). */
  provenKm: number;
  from: PdfMileageDropReading;
  to: PdfMileageDropReading;
  /** Provizoriskā korekcija - tikai, ja posms ≥ 6 mēn. un komentāra aprēķinā ir aprēķinātā daļa. */
  provisional: OdometerCorrectionProvisional | null;
};

/**
 * Brīdinājuma ieraksti = `model.drops` + `model.activeListingBelow` (tās pašas sarkanās rindas). Kritumam, kuram
 * komentāra korekcijas aprēķins (`computeOdometerCorrection`, > 20 000 km) atrod to pašu rādījumu pēc krituma, ņem
 * tā skaitļus (augstākais rādījums pirms krituma, pierādāmā un aprēķinātā daļa) - lai PDF un komentārs sakrīt.
 * Kārtība: lielākais kritums pirmais (maketa saraksts).
 */
export function buildPdfMileageDropItems(
  displayRows: UnifiedMileageRow[],
  model: Pick<PdfMileageHistoryModel, "drops" | "activeListingBelow">,
  opts?: {
    /**
     * Savāktās (neapvienotās) rindas - tās pašas, ko saņem komentāra faktu lapa. Nav - `displayRows`.
     * Korekciju rēķina bez operatora lēmumiem, tieši kā faktu lapa (`buildCanonicalFacts`); atcelts kritums te
     * tāpat nav, jo `model.drops` jau ir pēc lēmumiem.
     */
    collectedRows?: UnifiedMileageRow[];
    /**
     * Faktu lapas apstiprinātie kritumi (`odometerCorrectionConfirmedDropsFromBlocks`) - tas pats `isConfirmedDrop`
     * filtrs kā komentāra korekcijai. `null`/nav - bez filtra (vecs maksājums, testi).
     */
    confirmedDrops?: readonly ConfirmedOdometerDrop[] | null;
  },
): PdfMileageDropItem[] {
  if (model.drops.length + model.activeListingBelow.length === 0) return [];
  const rows = sortMileageChronological(displayRows);
  const countryOf = (date: string, km: number, so?: number) => {
    const r =
      (so != null ? rows.find((x) => x.sourceOrder === so && parseOdometerKm(x.odometer) === km) : undefined) ??
      rows.find((x) => x.date === date && parseOdometerKm(x.odometer) === km);
    return r ? mileageRowDisplayCountry(r) : "";
  };
  const confirmed = opts?.confirmedDrops;
  const correction =
    model.drops.length > 0
      ? computeOdometerCorrection(opts?.collectedRows ?? displayRows, {
          ...(confirmed ? { isConfirmedDrop: isConfirmedOdometerDrop(confirmed) } : {}),
        })
      : null;
  const items: PdfMileageDropItem[] = [];
  for (const d of model.drops) {
    const c =
      correction && correction.firstAfter.km === d.toKm && correction.firstAfter.date === d.toDate ? correction : null;
    const fromKm = c ? c.high.km : d.fromKm;
    const fromDate = c ? c.high.date : d.fromDate;
    items.push({
      kind: "rollback",
      sourceOrder: d.sourceOrder,
      provenKm: c ? c.provableKm : d.dropKm,
      from: { km: fromKm, date: fromDate, country: countryOf(fromDate, fromKm) },
      to: { km: d.toKm, date: d.toDate, country: countryOf(d.toDate, d.toKm, d.sourceOrder) },
      provisional: c ? odometerCorrectionProvisional(c) : null,
    });
  }
  for (const d of model.activeListingBelow) {
    items.push({
      kind: "listing_below",
      sourceOrder: d.sourceOrder,
      provenKm: d.dropKm,
      from: { km: d.fromKm, date: d.fromDate, country: countryOf(d.fromDate, d.fromKm) },
      to: { km: d.toKm, date: d.toDate, country: countryOf(d.toDate, d.toKm, d.sourceOrder) },
      provisional: null,
    });
  }
  return items.sort((a, b) => b.provenKm - a.provenKm);
}

/* ---------------- Grafiks ---------------- */

const LINE = "#2563eb";
const GRID = "#eef1f5";
const AXIS_TEXT = "#64748b";
/** 18.12 (Nils): brīdinājuma bordo. */
const RED = "#8A1C1C";
const MUTED = "#94a3b8";

function niceStep(max: number): number {
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(Math.max(raw, 1)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= raw) return m * pow;
  return 10 * pow;
}

function fmtKm(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function yearFrac(t: number): number {
  const d = new Date(t);
  const y = d.getUTCFullYear();
  const start = Date.UTC(y, 0, 1);
  const end = Date.UTC(y + 1, 0, 1);
  return y + (t - start) / (end - start);
}

/**
 * Viens grafiks ar gadu asi: līnija pa ticamajiem rādījumiem, kritums lauž līniju (sarkans posms lejup līdz krituma
 * punktam, zilā līnija turpinās no tā - makets A), ievades kļūda - tukšs pelēks punkts (līnijā nav), sludinājums - tukšs zils punkts.
 */
export function buildPdfMileageHistoryChartSvg(
  rows: UnifiedMileageRow[],
  model: PdfMileageHistoryModel,
  opts?: { markerSourceOrders?: Set<number>; W?: number; H?: number; sellerRows?: UnifiedMileageRow[] },
): string {
  const W = opts?.W ?? 680;
  const H = opts?.H ?? 200;
  const sorted = sortMileageChronological(rows).filter(
    (r) => parseChartOdometerKm(r.odometer) != null && Number.isFinite(r.sortableTime) && r.sortableTime > 0,
  );
  const km = (r: UnifiedMileageRow) => parseChartOdometerKm(r.odometer)!;
  const line = sorted.filter((r) => model.lineOrders.has(r.sourceOrder));
  // Nils 04.12: grafiks tikai ar ≥2 punktiem dažādos datumos (1 punkts = milzīgs tukšums) - tad tikai tabula.
  if (line.length < 2 || new Set(line.map((r) => r.sortableTime)).size < 2) return "";
  const drops = sorted.filter((r) => model.dropOrders.has(r.sourceOrder));
  const errors = sorted.filter((r) => model.entryErrorOrders.has(r.sourceOrder));
  const markerSet = opts?.markerSourceOrders ?? model.activeListingOrders;
  const markers = sorted.filter((r) => markerSet.has(r.sourceOrder));

  /** 31.12: pārdevēja iesniegtie rādījumi - pelēki tukši kvadrāti ārpus līnijas. */
  const seller = (opts?.sellerRows ?? []).filter((r) => parseChartOdometerKm(r.odometer) != null && r.sortableTime > 0);

  const domainRows = [...line, ...drops, ...markers, ...seller];
  const maxKm = Math.max(...domainRows.map(km), ...model.drops.map((d) => d.fromKm));
  const step = niceStep(maxKm);
  const yMax = Math.max(step, Math.ceil((maxKm * 1.04) / step) * step);
  const timeRows = [...domainRows, ...errors];
  const t0 = Math.min(...timeRows.map((r) => yearFrac(r.sortableTime)));
  const t1 = Math.max(...timeRows.map((r) => yearFrac(r.sortableTime)));
  const x0 = Math.floor(t0);
  const x1 = Math.max(Math.ceil(t1 + 1e-9), x0 + 1);

  const pad = { l: 52, r: 10, t: 10, b: 22 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;
  const X = (t: number) => pad.l + ((yearFrac(t) - x0) / (x1 - x0)) * pw;
  const Y = (k: number) => pad.t + (1 - k / yMax) * ph;
  const f = (n: number) => n.toFixed(1);

  const g: string[] = [];
  for (let k = 0; k <= yMax + 1; k += step) {
    g.push(`<line x1="${pad.l}" x2="${W - pad.r}" y1="${f(Y(k))}" y2="${f(Y(k))}" stroke="${GRID}" stroke-width="1"/>`);
    g.push(
      `<text x="${pad.l - 7}" y="${f(Y(k) + 3.5)}" text-anchor="end" font-size="9.5" fill="${AXIS_TEXT}">${k === 0 ? "0" : fmtKm(k)}</text>`,
    );
  }
  const years = x1 - x0;
  const labelEvery = years <= 12 ? 1 : years <= 24 ? 2 : 3;
  for (let y = x0; y <= x1; y++) {
    const xx = pad.l + ((y - x0) / years) * pw;
    g.push(`<line x1="${f(xx)}" x2="${f(xx)}" y1="${pad.t}" y2="${H - pad.b}" stroke="${GRID}" stroke-width="1"/>`);
    if (y < x1 && (y - x0) % labelEvery === 0) {
      const cx = xx + (pw / years) * (labelEvery === 1 ? 0.5 : 0);
      g.push(`<text x="${f(cx)}" y="${H - 7}" text-anchor="middle" font-size="9.5" fill="${AXIS_TEXT}">${y}</text>`);
    }
  }

  const official = line.filter((r) => !isListingMileageSource(r));
  const base = official.length > 0 ? official : line;
  // Nils 17.12 (makets A, #1482): kritums lauž līkni - sarkans posms no iepriekšējā punkta lejup līdz kritumam,
  // tad zilā līkne turpinās no krituma punkta (redzams lūzums). Ievades kļūdas paliek ārpus līknes.
  const path = [...base, ...drops].sort((a, b) => a.sortableTime - b.sortableTime || a.sourceOrder - b.sourceOrder);
  const runs: UnifiedMileageRow[][] = [];
  const dropSegments: [UnifiedMileageRow, UnifiedMileageRow][] = [];
  let cur: UnifiedMileageRow[] = [];
  for (const r of path) {
    if (model.dropOrders.has(r.sourceOrder)) {
      const prev = cur[cur.length - 1] ?? runs[runs.length - 1]?.[runs[runs.length - 1]!.length - 1];
      if (prev) dropSegments.push([prev, r]);
      if (cur.length > 0) runs.push(cur);
      cur = [r];
    } else {
      cur.push(r);
    }
  }
  if (cur.length > 0) runs.push(cur);
  const pt = (r: UnifiedMileageRow) => `${f(X(r.sortableTime))},${f(Y(km(r)))}`;
  const p: string[] = [];
  for (const run of runs) {
    if (run.length < 2) continue;
    const first = run[0]!;
    const last = run[run.length - 1]!;
    const pts = run.map(pt);
    // Laukums zem režģa: necaurspīdīgs (drukai), tāpēc režģa līnijas jāzīmē virs tā.
    g.unshift(
      `<path d="M${f(X(first.sortableTime))},${f(Y(0))} L${pts.join(" L")} L${f(X(last.sortableTime))},${f(Y(0))}Z" fill="${LINE}" fill-opacity="0.06"/>`,
    );
    p.push(
      `<polyline class="pdf-mh-line" points="${pts.join(" ")}" fill="none" stroke="${LINE}" stroke-width="2" stroke-linejoin="round"/>`,
    );
  }
  for (const [a, b] of dropSegments) {
    p.push(
      `<line class="pdf-mh-drop" x1="${f(X(a.sortableTime))}" y1="${f(Y(km(a)))}" x2="${f(X(b.sortableTime))}" y2="${f(Y(km(b)))}" stroke="${RED}" stroke-width="2" stroke-linecap="round"/>`,
    );
  }
  // Sludinājums: raustīta līnija no pēdējā oficiālā rādījuma, tukšs punkts.
  const listings = line.filter((r) => isListingMileageSource(r));
  for (const r of listings) {
    const prev = [...base].reverse().find((b) => b.sortableTime <= r.sortableTime);
    if (prev) {
      p.push(
        `<line x1="${f(X(prev.sortableTime))}" y1="${f(Y(km(prev)))}" x2="${f(X(r.sortableTime))}" y2="${f(Y(km(r)))}" stroke="${LINE}" stroke-width="1.5" stroke-dasharray="3 3"/>`,
      );
    }
    p.push(`<circle cx="${f(X(r.sortableTime))}" cy="${f(Y(km(r)))}" r="3" fill="#fff" stroke="${LINE}" stroke-width="1.5"/>`);
  }
  for (const r of base) {
    p.push(`<circle cx="${f(X(r.sortableTime))}" cy="${f(Y(km(r)))}" r="2.6" fill="#0f172a" stroke="#fff" stroke-width="1"/>`);
  }
  for (const r of seller) {
    p.push(
      `<rect class="pdf-mh-seller-pt" x="${f(X(r.sortableTime) - 2.8)}" y="${f(Y(km(r)) - 2.8)}" width="5.6" height="5.6" fill="#fff" stroke="${MUTED}" stroke-width="1.3"/>`,
    );
  }
  for (const r of errors) {
    const v = km(r);
    if (v > yMax) continue;
    p.push(`<circle cx="${f(X(r.sortableTime))}" cy="${f(Y(v))}" r="3.4" fill="#fff" stroke="${MUTED}" stroke-width="1.3"/>`);
  }
  for (const r of drops) {
    p.push(`<circle cx="${f(X(r.sortableTime))}" cy="${f(Y(km(r)))}" r="4.6" fill="${RED}" stroke="#fff" stroke-width="1.5"/>`);
  }
  for (const r of markers) {
    p.push(
      `<circle class="pdf-mileage-chart-marker" cx="${f(X(r.sortableTime))}" cy="${f(Y(km(r)))}" r="4.2" fill="${RED}" stroke="#fff" stroke-width="1.3"/>`,
    );
  }
  return `<svg class="pdf-mh-chart" data-pdf-chart-points="${line.length}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Inter,sans-serif" role="img" aria-label="Nobraukuma līkne">${g.join("")}${p.join("")}</svg>`;
}
