/**
 * PDF / UI — nobraukuma līknes SVG (01: laukums izplūst, bez rāmja / ass / režģa).
 * Odometra kritums: taisns sarkans posms (ne halo/punkts).
 * Teoretiskā korekcija (`reconstructTheoreticalMileagePath`) paliek vidējā gada nobraukumam, ne grafikam.
 */

import {
  analyzeUnifiedMileageAnomalies,
  sortMileageChronological,
  parseOdometerKm,
  formatMileageRowDateLabel,
  parseChartOdometerKm,
  type UnifiedMileageDisplayRow,
  type UnifiedMileageRow,
} from "@/lib/unified-mileage";
import { formatServiceWorkOdometer } from "@/lib/auto-records-service-works";
import { buildPdfFirstLastReadingSpanHtml } from "@/lib/pdf-dealer-service-visits";
import {
  MILEAGE_PDF_SOURCE_COLOR,
  mileageSourceLabelToPdfKey,
  type MileagePdfSourceKey,
} from "@/lib/pdf-mileage-source";

import { PDF_BRAND_BLUE_HEX } from "@/lib/client-report-pdf-layout-draft";

const PDF_MILEAGE_CHART_LINE = PDF_BRAND_BLUE_HEX;
const PDF_MILEAGE_CHART_GRID = "#e8eaed";
const PDF_MILEAGE_CHART_AXIS = "#9ca3af";

/** Minimālā horizontālā atstarpe starp gada etiķetēm (px viewBox), lai „2016”/„2017” nepārklājas. */
const YEAR_LABEL_MIN_GAP_PX = 34;

type ChartXY = { x: number; y: number };

