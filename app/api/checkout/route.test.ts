/**
 * `/api/checkout`: PROVIN AUDITS (99,99 €). Stripe un Meta mockoti.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ created: [] as Record<string, unknown>[] }));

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
        create: async (params: Record<string, unknown>) => {
          state.created.push(params);
          return { id: "cs_test_audits_flow01", url: "https://checkout.stripe.test/audits", amount_total: 9999 };
        },
      },
    },
  }),
}));

import { POST } from "@/app/api/checkout/route";

const VIN = "WDCZZZ000000TEST1";
let ipSeq = 0;

function post(body: Record<string, unknown>): Promise<Response> {
  ipSeq += 1;
  return POST(
    new Request("http://localhost/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": `10.1.0.${ipSeq}` },
      body: JSON.stringify(body),
    }),
  );
}

const valid = {
  locale: "lv",
  vin: VIN,
  email: "klients@example.com",
  phone: "37120000001",
  withdrawalConsent: true,
};

beforeEach(() => {
  state.created.length = 0;
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.provin.lv");
});

describe("POST /api/checkout (PROVIN AUDITS)", () => {
  it("ar piekrišanu un derīgu VIN izveido Stripe sesiju ar audit metadatiem", async () => {
    const res = await post(valid);
    expect(res.status).toBe(200);
    expect(state.created).toHaveLength(1);
    const params = state.created[0] as { metadata: Record<string, string>; line_items: unknown[] };
    expect(params.metadata).toMatchObject({
      checkout_line: "audit",
      vin: VIN,
      withdrawal_waiver_ack: "true",
    });
    expect((params.line_items[0] as { price_data: { unit_amount: number } }).price_data.unit_amount).toBe(9999);
  });

  it("bez piekrišanas PTN - 400, Stripe nesauc", async () => {
    const res = await post({ ...valid, withdrawalConsent: false });
    expect(res.status).toBe(400);
    expect(state.created).toHaveLength(0);
  });

  it("nederīgs VIN - 400", async () => {
    const res = await post({ ...valid, vin: "SHORT" });
    expect(res.status).toBe(400);
    expect(state.created).toHaveLength(0);
  });
});