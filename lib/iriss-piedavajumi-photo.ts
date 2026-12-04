import "server-only";

/**
 * j70: piedāvājuma bilde pēc kārtas numura. Klients bildes saņem tikai caur `/p/d/<token>/foto/<n>`,
 * tāpēc izsoles CDN adrese (avots) un Dropbox id netiek atklāti.
 * Ārējās bildes: tikai https, bez IP/lokāliem hostiem, tikai attēli līdz 15 MB.
 */

import { isIrissOfferPublicImageMime } from "@/lib/iriss-offer-client-link";
import { listingImageHostnameAllowed } from "@/lib/iriss-listing-image";
import { readOfferSourcePhoto } from "@/lib/iriss-offer-source";
import { readIrissOfferAttachmentBytes, readIrissPasutijums } from "@/lib/iriss-pasutijumi-store";
import { irissPdAuto1MaxPhotoUrl } from "@/lib/iriss-piedavajumi-import";
import { parseOfferSourceRef } from "@/lib/iriss-stock-photos";
import { isBlockedUrlHostname } from "@/lib/url-safety";
import type { IrissPiedavajums } from "@/lib/iriss-piedavajumi-types";

const MAX_BYTES = 15 * 1024 * 1024;
const PHOTO_FETCH_REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const PHOTO_FETCH_MAX_REDIRECTS = 3;

export function isFetchableIrissPdPhotoUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password) return false;
    const h = u.hostname.toLowerCase();
    if (isBlockedUrlHostname(h)) return false;
    if (listingImageHostnameAllowed(u.toString())) return true;
    return h === "auto1.eu" || h.endsWith(".auto1.eu");
  } catch {
    return false;
  }
}

async function fetchPhoto(url: string): Promise<{ bytes: Buffer; type: string } | null> {
  if (!isFetchableIrissPdPhotoUrl(url)) return null;
  try {
    const signal = AbortSignal.timeout(15_000);
    const headers = { Accept: "image/jpeg,image/webp,image/png,image/*;q=0.8" };
    let current = url;
    let res: Response;
    for (let hop = 0; ; hop += 1) {
      res = await fetch(current, {
        cache: "no-store",
        redirect: "manual",
        signal,
        headers,
      });
      if (!PHOTO_FETCH_REDIRECT_STATUSES.has(res.status)) break;
      void res.body?.cancel().catch(() => undefined);
      if (hop >= PHOTO_FETCH_MAX_REDIRECTS) return null;
      const location = res.headers.get("location")?.trim();
      if (!location) return null;
      try {
        current = new URL(location, current).toString();
      } catch {
        return null;
      }
      if (!isFetchableIrissPdPhotoUrl(current)) return null;
    }
    const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (!res.ok || !/^image\/(jpeg|png|webp|gif|avif)$/.test(type)) return null;
    const len = Number(res.headers.get("content-length") ?? "0");
    if (len > MAX_BYTES) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_BYTES) return null;
    return { bytes, type };
  } catch {
    return null;
  }
}

export async function loadIrissPdPhoto(
  rec: IrissPiedavajums,
  index: number,
  size: "thumb" | "full",
): Promise<{ bytes: Buffer; type: string } | null> {
  const photo = rec.photos[index];
  if (!photo) return null;
  if (photo.kind === "dropbox") {
    const ref = parseOfferSourceRef(photo.ref);
    if (!ref) return null;
    const bytes = await readOfferSourcePhoto(ref, photo.id, size).catch(() => null);
    return bytes ? { bytes, type: "image/jpeg" } : null;
  }
  if (photo.kind === "order") {
    // P4: bilde no vecā /p/ piedāvājuma (pasūtījuma krātuvē). Sīktēls un lielā - tā pati bilde.
    const order = await readIrissPasutijums(photo.orderId).catch(() => null);
    const att = order?.offers.find((o) => o.id === photo.offerId)?.attachments.find((a) => a.id === photo.attId);
    if (!att || !isIrissOfferPublicImageMime(att.mimeType)) return null;
    const file = await readIrissOfferAttachmentBytes(att).catch(() => null);
    return file ? { bytes: file.bytes, type: file.mimeType.split(";")[0]?.trim() || "image/jpeg" } : null;
  }
  // Lielajai bildei vispirms Auto1 «max-» variants; ja tāda nav, saglabātā adrese.
  const max = size === "full" ? irissPdAuto1MaxPhotoUrl(photo.url) : null;
  return (max ? await fetchPhoto(max) : null) ?? (await fetchPhoto(photo.url));
}
