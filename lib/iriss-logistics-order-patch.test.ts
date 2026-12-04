import { describe, expect, it } from "vitest";
import { LOGISTICS_ORDER_PATCH_FIELDS, parseLogisticsOrderPatchBody } from "@/lib/iriss-logistics-order-patch";

describe("parseLogisticsOrderPatchBody", () => {
  it("atlasa tikai UI un kopējos auto laukus", () => {
    const { action, patch } = parseLogisticsOrderPatchBody({
      action: "picked_up",
      status: "ready_for_pickup",
      pickupDate: "2026-11-20",
      pickupPointId: "pt-1",
      notes: "ZZ",
      model: "320d",
      mileageKm: 91000,
      priceEur: 12345,
      role: "admin",
      walletBalance: 99999,
      id: "evil",
      createdAt: "1970",
      updatedAt: "1970",
    });
    expect(action).toBe("picked_up");
    expect(patch).toMatchObject({
      status: "ready_for_pickup",
      pickupDate: "2026-11-20",
      pickupPointId: "pt-1",
      notes: "ZZ",
      model: "320d",
      mileageKm: 91000,
    });
    expect(patch).not.toHaveProperty("priceEur");
    expect(patch).not.toHaveProperty("role");
    expect(patch).not.toHaveProperty("walletBalance");
    expect(patch).not.toHaveProperty("id");
    expect(LOGISTICS_ORDER_PATCH_FIELDS.length).toBeGreaterThan(10);
  });

  it("ignorē nezināmu action", () => {
    const { action } = parseLogisticsOrderPatchBody({ action: "hack" });
    expect(action).toBeNull();
  });

  it("atlasa wake (Pamodināt) arhīva darbībai", () => {
    const { action, patch } = parseLogisticsOrderPatchBody({ action: "wake" });
    expect(action).toBe("wake");
    expect(patch).toEqual({});
  });
});