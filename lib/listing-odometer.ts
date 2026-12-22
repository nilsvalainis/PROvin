/**
 * Sludinājuma odometra rinda — admin „Sludinājuma vēsture” + kopējais nobraukuma grafiks.
 * SS.LV: valsts vienmēr Latvija; datums - kad sludinājumā pirmo reizi redzams TIEŠI šis nobraukums (cenu vēsture),
 * bez vēstures - pirmā publicēšana (Adify oldest / Izveidots).
 */

import type { TirgusPriceHistoryRow } from "@/lib/adify-listing-history";
import type { TirgusFormFields } from "@/lib/admin-source-blocks";
import { listingCountryFromUrl } from "@/lib/listing-host";
import { canonicalizeListingUrl } from "@/lib/order-field-validation";

export const LISTING_ODOMETER_COUNTRY_LV = "Latvija";
export const LISTING_MILEAGE_SOURCE_SSLV = "ss.lv";
export const LISTING_MILEAGE_SOURCE_GENERIC = "Sludinājums";

export function isSsLvListingUrl(raw: string | null | undefined): boolean {
  const t = (raw ?? "").trim();
  if (!t) return false;
  try {
    const u = new URL(canonicalizeListingUrl(t));
    const host = u.hostname.replace(/^www\./i, "").toLowerCase();
    return host === "ss.lv" || host.endsWith(".ss.lv") || host === "ss.com" || host.endsWith(".ss.com");
  } catch {
    return /(?:^|[/.])ss\.(?:lv|com)(?:[/:?]|$)/i.test(t);
  }
}

function groupKmDigits(n: number): string {
  const rounded = Math.round(n);
  if (!Number.isFinite(rounded) || rounded <= 0) return "";
  return String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** „233 000 km” / „233000” → grupēti cipari bez vienības. */
export function formatListingOdometerKm(raw: string | null | undefined): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return "";
  const n = Number.parseInt(digits, 10);
  if (!Number.isFinite(n) || n < 100) return "";
  return groupKmDigits(n);
}

export function pickAdifyListingMileageKm(rows: TirgusPriceHistoryRow[] | null | undefined): number | null {
  for (const r of rows ?? []) {
    if (r.mileage != null && Number.isFinite(r.mileage) && r.mileage >= 100) return r.mileage;
  }
  return null;
}

/** «21.12.2026» → kārtojams skaitlis; nederīgs - null. */
function lvDayKey(raw: string | null | undefined): number | null {
  const m = String(raw ?? "").trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  return m ? Number(m[3]) * 10_000 + Number(m[2]) * 100 + Number(m[1]) : null;
}

/**
 * 22.12 (BMW F11): sludinājums izveidots 22.08 ar 187 000 km, bet 188 000 km pārdevējs ierakstīja tikai 21.12 -
 * rādījums dabūja izveides datumu. Datums = vecākā vēstures rinda ar šo pašu km. Ja tāda km vēsturē nav, rādījums ir
 * jaunāks par vēsturi: jaunākais no pēdējās rindas un `seenAt` (sludinājuma lapas / saglabātais datums).
 * Tukšs, ja vēsturē nobraukuma nav (tad der pirmā publicēšana).
 */
export function listingMileageReadingDate(
  rows: readonly TirgusPriceHistoryRow[] | null | undefined,
  kmRaw: string | null | undefined,
  seenAt?: string | null,
): string {
  const km = Number(String(kmRaw ?? "").replace(/\D/g, ""));
  if (!km) return "";
  const dated = (rows ?? [])
    .filter((r) => r.mileage != null && r.mileage >= 100)
    .map((r) => ({ date: r.date.trim(), key: lvDayKey(r.date), km: Math.round(r.mileage!) }))
    .filter((r): r is { date: string; key: number; km: number } => r.key != null)
    .sort((a, b) => a.key - b.key);
  if (dated.length === 0) return "";
  const same = dated.find((r) => r.km === km);
  if (same) {
    // Agrākām rindām nobraukums nav pierakstīts - nav pierādījuma, ka km mainījies, paliek pirmā publicēšana.
    const olderWithoutKm = (rows ?? []).some((r) => r.mileage == null && (lvDayKey(r.date) ?? same.key) < same.key);
    return same === dated[0] && olderWithoutKm ? "" : same.date;
  }
  const newest = dated[dated.length - 1]!;
  const seen = lvDayKey(seenAt);
  return seen != null && seen > newest.key ? String(seenAt).trim() : newest.date;
}

