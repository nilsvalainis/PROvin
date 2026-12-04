/**
 * Partnera maka papildināšanas checkout (Stripe sesijas izveide mock).
 * Pēc apmaksas webhook pieskaita kredītus; success ved atpakaļ uz kontu.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const PARTNER = "ptr_0123456789abcdef";

const state = vi.hoisted(() => ({
  created: null as Record<string, unknown> | null,
}));

vi.mock("@/lib/b2b-partner-auth", () => ({
  resolveActiveB2bPartner: async () => ({
    id: PARTNER,
    email: "salons@example.lv",
    phone: "+37120000001",
    contactName: "Jānis Tests",
    companyName: "Testa salons SIA",
    companyReg: "40000000000",
    companyAddress: "Rīga, LV",
  }),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ok: true, retryAfterSec: 0 }),
}));

vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        create: async (params: Record<string, unknown>) => {
          state.created = params;
          return { id: "cs_test_topup_checkout", url: "https://checkout.stripe.test/topup-session" };
        },
      },
    },
  }),
}));

import { POST } from "@/app/api/checkout/partner/topup/route";

function req(body: unknown): Request {
  return new Request("https://www.provin.lv/api/checkout/partner/topup", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      host: "www.provin.lv",
      "x-forwarded-proto": "https",
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  state.created = null;
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_placeholder_only");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://www.provin.lv");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/checkout/partner/topup", () => {
  it("izveido Stripe sesiju ar success_url uz kontu un topup metadatiem", async () => {
    const res = await POST(req({ amountCents: 5000, locale: "lv" }));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { url: string }).url).toContain("checkout.stripe.test");
    expect(state.created).toBeTruthy();
    const meta = state.created!.metadata as Record<string, string>;
    expect(meta.fulfillment).toBe("b2b_wallet_topup");
    expect(meta.partner_id).toBe(PARTNER);
    expect(meta.topup_cents).toBe("5000");
    expect(state.created!.success_url).toBe("https://www.provin.lv/lv/partneriem/konts?topup=1");
    expect(state.created!.cancel_url).toBe("https://www.provin.lv/lv/partneriem/konts");
  });

  it("nederīga summa -> 400, Stripe netiek izsaukts", async () => {
    const res = await POST(req({ amountCents: 99 }));
    expect(res.status).toBe(400);
    expect(state.created).toBeNull();
  });
});