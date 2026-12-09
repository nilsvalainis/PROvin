/**
 * Stripe webhook maršruta integrācija (viss mock, bez reāliem Stripe/Blob/SMTP izsaukumiem).
 * Apmaksa apstrādājas šeit; checkout maršruti tikai atver Stripe un success_url ved uz /paldies vai partneru kontu.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { applyB2bWalletTopup, emptyB2bWallet, type B2bWallet } from "@/lib/b2b-wallet";
import { paymentAdjustmentView, type StripePaymentAdjustment } from "@/lib/stripe-payment-adjustments";

const WHSEC = "whsec_test_placeholder_only";
const SK = "sk_test_placeholder_only";
const PARTNER = "ptr_0123456789abcdef";
const SESSION_ORDER = "cs_test_webhook_order_1";
const SESSION_TOPUP = "cs_test_webhook_topup_1";
const VIN = "WBA3K11000F123456";

const h = vi.hoisted(() => ({
  signature: "sig_test_valid",
  constructShouldFail: false,
  sessions: new Map<string, Stripe.Checkout.Session>(),
  upsertCalls: 0,
  dedupe: new Map<string, "claimed" | "done">(),
  adjustments: new Map<string, StripePaymentAdjustment>(),
  wallet: null as unknown as B2bWallet,
  walletWrites: 0,
  invalidateUnpaidCache: 0,
  pushCalls: 0,
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "stripe-signature": h.signature }),
}));

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: () => undefined,
}));

vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    webhooks: {
      constructEvent(raw: string) {
        if (h.constructShouldFail) throw new Error("Invalid signature");
        return JSON.parse(raw) as Stripe.Event;
      },
    },
    checkout: {
      sessions: {
        retrieve: async (id: string) => {
          const s = h.sessions.get(id);
          if (!s) throw new Error(`missing_session_${id}`);
          return s;
        },
        list: async ({ payment_intent }: { payment_intent: string }) => {
          const match = [...h.sessions.values()].find(
            (s) => (typeof s.payment_intent === "string" ? s.payment_intent : "") === payment_intent,
          );
          return { data: match ? [match] : [] };
        },
      },
    },
    charges: {
      retrieve: async (id: string) => ({
        id,
        payment_intent: "pi_test_refund_1",
        amount: 7999,
      }),
    },
  }),
}));

vi.mock("@/lib/stripe-webhook-dedupe-store", () => ({
  tryBeginStripeEvent: async (key: string) => {
    const st = h.dedupe.get(key);
    if (st === "done" || st === "claimed") return false;
    h.dedupe.set(key, "claimed");
    return true;
  },
  completeStripeEvent: async (key: string) => {
    h.dedupe.set(key, "done");
  },
  releaseStripeEvent: async (key: string) => {
    if (h.dedupe.get(key) === "claimed") h.dedupe.delete(key);
  },
}));

vi.mock("@/lib/admin-orders", () => ({
  upsertPaidCheckoutSessionFromStripe: vi.fn(async () => {
    h.upsertCalls += 1;
  }),
  listPaidCheckoutSessions: vi.fn(async () => []),
}));

vi.mock("@/lib/invoice-storage", () => ({
  persistPaidOrderInvoice: vi.fn(async () => ({ invoiceNumber: "TEST-INV-2026-0001" })),
  triggerInvoiceSequenceRepairInBackground: () => undefined,
}));

vi.mock("@/lib/email/invoice-email-attachment", () => ({
  getInvoiceEmailAttachment: vi.fn(async () => ({ filename: "rekins.pdf", content: Buffer.from("pdf") })),
}));

vi.mock("@/lib/email/send-transactional", () => ({
  sendPaymentConfirmationEmail: vi.fn(async () => true),
  sendB2bWalletTopupInvoiceEmail: vi.fn(async () => true),
}));

vi.mock("@/lib/notify", () => ({
  notifyAdminTelegram: vi.fn(async () => undefined),
  notifyAdminEmail: vi.fn(async () => undefined),
}));

vi.mock("@/lib/admin-push", () => ({
  sendAdminPush: vi.fn(async () => {
    h.pushCalls += 1;
  }),
}));

vi.mock("@/lib/meta-capi", () => ({
  notifyMetaPurchaseFromStripeSession: vi.fn(async () => undefined),
}));

vi.mock("@/lib/admin-unpaid-orders", () => ({
  invalidateUnpaidCheckoutListCache: () => {
    h.invalidateUnpaidCache += 1;
  },
}));

vi.mock("@/lib/b2b-wallet-store", () => ({
  readB2bWallet: async () => h.wallet,
  updateB2bWallet: async (_id: string, fn: (w: B2bWallet) => { value: boolean; next?: B2bWallet }) => {
    const r = fn(h.wallet);
    if (r.next) {
      h.wallet = r.next;
      h.walletWrites += 1;
    }
    return r.value;
  },
}));

vi.mock("@/lib/b2b-partner-store", () => ({
  getB2bPartnerById: vi.fn(async () => ({
    companyName: "Testa salons SIA",
    email: "salons@example.lv",
  })),
}));

vi.mock("@/lib/stripe-payment-adjustments-store", () => ({
  updateStripePaymentAdjustment: async <R>(
    sessionId: string,
    mutate: (cur: StripePaymentAdjustment | undefined) => { value: R; next?: StripePaymentAdjustment },
  ): Promise<R> => {
    const r = mutate(h.adjustments.get(sessionId));
    if (r.next) h.adjustments.set(sessionId, r.next);
    return r.value;
  },
}));

vi.mock("@/lib/dealer-data-job", () => ({
  enqueueDealerDataJob: vi.fn(async () => false),
  runDealerDataJob: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/order-dropbox", () => ({
  ensureOrderDropboxFolderSafe: vi.fn(async () => undefined),
}));

vi.mock("@/lib/admin-paid-order-source-seed", () => ({
  seedPaidOrderAutoSources: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/admin-consultation-draft-store", () => ({
  ensureConsultationDraftSeed: vi.fn(async () => undefined),
}));

vi.mock("@/lib/order-plate-vin-resolve", () => ({
  ensureOrderDraftEditsFromCheckoutFields: vi.fn(async () => undefined),
  resolveOrderVinFromPlate: vi.fn(async () => ({ ok: false })),
  dealerNoVinErrorCode: () => "vin_not_found",
}));

vi.mock("@/lib/csdd-paid-auto", () => ({
  enqueueCsddPaidAutoForOrder: vi.fn(async () => null),
}));

vi.mock("@/lib/quick-eval-service", () => ({
  autoImportQuickEvalForPaidOrder: vi.fn(async () => null),
}));

vi.mock("@/lib/order-auto-intake", () => ({
  canDispatchOrderAutoIntake: () => false,
  dispatchOrderAutoIntake: vi.fn(async () => false),
  runOrderAutoIntake: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/business-link-store", () => ({
  consumeBusinessLinkByHash: vi.fn(async () => ({ ok: false })),
}));

vi.mock("@/lib/client-link-store", () => ({
  consumeClientLinkByHash: vi.fn(async () => undefined),
}));

vi.mock("@/lib/manual-order-fulfill", () => ({
  fulfillManualOrderPayment: vi.fn(async () => undefined),
}));

vi.mock("@/lib/order-upsell-fulfill", () => ({
  fulfillOrderUpsellPayment: vi.fn(async () => undefined),
}));

import { POST } from "@/app/api/webhooks/stripe/route";

function paidOrderSession(id = SESSION_ORDER): Stripe.Checkout.Session {
  return {
    id,
    object: "checkout.session",
    payment_status: "paid",
    amount_total: 9999,
    currency: "eur",
    livemode: false,
    payment_intent: "pi_test_order_1",
    metadata: {
      checkout_line: "audit",
      vin: VIN,
    },
    customer_details: { email: null },
    customer_email: null,
  } as unknown as Stripe.Checkout.Session;
}

function walletTopupSession(id = SESSION_TOPUP): Stripe.Checkout.Session {
  return {
    id,
    object: "checkout.session",
    payment_status: "paid",
    amount_total: 5000,
    currency: "eur",
    livemode: false,
    payment_intent: "pi_test_topup_1",
    metadata: {
      checkout_line: "business",
      fulfillment: "b2b_wallet_topup",
      partner_id: PARTNER,
      topup_cents: "5000",
    },
    customer_details: { email: null },
    customer_email: null,
  } as unknown as Stripe.Checkout.Session;
}

function webhookRequest(event: Stripe.Event, sig?: string | null): Request {
  if (sig !== undefined) h.signature = sig ?? "";
  return new Request("https://www.provin.lv/api/webhooks/stripe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(event),
  });
}

function completedEvent(
  session: Stripe.Checkout.Session,
  eventId: string,
): Stripe.Event {
  return {
    id: eventId,
    object: "event",
    type: "checkout.session.completed",
    created: 1_800_000_000,
    data: { object: session },
  } as Stripe.Event;
}

beforeEach(() => {
  h.signature = "sig_test_valid";
  h.constructShouldFail = false;
  h.sessions.clear();
  h.sessions.set(SESSION_ORDER, paidOrderSession());
  h.sessions.set(SESSION_TOPUP, walletTopupSession());
  h.upsertCalls = 0;
  h.dedupe.clear();
  h.adjustments.clear();
  h.wallet = emptyB2bWallet();
  h.walletWrites = 0;
  h.invalidateUnpaidCache = 0;
  h.pushCalls = 0;
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", WHSEC);
  vi.stubEnv("STRIPE_SECRET_KEY", SK);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/webhooks/stripe", () => {
  it("nederīgs paraksts -> 400", async () => {
    h.constructShouldFail = true;
    const res = await POST(webhookRequest(completedEvent(paidOrderSession(), "evt_sig_1")));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toContain("Webhook paraksts");
    expect(h.upsertCalls).toBe(0);
  });

  it("nav stripe-signature galvenes -> 400", async () => {
    const res = await POST(webhookRequest(completedEvent(paidOrderSession(), "evt_sig_2"), ""));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toContain("stripe-signature");
  });

  it("dublēts event id -> idempotents (otrreiz tikai duplicate, bez jauna upsert)", async () => {
    const ev = completedEvent(paidOrderSession(), "evt_dup_same_id");
    expect((await POST(webhookRequest(ev))).status).toBe(200);
    expect(h.upsertCalls).toBe(1);

    const again = await POST(webhookRequest(ev));
    expect(again.status).toBe(200);
    expect((await again.json()) as { duplicate?: boolean }).toMatchObject({ received: true, duplicate: true });
    expect(h.upsertCalls).toBe(1);
  });

  it("checkout.session.completed izveido/atjauno pasūtījumu indeksā tikai vienreiz", async () => {
    const first = await POST(webhookRequest(completedEvent(paidOrderSession(), "evt_order_a")));
    expect(first.status).toBe(200);
    expect(h.upsertCalls).toBe(1);

    const second = await POST(webhookRequest(completedEvent(paidOrderSession(), "evt_order_b")));
    expect(second.status).toBe(200);
    expect(h.upsertCalls).toBe(1);
  });

  it("charge.refunded atjauno atmaksas statusu", async () => {
    h.sessions.set(SESSION_ORDER, {
      ...paidOrderSession(),
      payment_intent: "pi_test_refund_1",
    });

    const event: Stripe.Event = {
      id: "evt_refund_1",
      object: "event",
      type: "charge.refunded",
      created: 1_800_000_100,
      data: {
        object: {
          id: "ch_refund_1",
          object: "charge",
          amount: 9999,
          amount_refunded: 9999,
          payment_intent: "pi_test_refund_1",
        },
      },
    } as Stripe.Event;

    const res = await POST(webhookRequest(event));
    expect(res.status).toBe(200);
    const adj = h.adjustments.get(SESSION_ORDER);
    expect(paymentAdjustmentView(adj!)?.label).toBe("Atmaksāts");
    expect(paymentAdjustmentView(adj!)?.fullyReversed).toBe(true);
  });

  it("nezināms event tips -> 200 bez pasūtījuma rakstīšanas", async () => {
    const event = {
      id: "evt_unknown_1",
      object: "event",
      type: "customer.created",
      created: 1,
      data: { object: { id: "cus_test_1" } },
    } as Stripe.Event;
    const res = await POST(webhookRequest(event));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ received: true });
    expect(h.upsertCalls).toBe(0);
    expect(h.walletWrites).toBe(0);
    expect(h.adjustments.size).toBe(0);
  });

  it("B2B top-up kredīti pieskaitās vienreiz", async () => {
    const ev = completedEvent(walletTopupSession(), "evt_topup_1");
    expect((await POST(webhookRequest(ev))).status).toBe(200);
    expect(h.wallet.balanceCents).toBe(5000);
    expect(h.walletWrites).toBeGreaterThanOrEqual(1);

    const dup = await POST(webhookRequest(completedEvent(walletTopupSession(), "evt_topup_2")));
    expect(dup.status).toBe(200);
    expect(h.wallet.balanceCents).toBe(5000);
    const topups = h.wallet.txns.filter((t) => t.kind === "topup");
    expect(topups).toHaveLength(1);
    expect(topups[0]?.sessionId).toBe(SESSION_TOPUP);
  });

  it("checkout.session.expired invalidē neapmaksāto sarakstu bez upsert", async () => {
    const event = {
      id: "evt_expired_1",
      object: "event",
      type: "checkout.session.expired",
      created: 1,
      data: { object: { id: "cs_expired_1" } },
    } as Stripe.Event;
    const res = await POST(webhookRequest(event));
    expect(res.status).toBe(200);
    expect(h.invalidateUnpaidCache).toBe(1);
    expect(h.upsertCalls).toBe(0);
  });
});

describe("B2B top-up (tīra funkcija, kā webhook)", () => {
  it("applyB2bWalletTopup idempotents pēc sessionId", () => {
    const a = applyB2bWalletTopup(emptyB2bWallet(), { amountCents: 5000, sessionId: SESSION_TOPUP });
    expect(a.applied).toBe(true);
    const b = applyB2bWalletTopup(a.wallet, { amountCents: 5000, sessionId: SESSION_TOPUP });
    expect(b.applied).toBe(false);
    expect(b.wallet.balanceCents).toBe(5000);
  });
});