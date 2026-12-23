/** Atsevišķā failā: IRISS sarakstiem vajag tikai šo, nevis visu AI komentāru formatēšanas bibliotēku. */
const UNICODE_DASH_CHAR_RE = /[\u2012\u2013\u2014\u2015\u2212]/g;

/** Unicode em/en dashes look like AI; client copy uses ASCII hyphen. */
export function applyProvinHumanDashes(text: string): string {
  if (!text) return text;
  return text.replace(UNICODE_DASH_CHAR_RE, (_ch, offset: number) => {
    const prev = offset > 0 ? text[offset - 1] ?? "" : "";
    const next = offset + 1 < text.length ? text[offset + 1] ?? "" : "";
    if (/\d/.test(prev) && /\d/.test(next)) return "-";
    if (/\s/.test(prev) && /\s/.test(next)) return "-";
    if (/\p{L}/u.test(prev) && /\p{L}/u.test(next)) return " - ";
    return "-";
  });
}
