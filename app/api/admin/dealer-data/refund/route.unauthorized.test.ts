import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin-auth", () => ({ getAdminSession: vi.fn(async () => null) }));

import { POST } from "@/app/api/admin/dealer-data/refund/route";

describe("POST /api/admin/dealer-data/refund bez sesijas", () => {
  it("401 unauthorized", async () => {
    const res = await POST(
      new Request("http://localhost/api/admin/dealer-data/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: "cs_test_1", refundConfirmationText: "test" }),
      }),
    );
    expect(res.status).toBe(401);
  });
});