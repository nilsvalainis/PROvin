/**
 * PDF «Nobraukuma vēsture» - maketa v4 variants A (Nila «jā» 03.12):
 * sarkans brīdinājums tikai krituma gadījumā, 4 skaitļi, viens grafiks ar gadu asi, divkolonnu tabula ar starpību.
 *
 * Šeit tikai aprēķini un grafika SVG (bez HTML čaulas) - lai tos var pārbaudīt atsevišķi.
 * Anomāliju loģika netiek mainīta: kritumi = `classifyOdometerAnomalies` klase `rollback` (tā pati, ko rāda admin),
 * ievades kļūdas = `detectPdfOdometerEntryErrors`, novecojuši dokumenti / sludinājums zem fiksētā / vizītes odometrs =
 * `analyzeUnifiedMileageAnomalies`.
 */
import { classifyOdometerAnomalies, type ClassifiedOdometerAnomaly } from "@/lib/odometer-anomaly-classify";
import { pdfOdometerEntryErrorSourceOrders } from "@/lib/pdf-odometer-entry-errors";
import {
  analyzeUnifiedMileageAnomalies,
  isListingMileageSource,
  parseChartOdometerKm,
  sortMileageChronological,
  type UnifiedMileageAnomalyAnalysis,
  type UnifiedMileageRow,
} from "@/lib/unified-mileage";

export type PdfMileageRowStatus = "ok" | "drop" | "entry_error" | "excluded";

export type PdfMileageHistoryModel = {
  analysis: UnifiedMileageAnomalyAnalysis;
  /** Kritumi (rollback), hronoloģiski. */
  drops: ClassifiedOdometerAnomaly[];
  dropOrders: Set<number>;
  entryErrorOrders: Set<number>;
  /** Līnijas punkti (hronoloģiski). */
  lineOrders: Set<number>;
  /** Starpība pret iepriekšējo līnijas rādījumu (km); nav - pirmajam vai ievades kļūdai. */
  diffBySourceOrder: Map<number, number>;
};

/**
 * @param activeListingOrders aktīvās „sludinājumā mazāk” rindas (sarkans marķieris, līnijā nav)
 */
export function buildPdfMileageHistoryModel(rows: UnifiedMileageRow[]): PdfMileageHistoryModel {
  const sorted = sortMileageChronological(rows);
  const analysis = analyzeUnifiedMileageAnomalies(sorted);
  const classified = classifyOdometerAnomalies(sorted);
  const drops = classified.filter((a) => a.class === "rollback");
  const dropOrders = new Set(drops.map((a) => a.sourceOrder));
  const entryErrorOrders = pdfOdometerEntryErrorSourceOrders(sorted, classified);
  for (const so of dropOrders) entryErrorOrders.delete(so);

  // Līnija: izlēcēju / novecojušu dokumentu / sludinājuma pārbaudi atkārto BEZ kritumiem un ievades kļūdām - citādi
  // ticams rādījums blakus kļūdai (piem. CSDD pirms Austrijas rādījuma vai pirms «33 900») izskatās pēc izlēcēja un
  // pazūd no līnijas. Sarkanās rindas un ievades kļūdas tas nemaina.
  const candidates = sorted.filter((r) => !dropOrders.has(r.sourceOrder) && !entryErrorOrders.has(r.sourceOrder));
  const lineAnalysis = analyzeUnifiedMileageAnomalies(candidates);
  const lineOrders = new Set<number>();
  for (const r of candidates) {
    if (parseChartOdometerKm(r.odometer) == null) continue;
    const so = r.sourceOrder;
    if (lineAnalysis.chartExcludeSourceOrders.has(so) || analysis.staleDocumentSourceOrders.has(so)) continue;
    if (analysis.listingBelowRecordedSourceOrders.has(so) || r.visitOdometer) continue;
    lineOrders.add(so);
  }

  const diffBySourceOrder = new Map<number, number>();
  let prevLineKm: number | null = null;
  for (const r of sorted) {
    const km = parseChartOdometerKm(r.odometer);
    if (km == null) continue;
    if (!entryErrorOrders.has(r.sourceOrder) && prevLineKm != null) diffBySourceOrder.set(r.sourceOrder, km - prevLineKm);
    if (lineOrders.has(r.sourceOrder) && !isListingMileageSource(r)) prevLineKm = km;
  }
  return { analysis, drops, dropOrders, entryErrorOrders, lineOrders, diffBySourceOrder };
}

