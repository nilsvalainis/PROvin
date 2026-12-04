import "server-only";

import type { AdminOrderRow } from "@/lib/admin-orders";
import type { ManualOrderRecord } from "@/lib/admin-manual-orders";
import type { DashboardDraftIndexEntry } from "@/lib/admin-dashboard-draft-index";
import type { ListingPeekEntry } from "@/lib/listing-peek-store";
import {
  removeOrderFromVinIndex,
  removePeekFromVinIndex,
  upsertManualPartnerVinIndex,
  upsertPeekVinIndex,
  upsertStripeOrderVinIndex,
  vehicleKeysForVinFields,
  type VinIndexManualPartnerRef,
  type VinIndexPaidContact,
  type VinIndexStripeOrderRef,
} from "@/lib/order-vin-index-core";
import { readOrderVinIndex, writeOrderVinIndex } from "@/lib/order-vin-index-store";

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

export async function syncVinIndexStripePaidRow(
  row: AdminOrderRow,
  draft?: Pick<DashboardDraftIndexEntry, "customerEmail" | "customerPhone" | "vin"> | null,
): Promise<void> {
  if (row.fulfillment === "order_upsell") return;
  const doc = await readOrderVinIndex();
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
    const next = removeOrderFromVinIndex(doc, row.id);
    next.paidContact = { ...next.paidContact, [row.id]: contact };
    await writeOrderVinIndex(next);
    return;
  }
  await writeOrderVinIndex(upsertStripeOrderVinIndex(doc, ref, contact, keys));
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
  const doc = await readOrderVinIndex();
  const prev = doc.paidContact[sessionId];
  const contact: VinIndexPaidContact = {
    customerEmail: entry.customerEmail?.trim() || prev?.customerEmail || null,
    customerPhone: entry.customerPhone?.trim() || prev?.customerPhone || null,
    draftVin: entry.vin?.trim() || prev?.draftVin || null,
  };
  const existingRef = Object.values(doc.byVehicleKey)
    .flat()
    .find((r) => r.orderId === sessionId && r.source === "stripe") as VinIndexStripeOrderRef | undefined;
  if (!existingRef) {
    await writeOrderVinIndex({
      ...doc,
      paidContact: { ...doc.paidContact, [sessionId]: contact },
      updatedAt: new Date().toISOString(),
    });
    return;
  }
  const keys = vehicleKeysForVinFields(existingRef.stripeVin, contact.draftVin);
  await writeOrderVinIndex(upsertStripeOrderVinIndex(doc, existingRef, contact, keys));
}

export async function syncVinIndexManualOrder(
  rec: ManualOrderRecord,
  draft: Pick<DashboardDraftIndexEntry, "vin" | "notes" | "clientReportReadyAt"> | null,
): Promise<void> {
  const doc = await readOrderVinIndex();
  const draftVin = draft?.vin?.trim() || null;
  const vinKey = draftVin ? draftVin : "";
  if (!vinKey) {
    await writeOrderVinIndex(removeOrderFromVinIndex(doc, rec.id));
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
  await writeOrderVinIndex(upsertManualPartnerVinIndex(doc, ref, keys));
}

export async function removeVinIndexOrder(orderId: string): Promise<void> {
  const doc = await readOrderVinIndex();
  await writeOrderVinIndex(removeOrderFromVinIndex(doc, orderId));
}

export async function syncVinIndexListingPeek(peek: ListingPeekEntry): Promise<void> {
  const doc = await readOrderVinIndex();
  const cleared = removePeekFromVinIndex(doc, peek.id);
  if (!peek.vin?.trim()) {
    await writeOrderVinIndex(cleared);
    return;
  }
  await writeOrderVinIndex(
    upsertPeekVinIndex(cleared, { peekId: peek.id, createdAt: peek.createdAt }, peek.vin),
  );
}