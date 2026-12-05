/**
 * JSON + base64 PDF augšupielādes maršrutu kopīgā validācija (Content-Length, dekodēts izmērs, PDF parakste).
 */

export const PDF_MAGIC = "%PDF-";

/** Aptuvenais JSON ķermeņa griests, ja dekodētajam PDF ir `decodedMaxBytes`. */
export function jsonBodyMaxBytesForDecodedPdf(decodedMaxBytes: number): number {
  return Math.ceil(decodedMaxBytes * (4 / 3)) + 65_536;
}

export function requestContentLength(req: Request): number {
  const raw = req.headers.get("content-length");
  if (!raw) return 0;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function contentLengthExceeds(req: Request, maxBytes: number): boolean {
  const len = requestContentLength(req);
  return len > 0 && len > maxBytes;
}

export function isPdfMagicBytes(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === PDF_MAGIC;
}

export type DecodeBase64PdfResult =
  | { ok: true; bytes: Buffer }
  | { ok: false; reason: "empty" | "too_large" | "not_pdf" };

/** Dekodē base64 un pārbauda PDF izmēru un `%PDF-` paraksti (min. 100 baiti kā citos inbox maršrutos). */
export function decodeBase64PdfField(b64: string, maxDecodedBytes: number): DecodeBase64PdfResult {
  const trimmed = b64.trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  let bytes: Buffer;
  try {
    bytes = Buffer.from(trimmed, "base64");
  } catch {
    return { ok: false, reason: "not_pdf" };
  }
  if (bytes.byteLength > maxDecodedBytes) return { ok: false, reason: "too_large" };
  if (bytes.byteLength < 100 || !isPdfMagicBytes(bytes)) return { ok: false, reason: "not_pdf" };
  return { ok: true, bytes };
}