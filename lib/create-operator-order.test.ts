import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-manual-orders", () => ({
  createManualOrder: vi.fn(async () => ({
    ok: true as const,
    record: { id: "manual_order_test1" },
  })),
}));
vi.mock("@/lib/admin-order-draft-store", () => ({
  patchOrderDraft: vi.fn(async () => ({ ok: true as const })),
}));

import { patchOrderDraft } from "@/lib/admin-order-draft-store";
import { createOperatorOrderWithFields } from "@/lib/create-operator-order";

const VIN = "1HGCM82633A004352";

describe("createOperatorOrderWithFields", () => {
  beforeEach(() => {
    vi.mocked(patchOrderDraft).mockClear();
  });

  it("saglabā e-pastu attēlošanai un atslēgu salīdzināšanai", async () => {
    const r = await createOperatorOrderWithFields({
      vin: VIN,
      email: "  Klients@Example.com ",
      phone: "+371 29111222",
    });
    expect(r).toEqual({ ok: true, orderId: "manual_order_test1" });
    expect(patchOrderDraft).toHaveBeenCalledWith(
      "manual_order_test1",
      expect.objectContaining({
        orderEdits: expect.objectContaining({
          customerEmail: "Klients@Example.com",
          customerEmailKey: "klients@example.com",
        }),
      }),
    );
  });
});