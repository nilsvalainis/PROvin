/**
 * Īsi, neitrāli latviešu teksti operatoram un klientam (bez HTTP, stack, JSON, angļu kodiem).
 */

export const OPERATOR_DELETE_FAILED_LV = "Neizdevās dzēst. Mēģini vēlreiz.";
export const OPERATOR_SAVE_FAILED_LV = "Neizdevās saglabāt. Mēģini vēlreiz.";
export const OPERATOR_LOAD_FAILED_LV = "Neizdevās ielādēt. Mēģini vēlreiz.";
export const OPERATOR_NETWORK_FAILED_LV = "Neizdevās sazināties ar serveri. Mēģini vēlreiz.";
export const OPERATOR_SYNC_FAILED_LV = "Neizdevās sinhronizēt. Mēģini vēlreiz.";
export const OPERATOR_COPY_FAILED_LV = "Neizdevās nokopēt.";
export const OPERATOR_WHATSAPP_PDF_FAILED_LV = "Neizdevās sagatavot PDF WhatsApp nosūtīšanai.";

const HTTP_IN_TEXT = /\bHTTP\s*\d{3}\b/i;
const STATUS_IN_PARENS = /\(\s*\d{3}\s*\)/;
const TECHNICAL_TOKEN =
  /\b(Error|TypeError|Failed to fetch|fetch failed|network_error|undefined|SyntaxError|ANTHROPIC|API_KEY)\b/i;
const JSONISH = /[{}\[\]]/;
const SNAKE_CODE = /^[a-z][a-z0-9_]*$/i;

/** Atgriež fallback, ja teksts izskatās pēc tehniska/angļu koda. */
export function sanitizeOperatorMessage(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const t = raw.trim();
  if (!t) return fallback;
  if (t.length > 160) return fallback;
  if (HTTP_IN_TEXT.test(t) || STATUS_IN_PARENS.test(t)) return fallback;
  if (TECHNICAL_TOKEN.test(t)) return fallback;
  if (JSONISH.test(t)) return fallback;
  if (SNAKE_CODE.test(t)) return fallback;
  return t;
}