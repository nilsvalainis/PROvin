/** Vienots diapazonu formatējums IRISS sarakstam (€ / km), bez smagajām IRISS admin atkarībām. */

export function groupIrissListThousands(raw: string): string {
  const n = Number(raw.replace(",", "."));
  if (!Number.isFinite(n)) return raw;
  return Number.isInteger(n) ? String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") : raw;
}

/**
 * «20000-27000» / «20 000 – 27 000 EUR» -> «20 000-27 000 €», «15000-250000» -> «15 000-250 000 km».
 */
export function formatIrissListRange(raw: string, unit: "€" | "km"): string | null {
  const unitRe = unit === "€" ? /€|\beur\b|\beiro\b/gi : /\bkm\b/gi;
  const compact = raw.replace(unitRe, "").replace(/\s+/g, "");
  const m = compact.match(/^(\d+(?:[.,]\d+)?)[-\u2013\u2014](\d+(?:[.,]\d+)?)$/);
  if (!m) return null;
  return `${groupIrissListThousands(m[1]!)}-${groupIrissListThousands(m[2]!)} ${unit}`;
}