import { describe, expect, it } from "vitest";
import {
  STRIPE_CHECKOUT_IDEMPOTENCY_BUCKET_MS,
  stripeCheckoutAttemptScope,
  stripeLegacyAuditCheckoutIdempotencyKey,
  stripeManualOrderCheckoutIdempotencyKey,
  stripePartnerTopupCheckoutIdempotencyKey,
  stripeTestPricingCheckoutIdempotencyKey,
} from "@/lib/stripe-checkout-idempotency";

const BASE_MS = 1_700_000_000_000;

describe("stripeCheckoutSessionIdempotencyKey", () => {
  it("dubultklikšķis vienā 10 min logā dod vienu atslēgu", () => {
    const base = {
      vin: "ZZ9999",
      email: "K@Example.com",
      phone: "+371 20000000",
      amountCents: 9999,
      listingUrl: "https://example.invalid/auto/1",
      nowMs: BASE_MS + 60_000,
    };
    const a = stripeLegacyAuditCheckoutIdempotencyKey(base);
    const b = stripeLegacyAuditCheckoutIdempotencyKey({
      ...base,
      email: " k@example.com ",
      phone: "37120000000",
      nowMs: BASE_MS + 120_000,
    });
    expect(a).toBe(b);
    expect(a.startsWith("provin-co-audit-")).toBe(true);
  });

  it("pēc loga beigām vai ar pasūtījuma id - cita atslēga", () => {
    const shared = {
      vin: "ZZ9999",
      email: "a@example.com",
      phone: "20000000",
      amountCents: 9999,
      listingUrl: "",
      nowMs: BASE_MS,
    };
    const inBucket = stripeLegacyAuditCheckoutIdempotencyKey(shared);
    const nextBucket = stripeLegacyAuditCheckoutIdempotencyKey({
      ...shared,
      nowMs: BASE_MS + STRIPE_CHECKOUT_IDEMPOTENCY_BUCKET_MS,
    });
    const withOrder = stripeLegacyAuditCheckoutIdempotencyKey({
      ...shared,
      orderOrDraftId: "manual_order_1700000000000_zz",
    });
    expect(nextBucket).not.toBe(inBucket);
    expect(withOrder).not.toBe(inBucket);
  });

  it("manuālam pasūtījumam atšķirīgs id - atšķirīga atslēga", () => {
    const base = { amountCents: 9999, serviceName: "PROVIN AUDITS" };
    const a = stripeManualOrderCheckoutIdempotencyKey({ ...base, manualOrderId: "manual_order_a" });
    const b = stripeManualOrderCheckoutIdempotencyKey({ ...base, manualOrderId: "manual_order_b" });
    expect(a).not.toBe(b);
  });

  it("test-pricing: plāns un avota lapa iet atslēgā", () => {
    const scope = { nowMs: BASE_MS };
    const k1 = stripeTestPricingCheckoutIdempotencyKey({
      planId: "audits",
      vin: "WVWZZZ1KZAW000001",
      email: "x@example.com",
      amountCents: 4999,
      listingUrl: "",
      sourcePage: "home",
      ...scope,
    });
    const k2 = stripeTestPricingCheckoutIdempotencyKey({
      planId: "mini",
      vin: "WVWZZZ1KZAW000001",
      email: "x@example.com",
      amountCents: 4999,
      listingUrl: "",
      sourcePage: "home",
      ...scope,
    });
    expect(k1).not.toBe(k2);
  });

  it("partner topup izmanto laika logu bez pasūtījuma id", () => {
    const bucket = Math.floor(BASE_MS / STRIPE_CHECKOUT_IDEMPOTENCY_BUCKET_MS);
    expect(stripeCheckoutAttemptScope({ nowMs: BASE_MS })).toBe(`bucket:${bucket}`);
    expect(
      stripePartnerTopupCheckoutIdempotencyKey({ partnerId: "ptr_1", amountCents: 5000, nowMs: BASE_MS }),
    ).toMatch(/^provin-co-topup-/);
  });

  it("klienta nonce aizstāj laika intervālu", () => {
    const scopeA = stripeCheckoutAttemptScope({ clientNonce: "clk_ABCD1234", nowMs: BASE_MS });
    const scopeB = stripeCheckoutAttemptScope({ clientNonce: "clk_ABCD1234", nowMs: BASE_MS + 9 * 60_000 });
    expect(scopeA).toBe("nonce:clk_ABCD1234");
    expect(scopeB).toBe(scopeA);
  });
});