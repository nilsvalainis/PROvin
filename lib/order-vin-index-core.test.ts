import { describe, expect, it } from "vitest";
import {
  emptyOrderVinIndexDoc,
  filterPeeksByVehicleKeys,
  filterStripeOrdersByVehicleKeys,
  lookupPeekIdsForVehicleKeys,
  lookupStripeOrderIdsForVehicleKeys,
  partnerVinHitsFromManualRefs,
  simulateFullManualPartnerScan,
  upsertManualPartnerVinIndex,
  upsertPeekVinIndex,
  upsertStripeOrderVinIndex,
} from "@/lib/order-vin-index-core";
import { vehicleKeys } from "@/lib/quick-eval-match";

const TEST_VIN_A = "WBA00000000000001";
const TEST_VIN_B = "WBA00000000000002";
const PARTNER = "ptr_0123456789abcdef";

describe("order-vin-index-core", () => {
  it("indeksa stripe lookup atbilst pilnai filtrēšanai", () => {
    const keys = vehicleKeys(TEST_VIN_A);
    let doc = emptyOrderVinIndexDoc();
    doc = upsertStripeOrderVinIndex(
      doc,
      {
        orderId: "cs_test_a",
        source: "stripe",
        created: 100,
        stripeVin: TEST_VIN_A,
      },
      { customerEmail: "a@example.com", customerPhone: null, draftVin: null },
      [...keys],
    );
    doc = upsertStripeOrderVinIndex(
      doc,
      {
        orderId: "cs_test_b",
        source: "stripe",
        created: 200,
        stripeVin: TEST_VIN_B,
      },
      null,
      [...vehicleKeys(TEST_VIN_B)],
    );

    const paid = [
      { id: "cs_test_a", vin: TEST_VIN_A, created: 100 },
      { id: "cs_test_b", vin: TEST_VIN_B, created: 200 },
      { id: "cs_test_other", vin: "WBA00000000000099", created: 50 },
    ];
    const drafts = new Map<string, string | null>([["cs_test_a", null]]);

    const indexedIds = lookupStripeOrderIdsForVehicleKeys(doc, keys);
    const filtered = filterStripeOrdersByVehicleKeys(keys, paid, drafts);

    expect([...indexedIds].sort()).toEqual(filtered.map((r) => r.id).sort());
  });

  it("indeksa peek lookup atbilst pilnai filtrēšanai", () => {
    const keys = vehicleKeys(TEST_VIN_A);
    let doc = emptyOrderVinIndexDoc();
    doc = upsertPeekVinIndex(doc, { peekId: "peek-1", createdAt: "2020-01-01T00:00:00.000Z" }, TEST_VIN_A);

    const peeks = [
      { id: "peek-1", vin: TEST_VIN_A },
      { id: "peek-2", vin: TEST_VIN_B },
    ];

    const indexed = lookupPeekIdsForVehicleKeys(doc, keys);
    const filtered = filterPeeksByVehicleKeys(keys, peeks);

    expect([...indexed].sort()).toEqual(filtered.map((p) => p.id).sort());
  });

  it("partnera manual indekss atbilst pilnai skenēšanai", () => {
    const vins = [TEST_VIN_A];
    const manuals = [
      { id: "manual_order_1", created: 100, partnerId: PARTNER },
      { id: "manual_order_2", created: 200, partnerId: "ptr_ffffffffffffffff" },
    ];
    const drafts = new Map([
      ["manual_order_1", { vin: TEST_VIN_A, notes: `partner_id=${PARTNER}`, clientReportReadyAt: "2020-01-02" }],
      ["manual_order_2", { vin: TEST_VIN_A, notes: "", clientReportReadyAt: null }],
    ]);

    let doc = emptyOrderVinIndexDoc();
    doc = upsertManualPartnerVinIndex(
      doc,
      {
        orderId: "manual_order_1",
        source: "manual",
        created: 100,
        recordPartnerId: PARTNER,
        notes: `partner_id=${PARTNER}`,
        draftVin: TEST_VIN_A,
        reportReady: true,
      },
      [...vehicleKeys(TEST_VIN_A)],
    );
    doc = upsertManualPartnerVinIndex(
      doc,
      {
        orderId: "manual_order_2",
        source: "manual",
        created: 200,
        recordPartnerId: "ptr_ffffffffffffffff",
        notes: "",
        draftVin: TEST_VIN_A,
        reportReady: false,
      },
      [...vehicleKeys(TEST_VIN_A)],
    );

    const fromIndex = partnerVinHitsFromManualRefs({
      partnerId: PARTNER,
      vins,
      refsByVinKey: doc.manualByVinKey,
    });
    const fromScan = simulateFullManualPartnerScan({ partnerId: PARTNER, vins, manuals, drafts });

    expect(fromIndex.get(TEST_VIN_A)).toEqual(fromScan.get(TEST_VIN_A));
  });
});