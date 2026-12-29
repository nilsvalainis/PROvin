import "server-only";

import { isEcarstradeNoPriceNoBid } from "@/lib/iriss-listing-order-gate";
import { extraListingIdsForOrder, listingHitStatusMap, type IrissListingMatchState } from "@/lib/iriss-listing-match";
import { readIrissListingsDismissed } from "@/lib/iriss-listings-aggregate-store";
import { emptyIrissListingsDismissed, listingIsDismissed, type IrissListingDismissedEntry } from "@/lib/iriss-listings-dismiss";
import { emptyIrissListingMarks, type IrissListingMarks } from "@/lib/iriss-listing-marks";
import { currentListingSearchCosts } from "@/lib/iriss-listings-search-costs";
import { primeListingSearchCostsFromStore } from "@/lib/iriss-listings-search-costs-store";
import type { ListingCostParts } from "@/lib/iriss-listings-cost";
import { irissOrderFit, type IrissOrderFit } from "@/lib/iriss-order-fit";
import {
  buildIrissOrderRoomHits,
  irissOrderRoomOfferedIds,
  irissOrderRoomView,
  type IrissOrderRoomHit,
  type IrissOrderRoomHitSource,
  type IrissOrderRoomView,
} from "@/lib/iriss-order-room";
import { readIrissListingMarks, readIrissListingOrderOv } from "@/lib/iriss-pasutijumi-store";
import type { IrissPasutijumsListRow } from "@/lib/iriss-pasutijumi-types";
import { readIrissListingsLatestViewWithMarketplace } from "@/lib/marketplace/view";

/** Viss, kas vajadzīgs vienam un tam pašam aprēķinam pasūtījuma lapā un pasūtījumu sarakstā. */
export type IrissOrderHitContext = {
  vehicles: readonly IrissOrderRoomHitSource[];
  orderOv: Record<string, string[]>;
  entries: IrissListingMatchState["entries"];
  dismissed: readonly IrissListingDismissedEntry[];
  marks: IrissListingMarks;
  costs?: Partial<ListingCostParts>;
};

export type IrissOrderForHits = { id: string; fit: IrissOrderFit; offers: readonly { vin: string; brandModel: string }[] };

export function irissOrderServerView(order: IrissOrderForHits, ctx: IrissOrderHitContext): { hits: IrissOrderRoomHit[]; view: IrissOrderRoomView } {
  const hits = buildIrissOrderRoomHits(ctx.vehicles, order.id, ctx.orderOv, extraListingIdsForOrder(ctx.entries, order.id), order.fit.brandModel);
  const view = irissOrderRoomView(
    order.fit,
    hits,
    {
      dismissed: new Set(hits.filter((hit) => listingIsDismissed(hit, ctx.dismissed)).map((hit) => hit.id)),
      fav: new Set(ctx.marks.fav),
      noted: new Set(Object.keys(ctx.marks.notes)),
      offered: irissOrderRoomOfferedIds(hits, order.offers),
      status: listingHitStatusMap(ctx.entries, order.id),
    },
    ctx.costs,
  );
  return { hits, view };
}

/** Pasūtījumu saraksta «N jauni sludinājumi»: tieši tas skaits, ko pasūtījumā rāda cilne «Jauni». */
export function countIrissNewHitsByOrder(rows: readonly IrissPasutijumsListRow[], ctx: IrissOrderHitContext): Record<string, number> {
  // Pazudis auto nekad nav «jauns»; tādu krātuvē ir vairākums.
  const live = { ...ctx, vehicles: ctx.vehicles.filter((v) => v.change !== "gone") };
  const linked = new Set<string>();
  for (const v of live.vehicles) for (const id of ctx.orderOv[v.id] ?? v.orderIds) linked.add(id);
  for (const e of ctx.entries) linked.add(e.orderId);
  const out: Record<string, number> = {};
  for (const row of rows) {
    if (!linked.has(row.id) || (row.deletedAt ?? "").trim()) continue;
    const n = irissOrderServerView({ id: row.id, fit: row.fit ?? irissOrderFit({ ...row, powerKw: row.powerKwLabel }), offers: row.offerRefs ?? [] }, live).view.newCount;
    if (n > 0) out[row.id] = n;
  }
  return out;
}

export async function readIrissNewHitsByOrder(
  rows: readonly IrissPasutijumsListRow[],
  match: IrissListingMatchState | null,
): Promise<Record<string, number>> {
  if (!match) return {};
  const [latest, orderOv, dismissed, marks] = await Promise.all([
    readIrissListingsLatestViewWithMarketplace(),
    readIrissListingOrderOv().catch(() => ({})),
    readIrissListingsDismissed().catch(() => emptyIrissListingsDismissed()),
    readIrissListingMarks().catch(() => emptyIrissListingMarks()),
    primeListingSearchCostsFromStore(),
  ]);
  const vehicles = (latest?.vehicles ?? []).filter((v) => !isEcarstradeNoPriceNoBid(v));
  return countIrissNewHitsByOrder(rows, { vehicles, orderOv, entries: match.entries, dismissed: dismissed.entries, marks, costs: currentListingSearchCosts() });
}