function linearSvgPath(points: ChartXY[]): string {
  if (points.length === 0) return "";
  let d = `M ${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const p = points[i]!;
    d += ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  }
  return d;
}

/**
 * Fritsch–Carlson monotone cubic — līkne iet caur punktiem bez km pāršaušanas.
 * Divi punkti paliek taisni; viens punkts — tukšs path.
 */
export function monotoneCubicSvgPath(points: ChartXY[]): string {
  if (points.length < 2) return "";
  if (points.length === 2) return linearSvgPath(points);

  const n = points.length;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dxi = points[i + 1]!.x - points[i]!.x;
    const dyi = points[i + 1]!.y - points[i]!.y;
    dx.push(dxi);
    slope.push(Math.abs(dxi) < 1e-9 ? 0 : dyi / dxi);
  }

  const m: number[] = new Array(n);
  m[0] = slope[0]!;
  m[n - 1] = slope[n - 2]!;
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1]! * slope[i]! <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * dx[i]! + dx[i - 1]!;
      const w2 = dx[i]! + 2 * dx[i - 1]!;
      const den = w1 / slope[i - 1]! + w2 / slope[i]!;
      m[i] = den === 0 ? 0 : (w1 + w2) / den;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slope[i]!) < 1e-12) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i]! / slope[i]!;
    const b = m[i + 1]! / slope[i]!;
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * slope[i]!;
      m[i + 1] = t * b * slope[i]!;
    }
  }

  let d = `M ${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[i]!;
    const p1 = points[i + 1]!;
    const dxi = dx[i]!;
    if (Math.abs(dxi) < 1e-9) {
      d += ` L ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
      continue;
    }
    const c1x = p0.x + dxi / 3;
    const c1y = p0.y + (m[i]! * dxi) / 3;
    const c2x = p1.x - dxi / 3;
    const c2y = p1.y - (m[i + 1]! * dxi) / 3;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

/** Zilās līknes gabali — pārtraukums pie anomālijas, lai kritums nebūtu nogludināts. */
export function splitMileageChartRuns(points: { x: number; y: number; isAnomaly: boolean }[]): ChartXY[][] {
  const runs: ChartXY[][] = [];
  let current: ChartXY[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    if (p.isAnomaly && i > 0) {
      if (current.length > 0) runs.push(current);
      current = [{ x: p.x, y: p.y }];
    } else {
      current.push({ x: p.x, y: p.y });
    }
  }
  if (current.length > 0) runs.push(current);
  return runs;
}

/**
 * Gada X = kalendārā gada un datu diapazona `[tMin, tMax]` krustpunkta vidus.
 * Tādējādi etiķete nepaliek pie kreisās malas, ja dati sākas gada beigās.
 */
export function yearLabelXInRange(
  year: number,
  tMin: number,
  tMax: number,
  xOf: (time: number) => number,
  padL: number,
  plotW: number,
): number | null {
  const y0 = Date.UTC(year, 0, 1);
  const y1 = Date.UTC(year + 1, 0, 1);
  const from = Math.max(tMin, y0);
  const to = Math.min(tMax, y1);
  if (to < from) return null;
  const mid = from === to ? from : (from + to) / 2;
  const gx = xOf(mid);
  return Math.min(padL + plotW, Math.max(padL, gx));
}

/** Atstāj etiķetes ar min. atstarpi; vienmēr mēģina saglabāt pirmo un pēdējo gadu. */
export function pickNonOverlappingYearTicks(
  candidates: { year: number; x: number }[],
  minGapPx: number = YEAR_LABEL_MIN_GAP_PX,
): { year: number; x: number }[] {
  if (candidates.length <= 1) return candidates;
  const sorted = [...candidates].sort((a, b) => a.x - b.x || a.year - b.year);
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  if (sorted.length === 2) {
    return last.x - first.x >= minGapPx ? sorted : [first];
  }

  const kept: { year: number; x: number }[] = [first];
  for (let i = 1; i < sorted.length - 1; i++) {
    const c = sorted[i]!;
    const prev = kept[kept.length - 1]!;
    if (c.x - prev.x < minGapPx) continue;
    if (last.x - c.x < minGapPx) continue;
    kept.push(c);
  }
  if (last.x - kept[kept.length - 1]!.x >= minGapPx || kept[kept.length - 1]!.year === last.year) {
    if (kept[kept.length - 1]!.year !== last.year) kept.push(last);
  } else if (kept.length > 1) {
    kept[kept.length - 1] = last;
  } else {
    kept.push(last);
  }
  return kept;
}

type ChartPlotPoint = {
  x: number;
  /** SVG Y no reālā odometra (km ↓ → Y ↑). */
  y: number;
  sourceOrder: number;
  isAnomaly: boolean;
};

type ChartSeriesPoint = {
  year: number;
  time: number;
  km: number;
  sourceOrder: number;
  dateDisplay: string;
  sourceKeys: MileagePdfSourceKey[];
};

function rowSourceLabels(r: UnifiedMileageRow): string[] {
  const labels = (r as UnifiedMileageDisplayRow).sourceLabels;
  if (labels?.length) return labels;
  return [r.sourceLabel];
}

/**
 * 25.12: avota rādījumu skaits kā tabulā - arī rādījums, kas grafikā nav (ievades kļūda tabulā ir redzama ar atzīmi).
 * Citādi CSDD sadaļā «7 rādījumi», bet tabulā un virsrakstā 8.
 */
function sourceTableReadingCount(rows: UnifiedMileageRow[], sourceKey: MileagePdfSourceKey): number {
  return rows.filter(
    (r) =>
      rowSourceLabels(r).map(mileageSourceLabelToPdfKey).includes(sourceKey) &&
      parseChartOdometerKm(r.odometer) != null &&
      r.sortableTime !== Number.NEGATIVE_INFINITY,
  ).length;
}

function chartSeriesFromRows(rows: UnifiedMileageRow[], chartExclude: Set<number>): ChartSeriesPoint[] {
  return sortMileageChronological(rows)
    .map((r) => {
      if (chartExclude.has(r.sourceOrder)) return null;
      const km = parseChartOdometerKm(r.odometer);
      if (km == null || r.sortableTime === Number.NEGATIVE_INFINITY) return null;
      return {
        year: new Date(r.sortableTime).getUTCFullYear(),
        time: r.sortableTime,
        km,
        sourceOrder: r.sourceOrder,
        dateDisplay: formatMileageRowDateLabel(r),
        sourceKeys: rowSourceLabels(r).map(mileageSourceLabelToPdfKey),
      };
    })
    .filter((x): x is ChartSeriesPoint => x != null);
}

function chartKmDomain(series: ChartSeriesPoint[]): { kmMin: number; kmMax: number } {
  let kmMin = Number.POSITIVE_INFINITY;
  let kmMax = Number.NEGATIVE_INFINITY;
  for (const s of series) {
    kmMin = Math.min(kmMin, s.km);
    kmMax = Math.max(kmMax, s.km);
  }
  if (kmMin === kmMax) {
    kmMin = Math.max(0, kmMin - 1);
    kmMax += 1;
  }
  const kmPad = (kmMax - kmMin) * 0.06;
  return { kmMin: kmMin - kmPad, kmMax: kmMax + kmPad };
}

function escChartText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}

function areaUnderPath(d: string, pts: ChartXY[], bottomY: number): string {
  if (!d || pts.length < 2) return "";
  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  return `${d} L ${last.x.toFixed(1)} ${bottomY} L ${first.x.toFixed(1)} ${bottomY} Z`;
}

/** A15: grafika punkti ir «rādījumi» - avota «ieraksti» (virsrakstā) var būt vairāk (bojājumi, sludinājumi u.c.). */
function mileageReadingCountLabel(n: number): string {
  const one = n % 10 === 1 && n % 100 !== 11;
  return `${n} ${one ? "rādījums" : "rādījumi"}`;
}

function mileageSeriesSpanHtml(points: ChartSeriesPoint[], readingCount = points.length): string {
  if (points.length < 2) return "";
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return buildPdfFirstLastReadingSpanHtml({
    firstKm: formatServiceWorkOdometer(String(first.km)),
    lastKm: formatServiceWorkOdometer(String(last.km)),
    firstMeta: first.dateDisplay,
    lastMeta: [last.dateDisplay, mileageReadingCountLabel(readingCount)].filter(Boolean).join(" · "),
  });
}

/**
 * @param anomalyBySourceOrder — no `analyzeUnifiedMileageAnomalies` / `computeOdometerAnomalyBySourceOrder`
 */
export function buildUnifiedMileageChartWrapHtml(
  rows: UnifiedMileageRow[],
  anomalyBySourceOrder: Map<number, boolean>,
  opts?: {
    compact?: boolean;
    chartExcludeSourceOrders?: Set<number>;
    /**
     * 24.11 (Nils A): „sludinājumā mazāk” rindas - sarkans marķieris grafikā, līkne caur tiem neiet
     * (sludinājums nav oficiāls fiksējums, līkne paliek pa fiksētajiem rādījumiem).
     */
    markerSourceOrders?: Set<number>;
  },
): string {
  const compact = opts?.compact === true;
  const chartExclude =
    opts?.chartExcludeSourceOrders ?? analyzeUnifiedMileageAnomalies(rows).chartExcludeSourceOrders;
  const series = chartSeriesFromRows(rows, chartExclude);

  // Nils 04.12: grafiks tikai ar ≥2 punktiem dažādos datumos.
  if (series.length < 2 || series[0]!.time === series[series.length - 1]!.time) return "";

  const markerSet = opts?.markerSourceOrders;
  const markers =
    markerSet && markerSet.size > 0
      ? chartSeriesFromRows(rows, new Set<number>()).filter((s) => markerSet.has(s.sourceOrder))
      : [];
  const domainSeries = [...series, ...markers].sort((a, b) => a.time - b.time);

  const tMin = domainSeries[0]!.time;
  const tMax = domainSeries[domainSeries.length - 1]!.time;
  const yStart = domainSeries[0]!.year;
  const yEnd = domainSeries[domainSeries.length - 1]!.year;
  const { kmMin, kmMax } = chartKmDomain(domainSeries);

  const W = compact ? 480 : 520;
  const H = compact ? 112 : 172;
  const padL = 12;
  const padR = 12;
  const padT = compact ? 10 : 14;
  const padB = compact ? 22 : 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOf = (time: number) => {
    if (tMax === tMin) return padL + plotW / 2;
    return padL + ((time - tMin) / (tMax - tMin)) * plotW;
  };
  const yOf = (km: number) => padT + plotH - ((km - kmMin) / (kmMax - kmMin)) * plotH;

  const plotPoints: ChartPlotPoint[] = series.map((s) => ({
    x: xOf(s.time),
    y: yOf(s.km),
    sourceOrder: s.sourceOrder,
    isAnomaly: anomalyBySourceOrder.get(s.sourceOrder) === true,
  }));

  const hasAnomaly = plotPoints.some((p) => p.isAnomaly) || markers.length > 0;
  const markerHtml = markers
    .map(
      (m) =>
        `<circle class="pdf-mileage-chart-marker" cx="${xOf(m.time).toFixed(1)}" cy="${yOf(m.km).toFixed(1)}" r="4.2" />`,
    )
    .join("\n  ");

  const yearSpan = Math.max(0, yEnd - yStart);
  const yearStep = yearSpan <= 10 ? 1 : yearSpan <= 20 ? 2 : 3;
  const tickSet = new Set<number>();
  for (let y = yStart; y <= yEnd; y += yearStep) {
    tickSet.add(y);
  }
  tickSet.add(yEnd);
  const tickYears = [...tickSet].sort((a, b) => a - b);

  const candidates: { year: number; x: number }[] = [];
  for (const y of tickYears) {
    const gx = yearLabelXInRange(y, tMin, tMax, xOf, padL, plotW);
    if (gx == null) continue;
    candidates.push({ year: y, x: gx });
  }
  const placed = pickNonOverlappingYearTicks(candidates, compact ? 30 : YEAR_LABEL_MIN_GAP_PX);

  const yearLabels: string[] = [];
  for (const { year: y, x: gx } of placed) {
    yearLabels.push(
      `<text class="pdf-mileage-chart-year" x="${gx.toFixed(1)}" y="${H - 6}" text-anchor="middle">${y}</text>`,
    );
  }

  const rollbackOverlays: string[] = [];
  for (let i = 0; i < plotPoints.length; i++) {
    const p = plotPoints[i]!;
    if (!p.isAnomaly) continue;
    const prev = i > 0 ? plotPoints[i - 1]! : null;
    if (prev) {
      rollbackOverlays.push(
        `<line class="pdf-mileage-chart-rollback" x1="${prev.x.toFixed(1)}" y1="${prev.y.toFixed(1)}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" />`,
      );
    }
  }

  const runs = splitMileageChartRuns(plotPoints);
  const pathHtml = runs
    .map((run) => monotoneCubicSvgPath(run))
    .filter((d) => d.length > 0)
    .map((d) => `<path class="pdf-mileage-chart-path" fill="none" d="${d}" />`)
    .join("\n  ");
  const fillHtml = runs
    .map((run) => {
      const d = monotoneCubicSvgPath(run);
      const area = areaUnderPath(d, run, H);
      return area ? `<path class="pdf-mileage-chart-fill" d="${area}" />` : "";
    })
    .filter(Boolean)
    .join("\n  ");

  const loneDot =
    series.length === 1
      ? `<circle class="pdf-mileage-chart-dot" cx="${plotPoints[0]!.x.toFixed(1)}" cy="${plotPoints[0]!.y.toFixed(1)}" r="4" />`
      : "";

  const legendAnomaly = hasAnomaly
    ? `<span class="pdf-mileage-chart-legend-anomaly" aria-hidden="true"><span class="pdf-mileage-chart-legend-rollback"></span><span class="pdf-mileage-chart-legend-text">Odometra anomālija</span></span>`
    : "";

  const svgInner = `
<svg class="pdf-mileage-chart-svg" data-pdf-chart-points="${series.length}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Nobraukuma līkne pēc gada">
  <defs>
    <linearGradient id="pdfMileageBlendFade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${PDF_MILEAGE_CHART_LINE}" stop-opacity="0.22"/>
      <stop offset="1" stop-color="${PDF_MILEAGE_CHART_LINE}" stop-opacity="0"/>
    </linearGradient>
  </defs>
  ${fillHtml}
  ${pathHtml}
  ${rollbackOverlays.join("\n  ")}
  ${loneDot}
  ${markerHtml}
  ${yearLabels.join("\n  ")}
</svg>
${mileageSeriesSpanHtml(series)}
<div class="pdf-mileage-chart-legend">
  <span class="pdf-mileage-chart-legend-line" aria-hidden="true"></span>
  <span class="pdf-mileage-chart-legend-text">Nobraukums</span>
  ${legendAnomaly}
</div>`.trim();

  const wrapCls = compact ? "pdf-mileage-chart-wrap pdf-mileage-chart-wrap--compact" : "pdf-mileage-chart-wrap";
  const anomalyCls = hasAnomaly ? " pdf-mileage-chart-wrap--has-anomaly" : "";
  return `<div class="${wrapCls}${anomalyCls}">${svgInner}</div>`;
}

/**
 * Avota sadaļas līkne (01): laukums izplūst, bez rāmja / ass / režģa.
 * Fonā blāva kopējā līkne; priekšplānā šī avota krāsa; malās šī avota sākuma/beigu datums.
 */
export function buildSourceMileageSparkHtml(
  rows: UnifiedMileageRow[],
  sourceKey: MileagePdfSourceKey,
  opts?: { chartExcludeSourceOrders?: Set<number>; minPoints?: number },
): string {
  const chartExclude =
    opts?.chartExcludeSourceOrders ?? analyzeUnifiedMileageAnomalies(rows).chartExcludeSourceOrders;
  const series = chartSeriesFromRows(rows, chartExclude);
  if (series.length === 0) return "";
  const mine = series.filter((s) => s.sourceKeys.includes(sourceKey));
  // Nils 24.11: mini grafiks rādās arī ar 1-2 rādījumiem (1 punkts = punkts); gadu ass paliek (D37).
  if (mine.length === 0) return "";
  // Nils 27.11 (izsoļu sadaļa) un 04.12 (visas sadaļas, piem. MNT.EE ar 1 rādījumu - milzīgs tukšums):
  // grafiks tikai ar ≥2 rādījumiem dažādos datumos; citādi avota sadaļā paliek tikai rindas.
  if (mine.length < Math.max(2, opts?.minPoints ?? 2)) return "";
  if (mine[0]!.time === mine[mine.length - 1]!.time) return "";

  const tMin = series[0]!.time;
  const tMax = series[series.length - 1]!.time;
  const { kmMin, kmMax } = chartKmDomain(series);
  const color = MILEAGE_PDF_SOURCE_COLOR[sourceKey];

  const W = 480;
  const H = 96;
  const padL = 10;
  const padR = 10;
  const padT = 8;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const xOf = (time: number) => {
    if (tMax === tMin) return padL + plotW / 2;
    return padL + ((time - tMin) / (tMax - tMin)) * plotW;
  };
  const yOf = (km: number) => padT + plotH - ((km - kmMin) / (kmMax - kmMin)) * plotH;

  // Nils 27.11: ar 1 rādījumu (vai visiem vienā datumā) līkni nezīmē vispār - tikai punktu.
  // 18.12 (4A): periodā, kur šim avotam nav datu, citu avotu kopējā līkne ir tikai raustīta (nav avota dati).
  const mineTMin = mine[0]!.time;
  const mineTMax = mine[mine.length - 1]!.time;
  const minePts = mine.map((s) => ({ x: xOf(s.time), y: yOf(s.km) }));
  const singleMoment = mineTMax === mineTMin;
  const mineD = singleMoment ? "" : monotoneCubicSvgPath(minePts);
  const fadeId = `pdfSrcSparkFade-${sourceKey}`;
  const fillD = areaUnderPath(mineD, minePts, H - padB);
  // D37: gadu ass kā kopējā nobraukuma grafikā.
  const yStart = series[0]!.year;
  const yEnd = series[series.length - 1]!.year;
  const yearCandidates: { year: number; x: number }[] = [];
  for (let y = yStart; y <= yEnd; y++) {
    const gx = yearLabelXInRange(y, tMin, tMax, xOf, padL, plotW);
    if (gx != null) yearCandidates.push({ year: y, x: gx });
  }
  const yearLabels = pickNonOverlappingYearTicks(yearCandidates, 30)
    .map(
      ({ year, x }) =>
        `<text class="pdf-mileage-chart-year pdf-src-mileage-spark-year" x="${x.toFixed(1)}" y="${H - 6}" text-anchor="middle">${year}</text>`,
    )
    .join("");

  const fillPath = fillD ? `<path class="pdf-src-mileage-spark-fill" d="${fillD}" fill="url(#${fadeId})" />` : "";
  const sourcePath =
    singleMoment
      ? `<circle class="pdf-src-mileage-spark-dot" cx="${minePts[minePts.length - 1]!.x.toFixed(1)}" cy="${minePts[minePts.length - 1]!.y.toFixed(1)}" r="3.5" fill="${color}" />`
      : mineD
        ? `<path class="pdf-src-mileage-spark-path" fill="none" stroke="${color}" d="${mineD}" />`
        : "";
  // 18.12 (Nils, 4A): grafiks saprotams visā garumā - bāzes līnija ar gadu iezīmēm, blāvs režģis, punkti mērījumos
  // un citu avotu kopējā līkne raustīta tikai periodā, kur šim avotam nav datu (nevis tukša vieta).
  const base = H - padB;
  const gridV = yearCandidates
    .map(
      (c) =>
        `<line class="pdf-src-mileage-spark-grid" x1="${c.x.toFixed(1)}" x2="${c.x.toFixed(1)}" y1="${padT}" y2="${base}"/><line class="pdf-src-mileage-spark-axis" x1="${c.x.toFixed(1)}" x2="${c.x.toFixed(1)}" y1="${base}" y2="${base + 3}"/>`,
    )
    .join("");
  const gridH = [0.33, 0.66]
    .map((k) => `<line class="pdf-src-mileage-spark-grid" x1="${padL}" x2="${W - padR}" y1="${(padT + plotH * k).toFixed(1)}" y2="${(padT + plotH * k).toFixed(1)}"/>`)
    .join("");
  const axisLine = `<line class="pdf-src-mileage-spark-axis" x1="${padL}" x2="${W - padR}" y1="${base}" y2="${base}"/>`;
  const fullPts = series.map((q) => ({ x: xOf(q.time), y: yOf(q.km) }));
  const fullD = fullPts.length >= 2 ? monotoneCubicSvgPath(fullPts) : "";
  const xa = xOf(mineTMin);
  const xb = xOf(mineTMax);
  const noDataClip = `<clipPath id="${fadeId}-nd"><rect x="${padL}" y="0" width="${Math.max(0, xa - padL).toFixed(1)}" height="${H}"/><rect x="${xb.toFixed(1)}" y="0" width="${Math.max(0, W - padR - xb).toFixed(1)}" height="${H}"/></clipPath>`;
  const noDataPath = fullD
    ? `<path class="pdf-src-mileage-spark-nodata" d="${fullD}" clip-path="url(#${fadeId}-nd)" fill="none"/>`
    : "";
  const dots = singleMoment
    ? ""
    : minePts
        .map((q) => `<circle class="pdf-src-mileage-spark-pt" cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="2.3" fill="#fff" stroke="${color}" stroke-width="1.4"/>`)
        .join("");
  return `<div class="pdf-src-mileage-spark" data-src-spark="${sourceKey}">
<svg class="pdf-src-mileage-spark-svg" data-pdf-chart-points="${mine.length}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Nobraukuma līkne: ${escChartText(sourceKey)}">
  <defs>
    <linearGradient id="${fadeId}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${color}" stop-opacity="0.22"/>
      <stop offset="1" stop-color="${color}" stop-opacity="0"/>
    </linearGradient>
  </defs>
  ${noDataPath ? `<defs>${noDataClip}</defs>` : ""}
  ${gridV}${gridH}${axisLine}
  ${noDataPath}
  ${fillPath}
  ${sourcePath}
  ${dots}
  ${yearLabels}
</svg>
${mileageSeriesSpanHtml(mine, sourceTableReadingCount(rows, sourceKey))}
</div>`;
}

export { PDF_MILEAGE_CHART_LINE, PDF_MILEAGE_CHART_GRID, PDF_MILEAGE_CHART_AXIS };
