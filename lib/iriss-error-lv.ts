/**
 * Kļūdas teksts operatoram latviski. Pārlūka tīkla kļūda (`TypeError: Failed to fetch` / `Load failed`) un JSON
 * lasīšanas kļūda ir angliski - tās vietā rāda latvisko tekstu; mūsu pašu `Error("...")` paliek kā ir.
 */
export const IRISS_NO_CONNECTION_LV = "Nav savienojuma ar serveri. Pārbaudi internetu un mēģini vēlreiz.";

export function irissErrorLv(e: unknown, fallback: string): string {
  if (e instanceof TypeError) return IRISS_NO_CONNECTION_LV;
  if (e instanceof SyntaxError || !(e instanceof Error)) return fallback;
  return e.message.trim() || fallback;
}
