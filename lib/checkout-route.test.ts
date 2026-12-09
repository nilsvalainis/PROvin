/**
 * `/api/checkout` (legacy AUDITS): ievades griesti un JSON ķermenis.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ok: true }),
}));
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
        create: async () => ({ id: "cs_test_legacy", url: "https://checkout.stripe.test/legacy", amount_total: 9999 }),
      },
    },
  }),
}));

import { POST } from "@/app/api/checkout/route";

const VIN = "W0VZCYHZXN6843259";
const LISTING = "https://www.auto24.ee/used/12345";

const valid = {
  vin: VIN,
  listingUrl: LISTING,
  email: "klients@example.lv",
  phone: "+37120000000",
  withdrawalConsent: true,
  locale: "lv",
};

let ipSeq = 0;

function post(body: unknown, ip?: string): Promise<Response> {
  ipSeq += 1;
  return POST(
    new Request("http://localhost/api/checkout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": ip ?? `10.1.0.${ipSeq}`,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  ipSeq = 0;
});

describe("/api/checkout ievades validācija", () => {
  it("derīga ievade izveido Stripe sesiju", async () => {
    const res = await post(valid);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { url?: string };
    expect(json.url).toContain("checkout.stripe.test");
  });

  it("pārāk liels JSON ķermenis → 400", async () => {
    const huge = JSON.stringify({ ...valid, junk: "x".repeat(40_000) });
    const res = await post(huge);
    expect(res.status).toBe(400);
  });
});