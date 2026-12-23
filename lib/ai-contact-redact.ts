const AI_EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
/** Starptautisks numurs (+371 29 502 039) vai LV mobilais (8 cipari, sākas ar 2). */
const AI_PHONE_RE = /\+\d{1,3}(?:[\s-]?\d){6,12}(?!\d)|(?<![\d.,])2\d(?:[\s-]?\d){6}(?!\d|[.,]\d|\s?km)/g;

/**
 * 25.11: personas kontaktdati (e-pasts, tālrunis) no klienta brīvā teksta netiek sūtīti AI.
 * 23.12: arī paša klienta vārds, ja viņš ar to parakstījies piezīmēs. Uzrunu e-pastā liek kods, ne AI.
 * VIN, km, datumi un cenas paliek.
 */
export function redactContactDataForAi(text: string, customerName?: string | null): string {
  if (!text) return text;
  let out = text.replace(AI_EMAIL_RE, "[e-pasts]").replace(AI_PHONE_RE, "[tālrunis]");
  for (const part of (customerName ?? "").split(/[^\p{L}]+/u)) {
    if (part.length < 3) continue;
    out = out.replace(new RegExp(`(?<!\\p{L})${part}(?!\\p{L})`, "giu"), "[klients]");
  }
  return out;
}
