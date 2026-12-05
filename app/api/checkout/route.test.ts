import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ ok: true, retryAfterSec: 0 })),
}));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        create: vi.fn(async () => ({ id: "cs_test_checkout", url: "https://checkout.stripe.test/s" })),
      },
    },
  }),
}));
vi.mock("@/lib/checkout-copy", () => ({
  getOrderCopy: vi.fn(async () => ({
    errors: { badRequest: "Nederīgs pieprasījums.", rateLimited: "Pārāk daudz.", stripeConfig: "Stripe nav." },
    validation: { vin: "VIN", vinLength: "Garums", fieldEmpty: "Tukšs", withdrawalRequired: "PTN" },
  })),
}));
vi.mock("@/lib/meta-capi", () => ({
  notifyMetaInitiateCheckout: vi.fn(async () => undefined),
  stripeMetaCapiMetadataFromRequest: () => ({}),
  checkoutMetaClientFields: () => ({}),
  resolveInitiateCheckoutValueEur: () => 99.99,
}));
vi.mock("@/lib/stripe-session", () => ({
  getCheckoutIntakeCustomFields: () => ({}),
  stripeCheckoutLocale: () => "lv",
}));

import { POST } from "@/app/api/checkout/route";

describe("POST /api/checkout", () => {
  it("nederīgs JSON -> 400 (ne 500)", async () => {
    const res = await POST(
      new Request("https://www.provin.lv/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not-json",
      }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toBeTruthy();
    expect(JSON.stringify(body)).not.toMatch(/SyntaxError|Unexpected token/i);
  });
});