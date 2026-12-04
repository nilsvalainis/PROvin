import "server-only";

import { fetchListingHtmlViaChromeRelay } from "@/lib/listing-history-relay";
import {
  failedListingSnapshot,
  fetchListingHtmlViaJina,
  isAllowedListingScrapeHost,
  listingScrapeFetchUrl,
  parseListingHtmlForUrl,
  type ListingAiSnapshot,
  type ListingMarketSnapshot,
} from "@/lib/listing-scrape";
import { isMobileDeAkamaiHost, MOBILE_DE_DIRECT_FETCH_NOTE } from "@/lib/marketplace/mobile-de-guard";

const LISTING_FETCH_REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const LISTING_FETCH_MAX_REDIRECTS = 3;

const LISTING_FETCH_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (compatible; PROVIN.lv/1.0; +https://provin.lv) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Accept-Language": "lv,en;q=0.9",
  Accept: "text/html,application/xhtml+xml",
} as const;

async function fetchListingHtmlWithSafeRedirects(url: string, signal: AbortSignal): Promise<Response | null> {
  let current = url;
  for (let hop = 0; ; hop += 1) {
    let res: Response;
    try {
      res = await fetch(current, {
        redirect: "manual",
        signal,
        headers: LISTING_FETCH_HEADERS,
        cache: "no-store",
      });
    } catch {
      return null;
    }
    if (!LISTING_FETCH_REDIRECT_STATUSES.has(res.status)) return res;
    void res.body?.cancel().catch(() => undefined);
    if (hop >= LISTING_FETCH_MAX_REDIRECTS) return null;
    const location = res.headers.get("location")?.trim();
    if (!location) return null;
    let next: URL;
    try {
      next = new URL(location, current);
    } catch {
      return null;
    }
    if (next.protocol !== "http:" && next.protocol !== "https:") return null;
    if (!isAllowedListingScrapeHost(next.hostname)) return null;
    current = next.toString();
  }
}

async function fetchListingPageHtml(listingUrl: string): Promise<
  | { ok: true; html: string; url: string; host: string }
  | { ok: false; snapshot: ListingAiSnapshot }
> {
  let u: URL;
  try {
    u = new URL(listingScrapeFetchUrl(listingUrl));
  } catch {
    return {
      ok: false,
      snapshot: failedListingSnapshot({ host: "", url: listingUrl.trim(), note: "Nederīga saite." }),
    };
  }

  const url = u.toString();
  const host = u.hostname.replace(/^www\./i, "").toLowerCase();

  if (isMobileDeAkamaiHost(u.hostname)) {
    return {
      ok: false,
      snapshot: failedListingSnapshot({ host, url, note: MOBILE_DE_DIRECT_FETCH_NOTE }),
    };
  }

  if (u.protocol !== "http:" && u.protocol !== "https:") {
    return {
      ok: false,
      snapshot: failedListingSnapshot({ host: u.hostname, url, note: "Atļauts tikai HTTP(S)." }),
    };
  }

  if (!isAllowedListingScrapeHost(u.hostname)) {
    return {
      ok: false,
      snapshot: failedListingSnapshot({
        host,
        url,
        note: `Automātiska izguve šim saimniekam nav atļauta (${u.hostname}).`,
      }),
    };
  }

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 14_000);
  try {
    const res = await fetchListingHtmlWithSafeRedirects(url, ctrl.signal);
    if (res?.ok) {
      const html = await res.text();
      if (html.length > 2_500_000) {
        return {
          ok: false,
          snapshot: failedListingSnapshot({ host, url, note: "Lapa pārāk liela." }),
        };
      }
      if (!/just a moment|cf-browser-verification|attention required/i.test(html)) {
        return { ok: true, html, url, host };
      }
    }
  } catch {
    /* tiešais zvans bieži krīt ar 403; tālāk relejs */
  } finally {
    clearTimeout(t);
  }

  const relayed = await fetchListingHtmlViaJina(url);
  if (relayed && !/just a moment|cf-browser-verification|attention required/i.test(relayed)) {
    return { ok: true, html: relayed, url, host };
  }

  const chrome = await fetchListingHtmlViaChromeRelay(url);
  if (chrome.html && !/just a moment|cf-browser-verification|attention required/i.test(chrome.html)) {
    return { ok: true, html: chrome.html, url, host };
  }

  return {
    ok: false,
    snapshot: failedListingSnapshot({
      host,
      url,
      note: chrome.error
        ? `Neizdevās ielādēt sludinājumu. ${chrome.error}`
        : "Neizdevās ielādēt sludinājumu (tīkls, Cloudflare vai timeout).",
    }),
  };
}

export async function fetchListingAiSnapshot(listingUrl: string): Promise<ListingAiSnapshot> {
  const fetched = await fetchListingPageHtml(listingUrl);
  if (!fetched.ok) return fetched.snapshot;
  return parseListingHtmlForUrl(fetched.html, fetched.url);
}

function toMarketSnapshot(snapshot: ListingAiSnapshot): ListingMarketSnapshot {
  const {
    ok,
    host,
    fetchedAt,
    daysListed,
    postedDateRaw,
    currentKm,
    currentPriceEur,
    priceChanges,
    note,
  } = snapshot;
  return {
    ok,
    host,
    fetchedAt,
    daysListed,
    postedDateRaw,
    currentKm,
    currentPriceEur,
    priceChanges,
    note,
  };
}

export async function fetchListingMarketSnapshot(listingUrl: string): Promise<ListingMarketSnapshot> {
  return toMarketSnapshot(await fetchListingAiSnapshot(listingUrl));
}
