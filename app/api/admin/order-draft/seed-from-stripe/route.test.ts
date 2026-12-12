import { beforeEach, describe, expect, it, vi } from "vitest";
import { orderEditsEtag } from "@/lib/admin-order-edits-merge";
import type { OrderDraftOrderEdits } from "@/lib/admin-order-draft-types";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  adminSession: true,
  order: null as null | Record<string, unknown>,
  prevDraft: null as null | { workspaceRevision?: number; orderEdits?: OrderDraftOrderEdits },
  patchResult: { ok: true } as { ok: true } | { ok: false; error: string; currentRevision?: number },
  patchCalls: [] as Array<{ sessionId: string; patch: unknown; options: unknown }>,
}));

vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (mocks.adminSession ? { role: "admin" } : null)),
}));

vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: vi.fn(async () => mocks.order),
}));

vi.mock("@/lib/admin-order-draft-store", () => ({
  isOrderDraftStoreEnabled: () => true,
  readOrderDraft: vi.fn(async () => mocks.prevDraft),
  patchOrderDraft: vi.fn(async (sessionId: string, patch: unknown, options: unknown) => {
    mocks.patchCalls.push({ sessionId, patch, options });
    return mocks.patchResult;
  }),
}));

import { POST } from "@/app/api/admin/order-draft/seed-from-stripe/route";

function makeReq(sessionId: string): Request {
  return new Request("http://localhost/api/admin/order-draft/seed-from-stripe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId }),
  });
}

describe("POST /api/admin/order-draft/seed-from-stripe (CC-011 / P1-2)", () => {
  beforeEach(() => {
    mocks.adminSession = true;
    mocks.order = {
      paymentStatus: "paid",
      vin: "ZZ999-9",
      customerEmail: "client@example.com",
      customerName: "Test Client",
    };
    mocks.prevDraft = {
      workspaceRevision: 3,
      orderEdits: { notes: "existing note" },
    };
    mocks.patchResult = { ok: true };
    mocks.patchCalls = [];
  });

  it("nodod expectedOrderEditsEtag no iepriekšējā orderEdits un aizpilda tukšos laukus", async () => {
    const res = await POST(makeReq("cs_test_1"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; filled: string[] };
    expect(body.ok).toBe(true);
    expect(body.filled).toContain("licensePlate");
    expect(body.filled).toContain("customerEmail");
    expect(mocks.patchCalls).toHaveLength(1);
    expect(mocks.patchCalls[0]?.options).toEqual({
      expectedOrderEditsEtag: orderEditsEtag({ notes: "existing note" }),
    });
  });

  it("atgriež HTTP 409, ja orderEdits starplaikā mainīts (stale_order_edits)", async () => {
    mocks.patchResult = { ok: false, error: "stale_order_edits", currentRevision: 4 };
    const res = await POST(makeReq("cs_test_1"));
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string; currentRevision: number };
    expect(body).toEqual({ error: "stale_order_edits", currentRevision: 4 });
  });
});
