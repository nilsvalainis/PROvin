/**
 * Droša admin/B2B API kļūdu tekstu normalizācija UI (bez stack, JSON, HTTP kodiem, env nosaukumiem).
 */

const STACK_RE = /\bat\s+[\w./<>]+\s*\(/;
const HTTP_ONLY_RE = /^(HTTP\s*)?\d{3}$/i;
const ENV_SECRET_RE = /(STRIPE_|ADMIN_|SECRET|API_KEY|PASSWORD|TOKEN)/i;
const HTTP_CODE_TOKEN_RE = /^http_\d{3}$/i;
const LOW_LEVEL_NETWORK_RE = /\b(fetch failed|network error|econnrefused|timeout|aborted)\b/i;

/** Vai teksts izskatās pēc tehniska noplūdes materiāla (nevis īsa lietotāja kļūda). */
export function isUnsafeUserFacingErrorText(raw: string): boolean {
  const s = raw.trim();
  if (!s || s === "undefined" || s === "null") return true;
  if (STACK_RE.test(s)) return true;
  if (HTTP_ONLY_RE.test(s)) return true;
  if (s.includes("{") && s.includes("}")) return true;
  if (s.length > 240) return true;
  if (ENV_SECRET_RE.test(s)) return true;
  if (HTTP_CODE_TOKEN_RE.test(s)) return true;
  if (LOW_LEVEL_NETWORK_RE.test(s)) return true;
  return false;
}

/** Kartē zināmu `error` kodu; pretējā gadījumā fallback (nekad nerāda raw, ja tas ir nedrošs). */
export function adminErrorFromCode(
  code: string | undefined | null,
  map: Record<string, string>,
  fallback: string,
): string {
  const key = typeof code === "string" ? code.trim() : "";
  if (key && map[key]) return map[key];
  return fallback;
}

/** Tīkla/parse izņēmums admin UI: vienmēr fallback, ne Error.message. */
export function adminClientFaultFallback(_e: unknown, fallback: string): string {
  return fallback;
}

export const ADMIN_RETRY_AGAIN = "Neizdevās. Mēģini vēlreiz.";
export const ADMIN_SAVE_AGAIN = "Neizdevās saglabāt. Mēģini vēlreiz.";
export const ADMIN_NETWORK_AGAIN = "Neizdevās sazināties ar serveri. Mēģini vēlreiz.";
export const ADMIN_LOAD_AGAIN = "Neizdevās ielādēt. Mēģini vēlreiz.";
export const ADMIN_EXPORT_AGAIN = "Eksports neizdevās. Mēģini vēlreiz.";