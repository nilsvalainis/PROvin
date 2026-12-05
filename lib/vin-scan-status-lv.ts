import { isUnsafeUserFacingErrorText } from "@/lib/api-client-response";

/** ERR-026: VIN SCAN rindu statusi latviski, bez tehniskiem message fragmentiem. */
export const VIN_SCAN_LOADING = "nolasīšana…";
export const VIN_SCAN_SKIPPED = "izlaists";
export const VIN_SCAN_ERROR = "Kļūda";

export function vinScanRowMessage(raw: string | undefined, fallback: string): string {
  const t = (raw ?? "").trim();
  if (t && !isUnsafeUserFacingErrorText(t)) return t;
  return fallback;
}