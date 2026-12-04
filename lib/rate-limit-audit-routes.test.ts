import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  B2B_PARTNER_ORDER_RATE_MAX,
  B2B_PARTNER_ORDER_RATE_WINDOW_MS,
  b2bPartnerOrderRateLimitKey,
  checkB2bPartnerOrderRateLimit,
} from "@/lib/b2b-partner-order-rate-limit";

const rateLimitState = vi.hoisted(() => ({
  results: [] as { ok: boolean; retryAfterSec?: number }[],
  calls: [] as unknown[],
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (...args: unknown[]) => {
    rateLimitState.calls.push(args);
    const next = rateLimitState.results.shift();
    return next ?? { ok: true };
  },
}));

const csdd = vi.hoisted(() => vi.fn());

vi.mock("@/lib/csdd-tech-data-counted", () => ({
  fetchCsddTechDataCounted: (...a: unknown[]) => csdd(...a),
}));

vi.mock("@/lib/b2b-partner-auth", () => ({
  resolveActiveB2bPartner: async () => ({
    id: "ptr_rate_test",
    email: "a@b.lv",
    phone: "+37120000001",
    contactName: "A",
    companyName: "B",
    dealerEnabled: true,
  }),
}));

describe("b2b partner order rate limit", () => {
  it("izmanto partnera ID atslēgu un dāsnus griestus", async () => {
    await checkB2bPartnerOrderRateLimit("ptr_abcdef");
    expect(rateLimitState.calls[0]).toEqual([
      b2bPartnerOrderRateLimitKey("ptr_abcdef"),
      B2B_PARTNER_ORDER_RATE_MAX,
      B2B_PARTNER_ORDER_RATE_WINDOW_MS,
    ]);
  });
});

describe("/api/partner/orders POST", () => {
  beforeEach(() => {
    rateLimitState.calls.length = 0;
    rateLimitState.results.length = 0;
  });

  it("atgriež 429, ja partnera limits pārsniegts", async () => {
    rateLimitState.results.push({ ok: false, retryAfterSec: 42 });
    const { POST } = await import("@/app/api/partner/orders/route");
    const res = await POST(
      new Request("http://localhost/api/partner/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vin: "WVWZZZ3HZHE703058", plan: "business", auditPurpose: "client" }),
      }),
    );
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "rate_limited" });
    expect(res.headers.get("Retry-After")).toBe("42");
  });
});

describe("/api/checkout/mini-csdd POST", () => {
  beforeEach(() => {
    rateLimitState.calls.length = 0;
    rateLimitState.results.length = 0;
    csdd.mockReset();
  });

  it("429 laikā neizsauc CSDD", async () => {
    rateLimitState.results.push({ ok: false, retryAfterSec: 90 });
    const { POST } = await import("@/app/api/checkout/mini-csdd/route");
    const res = await POST(
      new Request("http://localhost/api/checkout/mini-csdd", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.9" },
        body: JSON.stringify({ vin: "WVWZZZ3HZHE703058" }),
      }),
    );
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ error: "rate_limited", retryAfterSec: 90 });
    expect(csdd).not.toHaveBeenCalled();
  });
});
