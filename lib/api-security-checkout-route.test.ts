/**
 * Legacy `/api/checkout` (PROVIN AUDITS): validācija, rate limits, bez Stripe tīkla.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const stripeCreate = vi.hoisted(() => vi.fn());

vi.mock("@/lib/meta-capi", () => ({
  checkoutMetaClientFields: () => ({}),
  notifyMetaInitiateCheckout: async () => undefined,
  resolveInitiateCheckoutValueEur: () => 99.99,
  stripeMetaCapiMetadataFromRequest: () => ({}),
}));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        create: stripeCreate.mockImplementation(async () => ({
          id: "cs_test_audit_1",
          url: "https://checkout.stripe.test/x",
        })),
      },
    },
  }),
}));

import { GET, POST } from "@/app/api/checkout/route";

const VIN = "WBAFF41030L065449";
let ipSeq = 0;

function post(body: Record<string, unknown>): Promise<Response> {
  ipSeq += 1;
  return POST(
    new Request("http://localhost/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": `203.0.113.${ipSeq}` },
      body: JSON.stringify(body),
    }),
  );
}

const valid = {
  vin: VIN,
  email: "tests@example.com",
  phone: "37120000000",
  locale: "lv",
  withdrawalConsent: true,
  checkoutLine: "audit",
};

beforeEach(() => {
  stripeCreate.mockClear();
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
});

describe("POST /api/checkout", () => {
  it("GET - 405", async () => {
    const res = await GET();
    expect(res.status).toBe(405);
  });

  it("nederīgs JSON - 400", async () => {
    const res = await POST(
      new Request("http://localhost/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.9" },
        body: "not-json",
      }),
    );
    expect(res.status).toBe(400);
    expect(stripeCreate).not.toHaveBeenCalled();
  });

  it("bez withdrawalConsent - 400", async () => {
    const res = await post({ ...valid, withdrawalConsent: false });
    expect(res.status).toBe(400);
    expect(stripeCreate).not.toHaveBeenCalled();
  });

  it("īss VIN - 400", async () => {
    const res = await post({ ...valid, vin: "SHORT" });
    expect(res.status).toBe(400);
    expect(stripeCreate).not.toHaveBeenCalled();
  });

  it("consultation / provin_select - 404", async () => {
    for (const checkoutLine of ["consultation", "provin_select"]) {
      const res = await post({ ...valid, checkoutLine });
      expect(res.status, checkoutLine).toBe(404);
    }
    expect(stripeCreate).not.toHaveBeenCalled();
  });

  it("derīga ievade izveido Stripe sesiju (mock)", async () => {
    const res = await post(valid);
    expect(res.status).toBe(200);
    expect(stripeCreate).toHaveBeenCalledTimes(1);
  });
});