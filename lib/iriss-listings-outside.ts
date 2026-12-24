/**
 * Ielasē paliek arī auto ārpus kritēriju pielaides (rinda «Paslēpti N»). Lai tie nepalielinātu datus un lapas ielādi:
 * tiem glabā vienu foto (galerija ir lielākā ieraksta daļa), un jaunus pieņem tikai līdz daļai no derīgo skaita.
 * Ar roku atzīmētus (`protectedIds`) neaiztiek. Ja auto vēlāk der, galerija atnāk ar nākamo nolasīšanu.
 */
import { irissVehicleFitView, type IrissOrderFit } from "@/lib/iriss-order-fit";
import type { IrissListingVehicle } from "@/lib/iriss-listings-types";
import { orderMarketplacePriceTo } from "@/lib/marketplace/query-from-order";

/** Ārpus kritērijiem esošo skaits pret derīgajiem; `min` - mazam sarakstam. */
export const IRISS_OUTSIDE_LIMIT = { share: 0.8, min: 60 } as const;

export function trimOutsideListings(
  vehicles: readonly IrissListingVehicle[],
  orders: readonly { id: string; fit?: IrissOrderFit }[],
  protectedIds: ReadonlySet<string>,
  storedIds: ReadonlySet<string>,
): { vehicles: IrissListingVehicle[]; refused: number } {
  const orderById = new Map(orders.map((o) => [o.id, o]));
  const outside = new Set<string>();
  for (const v of vehicles) {
    if (protectedIds.has(v.id)) continue;
    // Nezināms vai SCAN pasūtījums (bez `fit`) skaitās derīgs.
    const linked = v.orderIds.map((id) => orderById.get(id) ?? { id });
    if (irissVehicleFitView(v, linked, orderMarketplacePriceTo, () => false).hidden) outside.add(v.id);
  }
  const live = vehicles.filter((v) => v.change !== "gone");
  const fitting = live.filter((v) => !outside.has(v.id)).length;
  let room = Math.max(IRISS_OUTSIDE_LIMIT.min, Math.floor(fitting * IRISS_OUTSIDE_LIMIT.share)) - live.filter((v) => outside.has(v.id) && storedIds.has(v.id)).length;
  let refused = 0;
  const out: IrissListingVehicle[] = [];
  for (const v of vehicles) {
    if (!outside.has(v.id)) {
      out.push(v);
      continue;
    }
    // Jau saglabātu neizmet: tas aiziet parastajā «pazudis» kārtībā.
    if (!storedIds.has(v.id) && room-- <= 0) {
      refused += 1;
      continue;
    }
    const slim: IrissListingVehicle = { ...v, imageUrl: v.imageUrl || v.imageUrls?.[0] || "" };
    delete slim.imageUrls;
    delete slim.documentImageUrls;
    out.push(slim);
  }
  return { vehicles: out, refused };
}
