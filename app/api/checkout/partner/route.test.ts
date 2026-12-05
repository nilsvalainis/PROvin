import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/b2b-partner-auth", () => ({
  resolveActiveB2bPartner: vi.fn(async () => ({ id: "ptr_0123456789abcdef", email: "partner@example.test" })),
}));

import { GET, POST } from "@/app/api/checkout/partner/route";

describe("/api/checkout/partner (legacy pakas)", () => {
  it("GET - 405", async () => {
    const res = await GET();
    expect(res.status).toBe(405);
  });

  it("POST - 410 legacy_packs_closed", async () => {
    const res = await POST();
    expect(res.status).toBe(410);
    expect(await res.json()).toEqual({ error: "legacy_packs_closed" });
  });
});