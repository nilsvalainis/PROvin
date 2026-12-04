import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ok: true }),
}));
vi.mock("@/lib/iriss-offer-client-link", () => ({
  irissOfferLinkRequestIsSameOrigin: () => true,
  isSafeIrissOfferLinkToken: () => false,
}));

import { POST } from "@/app/api/iriss-offer-link/respond/route";

describe("/api/iriss-offer-link/respond POST", () => {
  it("pārāk liels ķermenis → 404 (kā nederīgs pieprasījums)", async () => {
    const res = await POST(
      new Request("https://www.provin.lv/api/iriss-offer-link/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json", origin: "https://www.provin.lv" },
        body: JSON.stringify({ token: "x", action: "question", text: "y".repeat(12_000) }),
      }),
    );
    expect(res.status).toBe(404);
  });
});