import Stripe from "stripe";

/** Stripe webhook paraksts testiem (bez tīkla). */
export const TEST_STRIPE_WEBHOOK_SECRET = `whsec_${"a".repeat(32)}`;
const TEST_STRIPE_SECRET_KEY = `sk_test_${"b".repeat(24)}`;

export function signStripeWebhookPayload(payload: string, secret = TEST_STRIPE_WEBHOOK_SECRET): string {
  const stripe = new Stripe(TEST_STRIPE_SECRET_KEY);
  return stripe.webhooks.generateTestHeaderString({ payload, secret });
}

export function mockStripeConstructEvent(raw: string, sig: string, whSecret: string): Stripe.Event {
  const stripe = new Stripe(TEST_STRIPE_SECRET_KEY);
  return stripe.webhooks.constructEvent(raw, sig, whSecret);
}