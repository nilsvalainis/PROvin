/**
 * Izsoļu JPEG lejupielāde ar atkārtošanu. Bez klusas izlaišanas: katrs URL ir ok vai failed.
 */

import { createHash } from "crypto";

import { ADMIN_PHOTO_UPLOAD_MAX_SOURCE_BYTES, jpegFromAdminPhotoUpload } from "@/lib/admin-photo-normalize";
import { isAllowedVinScanAuctionPhotoUrl } from "@/lib/order-vin-scan-photos";
import { isSafeThecarapiImageUrl } from "@/lib/thecarapi-photo-wait";
import { logRouteError } from "@/lib/api-route-errors";

export const AUCTION_PHOTO_FETCH_TIMEOUT_MS = 25_000;
export const AUCTION_PHOTO_FETCH_ATTEMPTS = 3;
export const AUCTION_PHOTO_CONCURRENCY = 6;
/** Pāradresācijas sekojam pašas, lai katru soli pārbaudītu pret hostu atļauju (SSRF). */
export const AUCTION_PHOTO_MAX_REDIRECTS = 3;

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
/** Atkārtošana neko nemaina: atbilde ir atkarīga no URL, ne no tīkla. */
const NO_RETRY_REASONS = new Set(["host_not_allowed", "too_large", "redirect_not_allowed", "too_many_redirects", "not_image"]);

export type AuctionPhotoFetchOk = {
  ok: true;
  url: string;
  jpeg: Buffer;
  contentHash: string;
};

export type AuctionPhotoFetchFail = {
  ok: false;
  url: string;
  reason: string;
};

export type AuctionPhotoFetchResult = AuctionPhotoFetchOk | AuctionPhotoFetchFail;

function refererForAuctionPhoto(url: string): string | undefined {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.includes("copart.fi")) return "https://www.copart.fi/";
    if (host.includes("copart")) return "https://www.copart.com/";
    if (host.includes("iaai")) return "https://www.iaai.com/";
    if (host.includes("stat.vin")) return "https://stat.vin/";
    if (host.includes("auto1")) return "https://www.auto1.com/";
    if (host.includes("openlane")) return "https://www.openlane.eu/";
    if (host.includes("import-motor.com")) return "https://www.copart.com/";
  } catch {
    return undefined;
  }
  return undefined;
}

export function auctionPhotoContentHash(jpeg: Buffer): string {
  return createHash("sha256").update(jpeg).digest("hex");
}

/** Atlikušais laiks līdz termiņam (bez termiņa - Infinity). */
function leftMs(deadline?: number): number {
  return deadline == null ? Number.POSITIVE_INFINITY : deadline - Date.now();
}

/**
 * `trusted`: saites no TheCarApi `auction-images` atbildes (avota krātuve, hosts nav allowlistā).
 * Tām: tikai publisks https, un atbildei jābūt `image/*`.
 */
async function fetchBytesOnce(
  url: string,
  deadline?: number,
  trusted?: ReadonlySet<string>,
): Promise<{ ok: true; buf: Buffer } | AuctionPhotoFetchFail> {
  const viaTrust = !isAllowedVinScanAuctionPhotoUrl(url) && Boolean(trusted?.has(url)) && isSafeThecarapiImageUrl(url);
  if (!isAllowedVinScanAuctionPhotoUrl(url) && !viaTrust) {
    return { ok: false, url, reason: "host_not_allowed" };
  }
  const referer = refererForAuctionPhoto(url);
  // Viens laika limits visai ķēdei, ne katram solim.
  const signal = AbortSignal.timeout(Math.max(1_000, Math.min(AUCTION_PHOTO_FETCH_TIMEOUT_MS, leftMs(deadline))));
  let current = url;
  let res: Response;
  for (let hop = 0; ; hop += 1) {
    try {
      res = await fetch(current, {
        cache: "no-store",
        redirect: "manual",
        signal,
        headers: {
          Accept: "image/jpeg,image/webp,image/png,image/*;q=0.8,*/*;q=0.5",
          ...(referer ? { Referer: referer } : {}),
        },
      });
    } catch (e) {      logRouteError("auction-photo-fetch", e);

      const msg = e instanceof Error ? e.name : "fetch_error";
      return { ok: false, url, reason: msg === "TimeoutError" ? "timeout" : "network" };
    }
    if (!REDIRECT_STATUSES.has(res.status)) break;
    const location = res.headers.get("location")?.trim() ?? "";
    void res.body?.cancel().catch(() => undefined);
    if (!location) return { ok: false, url, reason: `http_${res.status}` };
    if (hop >= AUCTION_PHOTO_MAX_REDIRECTS) return { ok: false, url, reason: "too_many_redirects" };
    let next: string;
    try {
      next = new URL(location, current).toString();
    } catch {
      return { ok: false, url, reason: "redirect_not_allowed" };
    }
    // Katrs solis: tikai https un tikai atļautie izsoļu hosti. Citādi allowlist apietu ar vienu 302.
    if (!isAllowedVinScanAuctionPhotoUrl(next) && !(viaTrust && isSafeThecarapiImageUrl(next))) {
      return { ok: false, url, reason: "redirect_not_allowed" };
    }
    current = next;
  }
  if (!res.ok) return { ok: false, url, reason: `http_${res.status}` };
  if (viaTrust && !/^image\//i.test(res.headers.get("content-type")?.trim() ?? "")) {
    void res.body?.cancel().catch(() => undefined);
    return { ok: false, url, reason: "not_image" };
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length === 0) return { ok: false, url, reason: "empty" };
  if (buf.length > ADMIN_PHOTO_UPLOAD_MAX_SOURCE_BYTES) return { ok: false, url, reason: "too_large" };
  return { ok: true, buf };
}

