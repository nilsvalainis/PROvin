export function formatPrvInvoiceNumber(year: number, seq: number): string {
  return `PRV-${year}-${String(seq).padStart(4, "0")}`;
}

/** `PRV-2026-0007` -> gads un kārtas numurs. Citas sērijas (IRS u.c.) - `null`. */
export function parsePrvInvoiceNumber(invoiceNumber: string): { year: number; seq: number } | null {
  const m = /^PRV-(\d{4})-(\d{4,})$/.exec(invoiceNumber.trim());
  if (!m) return null;
  const seq = Number.parseInt(m[2]!, 10);
  return Number.isSafeInteger(seq) && seq > 0 ? { year: Number.parseInt(m[1]!, 10), seq } : null;
}

export function parsePrvInvoiceSequence(invoiceNumber: string, year: number): number | null {
  const p = parsePrvInvoiceNumber(invoiceNumber);
  return p && p.year === year ? p.seq : null;
}

const RIGA_YEAR = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Riga", year: "numeric" });

/** Rēķina gads pēc Rīgas laika - tas pats, kas datumā uz rēķina (serveris strādā UTC). */
export function invoiceYearRiga(createdUnix: number): number {
  return Number.parseInt(RIGA_YEAR.format(new Date(createdUnix * 1000)), 10);
}
