import { afterEach, describe, expect, it, vi } from "vitest";
import { staffAuditMetaLooksSafe } from "@/lib/staff-audit-entry-safety";

const mem = vi.hoisted(() => ({ audits: [] as Array<Record<string, unknown>> }));

vi.mock("@/lib/staff-store", () => ({
  appendStaffAudit: async (entry: Record<string, unknown>) => {
    mem.audits.push(entry);
  },
}));

vi.mock("@/lib/staff-auth", () => ({
  getAdminOrStaffActor: async () => ({
    kind: "staff" as const,
    user: { id: "usr_test12345678", name: "Test", email: "t@example.com" },
  }),
}));

vi.mock("@/lib/client-ip", () => ({ getClientIpFromRequest: () => "127.0.0.1" }));
vi.mock("server-only", () => ({}));

describe("recordIrissListingsStaffAudit", () => {
  afterEach(() => {
    mem.audits = [];
    vi.resetModules();
  });

  it("ieraksta op bez satura", async () => {
    const { recordIrissListingsStaffAudit } = await import("@/lib/admin-iriss-listings-staff-audit");
    const req = new Request("http://x/", { headers: { "user-agent": "vitest" } });
    await recordIrissListingsStaffAudit({ req, logTag: "test", op: "dismiss", meta: { patchCount: 2 } });
    const row = mem.audits[0];
    expect(row?.action).toBe("iriss_listing_mutated");
    expect(row?.target).toBe("iriss_listings");
    expect((row?.meta as { op?: string })?.op).toBe("dismiss");
    expect(staffAuditMetaLooksSafe((row?.meta ?? {}) as Record<string, unknown>)).toBe(true);
  });
});