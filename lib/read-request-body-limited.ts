/**
 * Ierobežots pieprasījuma ķermeņa lasījums (atmiņa / DoS) pirms JSON.parse vai paraksta pārbaudes.
 */

/** Stripe / Dropbox webhook (reāliem notikumiem pietiek). */
export const REQUEST_BODY_LIMIT_WEBHOOK_RAW_BYTES = 1_048_576;

/** Publiskie checkout JSON (lauki īsi; rezerve garām piezīmēm pirms slice). */
export const REQUEST_BODY_LIMIT_PUBLIC_JSON_BYTES = 262_144;

/** Listing-peek / īsas kontaktu formas JSON. */
export const REQUEST_BODY_LIMIT_LISTING_PEEK_JSON_BYTES = 65_536;

/** Bloga komentārs JSON. */
export const REQUEST_BODY_LIMIT_BLOG_COMMENT_JSON_BYTES = 32_768;

/** PROVIN Select konsultācijas forma JSON. */
export const REQUEST_BODY_LIMIT_PROVIN_SELECT_JSON_BYTES = 65_536;

/** Partnera bulk-check JSON (ielīmēti VIN). */
export const REQUEST_BODY_LIMIT_PARTNER_BULK_CHECK_JSON_BYTES = 524_288;

/** Maks. VIN tokeni pēc sadalīšanas bulk-check maršrutā. */
export const BULK_CHECK_MAX_PASTE_TOKENS = 500;

/** Maks. `text` lauka garums bulk-check (JSON un multipart). */
export const BULK_CHECK_MAX_TEXT_CHARS = 200_000;

export type ReadBodyFailReason = "too_large" | "invalid_json";

export type ReadJsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; reason: ReadBodyFailReason };

export type ReadRawBodyResult = { ok: true; text: string } | { ok: false; reason: "too_large" };

function contentLengthTooLarge(req: Request, maxBytes: number): boolean {
  const raw = req.headers.get("content-length");
  if (!raw) return false;
  const len = Number(raw);
  return Number.isFinite(len) && len > maxBytes;
}

export async function readRawBodyLimited(req: Request, maxBytes: number): Promise<ReadRawBodyResult> {
  if (contentLengthTooLarge(req, maxBytes)) {
    return { ok: false, reason: "too_large" };
  }
  const buf = await req.arrayBuffer();
  if (buf.byteLength > maxBytes) {
    return { ok: false, reason: "too_large" };
  }
  const text = new TextDecoder("utf-8", { fatal: false }).decode(buf);
  return { ok: true, text };
}

export async function readJsonBodyLimited(req: Request, maxBytes: number): Promise<ReadJsonBodyResult> {
  const raw = await readRawBodyLimited(req, maxBytes);
  if (!raw.ok) {
    return { ok: false, reason: "too_large" };
  }
  const trimmed = raw.text.trim();
  if (!trimmed) {
    return { ok: false, reason: "invalid_json" };
  }
  try {
    return { ok: true, value: JSON.parse(raw.text) as unknown };
  } catch {
    return { ok: false, reason: "invalid_json" };
  }
}

export function payloadTooLargeResponse(): Response {
  return Response.json({ error: "payload_too_large" }, { status: 413 });
}