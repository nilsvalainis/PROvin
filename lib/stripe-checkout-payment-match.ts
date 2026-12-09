/**
 * Stripe Checkout sesijas faktiskās summas / valūtas salīdzināšana ar sagaidāmo (centi, EUR).
 */

export type StripePaymentReviewReason = "amount_mismatch" | "currency_mismatch" | "missing_amount";

export type StripePaymentReview = {
  at: string;
  stripeSessionId: string;
  expectedCents: number;
  actualCents: number | null;
  currency: string | null;
  reason: StripePaymentReviewReason;
};

export const STRIPE_CHECKOUT_EUR_CURRENCY = "eur";

export type StripeCheckoutPaymentMatch =
  | { ok: true }
  | { ok: false; reason: StripePaymentReviewReason; actualCents: number | null; currency: string | null };

export function normalizeStripeCheckoutCurrency(raw: string | null | undefined): string | null {
  const c = (raw ?? "").trim().toLowerCase();
  return c || null;
}

export function matchStripeCheckoutPayment(args: {
  expectedCents: number;
  amountTotal?: number | null;
  currency?: string | null;
}): StripeCheckoutPaymentMatch {
  const expected = Math.trunc(args.expectedCents);
  if (!Number.isFinite(expected) || expected <= 0) {
    return { ok: false, reason: "missing_amount", actualCents: null, currency: normalizeStripeCheckoutCurrency(args.currency) };
  }
  const currency = normalizeStripeCheckoutCurrency(args.currency) ?? STRIPE_CHECKOUT_EUR_CURRENCY;
  if (currency !== STRIPE_CHECKOUT_EUR_CURRENCY) {
    return { ok: false, reason: "currency_mismatch", actualCents: null, currency: normalizeStripeCheckoutCurrency(args.currency) };
  }
  if (typeof args.amountTotal !== "number" || !Number.isFinite(args.amountTotal)) {
    return { ok: false, reason: "missing_amount", actualCents: null, currency };
  }
  const actual = Math.trunc(args.amountTotal);
  if (actual !== expected) {
    return { ok: false, reason: "amount_mismatch", actualCents: actual, currency };
  }
  return { ok: true };
}

export function buildStripePaymentReview(args: {
  stripeSessionId: string;
  expectedCents: number;
  amountTotal?: number | null;
  currency?: string | null;
  nowIso: string;
}): StripeCheckoutPaymentMatch & { review?: StripePaymentReview } {
  const match = matchStripeCheckoutPayment({
    expectedCents: args.expectedCents,
    amountTotal: args.amountTotal,
    currency: args.currency,
  });
  if (match.ok) return match;
  return {
    ...match,
    review: {
      at: args.nowIso,
      stripeSessionId: args.stripeSessionId,
      expectedCents: Math.trunc(args.expectedCents),
      actualCents: match.actualCents,
      currency: match.currency,
      reason: match.reason,
    },
  };
}

/** Brīdinājums logā: bez e-pasta, VIN vai vārda. */
export function stripePaymentMismatchLog(args: {
  scope: "order_upsell" | "manual_order_payment";
  parentId: string;
  stripeSessionId: string;
  reason: StripePaymentReviewReason;
  expectedCents: number;
  actualCents: number | null;
  currency: string | null;
}): string {
  return `[stripe-payment-mismatch] scope=${args.scope} parent=${args.parentId} session=${args.stripeSessionId} reason=${args.reason} expected_cents=${args.expectedCents} actual_cents=${args.actualCents ?? "null"} currency=${args.currency ?? "null"}`;
}

export function parseStripePaymentReview(raw: unknown): StripePaymentReview | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const at = typeof o.at === "string" && o.at.trim() ? o.at.trim() : "";
  const stripeSessionId = typeof o.stripeSessionId === "string" ? o.stripeSessionId.trim() : "";
  const reason =
    o.reason === "amount_mismatch" || o.reason === "currency_mismatch" || o.reason === "missing_amount"
      ? o.reason
      : null;
  const expectedCents = typeof o.expectedCents === "number" && Number.isFinite(o.expectedCents) ? Math.trunc(o.expectedCents) : -1;
  const actualCents =
    o.actualCents === null
      ? null
      : typeof o.actualCents === "number" && Number.isFinite(o.actualCents)
        ? Math.trunc(o.actualCents)
        : null;
  const currency =
    o.currency === null ? null : typeof o.currency === "string" ? normalizeStripeCheckoutCurrency(o.currency) : null;
  if (!at || !stripeSessionId || !reason || expectedCents < 0) return null;
  return { at, stripeSessionId, expectedCents, actualCents, currency, reason };
}