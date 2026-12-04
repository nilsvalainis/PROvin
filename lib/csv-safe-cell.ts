/**
 * Droša CSV šūna: formulas raksturojošie simboli tikai virkņu vērtībām (skaitļu tipus nemaina).
 * Excel atvēršanai klienta Blob eksportos pievieno {@link CSV_UTF8_BOM}.
 */
export const CSV_UTF8_BOM = "\uFEFF";

/** Pievieno UTF-8 BOM virknei pirms lejupielādes pārlūkā (Excel latviešu burtiem). */
export function withCsvUtf8Bom(csv: string): string {
  return csv.startsWith(CSV_UTF8_BOM) ? csv : `${CSV_UTF8_BOM}${csv}`;
}

/** Teksta šūna, ko izklājlapa uztvertu kā formulu (`=`, `+`, `-`, `@`), saņem priekšā apostrofu. */
export function csvCell(value: string | number): string {
  let s = String(value);
  if (typeof value === "string" && (/^[=+@\t\r]/.test(s) || /^-(?!\d*(?:[.,]\d+)?$)/.test(s))) s = `'${s}`;
  if (/[",\n\r;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}