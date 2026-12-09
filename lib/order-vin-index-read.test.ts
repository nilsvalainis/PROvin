import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  filterPeeksByVehicleKeys,
  filterStripeOrdersByVehicleKeys,
  upsertStripeOrderVinIndex,
} from "@/lib/order-vin-index-core";
import { vehicleKeys } from "@/lib/quick-eval-match";

const TEST_VIN = "WBA00000000000001";

describe("order-vin-index read path", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "provin-vin-index-"));
    vi.resetModules();
    process.env.ADMIN_ORDER_DRAFT_DIR = tmpDir;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.ORDER_VIN_INDEX_READ;
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
    delete process.env.ADMIN_ORDER_DRAFT_DIR;
    delete process.env.ORDER_VIN_INDEX_READ;
    vi.resetModules();
  });

  it("ar flag un indeksu filtrē tos pašus paid ID kā pilnais skens", async () => {
    process.env.ORDER_VIN_INDEX_READ = "1";
    const { emptyOrderVinIndexDoc } = await import("@/lib/order-vin-index-core");
    const { writeOrderVinIndexToFs, readOrderVinIndex } = await import("@/lib/order-vin-index-store");
    const keys = vehicleKeys(TEST_VIN);
    let doc = emptyOrderVinIndexDoc();
    doc = upsertStripeOrderVinIndex(
      doc,
      { orderId: "cs_test_abc", source: "stripe", created: 100, stripeVin: TEST_VIN },
      { customerEmail: "x@example.com", customerPhone: null, draftVin: TEST_VIN },
      [...keys],
    );
    await writeOrderVinIndexToFs(tmpDir, doc);

    const loaded = await readOrderVinIndex();
    const paid = [
      { id: "cs_test_abc", vin: TEST_VIN, created: 100, isDemo: false, checkoutLine: null as string | null },
      { id: "cs_test_other", vin: "WBA00000000000099", created: 50, isDemo: false, checkoutLine: null },
    ];
    const draftMap = new Map([["cs_test_abc", TEST_VIN]]);

    const full = filterStripeOrdersByVehicleKeys(keys, paid, draftMap);
    const { lookupStripeOrderIdsForVehicleKeys, vinIndexHasAnyDataForVehicleKeys } = await import(
      "@/lib/order-vin-index-core"
    );
    expect(vinIndexHasAnyDataForVehicleKeys(loaded, keys)).toBe(true);
    const ids = lookupStripeOrderIdsForVehicleKeys(loaded, keys);
    const viaIndex = paid.filter((r) => ids.has(r.id));
    const narrowed = filterStripeOrdersByVehicleKeys(keys, viaIndex, draftMap);

    expect(narrowed.map((r) => r.id)).toEqual(full.map((r) => r.id));
  });

  it("peek filtrs ar indeksa ID sakrīt ar pilno", async () => {
    const keys = vehicleKeys(TEST_VIN);
    const peeks = [
      { id: "p1", vin: TEST_VIN },
      { id: "p2", vin: "WBA00000000000002" },
    ];
    const { upsertPeekVinIndex, emptyOrderVinIndexDoc, lookupPeekIdsForVehicleKeys } = await import(
      "@/lib/order-vin-index-core"
    );
    let doc = emptyOrderVinIndexDoc();
    doc = upsertPeekVinIndex(doc, { peekId: "p1", createdAt: "2020-01-01T00:00:00.000Z" }, TEST_VIN);
    const full = filterPeeksByVehicleKeys(keys, peeks);
    const ids = lookupPeekIdsForVehicleKeys(doc, keys);
    const viaIndex = filterPeeksByVehicleKeys(keys, peeks.filter((p) => ids.has(p.id)));
    expect(viaIndex.map((p) => p.id)).toEqual(full.map((p) => p.id));
  });
});