/**
 * Legacy POST /api/checkout (PROVIN AUDITS): validācija un Stripe sesija ar cenām no kataloga.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTestPricingPlan } from "@/lib/test-pricing-plans";

const state = vi.hoisted(() => ({ created: [] as Record<string, unknown>[], ipSeq: 0 }));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ ok: true, retryAfterSec: 60 })),
}));
vi.mock("@/lib/meta-capi", () => ({
  checkoutMetaClientFields: () => ({}),
  notifyMetaInitiateCheckout: vi.fn(async () => undefined),
  resolveInitiateCheckoutValueEur: (_total: number | null, fallback: number) => fallback / 100,
  stripeMetaCapiMetadataFromRequest: () => ({}),
}));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => {
    if (!(process.env.STRIPE_SECRET_KEY ?? "").trim()) {
      throw new Error("STRIPE_SECRET_KEY nav iestatīts");
    }
    return {
      checkout: {
        sessions: {
          create: async (params: Record<string, unknown>) => {
            state.created.push(params);
            const items = params.line_items as Array<{ price_data?: { unit_amount?: number } }>;
            const unit = items?.[0]?.price_data?.unit_amount ?? null;
            return {
              id: "cs_test_checkout",
              url: "https://checkout.stripe.test/legacy",
              amount_total: unit,
            };
          },
        },
      },
    };
  },
}));

import { GET, POST } from "@/app/api/checkout/route";

const VIN = "WBAFF41030L065449";
const auditAmountCents = getTestPricingPlan("premium")!.amountCents;

function post(body: Record<string, unknown>, ip = "10.20.30.1"): Promise<Response> {
  state.ipSeq += 1;
  return POST(
    new Request("https://www.provin.lv/api/checkout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": ip,
      },
      body: JSON.stringify(body),
    }),
  );
}

const validBody = {
  vin: VIN,
  email: "klients@example.test",
  phone: "+37120000001",
  withdrawalConsent: true,
  locale: "lv",
};

beforeEach(() => {
  state.created.length = 0;
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_mock");
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/checkout", () => {
  it("atgriež 405", async () => {
    const res = await GET();
    expect(res.status).toBe(405);
  });
});

describe("POST /api/checkout", () => {
  it("bez STRIPE_SECRET_KEY - 500", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    const res = await post(validBody);
    expect(res.status).toBe(500);
    expect(state.created).toHaveLength(0);
  });

  it("bez PTN piekrišanas - 400", async () => {
    const res = await post({ ...validBody, withdrawalConsent: false });
    expect(res.status).toBe(400);
    expect(state.created).toHaveLength(0);
  });

  it("provin_select un consultation - 404", async () => {
    for (const checkoutLine of ["provin_select", "consultation"]) {
      const res = await post({ ...validBody, checkoutLine });
      expect(res.status, checkoutLine).toBe(404);
    }
    expect(state.created).toHaveLength(0);
  });

  it("derīga ievade izveido Stripe sesiju ar AUDITS cenu no plāna konfigurācijas", async () => {
    const res = await post(validBody);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { url: string };
    expect(json.url).toContain("checkout.stripe.test");
    expect(state.created).toHaveLength(1);
    const params = state.created[0] as {
      line_items: Array<{ price_data: { unit_amount: number } }>;
      metadata: Record<string, string>;
    };
    expect(params.line_items[0].price_data.unit_amount).toBe(auditAmountCents);
    expect(params.metadata).toMatchObject({
      checkout_line: "audit",
      vin: VIN,
      withdrawal_waiver_ack: "true",
      authorization_ack: "true",
    });
  });

  it("nederīgs VIN - 400, sesija netiek izveidota", async () => {
    const res = await post({ ...validBody, vin: "ABC" });
    expect(res.status).toBe(400);
    expect(state.created).toHaveLength(0);
  });
});