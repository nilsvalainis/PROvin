/**
 * Pasūtījumu saraksta «N jauni» = tie paši auto, ko rāda pasūtījuma «Sludinājumi».
 * Atbilstību ierakstos paliek arī auto, kas vairs nav redzams: izslēgts ar noteikumu (Volvo 110/133/140 kW), izņemts no
 * keša, atlikts, citas markas vai ārpus kritēriju pielaides. Tos neskaita; ierakstus nemaina.
 */

import { isEcarstradeNoPriceNoBid, listingMatchesOrderMakeModel } from "@/lib/iriss-listing-order-gate";
import { listingIsDismissed, type IrissListingDismissedEntry } from "@/lib/iriss-listings-dismiss";
import type { IrissListingVehicle } from "@/lib/iriss-listings-types";
import { irissListingFit } from "@/lib/iriss-order-fit";
import type { IrissPasutijumsListRow } from "@/lib/iriss-pasutijumi-types";
import { orderMarketplacePriceTo } from "@/lib/marketplace/query-from-order";

export function visibleIrissNewHitEntries<T extends { orderId: string; listingId: string; status: string }>(
  entries: readonly T[],
  vehicles: readonly IrissListingVehicle[],
  orders: readonly Pick<IrissPasutijumsListRow, "id" | "brandModel" | "fit">[],
  opts: { orderOv?: Record<string, string[]>; dismissed?: readonly IrissListingDismissedEntry[] } = {},
): T[] {
  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const orderById = new Map(orders.map((o) => [o.id, o]));
  return entries.filter((e) => {
    if (e.status !== "jauns") return false;
    const v = vehicleById.get(e.listingId);
    const order = orderById.get(e.orderId);
    if (!v || !order || isEcarstradeNoPriceNoBid(v)) return false;
    const manual = opts.orderOv?.[v.id]?.includes(order.id) ?? false;
    if (!manual && !listingMatchesOrderMakeModel(v, order.fit?.brandModel || order.brandModel)) return false;
    if (!manual && order.fit && irissListingFit(order.fit, v, orderMarketplacePriceTo(order.fit.budgetTo)).kind === "hidden") return false;
    // Pēdējais: atlikto saraksts var būt garš.
    return !listingIsDismissed(v, opts.dismissed ?? []);
  });
}
