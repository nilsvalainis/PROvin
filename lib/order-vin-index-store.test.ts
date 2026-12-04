import { describe, expect, it } from "vitest";
import { vehicleKeys } from "@/lib/quick-eval-match";
import {
  persistOrderVinShardEntry,
  persistPeekVinShardEntry,
  readOrderVinIndexForVehicleKeys,
  createInMemoryOrderVinIndexStoreIo,
} from "@/lib/order-vin-index-store";
import { vehicleShardRelPath } from "@/lib/order-vin-index-shard-core";
import { isOrderVinIndexReadEnabled } from "@/lib/order-vin-index-flag";
import { vehicleKey } from "@/lib/quick-eval-match";

const VIN_A = "WBA00000000000001";
const VIN_B = "WBA00000000000002";

describe("order-vin-index shard store", () => {
  it("VIN normalizācija: mazo burtu ievade dod to pašu šķembas ceļu", () => {
    const lower = vehicleShardRelPath("wba00000000000001");
    const upper = vehicleShardRelPath(VIN_A);
    expect(lower).toBe(upper);
    expect(vehicleKey(" wba00000000000001 ")).toBe(VIN_A);
  });

  it("idempotents: tas pats orderId otrreiz nepavairo šķembu", async () => {
    const io = createInMemoryOrderVinIndexStoreIo();
    const keys = [...vehicleKeys(VIN_A)];
    const ref = {
      orderId: "cs_test_idempotent",
      source: "stripe" as const,
      created: 100,
      stripeVin: VIN_A,
    };
    await persistOrderVinShardEntry({ orderId: ref.orderId, ref, vehicleKeys: keys, io });
    await persistOrderVinShardEntry({ orderId: ref.orderId, ref, vehicleKeys: keys, io });
    const doc = await readOrderVinIndexForVehicleKeys(new Set(keys), io);
    const listed = doc.byVehicleKey[keys[0]!] ?? [];
    expect(listed.filter((r) => r.orderId === ref.orderId)).toHaveLength(1);
  });

  it("paralēli pievienojumi dažādām šķembām nezaudē ierakstus", async () => {
    const io = createInMemoryOrderVinIndexStoreIo();
    const keysA = [...vehicleKeys(VIN_A)];
    const keysB = [...vehicleKeys(VIN_B)];
    await Promise.all([
      persistOrderVinShardEntry({
        orderId: "cs_parallel_a",
        ref: { orderId: "cs_parallel_a", source: "stripe", created: 1, stripeVin: VIN_A },
        vehicleKeys: keysA,
        io,
      }),
      persistOrderVinShardEntry({
        orderId: "cs_parallel_b",
        ref: { orderId: "cs_parallel_b", source: "stripe", created: 2, stripeVin: VIN_B },
        vehicleKeys: keysB,
        io,
      }),
    ]);
    const docA = await readOrderVinIndexForVehicleKeys(new Set(keysA), io);
    const docB = await readOrderVinIndexForVehicleKeys(new Set(keysB), io);
    expect(docA.byVehicleKey[keysA[0]!]?.some((r) => r.orderId === "cs_parallel_a")).toBe(true);
    expect(docB.byVehicleKey[keysB[0]!]?.some((r) => r.orderId === "cs_parallel_b")).toBe(true);
  });

  it("peek idempotents un paralēli VIN", async () => {
    const io = createInMemoryOrderVinIndexStoreIo();
    const keys = [...vehicleKeys(VIN_A)];
    await persistPeekVinShardEntry({
      peekId: "peek-1",
      ref: { peekId: "peek-1", createdAt: "2020-01-01T00:00:00.000Z" },
      vehicleKeys: keys,
      io,
    });
    await persistPeekVinShardEntry({
      peekId: "peek-1",
      ref: { peekId: "peek-1", createdAt: "2020-01-01T00:00:00.000Z" },
      vehicleKeys: keys,
      io,
    });
    const doc = await readOrderVinIndexForVehicleKeys(new Set(keys), io);
    const peeks = doc.peekByVehicleKey[keys[0]!] ?? [];
    expect(peeks.filter((p) => p.peekId === "peek-1")).toHaveLength(1);
  });

  it("ORDER_VIN_INDEX_READ noklusējums izslēgts", () => {
    delete process.env.ORDER_VIN_INDEX_READ;
    expect(isOrderVinIndexReadEnabled()).toBe(false);
  });
});