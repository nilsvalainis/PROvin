/** Piedāvājumu pielikumu un ģenerēto dokumentu ceļš IRISS krātuvē: tikai šīs divas mapes. */
const STORAGE_PREFIX = "iriss-pasutijumi/";
const FOLDERS = new Set(["offers", "docs"]);

export function isIrissOfferStoragePath(raw: string | null | undefined): raw is string {
  const full = raw ?? "";
  if (!full || full.length > 400 || /[\\?#%:\u0000-\u001f\u007f]/.test(full)) return false;
  const rel = full.startsWith(STORAGE_PREFIX) ? full.slice(STORAGE_PREFIX.length) : full;
  const parts = rel.split("/");
  if (parts.length < 2 || !FOLDERS.has(parts[0]!)) return false;
  return parts.every((p) => p !== "" && p !== "." && p !== "..");
}

/** Ceļš šī pasūtījuma bilžu mapē (jaunus baitus raksta tikai tur). */
export function isOwnIrissOfferStoragePath(raw: string | null | undefined, orderId: string): raw is string {
  if (!isIrissOfferStoragePath(raw)) return false;
  const rel = raw.startsWith(STORAGE_PREFIX) ? raw.slice(STORAGE_PREFIX.length) : raw;
  return rel.startsWith(`offers/${orderId}/`);
}
