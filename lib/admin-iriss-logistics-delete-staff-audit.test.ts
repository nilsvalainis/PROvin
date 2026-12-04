/**
 * Loģistikas DELETE maršruta staff audits (mock store).
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { staffAuditMetaLooksSafe } from "@/lib/staff-audit-entry-safety";

const mem = vi.hoisted(() => ({
  audits: [] as Array<Record<string, unknown>>,
  actor: { kind: "staff" as const, user: { id: "usr_logdel123456", name: "Loģists", email: "log@example.lv", sections: ["logistics"] } },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/staff-store", () => ({
  appendStaffAudit: async (entry: Record<string, unknown>) => {
    mem.audits.push(entry);
  },
}));
vi.mock("@/lib/staff-auth", () => ({
  getAdminOrStaffActor: async () => mem.actor,
}));
vi.mock("@/lib/client-ip", () => ({
  getClientIpFromRequest: () => "203.0.113.45",
}));
vi.mock("@/lib/iriss-logistics-access", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/iriss-logistics-access")>();
  return {
    ...actual,
    requireIrissLogisticsApi: async () => ({ ok: true, actor: mem.actor }),
    logisticsCabinetWriteForbidden: () => null,
  };
});
vi.mock("@/lib/iriss-logistics-store", () => ({
  removeManualLogisticsOrder: async () => "removed" as const,
}));
vi.mock("@/lib/iriss-logistics-cabinet-access", () => ({
  cabinetActorHidesSums: () => false,
  cabinetActorSeesTransportCost: () => true,
  maskOrderSums: (o: unknown) => o,
  sanitizeHiddenSumsPatch: () => ({ ok: true, patch: {} }),
  stripAdminOnlyOrderFields: (o: unknown) => o,
}));
vi.mock("@/lib/iriss-autoparks-access", () => ({ autoparksActor: () => "actor" }));
vi.mock("@/lib/iriss-autoparks-store", () => ({ syncAutoparksCarWithLogisticsAction: async () => undefined }));
vi.mock("@/lib/iriss-logistics-viens-avots-server", () => ({
  overlayOrderForActor: async (o: unknown) => o,
  routeSharedCarFields: async () => ({ ok: true, rest: {} }),
  sharedCarRouteErrorBody: () => ({}),
}));

describe("Loģistikas manual order DELETE", () => {
  beforeEach(() => {
    mem.audits = [];
    vi.resetModules();
  });

  it("ieraksta iriss_logistics_deleted ar entity=order", async () => {
    const { DELETE } = await import("@/app/api/admin/iriss-logistics/orders/[id]/route");
    const orderId = "lo_zz999test01";
    const res = await DELETE(new Request("https://provin.lv/x", { method: "DELETE" }), {
      params: Promise.resolve({ id: orderId }),
    });
    expect(res.status).toBe(200);
    const row = mem.audits.find((a) => a.action === "iriss_logistics_deleted");
    expect(row?.userId).toBe("usr_logdel123456");
    expect(row?.target).toBe(orderId);
    expect((row?.meta as { entity?: string })?.entity).toBe("order");
    expect(staffAuditMetaLooksSafe((row?.meta ?? {}) as Record<string, unknown>)).toBe(true);
  });
});