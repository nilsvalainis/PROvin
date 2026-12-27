/** Sludinājuma rinda sarakstā (pasūtījumā un kopējā lapā): īsi fakti, cena, atlikušais laiks. Tikai lasa. */

import { listingCountdown } from "@/lib/iriss-listings-card";
import { listingBidPrice, type ListingPriceFields } from "@/lib/iriss-listings-cost";
import { IRISS_LISTING_PLATFORM_LABEL } from "@/lib/iriss-listings-platform";
import type { IrissListingPlatform, IrissListingPriceChange } from "@/lib/iriss-listings-types";
import { realListingPriceHistory } from "@/lib/iriss-listings-auto1-cents";
import { offerDeadlineShortLv } from "@/lib/iriss-offer-deadline-ui";
import { formatIrissEurWhole } from "@/lib/iriss-price-format";

export type IrissListingRowView = {
  title: string;
  /** «2020 · 98 000 km · Auto1». */
  facts: string;
  /** «24 300 €» vai «Nav cenas». */
  price: string;
  /** «1 d. 2 st.», «Beidzies» vai tukšs. */
  time: string;
  /** Pēdējā cenas maiņa, piemēram «-600 €». */
  change: string;
};

export function irissListingRowView(
  v: ListingPriceFields & {
    platform: IrissListingPlatform;
    title: string;
    year: string;
    firstRegistration: string;
    mileageKm: number | null;
    auctionEndAt: string;
    priceHistory: readonly IrissListingPriceChange[];
  },
  nowMs: number | null,
): IrissListingRowView {
  const bid = listingBidPrice(v);
  const year = (v.year || v.firstRegistration || "").trim().slice(0, 4);
  const km = v.mileageKm != null && Number.isFinite(v.mileageKm) ? `${String(Math.round(v.mileageKm)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0")}\u00a0km` : "";
  // Neticamu beigu laiku (piem. 2099. gads) kartīte nerāda - rinda arī ne.
  const known = Boolean(listingCountdown(v.auctionEndAt, nowMs).end);
  // Tieši no cenu vēstures: iriss-listing-price-chips saraksta lapai ievilktu smago komentāru bibliotēku.
  const last = realListingPriceHistory(v.priceHistory).filter((c) => c.from != null && c.to != null).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).at(-1);
  const delta = last ? last.to! - last.from! : 0;
  return {
    title: v.title.trim() || "Sludinājums",
    facts: [year, km, IRISS_LISTING_PLATFORM_LABEL[v.platform] ?? v.platform].filter(Boolean).join(" · "),
    price: bid == null ? "Nav cenas" : formatIrissEurWhole(bid),
    time: known && nowMs != null ? offerDeadlineShortLv(Date.parse(v.auctionEndAt), nowMs).replace(/ st\. \d+ min\.$/, " st.") : "",
    change: delta ? `${delta < 0 ? "-" : "+"}${formatIrissEurWhole(Math.abs(delta))}` : "",
  };
}
