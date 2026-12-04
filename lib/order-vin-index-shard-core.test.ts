import { describe, expect, it } from "vitest";
import {
  emptyVehicleShard,
  storageSegment,
  upsertOrderRefInShard,
  upsertPeekInShard,
  vehicleShardRelPath,
} from "@/lib/order-vin-index-shard-core";

describe("order-vin-index-shard-core", () => {
  it("storageSegment padara bīstamos orderId drošus ceļam", () => {
    expect(storageSegment("cs/live/test")).toBe("cs_live_test");
  });

  it("vehicleShardRelPath ir stabilu prefiksu", () => {
    expect(vehicleShardRelPath("AB12")).toMatch(/^order-vin-index\/vehicle\/.+\.json$/);
  });

  it("upsertOrderRefInShard aizstāj esošo orderId", () => {
    let shard = emptyVehicleShard("WBA00000000000001");
    shard = upsertOrderRefInShard(shard, {
      orderId: "o1",
      source: "stripe",
      created: 1,
      stripeVin: "WBA00000000000001",
    });
    shard = upsertOrderRefInShard(shard, {
      orderId: "o1",
      source: "stripe",
      created: 99,
      stripeVin: "WBA00000000000001",
    });
    expect(shard.orders).toHaveLength(1);
    expect(shard.orders[0]!.created).toBe(99);
  });

  it("upsertPeekInShard idempotents", () => {
    let shard = emptyVehicleShard("WBA00000000000001");
    const ref = { peekId: "p1", createdAt: "x" };
    shard = upsertPeekInShard(shard, ref);
    shard = upsertPeekInShard(shard, ref);
    expect(shard.peeks).toHaveLength(1);
  });
});