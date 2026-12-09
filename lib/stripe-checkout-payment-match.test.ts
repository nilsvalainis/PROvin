import { describe, expect, it } from "vitest";
import {
  buildStripePaymentReview,
  matchStripeCheckoutPayment,
  stripePaymentMismatchLog,
} from "@/lib/stripe-checkout-payment-match";

describe("matchStripeCheckoutPayment", () => {
  it("sakrīt: summa un eur", () => {
    expect(matchStripeCheckoutPayment({ expectedCents: 7999, amountTotal: 7999, currency: "eur" })).toEqual({ ok: true });
    expect(matchStripeCheckoutPayment({ expectedCents: 7999, amountTotal: 7999, currency: "EUR" })).toEqual({ ok: true });
  });

  it("mazāka summa", () => {
    expect(matchStripeCheckoutPayment({ expectedCents: 7999, amountTotal: 100, currency: "eur" })).toEqual({
      ok: false,
      reason: "amount_mismatch",
      actualCents: 100,
      currency: "eur",
    });
  });

  it("cita valūta", () => {
    expect(matchStripeCheckoutPayment({ expectedCents: 7999, amountTotal: 7999, currency: "usd" })).toEqual({
      ok: false,
      reason: "currency_mismatch",
      actualCents: null,
      currency: "usd",
    });
  });

  it("trūkst amount_total", () => {
    expect(matchStripeCheckoutPayment({ expectedCents: 12550, amountTotal: null, currency: "eur" })).toEqual({
      ok: false,
      reason: "missing_amount",
      actualCents: null,
      currency: "eur",
    });
  });
});

describe("buildStripePaymentReview", () => {
  it("izveido review ierakstu bez personas datiem", () => {
    const r = buildStripePaymentReview({
      stripeSessionId: "cs_test_upsell_1",
      expectedCents: 7999,
      amountTotal: 5000,
      currency: "eur",
      nowIso: "2026-12-04T10:00:00.000Z",
    });
    expect(r.ok).toBe(false);
    if (r.ok || !r.review) throw new Error("expected mismatch");
    expect(r.review).toMatchObject({
      stripeSessionId: "cs_test_upsell_1",
      expectedCents: 7999,
      actualCents: 5000,
      reason: "amount_mismatch",
    });
    expect(stripePaymentMismatchLog({
      scope: "order_upsell",
      parentId: "cs_parent_1",
      stripeSessionId: "cs_test_upsell_1",
      reason: "amount_mismatch",
      expectedCents: 7999,
      actualCents: 5000,
      currency: "eur",
    })).not.toMatch(/@/);
  });
});