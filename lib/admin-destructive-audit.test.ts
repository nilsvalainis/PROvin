import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const auditCalls = vi.hoisted(() => [] as unknown[]);

vi.mock("@/lib/staff-store", () => ({
  appendStaffAudit: async (entry: unknown) => {
    auditCalls.push(entry);
  },
}));

import { recordAdminDestructiveDeletion, recordProOrderPhotoDeletion } from "@/lib/admin-destructive-audit";
import { ENV_ADMIN_USER_ID } from "@/lib/staff-roles";

describe("recordAdminDestructiveDeletion", () => {
  it("ieraksta resource_deleted bez sensitīviem laukiem", async () => {
    auditCalls.length = 0;
    await recordAdminDestructiveDeletion({
      kind: "b2b-partner",
      recordId: "ptr_1234567890abcdef",
      deleteMode: "hard",
      meta: { walletRemoved: true },
    });
    expect(auditCalls).toHaveLength(1);
    const row = auditCalls[0] as { action: string; target: string; userId: string; meta: Record<string, unknown> };
    expect(row.action).toBe("resource_deleted");
    expect(row.userId).toBe(ENV_ADMIN_USER_ID);
    expect(row.target).toBe("b2b-partner:ptr_1234567890abcdef");
    expect(row.meta.recordId).toBe("ptr_1234567890abcdef");
    expect(row.meta.deleteMode).toBe("hard");
    expect(JSON.stringify(row.meta)).not.toMatch(/password|@/i);
  });

  it("pro-order-photo izmanto kopīgo kind", async () => {
    auditCalls.length = 0;
    await recordProOrderPhotoDeletion({
      route: "source-block",
      orderKey: "sess_zz999",
      deletedCount: 2,
    });
    const row = auditCalls[0] as { target: string; meta: Record<string, unknown> };
    expect(row.target).toBe("pro-order-photo:sess_zz999");
    expect(row.meta.route).toBe("source-block");
    expect(row.meta.deletedCount).toBe(2);
  });
});