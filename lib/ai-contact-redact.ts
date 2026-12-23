const AI_EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
/** Starptautisks numurs (+371 29 502 039) vai LV mobilais (8 cipari, sākas ar 2). */
const AI_PHONE_RE = /\+\d{1,3}(?:[\s-]?\d){6,12}(?!\d)|(?<![\d.,])2\d(?:[\s-]?\d){6}(?!\d|[.,]\d|\s?km)/g;

/** Uzņēmumu nosaukumu vispārīgie vārdi - atsevišķi tie nav personas dati un maina piezīmes jēgu. */
const GENERIC_COMPANY_WORDS = new Set(
  (
    "sia ab as uab oü ou ik zs gmbh ltd llc inc kg ag bv sp zoo auto autos auto's avto cars car motors motor moto " +
    "centrs centre center serviss servisa service services salons tirgus tirdzniecība imports import eksports export " +
    "transports transport logistika logistics group grupa grupas holding holdings latvija latvia rīga riga baltic baltija " +
    "baltijas eu europe eiropa garāža garage parks park detaļas parts noma rent trade trading un and"
  ).split(" "),
);

/**
 * 25.11: personas kontaktdati (e-pasts, tālrunis) no klienta brīvā teksta netiek sūtīti AI.
 * 23.12: arī paša klienta vārds, ja viņš ar to parakstījies piezīmēs. Uzrunu e-pastā liek kods, ne AI.
 * VIN, km, datumi un cenas paliek.
 */
export function redactContactDataForAi(text: string, customerName?: string | null): string {
  if (!text) return text;
  let out = text.replace(AI_EMAIL_RE, "[e-pasts]").replace(AI_PHONE_RE, "[tālrunis]");
  const parts = (customerName ?? "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (parts.length === 0) return out;
  const hide = (pattern: string) => {
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "giu"), "[klients]");
  };
  // Vispirms viss nosaukums («SIA Auto Centrs»), tad atsevišķie vārdi, izņemot vispārīgos: «auto» piezīmēs ir auto.
  if (parts.length > 1) hide(parts.join("[^\\p{L}\\p{N}]+"));
  for (const part of parts) {
    if (part.length >= 3 && !/^\p{N}+$/u.test(part) && !GENERIC_COMPANY_WORDS.has(part.toLowerCase())) hide(part);
  }
  return out;
}
