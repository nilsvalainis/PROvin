/**
 * Dīlera vāka nobraukuma grafiks (06.11.2026 Dizaineris kanons):
 * kumulatīvā monotone cubic līkne + nobraukums pa kalendāra gadiem.
 * Nav `unified-mileage-chart` (tur ir cita līkne).
 */
import { hatchInShapeSvg } from "@/lib/report-pdf-print-palette";
import type { AutoRecordsServiceRow } from "@/lib/auto-records-paste-parse";
import {
  autoRecordsMileageRowHasData,
  formatAutoRecordsDateForOutput,
} from "@/lib/auto-records-paste-parse";
import type { AutoRecordsServiceWorkRow } from "@/lib/auto-records-service-works";
import { formatServiceWorkOdometer } from "@/lib/auto-records-service-works";
import { PDF_BRAND_BLUE_HEX } from "@/lib/client-report-pdf-layout-draft";
import { translateClientReportStatic, type ClientReportLang } from "@/lib/client-report-i18n";
import {
  buildPdfFirstLastReadingSpanHtml,
  printableDealerServiceWorks,
} from "@/lib/pdf-dealer-service-visits";
import {
  analyzeUnifiedMileageAnomalies,
  parseMileageDateForSort,
  type UnifiedMileageRow,
} from "@/lib/unified-mileage";
import { monotoneCubicSvgPath } from "@/lib/unified-mileage-chart";
import { findObviousLowMileageIndices, findObviousMileageOutlierIndices } from "@/lib/mileage-obvious-outliers";

const MS_DAY = 86_400_000;
const PLOT_X0 = 48;
const PLOT_X1 = 704;
const PLOT_W = PLOT_X1 - PLOT_X0;
const CURVE_Y0 = 162;
const CURVE_Y1 = 24;
const CURVE_H = CURVE_Y0 - CURVE_Y1;
/** 09.12 (Nils, makets #p2): atstarpe «NOBRAUKUMS PA GADIEM» - «tūkst. km gadā» 12 px (bija ~2-4), stabiņi nobīdīti uz leju. */
const BAR_BASE_Y = 310;
const BAR_H = 82;
const BAR_HEADING_Y = 191;
/** Y ass vienība stabiņiem - pie ass, virs augšējās atzīmes (Nils 26.11). */
const BAR_UNIT_Y = 217;
const VIEW_W = 720;
const VIEW_H_FULL = 350;
const VIEW_H_CURVE = 190;
const LINE_WIDTH = 2.05;
const BRAND = PDF_BRAND_BLUE_HEX;

export type DealerCoverMileagePoint = {
  day: number;
  ms: number;
  km: number;
  dateDisplay: string;
};

export type DealerCoverYearlyFlag = "precise" | "estimate" | "partial";

export type DealerCoverYearlyRow = {
  year: number;
  km: number;
  kmUnrounded: number;
  flag: DealerCoverYearlyFlag;
  readings: number;
  startMs: number;
  endMs: number;
  boundaryStartUncertain: boolean;
  boundaryEndUncertain: boolean;
};

