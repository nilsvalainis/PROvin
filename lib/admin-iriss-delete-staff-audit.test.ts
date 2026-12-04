/**
 * IRISS DELETE maršrutu staff audits (mock store, bez tīkla).
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { staffAuditMetaLooksSafe } from "@/lib/staff-audit-entry-safety";

const mem = vi.hoisted(() => ({
  audits: [] as Array<Record<string, unknown>>,
  actor: { kind: "staff" as const, user: { id: "usr_deltest12345", name: "Dzēšējs", email: "dz@example.lv", sections: ["pasutijumi"] } },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/staff-store", () => ({
  appendStaffAudit: async (entry: Record<string, unknown>) => {
    mem.audits.push(entry);
  },
}));
vi.mock("@/lib/staff-auth", () => ({
  requireIrissSectionApi: async () => ({ ok: true, actor: mem.actor }),
  getAdminOrStaffActor: async () => mem.actor,
}));
vi.mock("@/lib/client-ip", () => ({
  getClientIpFromRequest: () => "203.0.113.44",
}));
vi.mock("@/lib/iriss-pasutijumi-store", () => ({
  isSafeIrissPasutijumsId: (id: string) => /^ip_[a-z0-9]{8,}$/i.test(id),
  deleteIrissPasutijums: async () => ({ ok: true as const }),
}));

describe("IRISS pasūtījuma DELETE staff audits", () => {
  beforeEach(() => {
    mem.audits = [];
    vi.resetModules();
  });

  it("pēc veiksmīgas dzēšanas ieraksta userId, target id un darbību bez PII", async () => {
    const { DELETE } = await import("@/app/api/admin/iriss-pasutijumi/[id]/route");
    const id = "ip_zz999test01";
    const res = await DELETE(new Request("https://provin.lv/x", { method: "DELETE", headers: { "user-agent": "vitest" } }), {
      params: Promise.resolve({ id }),
    });
    expect(res.status).toBe(200);
    const row = mem.audits[0];
    expect(row?.userId).toBe("usr_deltest12345");
    expect(row?.action).toBe("iriss_order_deleted");
    expect(row?.target).toBe(id);
    expect(staffAuditMetaLooksSafe((row?.meta ?? {}) as Record<string, unknown>)).toBe(true);
    expect(JSON.stringify(row)).not.toMatch(/@example\.lv/);
  });
});