async function fetchOnce(
  url: string,
  storedMaxBytes: number,
  deadline?: number,
  trusted?: ReadonlySet<string>,
): Promise<AuctionPhotoFetchResult> {
  const raw = await fetchBytesOnce(url, deadline, trusted);
  if (!raw.ok) return raw;
  const normalized = await jpegFromAdminPhotoUpload(raw.buf, storedMaxBytes);
  if (!normalized.ok) return { ok: false, url, reason: normalized.error };
  return {
    ok: true,
    url,
    jpeg: normalized.jpeg,
    contentHash: auctionPhotoContentHash(normalized.jpeg),
  };
}

export async function fetchAuctionPhotoJpeg(
  url: string,
  storedMaxBytes: number,
  deadline?: number,
  trusted?: ReadonlySet<string>,
): Promise<AuctionPhotoFetchResult> {
  let last: AuctionPhotoFetchResult = { ok: false, url, reason: "unknown" };
  for (let attempt = 0; attempt < AUCTION_PHOTO_FETCH_ATTEMPTS; attempt += 1) {
    if (attempt > 0 && leftMs(deadline) < 2_000) return last;
    last = await fetchOnce(url, storedMaxBytes, deadline, trusted);
    if (last.ok) return last;
    if (NO_RETRY_REASONS.has(last.reason)) return last;
  }
  return last;
}

export async function fetchAuctionPhotoJpegs(
  urls: readonly string[],
  storedMaxBytes: number,
  /** `deadline` (epoch ms): pēc tā jaunus URL nesāk; neiesāktie atgriežas kā failed «deadline». */
  opts?: { concurrency?: number; deadline?: number; trustedUrls?: ReadonlySet<string> },
): Promise<{ ok: AuctionPhotoFetchOk[]; failed: AuctionPhotoFetchFail[] }> {
  const wanted = [...new Set(urls.map((u) => u.trim()).filter(Boolean))];
  const ok: AuctionPhotoFetchOk[] = [];
  const failed: AuctionPhotoFetchFail[] = [];
  let i = 0;
  const concurrency = Math.max(1, Math.min(opts?.concurrency ?? AUCTION_PHOTO_CONCURRENCY, wanted.length || 1));
  const workers = Array.from({ length: Math.min(concurrency, wanted.length) }, async () => {
    while (i < wanted.length) {
      const url = wanted[i];
      i += 1;
      if (!url) continue;
      if (leftMs(opts?.deadline) < 2_000) {
        failed.push({ ok: false, url, reason: "deadline" });
        continue;
      }
      const result = await fetchAuctionPhotoJpeg(url, storedMaxBytes, opts?.deadline, opts?.trustedUrls);
      if (result.ok) ok.push(result);
      else failed.push(result);
    }
  });
  await Promise.all(workers);
  return { ok, failed };
}

/**
 * Oriģinālā (nesaspiestā) bilde no saglabātā `sourceUrl` - pasūtījuma Dropbox kopijai (Nils 27.11).
 * Tās pašas SSRF pārbaudes kā importam; TheCarApi krātuves saites - tikai publisks https + `image/*`.
 */
export async function fetchAuctionPhotoOriginal(
  url: string,
  deadline?: number,
): Promise<{ ok: true; bytes: Buffer } | AuctionPhotoFetchFail> {
  const trusted = isSafeThecarapiImageUrl(url) ? new Set([url]) : undefined;
  let last: AuctionPhotoFetchFail = { ok: false, url, reason: "unknown" };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt > 0 && leftMs(deadline) < 2_000) break;
    const res = await fetchBytesOnce(url, deadline, trusted);
    if (res.ok) return { ok: true, bytes: res.buf };
    last = res;
    if (NO_RETRY_REASONS.has(last.reason)) break;
  }
  return last;
}
