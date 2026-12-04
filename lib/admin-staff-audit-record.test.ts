import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
import { staffAuditMetaLooksSafe } from "@/lib/staff-audit-entry-safety";

const mem = vi.hoisted(() => ({
  audits: [] as Array<Record<string, unknown>>,
  actor: null as { kind: "admin"; name: string } | null,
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
  getClientIpFromRequest: () => "203.0.113.10",
}));

describe("admin-staff-audit-record", () => {
  beforeEach(() => {
    mem.audits = [];
    mem.actor = { kind: "admin", name: "Testa admins" };
  });

  it("maskedRecipientMeta nesatur pilnu e-pastu", async () => {
    const { maskedRecipientMeta, recordAdminRouteStaffAudit } = await import("@/lib/admin-staff-audit-record");
    const meta = maskedRecipientMeta("klients@example.lv");
    expect(meta.recipientMasked).toBe("kl***@example.lv");
    expect(staffAuditMetaLooksSafe(meta)).toBe(true);

    await recordAdminRouteStaffAudit({
      req: new Request("https://provin.lv/x", { headers: { "user-agent": "vitest" } }),
      logTag: "test",
      action: "client_link_email",
      target: "abc123",
      meta,
    });
    const row = mem.audits[0];
    expect(row?.userId).toBe("env-admin");
    expect(row?.action).toBe("client_link_email");
    expect((row?.meta as { recipientMasked?: string })?.recipientMasked).not.toContain("klients@");
  });

  it("partner parole neieraksta paroli meta", async () => {
    const { recordPartnerRouteStaffAudit } = await import("@/lib/admin-staff-audit-record");
    await recordPartnerRouteStaffAudit({
      req: new Request("https://provin.lv/x"),
      partnerId: "ptr_test12345678",
      logTag: "test",
      action: "partner_password_changed",
      target: "ptr_test12345678",
      meta: {},
    });
    expect(mem.audits[0]?.userId).toBe("ptr_test12345678");
    expect(JSON.stringify(mem.audits[0]?.meta)).not.toMatch(/password/i);
  });
});