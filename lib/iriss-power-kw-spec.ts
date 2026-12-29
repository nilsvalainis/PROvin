/**
 * Jaudas kritērijs teksta formā (Nils 29.12.2026: «gribu redzēt tikai tos kilovatus, kurus norādīju»):
 * - viens skaitlis «150» = tieši 150 kW;
 * - saraksts «120, 129, 136, 147-149, 158» (komats, semikols vai atstarpe; drīkst jaukt ar diapazoniem) = tikai šīs vērtības;
 * - diapazons «110-150» un «no 150» kā līdz šim.
 * Avotu noapaļojumam (150 PS = 110 vai 111 kW) katrai vērtībai ±`IRISS_POWER_ROUNDING_KW`.
 * Izsolei ielasē iet viens aptverošais diapazons (`bounds`), precīzā atlase notiek pie mums (`irissPowerKwMatches`).
 * Kopīgs pasūtījumiem un radariem.
 */

export type IrissPowerKwRange = [number | null, number | null];
export type IrissPowerKwSpec = { ranges: IrissPowerKwRange[]; bounds: IrissPowerKwRange };

const KW_MIN = 20;
const KW_MAX = 1200;
const ok = (n: number) => Number.isInteger(n) && n >= KW_MIN && n <= KW_MAX;

/** null, ja teksts nav jaudas kritērijs šajās formās (tad lieto veco parsētāju). */
export function parseIrissPowerKwSpec(raw: string | null | undefined): IrissPowerKwSpec | null {
  const t = String(raw ?? "")
    .replace(/[‒–—―−]/g, "-")
    .replace(/\bkw\b/gi, " ")
    .trim();
  if (!t) return null;
  const from = t.match(/^no\s+(\d{2,4})$/i);
  if (from) return ok(Number(from[1])) ? { ranges: [[Number(from[1]), null]], bounds: [Number(from[1]), null] } : null;
  const ranges: IrissPowerKwRange[] = [];
  for (const part of t.replace(/\s*-\s*/g, "-").split(/[\s,;]+/).filter(Boolean)) {
    const m = part.match(/^(\d{2,4})(?:-(\d{2,4}))?$/);
    if (!m) return null;
    const a = Number(m[1]);
    const b = m[2] == null ? a : Number(m[2]);
    if (!ok(a) || !ok(b) || a > b) return null;
    ranges.push([a, b]);
  }
  if (ranges.length === 0) return null;
  const lows = ranges.map((r) => r[0]!);
  const highs = ranges.map((r) => r[1]!);
  return { ranges, bounds: [Math.min(...lows), Math.max(...highs)] };
}

/** Vairākas vērtības vai viens precīzs skaitlis (ne «no» un ne vienkāršs diapazons). */
export function irissPowerKwSpecIsList(spec: IrissPowerKwSpec | null): boolean {
  return spec != null && (spec.ranges.length > 1 || (spec.ranges[0]![0] != null && spec.ranges[0]![0] === spec.ranges[0]![1]));
}

export function irissPowerKwMatches(kw: number, ranges: readonly IrissPowerKwRange[], roundingKw: number): boolean {
  return ranges.some(([a, b]) => (a == null || kw >= a - roundingKw) && (b == null || kw <= b + roundingKw));
}

/** «120, 129, 147-149» - vienots pieraksts saglabāšanai. */
export function formatIrissPowerKwSpec(spec: IrissPowerKwSpec): string {
  return spec.ranges.map(([a, b]) => (b == null ? `no ${a}` : a === b ? String(a) : `${a}-${b}`)).join(", ");
}
