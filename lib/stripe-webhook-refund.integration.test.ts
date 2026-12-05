/**
 * Stripe webhook: charge.refunded -> pasūtījuma atmaksas atzīme (bez īstā Stripe tīkla).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";

import { mockStripeConstructEvent, signStripeWebhookPayload, TEST_STRIPE_WEBHOOK_SECRET } from "@/lib/test-stripe-webhook-sign";

const ids = vi.hoisted(() => ({
  session: "cs_test_refund_flow00000000001",
  vin: "WBAZZZ000000REFND1",
  pi: "pi_test_refund_1",
}));

const h = vi.hoisted(() => ({
  eventLocks: new Map<string, "claimed" | "done">(),
  adjustments: new Map<string, unknown>(),
  pushes: [] as unknown[],
  walletUpdates: 0,
}));

const webhookHeaders = vi.hoisted(() => ({ signature: "" }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "stripe-signature": webhookHeaders.signature }),
}));

vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        retrieve: async () => null,
        list: async () => ({
          data: [
            {
              id: ids.session,
              metadata: { fulfillment: "" },
              amount_total: 9999,
              payment_intent: ids.pi,
            },
          ],
        }),
      },
    },
    charges: {
      retrieve: async () => ({ payment_intent: ids.pi, amount: 9999 }),
    },
    webhooks: {
      constructEvent: (raw: string, sig: string, secret: string) => mockStripeConstructEvent(raw, sig, secret),
    },
  }),
}));

vi.mock("@/lib/stripe-webhook-dedupe-store", () => ({
  tryBeginStripeEvent: async (key: string) => {
    if (h.eventLocks.has(key)) return false;
    h.eventLocks.set(key, "claimed");
    return true;
  },
  completeStripeEvent: async (key: string) => {
    h.eventLocks.set(key, "done");
  },
  releaseStripeEvent: async (key: string) => {
    if (h.eventLocks.get(key) !== "done") h.eventLocks.delete(key);
  },
}));

vi.mock("@/lib/stripe-payment-adjustments-store", () => ({
  updateStripePaymentAdjustment: async (sessionId: string, mutate: (cur: unknown) => { value: unknown; next?: unknown }) => {
    const r = mutate(h.adjustments.get(sessionId));
    if (r.next) h.adjustments.set(sessionId, r.next);
    return r.value;
  },
}));

vi.mock("@/lib/b2b-wallet-store", () => ({
  updateB2bWallet: async (_partner: string, mutate: (w: unknown) => unknown) => {
    h.walletUpdates += 1;
    return mutate({ balanceCents: 0 });
  },
}));

vi.mock("@/lib/stripe-session", () => ({
  getCheckoutLineFromSession: () => "audit",
  getOrderFieldsFromSession: () => ({
    vin: ids.vin,
    listingUrl: null,
    formPhone: null,
    customerName: null,
    notes: null,
    heardAbout: null,
    contactMethod: null,
  }),
}));
vi.mock("@/lib/admin-push", () => ({
  sendAdminPush: vi.fn(async (msg: unknown) => {
    h.pushes.push(msg);
    return { sent: 1, removed: 0 };
  }),
}));

function refundEvent(eventId: string): Stripe.Event {
  return {
    id: eventId,
    object: "event",
    type: "charge.refunded",
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: "ch_test_refund_1",
        object: "charge",
        amount: 9999,
        amount_refunded: 9999,
        payment_intent: ids.pi,
      },
    },
  } as unknown as Stripe.Event;
}

async function postWebhook(event: Stripe.Event) {
  const raw = JSON.stringify(event);
  webhookHeaders.signature = signStripeWebhookPayload(raw);
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", TEST_STRIPE_WEBHOOK_SECRET);
  vi.stubEnv("STRIPE_SECRET_KEY", `sk_test_${"b".repeat(24)}`);
  const { POST } = await import("@/app/api/webhooks/stripe/route");
  return POST(
    new Request("https://www.provin.lv/api/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": webhookHeaders.signature },
      body: raw,
    }),
  );
}

describe(
  "Stripe webhook charge.refunded (integrācija)",
  () => {
  beforeEach(() => {
    h.eventLocks.clear();
    h.adjustments.clear();
    h.pushes.length = 0;
    h.walletUpdates = 0;
    vi.unstubAllEnvs();
  });

  it("pievieno atmaksas ierakstu pasūtījumam (pilna atmaksa)", async () => {
    const res = await postWebhook(refundEvent("evt_refund_1"));
    expect(res.status).toBe(200);
    const adj = h.adjustments.get(ids.session) as { refundedCents?: number; invoiceNeedsCreditNote?: boolean } | undefined;
    expect(adj?.refundedCents).toBe(9999);
    expect(adj?.invoiceNeedsCreditNote).toBe(true);
  });

  it("tas pats event id otrreiz: duplicate, bez otra ieraksta", async () => {
    const ev = refundEvent("evt_refund_dup");
    expect((await postWebhook(ev)).status).toBe(200);
    const dup = await postWebhook(ev);
    expect((await dup.json()) as { duplicate?: boolean }).toMatchObject({ duplicate: true });
    expect(h.adjustments.size).toBe(1);
  });
  },
  20_000,
);