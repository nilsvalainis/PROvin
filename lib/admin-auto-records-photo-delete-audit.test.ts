import { describe, expect, it, vi, beforeEach } from "vitest";

const mem = vi.hoisted(() => ({
  audits: [] as Array<Record<string, unknown>>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/staff-store", () => ({
  appendStaffAudit: async (entry: Record<string, unknown>) => {
    mem.audits.push(entry);
  },
}));
vi.mock("@/lib/staff-auth", () => ({
  getAdminOrStaffActor: async () => ({ kind: "admin" as const, name: "Testa admins" }),
}));
vi.mock("@/lib/client-ip", () => ({
  getClientIpFromRequest: () => "203.0.113.50",
}));
vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: async () => true,
}));
vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: async () => ({ checkoutLine: "audit" }),
}));
vi.mock("@/lib/admin-order-draft-store", () => ({
  readOrderDraft: async () => ({ workspace: null }),
  getOrderDraftStorageDir: () => "/tmp",
  getOrderDraftBlobConfig: () => null,
  isSafeOrderDraftSessionId: (id: string) => id.startsWith("cs_"),
}));
vi.mock("@/lib/admin-auto-records-photo-store", () => ({
  isSafeAutoRecordsPhotoId: () => true,
  collectAutoRecordsPhotoIdsFromWorkspace: () => new Set<string>(),
  deleteAutoRecordsPhoto: async () => undefined,
}));

describe("DELETE auto-records-photo staff audits", () => {
  beforeEach(() => {
    mem.audits = [];
    vi.resetModules();
  });

  it("ieraksta sessionId kā target un photoId meta", async () => {
    const { DELETE } = await import("@/app/api/admin/auto-records-photo/route");
    const sessionId = "cs_zz999test0001";
    const photoId = "arp_zz999test01";
    const res = await DELETE(
      new Request("https://provin.lv/x", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId, photoId }),
      }),
    );
    expect(res.status).toBe(200);
    const row = mem.audits[0];
    expect(row?.action).toBe("order_draft_photo_deleted");
    expect(row?.target).toBe(sessionId);
    expect((row?.meta as { photoId?: string })?.photoId).toBe(photoId);
    expect(JSON.stringify(row)).not.toMatch(/@/);
  });
});