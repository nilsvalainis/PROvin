/**
 * POST /api/checkout/partner/topup: partnera maka Stripe papildināšana (mock SDK).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { B2B_WALLET_TOPUP_FULFILLMENT } from "@/lib/b2b-partner-orders";
import { B2B_WALLET_TOPUP_MIN_CENTS } from "@/lib/b2b-wallet";

const FAKE_PARTNER_ID = "ptr_0123456789abcdef";
const PARTNER_EMAIL = "partner@example.test";

const state = vi.hoisted(() => ({ created: [] as Record<string, unknown>[] }));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ ok: true, retryAfterSec: 120 })),
}));
vi.mock("@/lib/b2b-partner-auth", () => ({
  resolveActiveB2bPartner: vi.fn(async () => ({
    id: FAKE_PARTNER_ID,
    email: PARTNER_EMAIL,
    phone: "+37120000002",
    contactName: "Kontaktpersona tests",
    companyName: "Partnera tests SIA",
    companyReg: "40000000000",
    companyAddress: "Rīga, tests 1",
  })),
}));
vi.mock("@/lib/checkout-copy", () => ({
  getOrderCopy: vi.fn(async () => ({ errors: { stripeConfig: "stripe_nav_konfigurēts" } })),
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
            return { id: "cs_test_topup", url: "https://checkout.stripe.test/topup" };
          },
        },
      },
    };
  },
}));

import { resolveActiveB2bPartner } from "@/lib/b2b-partner-auth";
import { POST } from "@/app/api/checkout/partner/topup/route";

function post(body: Record<string, unknown>, ip = "10.60.0.1"): Promise<Response> {
  return POST(
    new Request("https://www.provin.lv/api/checkout/partner/topup", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  state.created.length = 0;
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_mock");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.provin.lv");
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/checkout/partner/topup", () => {
  it("bez aktīva partnera - 401", async () => {
    vi.mocked(resolveActiveB2bPartner).mockResolvedValueOnce(null);
    const res = await post({ amountCents: 5000, locale: "lv" });
    expect(res.status).toBe(401);
    expect(state.created).toHaveLength(0);
  });

  it("nederīga summa - 400", async () => {
    const res = await post({ amountCents: B2B_WALLET_TOPUP_MIN_CENTS - 1, locale: "lv" });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("amount");
    expect(state.created).toHaveLength(0);
  });

  it("bez STRIPE_SECRET_KEY - 500", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    const res = await post({ amountCents: 5000, locale: "lv" });
    expect(res.status).toBe(500);
    expect(state.created).toHaveLength(0);
  });

  it("derīga summa izveido sesiju ar topup metadata un partnera e-pastu", async () => {
    const amountCents = 7500;
    const res = await post({ amountCents, locale: "lv" });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { url: string };
    expect(json.url).toContain("checkout.stripe.test");
    expect(state.created).toHaveLength(1);
    const params = state.created[0] as {
      customer_email: string;
      metadata: Record<string, string>;
      line_items: Array<{ price_data: { unit_amount: number } }>;
    };
    expect(params.customer_email).toBe(PARTNER_EMAIL);
    expect(params.metadata).toMatchObject({
      fulfillment: B2B_WALLET_TOPUP_FULFILLMENT,
      partner_id: FAKE_PARTNER_ID,
      topup_cents: String(amountCents),
      checkout_line: "business",
    });
    expect(params.line_items[0].price_data.unit_amount).toBe(amountCents);
  });
});