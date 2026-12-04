/**
 * VIN indeksa backfill no esošajiem admin JSON avotiem.
 * Noklusējums: dry-run (bez rakstīšanas). Rakstīšana: --write
 * Nepalaist pret produkciju bez Nila apstiprinājuma.
 */
import { listAllDashboardDraftIndexEntries } from "@/lib/admin-dashboard-draft-index";
import { listManualOrders, type ManualOrderRecord } from "@/lib/admin-manual-orders";
import { readStripePaidIndex } from "@/lib/admin-stripe-paid-index";
import { readListingPeekDocForAdminRead } from "@/lib/listing-peek-store";
import {
  emptyOrderVinIndexDoc,
  upsertManualPartnerVinIndex,
  upsertPeekVinIndex,
  upsertStripeOrderVinIndex,
  vehicleKeysForVinFields,
  type OrderVinIndexDoc,
  type VinIndexManualPartnerRef,
} from "@/lib/order-vin-index-core";
import { ORDER_VIN_INDEX_SUBDIR } from "@/lib/order-vin-index-shard-core";
import { writeOrderVinIndex } from "@/lib/order-vin-index-store";

const WRITE = process.argv.includes("--write");

async function buildIndexFromStores(): Promise<OrderVinIndexDoc> {
  let doc = emptyOrderVinIndexDoc();
  const [stripeIdx, dashboardEntries, manuals, peeks] = await Promise.all([
    readStripePaidIndex(),
    listAllDashboardDraftIndexEntries(),
    listManualOrders(),
    readListingPeekDocForAdminRead(),
  ]);
  const dashboardById = Object.fromEntries(dashboardEntries.map((e) => [e.sessionId, e]));

  for (const row of stripeIdx?.rows ?? []) {
    const entry = dashboardById[row.id];
    const contact = {
      customerEmail: entry?.customerEmail?.trim() || row.customerEmail?.trim() || null,
      customerPhone: entry?.customerPhone?.trim() || null,
      draftVin: entry?.vin?.trim() || null,
    };
    const keys = vehicleKeysForVinFields(row.vin, contact.draftVin);
    doc = upsertStripeOrderVinIndex(
      doc,
      {
        orderId: row.id,
        source: "stripe",
        created: row.created,
        isDemo: row.isDemo,
        checkoutLine: row.checkoutLine ?? null,
        fulfillment: row.fulfillment ?? null,
        stripeVin: row.vin,
      },
      contact,
      keys,
    );
  }

  for (const rec of manuals) {
    doc = applyManual(doc, rec, dashboardById[rec.id]);
  }

  for (const peek of peeks.entries) {
    doc = upsertPeekVinIndex(doc, { peekId: peek.id, createdAt: peek.createdAt }, peek.vin);
  }

  return doc;
}

function applyManual(
  doc: OrderVinIndexDoc,
  rec: ManualOrderRecord,
  entry: { vin?: string | null; notes?: string | null; clientReportReadyAt?: string | null } | undefined,
): OrderVinIndexDoc {
  const draftVin = entry?.vin?.trim() || null;
  if (!draftVin) return doc;
  const ref: VinIndexManualPartnerRef = {
    orderId: rec.id,
    source: "manual",
    created: rec.created,
    recordPartnerId: rec.partnerId ?? null,
    notes: entry?.notes ?? null,
    draftVin,
    reportReady: Boolean(entry?.clientReportReadyAt?.trim()),
  };
  return upsertManualPartnerVinIndex(doc, ref, vehicleKeysForVinFields(null, draftVin));
}

async function main() {
  const doc = await buildIndexFromStores();
  const stats = {
    vehicleKeys: Object.keys(doc.byVehicleKey).length,
    peekKeys: Object.keys(doc.peekByVehicleKey).length,
    manualVinKeys: Object.keys(doc.manualByVinKey).length,
    paidContact: Object.keys(doc.paidContact).length,
  };
  console.log(WRITE ? "WRITE mode" : "DRY-RUN (bez rakstīšanas). Lietot --write lai saglabātu.");
  console.log(JSON.stringify(stats, null, 2));
  if (WRITE) {
    await writeOrderVinIndex(doc);
    console.log(`Saglabātas šķembas mapē ${ORDER_VIN_INDEX_SUBDIR}/ (vehicle, paid-contact, placement)`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});