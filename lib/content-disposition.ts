/**
 * Content-Disposition ar latviešu burtiem: `filename` tikai ASCII (HTTP galvene citādi krīt ar
 * "Cannot convert argument to a ByteString"), pilnais nosaukums - `filename*` (RFC 5987).
 */
function asciiFilenamePart(fileName: string, fallback: string): string {
  const raw = (fileName || "").trim() || fallback;
  const noQuotes = raw.replace(/["\\]/g, "_");
  if (/^[\x20-\x7E]+$/.test(noQuotes)) return noQuotes;
  const folded = noQuotes
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w.-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  return folded || fallback;
}

export function contentDispositionHeader(fileName: string, mode: "inline" | "attachment", fallback: string): string {
  const full = (fileName || "").trim() || fallback;
  const ascii = asciiFilenamePart(full, fallback);
  return `${mode}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(full)}`;
}
