/**
 * Attālināta piedāvājuma bilde no `blobUrl` (pirms ieraksta Blob/FS).
 * Tikai allowlistēti hosti; tikai image/* atbildes.
 */

import { isAllowedImageProxyFetchUrl } from "@/lib/image-proxy-fetch-hosts";

const REMOTE_OFFER_IMAGE_MAX_BYTES = 10_000_000;
const REMOTE_OFFER_IMAGE_MIN_BYTES = 24;
const REMOTE_OFFER_IMAGE_TIMEOUT_MS = 20_000;

export async function fetchRemoteOfferImage(url: string): Promise<{ bytes: Buffer; mimeType: string } | null> {
  if (!isAllowedImageProxyFetchUrl(url)) return null;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), REMOTE_OFFER_IMAGE_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ac.signal,
      redirect: "follow",
      headers: { Accept: "image/*,*/*;q=0.8" },
    });
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
    if (!ct.startsWith("image/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < REMOTE_OFFER_IMAGE_MIN_BYTES || buf.length > REMOTE_OFFER_IMAGE_MAX_BYTES) return null;
    return { bytes: buf, mimeType: ct };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}