import { beforeEach, describe, expect, it, vi } from "vitest";

const rateLimit = { ok: true, retryAfterSec: 0 };
const rateLimitCalls: unknown[][] = [];
const stripeCheckout = vi.fn();

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (...args: unknown[]) => {
    rateLimitCalls.push(args);
    return rateLimit;
  },
}));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: { sessions: { create: (...a: unknown[]) => stripeCheckout(...a) } },
  }),
}));
vi.mock("@/lib/meta-capi", () => ({
  checkoutMetaClientFields: () => ({}),
  notifyMetaInitiateCheckout: async () => undefined,
  resolveInitiateCheckoutValueEur: () => 99.99,
  stripeMetaCapiMetadataFromRequest: () => ({}),
}));

const { POST } = await import("@/app/api/checkout/route");

function minimalCheckoutBody() {
  return {
    vin: "W0VZCYHZXN6843259",
    email: "test@example.com",
    phone: "+37120000000",
    locale: "lv",
    checkoutLine: "audit",
    withdrawalConsent: true,
  };
}

beforeEach(() => {
  rateLimit.ok = true;
  rateLimit.retryAfterSec = 0;
  rateLimitCalls.length = 0;
  stripeCheckout.mockReset();
  stripeCheckout.mockResolvedValue({ id: "cs_test", url: "https://checkout.stripe.test/x" });
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_0123456789");
});

describe("publiskā /api/checkout rate limit", () => {
  it("pārsniegts limits -> 429 pirms Stripe izsaukuma", async () => {
    rateLimit.ok = false;
    rateLimit.retryAfterSec = 120;
    const res = await POST(
      new Request("https://www.provin.lv/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
        body: JSON.stringify(minimalCheckoutBody()),
      }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("120");
    expect(stripeCheckout).not.toHaveBeenCalled();
    expect(rateLimitCalls[0]?.[0]).toMatch(/^checkout:/);
  });
});