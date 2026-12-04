/** EUR formatēšana un parsēšana no centiem (LV komats, € simbols). */

export function formatEurFromCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const eur = `${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
  return `${sign}${eur} €`;
}

export type ParseEuroTextOptions = {
  minCents?: number;
  maxCents?: number;
};

/**
 * „79,99” / „79.99” / „79,99 €” -> centi. Tukšs = null. Nederīgs = "invalid".
 */
export function parseEuroTextToCents(
  raw: string,
  opts?: ParseEuroTextOptions,
): number | null | "invalid" {
  const t = raw.trim().replace(/\s/g, "").replace(/€/g, "").replace(",", ".");
  if (!t) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return "invalid";
  const euros = Number(t);
  if (!Number.isFinite(euros) || euros <= 0) return "invalid";
  const cents = Math.round(euros * 100);
  const maxCents = opts?.maxCents ?? 1_000_000;
  if (cents > maxCents) return "invalid";
  const minCents = opts?.minCents ?? 1;
  if (cents < minCents) return "invalid";
  return cents;
}