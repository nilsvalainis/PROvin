import {
  getIrissListingsStorageState,
  readIrissListingsDismissed,
} from "@/lib/iriss-listings-aggregate-store";
import { readIrissListingsLatestViewWithMarketplace } from "@/lib/marketplace/view";
import { dismissedHiddenIds, emptyIrissListingsDismissed, type IrissListingDismissedEntry } from "@/lib/iriss-listings-dismiss";
import { prepareIrissListingMatchWorkspace } from "@/lib/iriss-listing-match-store";
import { gateListingVehiclesForView, isEcarstradeNoPriceNoBid } from "@/lib/iriss-listing-order-gate";
import {
  irissListingOrderBrief,
  listingClientMatchRows,
  listingLinkedOrders,
  listingOrdersById,
  listingVehicleOrderIds,
  type IrissListingOrderBrief,
} from "@/lib/iriss-listings-orders";
import { irissHitStatusIsManual, irissVehicleFitView } from "@/lib/iriss-order-fit";
import { orderMarketplacePriceTo } from "@/lib/marketplace/query-from-order";
import { emptyIrissListingMarks } from "@/lib/iriss-listing-marks";
import { listIrissPasutijumi, readIrissListingMarks, readIrissListingOrderOv } from "@/lib/iriss-pasutijumi-store";
import { irissScanOrderBrief, vehicleInListingDataset, type IrissListingDataset } from "@/lib/iriss-scan-listings";
import { listIrissScan } from "@/lib/iriss-scan-store";
import type { IrissListingVehicle } from "@/lib/iriss-listings-types";

export type IrissListingGoneCounts = Record<IrissListingDataset, number>;

/**
 * Pazudušie auto (parasti ~85% no kopas) lapā netiek sūtīti: tos ielādē tikai cilnē „Pazuduši”.
 * Skaitu katram datu kopumam aprēķina serverī ar servera orderOv (klienta lokālās izmaiņas var to nedaudz mainīt).
 */
export function splitGoneListingVehicles<T extends Pick<IrissListingVehicle, "id" | "orderIds" | "change">>(
  vehicles: readonly T[],
  opts: { orderOv: Record<string, string[]>; matchOrderIds: Record<string, string[]> },
): { active: T[]; gone: T[]; goneCounts: IrissListingGoneCounts } {
  const active: T[] = [];
  const gone: T[] = [];
  const goneCounts: IrissListingGoneCounts = { orders: 0, scan: 0 };
  for (const v of vehicles) {
    if (v.change !== "gone") {
      active.push(v);
      continue;
    }
    gone.push(v);
    const ids = [...listingVehicleOrderIds(v.id, v.orderIds, opts.orderOv), ...(opts.matchOrderIds[v.id] ?? [])];
    if (vehicleInListingDataset(ids, "orders")) goneCounts.orders += 1;
    if (vehicleInListingDataset(ids, "scan")) goneCounts.scan += 1;
  }
  return { active, gone, goneCounts };
}

/**
 * Ārpus kritēriju pielaides esošos auto lapa nesūta: tos ielādē fonā pēc atvēršanas (`/api/admin/iriss-listings/gone?part=outside`).
 * Lapā uzreiz paliek monitoringa auto un viss, ko cilvēks pats statusojis, piesaistījis vai paslēpis.
 */
export function splitOutsideListingVehicles<T extends IrissListingVehicle>(
  vehicles: readonly T[],
  orders: readonly IrissListingOrderBrief[],
  opts: {
    orderOv: Record<string, string[]>;
    matchOrderIds: Record<string, string[]>;
    matchEntries: readonly { listingId: string; status: string }[];
    dismissed: readonly IrissListingDismissedEntry[];
    /** ☆ un piezīmes. */
    markedIds?: readonly string[];
  },
): { shown: T[]; outside: T[] } {
  const byId = listingOrdersById(orders);
  const keep = new Set([
    ...opts.matchEntries.filter((e) => irissHitStatusIsManual(e.status)).map((e) => e.listingId),
    ...Object.keys(opts.orderOv).filter((id) => (opts.orderOv[id]?.length ?? 0) > 0),
    ...dismissedHiddenIds(opts.dismissed, vehicles),
    ...(opts.markedIds ?? []),
  ]);
  const shown: T[] = [];
  const outside: T[] = [];
  for (const v of vehicles) {
    const ids = [...listingVehicleOrderIds(v.id, v.orderIds, opts.orderOv), ...(opts.matchOrderIds[v.id] ?? [])];
    const linked = listingClientMatchRows(listingLinkedOrders(ids, byId), "orders");
    const hidden =
      !keep.has(v.id) && !vehicleInListingDataset(ids, "scan") && irissVehicleFitView(v, linked, orderMarketplacePriceTo, () => false).hidden;
    (hidden ? outside : shown).push(v);
  }
  return { shown, outside };
}

/** Sludinājumu lapas un `/api/admin/iriss-listings/gone` kopīgā ielāde (tie paši filtri un pasūtījumu piesaiste). */
export async function loadIrissSludinajumiPageData() {
  const storage = getIrissListingsStorageState();
  // Abi datu kopumi (klientu pasūtījumi + SCAN) ielādējas paralēli; kļūda vienā neaptur otru.
  const [latest, dismissedView, orders, scanOrders, initialOrderOv, marks] = await Promise.all([
    storage.enabled ? readIrissListingsLatestViewWithMarketplace() : Promise.resolve(null),
    storage.enabled ? readIrissListingsDismissed() : Promise.resolve(emptyIrissListingsDismissed()),
    listIrissPasutijumi().then((rows) => rows.map(irissListingOrderBrief)).catch(() => []),
    listIrissScan().then((rows) => rows.map(irissScanOrderBrief)).catch(() => []),
    readIrissListingOrderOv().catch(() => ({}) as Record<string, string[]>),
    readIrissListingMarks().catch(() => emptyIrissListingMarks()),
  ]);
  const listable = (latest?.vehicles ?? []).filter((v) => !isEcarstradeNoPriceNoBid(v));
  const match = storage.enabled
    ? await prepareIrissListingMatchWorkspace(
        listable,
        orders.map((o) => ({
          id: o.id,
          brandModel: o.brandModel,
          listStatus: o.listStatus,
          clientFirstName: o.clientName,
          productionYears: o.productionYears,
          totalBudget: o.budgetRaw,
          engineType: o.engineType,
          transmission: o.transmission,
          fit: o.fit,
        })),
      ).catch(() => null)
    : null;
  const matchOrderIds = match?.orderIdsByListing ?? {};
  const view = latest
    ? { ...latest, vehicles: gateListingVehiclesForView(listable, orders.map((o) => ({ id: o.id, brandModel: o.fit?.brandModel || o.brandModel })), { orderOv: initialOrderOv, matchOrderIds }) }
    : null;
  return {
    storage,
    view,
    dismissed: dismissedView.entries,
    orders,
    scanOrders,
    initialOrderOv,
    match,
    matchOrderIds,
    markedIds: [...marks.fav, ...Object.keys(marks.notes)],
  };
}
