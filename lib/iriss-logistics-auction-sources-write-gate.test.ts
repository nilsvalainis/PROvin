import { describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

vi.mock("server-only", () => ({}));

const gateState = vi.hoisted(() => ({ writeDenied: false, removed: false }));

vi.mock("@/lib/iriss-logistics-access", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/iriss-logistics-access")>();
  return {
    ...actual,
    requireIrissLogisticsApi: async () => ({ ok: true as const, actor: { kind: "admin" as const, name: "Admin" } }),
    logisticsCabinetWriteForbidden: () =>
      gateState.writeDenied
        ? NextResponse.json({ error: "read_only" }, { status: 403, headers: actual.irissLogisticsScopeHeader() })
        : null,
  };
});

vi.mock("@/lib/iriss-logistics-store", () => ({
  removeLogisticsAuctionSource: async () => {
    gateState.removed = true;
    return true;
  },
  listLogisticsAuctionSources: async () => [],
  setLogisticsAuctionSourceEnabled: async () => null,
  upsertLogisticsAuctionSource: async (x: unknown) => x,
}));

vi.mock("@/lib/admin-destructive-audit", () => ({
  recordAdminDestructiveDeletion: async () => undefined,
}));

describe("izsoļu avotu rakstošie maršruti", () => {
  it("DELETE bez rakstīšanas tiesībām atgriež 403", async () => {
    gateState.writeDenied = true;
    gateState.removed = false;
    const { DELETE } = await import("@/app/api/admin/iriss-logistics/auction-sources/[id]/route");
    const res = await DELETE(new Request("http://x"), { params: Promise.resolve({ id: "src_zz999" }) });
    expect(res.status).toBe(403);
    expect(gateState.removed).toBe(false);
  });

  it("DELETE ar rakstīšanu izpildās", async () => {
    gateState.writeDenied = false;
    gateState.removed = false;
    const { DELETE } = await import("@/app/api/admin/iriss-logistics/auction-sources/[id]/route");
    const res = await DELETE(new Request("http://x"), { params: Promise.resolve({ id: "src_zz999" }) });
    expect(res.status).toBe(200);
    expect(gateState.removed).toBe(true);
  });
});