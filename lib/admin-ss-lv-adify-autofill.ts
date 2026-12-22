/**
 * Sludinājuma vēsture + odometrs tirgus blokā (ss.lv un citi portāli).
 */
import {
  applyAdifyHistoryToTirgus,
  type AdifyListingHistorySnapshot,
} from "@/lib/adify-listing-history";
import { tirgusPriceHistoryHasRows, type TirgusFormFields } from "@/lib/admin-source-blocks";
import { isListingAutofillUrl } from "@/lib/listing-host";
import { applyListingOdometerToTirgus, listingMileageReadingDate } from "@/lib/listing-odometer";

export type SsLvListingScrapeBits = {
  ok?: boolean;
  currentKm?: string | null;
  postedDateRaw?: string | null;
};

export function shouldAutofillListing(
  listingUrl: string | null | undefined,
  tirgus: TirgusFormFields,
): boolean {
  if (!isListingAutofillUrl(listingUrl)) return false;
  if (tirgusPriceHistoryHasRows(tirgus.priceHistory)) return false;
  if (tirgus.listingCreated.trim()) return false;
  return true;
}

/** @deprecated izmanto shouldAutofillListing */
export function shouldAutofillSsLvListing(
  listingUrl: string | null | undefined,
  tirgus: TirgusFormFields,
): boolean {
  return shouldAutofillListing(listingUrl, tirgus);
}

export function applySsLvAdifyAutofill(
  prev: TirgusFormFields,
  listingUrl: string,
  snapshot: AdifyListingHistorySnapshot | null | undefined,
  scrape: SsLvListingScrapeBits | null | undefined,
): TirgusFormFields | null {
  let next = prev;
  if (snapshot?.found) {
    next = applyAdifyHistoryToTirgus(next, snapshot);
  }
  next = applyListingOdometerToTirgus(next, {
    listingUrl,
    scrapeKm: scrape?.ok ? scrape.currentKm : null,
    scrapePostedDate: scrape?.ok ? scrape.postedDateRaw : null,
  });
  const meaningful =
    tirgusPriceHistoryHasRows(next.priceHistory) ||
    Boolean(next.listingCreated.trim()) ||
    Boolean(next.listingMileageOdometer.trim()) ||
    Boolean(next.listedForSale.trim());
  if (!meaningful) return null;
  return next;
}

/**
 * Vēlā vēstures papildināšana (fona atkārtojums pēc apmaksas): seed jau ielika sludinājuma lapas datumu un
 * odometru, bet cenu vēsture trūka. Operatora labotos laukus nepārraksta:
 * - «Izveidots» tiek aizstāts tikai ja tas ir tukšs vai sakrīt ar sludinājuma lapas datumu (to ielika seed);
 * - «Pārdošanā (dienas)» un cenas izmaiņa - tikai ja tukši; nobraukums netiek aiztikts, ja jau ir.
 * Atgriež null, ja nav ko mainīt (vēsture jau ir, vai snapshot nav atrasts).
 */
export function applyAdifyHistoryLate(
  prev: TirgusFormFields,
  snapshot: AdifyListingHistorySnapshot | null | undefined,
  scrapePostedDate: string | null | undefined,
): TirgusFormFields | null {
  if (!snapshot?.found || snapshot.rows.length === 0) return null;
  if (tirgusPriceHistoryHasRows(prev.priceHistory)) return null;
  const full = applyAdifyHistoryToTirgus(prev, snapshot);
  const created = prev.listingCreated.trim();
  const seededCreated = !created || created === String(scrapePostedDate ?? "").trim();
  const listingCreated = seededCreated ? full.listingCreated : created;
  const mileageDateFollows = !prev.listingMileageDate.trim() || prev.listingMileageDate.trim() === created;
  const listingMileageOdometer =
    prev.listingMileageOdometer.trim() || applyListingOdometerToTirgus(full, {}).listingMileageOdometer;
  return {
    ...prev,
    priceHistory: full.priceHistory,
    listedForSale: prev.listedForSale.trim() || full.listedForSale,
    priceDrop: prev.priceDrop.trim() || full.priceDrop,
    listingCreated,
    listingMileageDate: mileageDateFollows
      ? listingMileageReadingDate(full.priceHistory, listingMileageOdometer, scrapePostedDate) || listingCreated
      : prev.listingMileageDate,
    listingMileageOdometer,
  };
}
