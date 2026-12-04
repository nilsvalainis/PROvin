import { describe, expect, it, vi, beforeEach } from "vitest";
import { staffAuditMetaLooksSafe } from "@/lib/staff-audit-entry-safety";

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
  getClientIpFromRequest: () => "203.0.113.12",
}));

describe("recordOrderWorkspaceStaffAudit", () => {
  beforeEach(() => {
    mem.audits = [];
  });

  it("raksta order_workspace_mutated ar op, bez sensitīva satura", async () => {
    const { recordOrderWorkspaceStaffAudit } = await import("@/lib/admin-order-workspace-staff-audit");
    await recordOrderWorkspaceStaffAudit({
      req: new Request("https://provin.lv/x", { headers: { "user-agent": "vitest" } }),
      logTag: "test",
      sessionId: "cs_zz999test0001",
      op: "dropbox_sync",
      meta: { synced: 3, failed: 0 },
    });
    const row = mem.audits[0];
    expect(row).toMatchObject({
      action: "order_workspace_mutated",
      target: "cs_zz999test0001",
      meta: { op: "dropbox_sync", synced: 3, failed: 0 },
    });
    expect(staffAuditMetaLooksSafe((row?.meta ?? {}) as Record<string, unknown>)).toBe(true);
  });
});