export type ListingOdometerScrapeInput = {
  listingUrl?: string | null;
  scrapeKm?: string | null;
  scrapePostedDate?: string | null;
};

/**
 * Aizpilda odometra rindu pēc Adify vēstures un/vai ss.lv scrape.
 * SS.LV: datums = šī nobraukuma pirmā rinda vēsturē (bez vēstures - listingCreated), valsts = Latvija.
 */
export function applyListingOdometerToTirgus(
  prev: TirgusFormFields,
  input: ListingOdometerScrapeInput = {},
): TirgusFormFields {
  const ss = isSsLvListingUrl(input.listingUrl);
  const fromScrape = formatListingOdometerKm(input.scrapeKm);
  const fromAdify = pickAdifyListingMileageKm(prev.priceHistory);
  const km =
    fromScrape ||
    (fromAdify != null ? groupKmDigits(fromAdify) : "") ||
    prev.listingMileageOdometer.trim();

  const scrapePosted = String(input.scrapePostedDate ?? "").trim();
  const firstPub = prev.listingCreated.trim() || scrapePosted || prev.listingMileageDate.trim();
  const listingCreated = prev.listingCreated.trim() || scrapePosted;
  const countryFromUrl = listingCountryFromUrl(input.listingUrl);
  const readingDate = listingMileageReadingDate(prev.priceHistory, km, scrapePosted);

  return {
    ...prev,
    listingCreated,
    listingMileageOdometer: km,
    listingMileageDate: ss ? readingDate || firstPub : prev.listingMileageDate.trim() || readingDate || firstPub,
    listingMileageCountry: ss
      ? LISTING_ODOMETER_COUNTRY_LV
      : prev.listingMileageCountry.trim() || countryFromUrl,
  };
}

export type ListingMileageChartRow = {
  date: string;
  odometer: string;
  country: string;
  sourceLabel: string;
};

/**
 * Sludinājuma tirdzniecības valsts (ss.lv vienmēr Latvija). Šī ir metadata par sludinājumu
 * pašu (kurā tirgū/valstī auto tiek piedāvāts), ne apstiprināts fakts par auto fizisko
 * atrašanās vietu — sludinājums var parādīties, vēl pirms auto ir oficiāli reģistrēts
 * mērķa valstī (piem., pārdevējs sāk tirgot Latvijā pirms importa noformēšanas).
 */
export function resolveListingCountry(
  tirgus: TirgusFormFields | null | undefined,
  listingUrl?: string | null,
): string {
  if (isSsLvListingUrl(listingUrl)) return LISTING_ODOMETER_COUNTRY_LV;
  return tirgus?.listingMileageCountry?.trim() ?? "";
}

/**
 * Viena sludinājuma odometra rinda kopējam grafikam.
 * SS.LV: datums - kad vēsturē pirmo reizi redzams šis km (bez vēstures listingCreated), valsts vienmēr Latvija.
 */
export function resolveListingMileageChartRow(
  tirgus: TirgusFormFields | null | undefined,
  listingUrl?: string | null,
): ListingMileageChartRow | null {
  if (!tirgus) return null;
  const odometer = formatListingOdometerKm(tirgus.listingMileageOdometer) || tirgus.listingMileageOdometer.trim();
  if (!odometer) return null;

  const ss = isSsLvListingUrl(listingUrl);
  const date = ss
    ? listingMileageReadingDate(tirgus.priceHistory, odometer, tirgus.listingMileageDate) ||
      tirgus.listingCreated.trim() ||
      tirgus.listingMileageDate.trim()
    : tirgus.listingMileageDate.trim() || tirgus.listingCreated.trim();
  if (!date) return null;

  const country = resolveListingCountry(tirgus, listingUrl);
  const sourceLabel =
    ss || (!listingUrl?.trim() && country === LISTING_ODOMETER_COUNTRY_LV)
      ? LISTING_MILEAGE_SOURCE_SSLV
      : LISTING_MILEAGE_SOURCE_GENERIC;

  return { date, odometer, country, sourceLabel };
}