export type DealerCoverMileageSeries = {
  precise: DealerCoverMileagePoint[];
  excludedCount: number;
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function t(lv: string, lang: ClientReportLang): string {
  return translateClientReportStatic(lv, lang);
}

function pointTimeMs(date: string): number | null {
  const raw = date.trim();
  if (!raw) return null;
  const sorted = parseMileageDateForSort(raw);
  if (sorted !== Number.NEGATIVE_INFINITY) return sorted;
  const yearOnly = raw.match(/^(\d{4})$/);
  if (yearOnly) return Date.UTC(Number(yearOnly[1]), 0, 1);
  return null;
}

/** Vāka punkti: arī 0-99 km (pirmā reģistrācija), pretēji `parseOdometerKm` (≥100). */
export function parseDealerCoverOdometerKm(raw: string): number | null {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function utcDay(ms: number): number {
  return Math.floor(ms / MS_DAY);
}

function yearOfDay(day: number): number {
  return new Date(day * MS_DAY).getUTCFullYear();
}

function yearStartDay(year: number): number {
  return utcDay(Date.UTC(year, 0, 1));
}

function toCoverPoint(date: string, odometer: string): DealerCoverMileagePoint | null {
  const ms = pointTimeMs(date);
  const km = parseDealerCoverOdometerKm(odometer);
  if (ms == null || km == null) return null;
  const dateDisplay = formatAutoRecordsDateForOutput(date) || date.trim();
  return { day: utcDay(ms), ms, km, dateDisplay };
}

function sortCoverPoints(points: DealerCoverMileagePoint[]): DealerCoverMileagePoint[] {
  return [...points].sort((a, b) => (a.day !== b.day ? a.day - b.day : a.km - b.km));
}

export function collectDealerCoverMileagePoints(
  serviceWorks: AutoRecordsServiceWorkRow[],
  mileageRows?: AutoRecordsServiceRow[] | null,
): DealerCoverMileagePoint[] {
  const fromHistory = (mileageRows ?? [])
    .filter(autoRecordsMileageRowHasData)
    .map((row) => toCoverPoint(row.date, row.odometer))
    .filter((p): p is DealerCoverMileagePoint => p != null);
  if (fromHistory.length > 0) return sortCoverPoints(fromHistory);

  return sortCoverPoints(
    printableDealerServiceWorks(serviceWorks, { includeKmOnly: true })
      .map((row) => toCoverPoint(row.date, row.odometer))
      .filter((p): p is DealerCoverMileagePoint => p != null),
  );
}

/**
 * Mākslīgie kritumi / adatas - ārā no līknes, nav viltojums.
 * Tā pati `analyzeUnifiedMileageAnomalies` filtrēšana kā pārējā atskaitē.
 */
export function filterDealerCoverPrecisePoints(
  points: DealerCoverMileagePoint[],
): DealerCoverMileageSeries {
  if (points.length === 0) return { precise: [], excludedCount: 0 };
  // 11.12: acīmredzams izlēcējs (> 3× abiem kaimiņiem, piem. 2 512 712 km starp ~32 300 km) - ārā pirms analīzes,
  // citādi Y ass stiepjas līdz miljoniem (> 2 000 000 km `parseOdometerKm` analīzē vispār neredz).
  const outliers = findObviousMileageOutlierIndices(points.map((p) => ({ km: p.km, time: p.ms })));
  const afterHigh = points.filter((_, i) => !outliers.has(i));
  // 17.12: 0 km / krasi zemāks rādījums starp augstākiem («Piegāde» 0 km) - arī ārā (līkne nekrīt līdz 0).
  const low = findObviousLowMileageIndices(afterHigh.map((p) => ({ km: p.km, time: p.ms })));
  const kept = afterHigh.filter((_, i) => !low.has(i));
  const outlierCount = outliers.size + low.size;
  const rows: UnifiedMileageRow[] = kept.map((p, i) => ({
    date: p.dateDisplay,
    odometer: String(p.km),
    country: "",
    sortableTime: p.ms,
    sourceOrder: i,
    sourceLabel: "OFICIĀLĀ DĪLERA DATI",
  }));
  const { chartExcludeSourceOrders } = analyzeUnifiedMileageAnomalies(rows);
  const precise = kept.filter((_, i) => !chartExcludeSourceOrders.has(i));
  return { precise, excludedCount: outlierCount + chartExcludeSourceOrders.size };
}

function bisectRightDay(days: number[], day: number): number {
  let lo = 0;
  let hi = days.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (days[mid]! <= day) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Lineāra interpolācija starp tuvākajiem precīzajiem ierakstiem.
 * Precīza robeža ņem pēdējo rādījumu tajā dienā. Robeža ir neskaidra, ja
 * iekļaujošie ieraksti izlaiž kalendāra gadu (`year[j] - year[i] > 1`).
 */
export function interpolateDealerCoverBoundary(
  points: DealerCoverMileagePoint[],
  day: number,
): { km: number; uncertain: boolean } {
  const days = points.map((p) => p.day);
  const i = bisectRightDay(days, day) - 1;
  const cur = points[i]!;
  if (cur.day === day) return { km: cur.km, uncertain: false };
  const next = points[i + 1]!;
  const span = next.day - cur.day;
  const km = span === 0 ? next.km : cur.km + ((next.km - cur.km) * (day - cur.day)) / span;
  return { km, uncertain: yearOfDay(next.day) - yearOfDay(cur.day) > 1 };
}

export function computeDealerCoverYearlyMileage(
  points: DealerCoverMileagePoint[],
): DealerCoverYearlyRow[] {
  if (points.length < 2) return [];
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const y0 = yearOfDay(first.day);
  const y1 = yearOfDay(last.day);
  const rows: DealerCoverYearlyRow[] = [];
  for (let year = y0; year <= y1; year++) {
    const calendarStart = yearStartDay(year);
    const calendarEnd = yearStartDay(year + 1);
    const start = Math.max(first.day, calendarStart);
    const end = Math.min(last.day, calendarEnd);
    if (end <= start) continue;
    const a = interpolateDealerCoverBoundary(points, start);
    const b = interpolateDealerCoverBoundary(points, end);
    const readings = points.reduce((n, p) => n + (yearOfDay(p.day) === year ? 1 : 0), 0);
    const incomplete = start > calendarStart || end < calendarEnd;
    const flag: DealerCoverYearlyFlag = incomplete
      ? "partial"
      : !readings || a.uncertain || b.uncertain
        ? "estimate"
        : "precise";
    const kmUnrounded = b.km - a.km;
    rows.push({
      year,
      km: Math.round(kmUnrounded),
      kmUnrounded,
      flag,
      readings,
      startMs: start * MS_DAY,
      endMs: end * MS_DAY,
      boundaryStartUncertain: a.uncertain,
      boundaryEndUncertain: b.uncertain,
    });
  }
  return rows;
}

function niceAxis(maxValue: number, targetSteps: number): { max: number; step: number } {
  const minMax = Math.max(maxValue, 1);
  const raw = minMax / targetSteps;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / pow;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 8 ? 8 : 10;
  let step = nice * pow;
  let max = step * targetSteps;
  if (max < minMax) {
    step *= 1.25;
    max = step * targetSteps;
  }
  if (max < minMax) {
    step = nice * pow * 2;
    max = step * targetSteps;
  }
  return { max, step };
}

function formatThousandsLabel(km: number): string {
  const thousands = km / 1000;
  if (Number.isInteger(thousands)) return String(thousands);
  return String(Number(thousands.toFixed(1)));
}

function formatKmPlain(km: number): string {
  return Math.round(km)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** A15: grafika punkti ir nobraukuma «rādījumi», nevis avota «ieraksti» (tie skaitās virsrakstā). */
function readingCountLabel(n: number, lang: ClientReportLang): string {
  return n === 1
    ? t("1 rādījums", lang)
    : t("{n} rādījumi", lang).replace("{n}", String(n));
}

function preciseCountLabel(n: number, lang: ClientReportLang): string {
  return n === 1
    ? t("1 precīzs rādījums", lang)
    : t("{n} precīzi rādījumi", lang).replace("{n}", String(n));
}

function xOf(day: number, d0: number, d1: number): number {
  if (d1 === d0) return (PLOT_X0 + PLOT_X1) / 2;
  return PLOT_X0 + ((day - d0) / (d1 - d0)) * PLOT_W;
}

function jewelHtml(x: number, y: number, end: boolean): string {
  const halo = end ? 5.6 : 3.7;
  const disk = end ? 3.5 : 2.25;
  const core = end ? 2.5 : 1.55;
  const cx = x.toFixed(1);
  const cy = y.toFixed(1);
  return `<circle cx="${cx}" cy="${cy}" r="${halo}" fill="${BRAND}" fill-opacity="0.15"/><circle cx="${cx}" cy="${cy}" r="${disk}" fill="#fff"/><circle cx="${cx}" cy="${cy}" r="${core}" fill="${BRAND}"/>`;
}

function barStyle(flag: DealerCoverYearlyFlag): string {
  if (flag === "precise") return `fill="${BRAND}" fill-opacity=".78"`;
  if (flag === "estimate") {
    return `fill="none" stroke="${BRAND}" stroke-opacity=".38" stroke-width=".8"`;
  }
  return `fill="${BRAND}" fill-opacity=".06" stroke="${BRAND}" stroke-opacity=".6" stroke-width="1"`;
}

function barPath(xx: number, w: number, yy: number): string {
  const h = BAR_BASE_Y - yy;
  const rad = Math.min(2, w / 2, Math.max(h / 2, 0));
  return `M ${xx.toFixed(2)} ${BAR_BASE_Y} V ${(yy + rad).toFixed(2)} Q ${xx.toFixed(2)} ${yy.toFixed(2)} ${(xx + rad).toFixed(2)} ${yy.toFixed(2)} H ${(xx + w - rad).toFixed(2)} Q ${(xx + w).toFixed(2)} ${yy.toFixed(2)} ${(xx + w).toFixed(2)} ${(yy + rad).toFixed(2)} V ${BAR_BASE_Y} Z`;
}

function excludedNote(count: number, lang: ClientReportLang): string {
  if (count <= 0) return "";
  const head =
    count === 1
      ? t("1 ieraksts ar mākslīgu kritumu grafikā nav rādīts - tāpat kā esošajā atskaitē.", lang)
      : t("{n} ieraksti ar mākslīgu kritumu grafikā nav rādīti - tāpat kā esošajā atskaitē.", lang).replace(
          "{n}",
          String(count),
        );
  return head;
}

export type DealerCoverLegendKeys = {
  dot: boolean;
  line: boolean;
  precise: boolean;
  estimate: boolean;
  partial: boolean;
};

/** Leģendā tikai tie elementi, kas šajā grafikā tiešām ir zīmēti (Nils 26.11). */
export function dealerCoverLegendKeys(
  pointCount: number,
  years: DealerCoverYearlyRow[],
): DealerCoverLegendKeys {
  return {
    dot: pointCount >= 1,
    line: pointCount >= 2,
    precise: years.some((r) => r.flag === "precise"),
    estimate: years.some((r) => r.flag === "estimate"),
    partial: years.some((r) => r.flag === "partial"),
  };
}

/**
 * Klientam saprotams skaidrojums (Nils 26.11): tikai par to, kas grafikā ir.
 * Nepilni gadi + svītrotie stabiņi; ja viss precīzs - tukšs.
 */
export function dealerCoverYearlyExplanation(
  years: DealerCoverYearlyRow[],
  first: DealerCoverMileagePoint,
  last: DealerCoverMileagePoint,
  lang: ClientReportLang,
): string {
  const parts: string[] = [];
  const partial = years.filter((r) => r.flag === "partial");
  if (partial.length > 0) {
    const firstYear = yearOfDay(first.day);
    const lastYear = yearOfDay(last.day);
    const fill = (s: string, y: number) =>
      s
        .replace("{y0}", String(firstYear))
        .replace("{y1}", String(lastYear))
        .replace("{y}", String(y))
        .replace("{d0}", first.dateDisplay)
        .replace("{d1}", last.dateDisplay);
    if (years.length === 1) {
      parts.push(fill(t("{y} ir nepilns gads (dati no {d0} līdz {d1}).", lang), partial[0]!.year));
    } else if (partial.length >= 2) {
      parts.push(
        fill(
          t("{y0} un {y1} ir nepilni gadi (dati no {d0} līdz {d1}), nobraukums sadalīts proporcionāli dienām.", lang),
          firstYear,
        ),
      );
    } else if (partial[0]!.year === firstYear) {
      parts.push(
        fill(t("{y} ir nepilns gads (dati no {d0}), nobraukums sadalīts proporcionāli dienām.", lang), firstYear),
      );
    } else {
      parts.push(
        fill(t("{y} ir nepilns gads (dati līdz {d1}), nobraukums sadalīts proporcionāli dienām.", lang), lastYear),
      );
    }
  }
  if (years.some((r) => r.flag === "estimate")) {
    parts.push(t("Svītrotie stabiņi - aptuvens sadalījums, jo starp rādījumiem ir vairāki gadi.", lang));
  }
  return parts.join(" ");
}

/**
 * 09.12 (Nils, makets #p2 A): divas mini leģendas pie savu grafiku.
 * Līnijas grafikam VIRS tā: «Ieraksts» + «Savienojums starp ierakstiem»; stabiņiem ZEM tā: «Pilns gads» + «Nepilns gads (daļa gada)».
 * Katra viena rinda; vecā 4 vienību leģenda nav.
 */
function lineLegendHtml(keys: DealerCoverLegendKeys, lang: ClientReportLang): string {
  const items: string[] = [];
  if (keys.dot) items.push(`<span><b></b>${escapeHtml(t("Ieraksts", lang))}</span>`);
  if (keys.line) items.push(`<span><i></i>${escapeHtml(t("Savienojums starp ierakstiem", lang))}</span>`);
  if (items.length === 0) return "";
  return `<div class="pdf-dealer-cover-leg pdf-dealer-cover-leg--line">${items.join("")}</div>`;
}

function barLegendHtml(keys: DealerCoverLegendKeys, lang: ClientReportLang): string {
  const items: string[] = [];
  if (keys.precise || keys.estimate) {
    items.push(`<span><em class="pdf-dealer-cover-bar-key"></em>${escapeHtml(t("Pilns gads", lang))}</span>`);
  }
  if (keys.partial) {
    items.push(
      `<span><em class="pdf-dealer-cover-bar-key pdf-dealer-cover-bar-key--partial"></em>${escapeHtml(t("Nepilns gads (daļa gada)", lang))}</span>`,
    );
  }
  if (items.length === 0) return "";
  return `<div class="pdf-dealer-cover-leg pdf-dealer-cover-leg--bars">${items.join("")}</div>`;
}

/** Pirmā / pēdējā rādījuma dati, ko vāks nodod apvienotajai vizīšu kartiņai. */
export type DealerCoverSpanInfo = {
  firstKm: string;
  lastKm: string;
  firstDate: string;
  lastDate: string;
  readingCount: number;
  readingsLabel: string;
};

export type DealerCoverMileageChartOptions = {
  /** Nils 09.12 (makets #p3): ja atdod HTML, tas aizstāj vienkāršo «4 km ... 204 356 km» kartiņu (apvienota ar vizīšu kopsavilkumu). */
  renderSpan?: (info: DealerCoverSpanInfo) => string;
};

export function buildDealerCoverMileageChartHtml(
  series: DealerCoverMileageSeries,
  lang: ClientReportLang = "lv",
  opts: DealerCoverMileageChartOptions = {},
): string {
  const pts = series.precise;
  if (pts.length === 0) return "";

  const d0 = pts[0]!.day;
  const d1 = pts[pts.length - 1]!.day;
  const kmMaxData = Math.max(...pts.map((p) => p.km), 0);
  const curveAxis = niceAxis(kmMaxData, 4);
  const showLine = pts.length >= 2;
  const years = showLine ? computeDealerCoverYearlyMileage(pts) : [];
  const showBars = years.length > 0;
  const viewH = showBars ? VIEW_H_FULL : VIEW_H_CURVE;

  const xy = pts.map((p) => ({
    x: xOf(p.day, d0, d1),
    y: CURVE_Y0 - (p.km / curveAxis.max) * CURVE_H,
  }));

  const grid: string[] = [];
  for (let v = 0; v <= curveAxis.max + curveAxis.step / 2; v += curveAxis.step) {
    const y = CURVE_Y0 - (v / curveAxis.max) * CURVE_H;
    const zero = v === 0;
    const dash = zero ? "" : ` stroke-dasharray="2 4"`;
    const op = zero ? "0.14" : "0.07";
    grid.push(
      `<line x1="${PLOT_X0}" x2="${PLOT_X1}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#0f172a" stroke-opacity="${op}"${dash}/>`,
      `<text x="40" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="pdf-dealer-cover-ax">${escapeHtml(formatThousandsLabel(v))}</text>`,
    );
  }

  const pathD = showLine ? monotoneCubicSvgPath(xy) : "";
  const pathHtml = pathD
    ? `<path class="pdf-dealer-cover-curve-path" d="${pathD}" fill="none" stroke="${BRAND}" stroke-width="${LINE_WIDTH}" stroke-linecap="round"/>`
    : "";

  const jewels = xy
    .map((p, i) => jewelHtml(p.x, p.y, i === 0 || i === xy.length - 1))
    .join("");

  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  const firstPt = xy[0]!;
  const lastPt = xy[xy.length - 1]!;
  const kmLabels =
    pts.length === 1
      ? `<text x="${(firstPt.x + 10).toFixed(1)}" y="${(firstPt.y - 10).toFixed(1)}" class="pdf-dealer-cover-pl">${escapeHtml(formatKmPlain(first.km))}</text>`
      : `<text x="${(firstPt.x + 10).toFixed(1)}" y="${(firstPt.y - 10).toFixed(1)}" class="pdf-dealer-cover-pl">${escapeHtml(formatKmPlain(first.km))}</text><text x="${(lastPt.x - 10).toFixed(1)}" y="${Math.min(lastPt.y - 12, 18.4).toFixed(1)}" text-anchor="end" class="pdf-dealer-cover-pl">${escapeHtml(formatKmPlain(last.km))}</text>`;

  let barsHtml = "";
  if (showBars) {
    const yearMax = Math.max(...years.map((r) => r.kmUnrounded), 1);
    const barAxis = niceAxis(yearMax, 3);
    const yBar = (km: number) => BAR_BASE_Y - (km / barAxis.max) * BAR_H;
    const barGrid: string[] = [];
    for (let v = 0; v <= barAxis.max + barAxis.step / 2; v += barAxis.step) {
      const y = yBar(v);
      const op = v === 0 ? "0.14" : "0.065";
      barGrid.push(
        `<line x1="${PLOT_X0}" x2="${PLOT_X1}" y1="${y.toFixed(2)}" y2="${y.toFixed(2)}" stroke="#0f172a" stroke-opacity="${op}"/>`,
        `<text x="40" y="${(y + 3.5).toFixed(2)}" text-anchor="end" class="pdf-dealer-cover-ax">${escapeHtml(formatThousandsLabel(v))}</text>`,
      );
    }
    const barShapes: string[] = [];
    for (const row of years) {
      const xa = xOf(utcDay(row.startMs), d0, d1);
      const xb = xOf(utcDay(row.endMs), d0, d1);
      const gap = xb - xa;
      const inset = gap > 12 ? 6 : Math.max(0.5, gap / 4);
      const xx = xa + inset;
      const w = Math.max(1, xb - xa - inset * 2);
      const yy = yBar(Math.max(0, row.kmUnrounded));
      barShapes.push(
        ...(row.flag === "estimate"
          ? [
              hatchInShapeSvg(`pdf-dealer-est-${row.year}`, `<path d="${barPath(xx, w, yy)}"/>`, "#BCD6F3", 1.4, 3.6, {
                cx: xx + w / 2,
                cy: (yy + BAR_BASE_Y) / 2,
                r: Math.hypot(w, BAR_BASE_Y - yy) / 2 + 2,
              }),
            ]
          : []),
        `<path data-year="${row.year}" data-status="${row.flag}" d="${barPath(xx, w, yy)}" ${barStyle(row.flag)}/>`,
        `<line x1="${xa.toFixed(2)}" x2="${xa.toFixed(2)}" y1="${BAR_BASE_Y}" y2="${BAR_BASE_Y + 4}" stroke="#94a3b8"/>`,
        `<text x="${((xa + xb) / 2).toFixed(2)}" y="${BAR_BASE_Y + 19}" text-anchor="middle" class="pdf-dealer-cover-year">${row.year}</text>`,
      );
      if (row.flag === "partial") {
        barShapes.push(
          `<text x="${((xa + xb) / 2).toFixed(2)}" y="${BAR_BASE_Y + 31}" text-anchor="middle" class="pdf-dealer-cover-partial">${escapeHtml(t("nepilns", lang))}</text>`,
        );
      }
    }
    barsHtml = `<text x="${PLOT_X0}" y="${BAR_HEADING_Y}" class="pdf-dealer-cover-year-heading">${escapeHtml(t("NOBRAUKUMS PA GADIEM", lang))}</text><text x="2" y="${BAR_UNIT_Y}" class="pdf-dealer-cover-unit">${escapeHtml(t("tūkst. km gadā", lang))}</text>${barGrid.join("")}${barShapes.join("")}`;
  }

  const aria = escapeHtml(t("Nobraukuma vēsture un nobraukums pa kalendāra gadiem", lang));
  const svg = `<svg class="pdf-dealer-cover-curve" viewBox="0 0 ${VIEW_W} ${viewH}" role="img" aria-label="${aria}" xmlns="http://www.w3.org/2000/svg">
    <text x="2" y="12" class="pdf-dealer-cover-unit">${escapeHtml(t("tūkst. km", lang))}</text>
    ${grid.join("")}
    ${pathHtml}
    ${jewels}
    ${kmLabels}
    ${barsHtml}
  </svg>`;

  const heading = `<div class="pdf-dealer-cover__lbl">${escapeHtml(t("Nobraukums", lang))} · ${escapeHtml(preciseCountLabel(pts.length, lang))}</div>`;
  const defaultSpan =
    pts.length >= 2
      ? buildPdfFirstLastReadingSpanHtml({
          firstKm: formatServiceWorkOdometer(String(first.km)),
          lastKm: formatServiceWorkOdometer(String(last.km)),
          firstMeta: first.dateDisplay,
          lastMeta: [last.dateDisplay, readingCountLabel(pts.length, lang)].filter(Boolean).join(" · "),
        })
      : "";
  const merged =
    pts.length >= 2 && opts.renderSpan
      ? opts.renderSpan({
          firstKm: formatServiceWorkOdometer(String(first.km)),
          lastKm: formatServiceWorkOdometer(String(last.km)),
          firstDate: first.dateDisplay,
          lastDate: last.dateDisplay,
          readingCount: pts.length,
          readingsLabel: readingCountLabel(pts.length, lang),
        })
      : "";
  const span = merged || defaultSpan;
  const explanation =
    pts.length >= 2 ? dealerCoverYearlyExplanation(years, first, last, lang) : "";
  const noteText = [explanation, excludedNote(series.excludedCount, lang)].filter(Boolean).join(" ");
  const note = noteText ? `<div class="pdf-dealer-cover-note">${escapeHtml(noteText)}</div>` : "";
  const legendKeys = dealerCoverLegendKeys(pts.length, years);
  const lineLegend = lineLegendHtml(legendKeys, lang);
  const barLegend = showBars ? barLegendHtml(legendKeys, lang) : "";

  return `${heading}${lineLegend}${svg}${barLegend}${span}${note}`;
}
