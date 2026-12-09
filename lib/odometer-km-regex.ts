/**
 * Kopīgas nobraukuma (km) skaitļu regex kārtulas parseriem.
 * Tikai kilometri; tkm/mi šeit netiek lietots.
 */

/** Ciparu kārtula: `\d{1,3}` ar tūkstošu grupām nedrīkst nogriezt garāku skaitli (piem. 202 no 2023). */
export const ODOMETER_KM_NUMERIC = "(?:\\d{1,3}(?:[,\\.\\s]\\d{3})*|\\d{4,7})(?!\\d)";

/** 19xx/20xx bez `km` vienības parasti ir gads, ne nobraukums. */
export function isLikelyYearNotOdometerKm(km: string, hasExplicitKmUnit: boolean): boolean {
  if (hasExplicitKmUnit) return false;
  if (!/^\d{4}$/.test(km)) return false;
  const year = Number.parseInt(km, 10);
  return year >= 1980 && year <= 2100;
}