/** Pirmais un pēdējais ticamais rādījums (pēdējais - ne sludinājums, ja ir cits). */
export function pdfMileageFirstLast(
  rows: UnifiedMileageRow[],
  model: Pick<PdfMileageHistoryModel, "lineOrders">,
): { first: UnifiedMileageRow; last: UnifiedMileageRow } | null {
  const line = sortMileageChronological(rows).filter((r) => model.lineOrders.has(r.sourceOrder));
  if (line.length === 0) return null;
  const official = line.filter((r) => !isListingMileageSource(r));
  return { first: line[0]!, last: (official.length > 0 ? official : line)[(official.length > 0 ? official : line).length - 1]! };
}

/* ---------------- Grafiks ---------------- */

const LINE = "#2563eb";
const GRID = "#eef1f5";
const AXIS_TEXT = "#64748b";
const RED = "#dc2626";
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
 * Viens grafiks ar gadu asi: līnija pa ticamajiem rādījumiem, kritumi - sarkans punkts ar raustītu līniju no
 * iepriekšējā līmeņa, ievades kļūda - tukšs pelēks punkts (līnijā nav), sludinājums - tukšs zils punkts.
 */
export function buildPdfMileageHistoryChartSvg(
  rows: UnifiedMileageRow[],
  model: PdfMileageHistoryModel,
  opts?: { markerSourceOrders?: Set<number>; W?: number; H?: number },
): string {
  const W = opts?.W ?? 680;
  const H = opts?.H ?? 200;
  const sorted = sortMileageChronological(rows).filter(
    (r) => parseChartOdometerKm(r.odometer) != null && Number.isFinite(r.sortableTime) && r.sortableTime > 0,
  );
  const km = (r: UnifiedMileageRow) => parseChartOdometerKm(r.odometer)!;
  const line = sorted.filter((r) => model.lineOrders.has(r.sourceOrder));
  if (line.length === 0) return "";
  const drops = sorted.filter((r) => model.dropOrders.has(r.sourceOrder));
  const errors = sorted.filter((r) => model.entryErrorOrders.has(r.sourceOrder));
  const markers = sorted.filter((r) => opts?.markerSourceOrders?.has(r.sourceOrder));

  const domainRows = [...line, ...drops, ...markers];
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
  const pts = base.map((r) => `${f(X(r.sortableTime))},${f(Y(km(r)))}`);
  const p: string[] = [];
  if (pts.length > 1) {
    const first = base[0]!;
    const last = base[base.length - 1]!;
    p.push(
      `<path d="M${f(X(first.sortableTime))},${f(Y(0))} L${pts.join(" L")} L${f(X(last.sortableTime))},${f(Y(0))}Z" fill="${LINE}" fill-opacity="0.06"/>`,
    );
    p.push(`<polyline points="${pts.join(" ")}" fill="none" stroke="${LINE}" stroke-width="2" stroke-linejoin="round"/>`);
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
  for (const r of errors) {
    const v = km(r);
    if (v > yMax) continue;
    p.push(`<circle cx="${f(X(r.sortableTime))}" cy="${f(Y(v))}" r="3.4" fill="#fff" stroke="${MUTED}" stroke-width="1.3"/>`);
  }
  for (const r of drops) {
    const d = model.drops.find((a) => a.sourceOrder === r.sourceOrder);
    const cx = X(r.sortableTime);
    if (d) {
      p.push(
        `<line x1="${f(cx)}" y1="${f(Y(d.fromKm))}" x2="${f(cx)}" y2="${f(Y(km(r)))}" stroke="${RED}" stroke-width="1" stroke-dasharray="2 2"/>`,
      );
    }
    p.push(`<circle cx="${f(cx)}" cy="${f(Y(km(r)))}" r="4.6" fill="${RED}" stroke="#fff" stroke-width="1.5"/>`);
  }
  for (const r of markers) {
    p.push(
      `<circle class="pdf-mileage-chart-marker" cx="${f(X(r.sortableTime))}" cy="${f(Y(km(r)))}" r="4.2" fill="${RED}" stroke="#fff" stroke-width="1.3"/>`,
    );
  }
  return `<svg class="pdf-mh-chart" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Inter,sans-serif" role="img" aria-label="Nobraukuma līkne">${g.join("")}${p.join("")}</svg>`;
}
