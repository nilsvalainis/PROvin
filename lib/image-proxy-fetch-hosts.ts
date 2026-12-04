/**
 * Kopīgais HTTPS hostu allowlist servera līmeņa attēlu lejupielādēm (SSRF un egress).
 * Tīra loģika, bez tīkla.
 */

import { isVercelBlobHostname } from "@/lib/admin-source-pdf-blob-constants";
import { IRISS_LISTING_IMAGE_HOST_SUFFIXES } from "@/lib/iriss-listing-image";

const PRIVATE_HOST =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|::1$|\[::1\])|^(172\.(1[6-9]|2\d|3[01])\.)|\.(local|internal|localhost)$/i;

function listingAuctionHostAllowed(host: string): boolean {
  return IRISS_LISTING_IMAGE_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

/** Dropbox pagaidu / tiešās satura saites (ne API RPC). */
function dropboxDirectContentHostAllowed(host: string): boolean {
  return host === "dropboxusercontent.com" || host.endsWith(".dropboxusercontent.com");
}

export function isAllowedImageProxyFetchHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return false;
  if (isVercelBlobHostname(host)) return true;
  if (listingAuctionHostAllowed(host)) return true;
  if (dropboxDirectContentHostAllowed(host)) return true;
  return false;
}

/** Publisks https, bez lietotājvārda/paroles, bez IP/lokāliem hostiem, tikai allowlist. */
export function isAllowedImageProxyFetchUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" || u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    if (!host.includes(".") || PRIVATE_HOST.test(host)) return false;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith("[") || host === "localhost") return false;
    return isAllowedImageProxyFetchHostname(host);
  } catch {
    return false;
  }
}