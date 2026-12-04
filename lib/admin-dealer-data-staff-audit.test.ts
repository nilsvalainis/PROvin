import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const mem = vi.hoisted(() => ({
  audits: [] as Array<Record<string, unknown>>,
  actor: { kind: "admin" as const, name: "Testa admins" },
}));

vi.mock("@/lib/staff-store", () => ({
  appendStaffAudit: async (entry: Record<string, unknown>) => {
    mem.audits.push(entry);
  },
}));

vi.mock("@/lib/staff-auth", () => ({
  getAdminOrStaffActor: async () => mem.actor,
}));

vi.mock("@/lib/client-ip", () => ({
  getClientIpFromRequest: () => "203.0.113.11",
}));

describe("recordDealerDataStaffAudit", () => {
  beforeEach(() => {
    mem.audits = [];
  });

  it("raksta dealer_data_mutated ar op, bez sensitīva satura", async () => {
    const { recordDealerDataStaffAudit } = await import("@/lib/admin-dealer-data-staff-audit");
    await recordDealerDataStaffAudit({
      req: new Request("https://provin.lv/x", { headers: { "user-agent": "vitest" } }),
      logTag: "test",
      sessionId: "manual_order_zz9999",
      op: "reparse",
      meta: { ok: true },
    });
    expect(mem.audits[0]).toMatchObject({
      action: "dealer_data_mutated",
      target: "manual_order_zz9999",
      meta: { op: "reparse", ok: true },
    });
  });
});