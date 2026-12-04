import "server-only";

import type { AdminOrderRow } from "@/lib/admin-orders";
import type { ManualOrderRecord } from "@/lib/admin-manual-orders";
import type { DashboardDraftIndexEntry } from "@/lib/admin-dashboard-draft-index";
import type { ListingPeekEntry } from "@/lib/listing-peek-store";
import { normalizeVin } from "@/lib/order-field-validation";
import {
  vehicleKeysForVinFields,
  type VinIndexManualPartnerRef,
  type VinIndexPaidContact,
  type VinIndexStripeOrderRef,
} from "@/lib/order-vin-index-core";
import {
  clearOrderVinShardEntry,
  createOrderVinIndexStoreIo,
  persistOrderVinShardEntry,
  persistPeekVinShardEntry,
  readOrderPlacementIo,
  readVehicleShardIo,
  writePaidContactForOrder,
} from "@/lib/order-vin-index-store";
import { vehicleKeys } from "@/lib/quick-eval-match";

function paidContactFromSources(
  stripeEmail: string | null | undefined,
  entry: Pick<DashboardDraftIndexEntry, "customerEmail" | "customerPhone" | "vin"> | null,
): VinIndexPaidContact {
  return {
    customerEmail: entry?.customerEmail?.trim() || stripeEmail?.trim() || null,
    customerPhone: entry?.customerPhone?.trim() || null,
    draftVin: entry?.vin?.trim() || null,
  };
}

async function findStripeRefForOrder(orderId: string): Promise<VinIndexStripeOrderRef | null> {
  const io = createOrderVinIndexStoreIo();
  if (!io) return null;
  const placement = await readOrderPlacementIo(io, orderId);
  if (!placement?.vehicleKeys.length) return null;
  for (const vk of placement.vehicleKeys) {
    const shard = await readVehicleShardIo(io, vk);
    const hit = shard.orders.find((r) => r.orderId === orderId && r.source === "stripe");
    if (hit && hit.source === "stripe") return hit;
  }
  return null;
}

export async function syncVinIndexStripePaidRow(
  row: AdminOrderRow,
  draft?: Pick<DashboardDraftIndexEntry, "customerEmail" | "customerPhone" | "vin"> | null,
): Promise<void> {
  if (row.fulfillment === "order_upsell") return;
  const contact = paidContactFromSources(row.customerEmail, draft ?? null);
  const ref: VinIndexStripeOrderRef = {
    orderId: row.id,
    source: "stripe",
    created: row.created,
    isDemo: row.isDemo,
    checkoutLine: row.checkoutLine ?? null,
    fulfillment: row.fulfillment ?? null,
    stripeVin: row.vin,
  };
  const keys = vehicleKeysForVinFields(row.vin, contact.draftVin);
  if (keys.length === 0) {
    await clearOrderVinShardEntry(row.id, undefined, { keepPaidContact: true });
    await writePaidContactForOrder(row.id, contact);
    return;
  }
  await persistOrderVinShardEntry({
    orderId: row.id,
    ref,
    vehicleKeys: keys,
    contact,
  });
}

export async function syncVinIndexDashboardEntry(
  sessionId: string,
  entry: DashboardDraftIndexEntry,
  stripeRow?: Pick<AdminOrderRow, "id" | "created" | "customerEmail" | "vin" | "isDemo" | "checkoutLine" | "fulfillment"> | null,
): Promise<void> {
  if (stripeRow) {
    await syncVinIndexStripePaidRow(
      { ...stripeRow, id: sessionId, paymentStatus: "paid", amountTotal: null, currency: null },
      entry,
    );
    return;
  }
  const contact: VinIndexPaidContact = {
    customerEmail: entry.customerEmail?.trim() || null,
    customerPhone: entry.customerPhone?.trim() || null,
    draftVin: entry.vin?.trim() || null,
  };
  const existingRef = await findStripeRefForOrder(sessionId);
  if (!existingRef) {
    await writePaidContactForOrder(sessionId, contact);
    return;
  }
  const keys = vehicleKeysForVinFields(existingRef.stripeVin, contact.draftVin);
  await persistOrderVinShardEntry({
    orderId: sessionId,
    ref: existingRef,
    vehicleKeys: keys,
    contact,
  });
}

export async function syncVinIndexManualOrder(
  rec: ManualOrderRecord,
  draft: Pick<DashboardDraftIndexEntry, "vin" | "notes" | "clientReportReadyAt"> | null,
): Promise<void> {
  const draftVin = draft?.vin?.trim() || null;
  if (!draftVin) {
    await clearOrderVinShardEntry(rec.id);
    return;
  }
  const ref: VinIndexManualPartnerRef = {
    orderId: rec.id,
    source: "manual",
    created: rec.created,
    recordPartnerId: rec.partnerId ?? null,
    notes: draft?.notes ?? null,
    draftVin,
    reportReady: Boolean(draft?.clientReportReadyAt?.trim()),
  };
  const keys = vehicleKeysForVinFields(null, draftVin);
  const vinKey = normalizeVin(draftVin);
  const allKeys = vinKey && !keys.includes(vinKey) ? [...keys, vinKey] : keys;
  await persistOrderVinShardEntry({
    orderId: rec.id,
    ref,
    manualRef: ref,
    vehicleKeys: allKeys,
  });
}

export async function removeVinIndexOrder(orderId: string): Promise<void> {
  await clearOrderVinShardEntry(orderId);
}

export async function syncVinIndexListingPeek(peek: ListingPeekEntry): Promise<void> {
  const keys = peek.vin?.trim() ? [...vehicleKeys(peek.vin)] : [];
  await persistPeekVinShardEntry({
    peekId: peek.id,
    ref: keys.length ? { peekId: peek.id, createdAt: peek.createdAt } : null,
    vehicleKeys: keys,
  });
}