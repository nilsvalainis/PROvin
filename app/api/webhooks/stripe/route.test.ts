/**
 * Stripe webhook: paraksts, idempotence, produktu apmaksa, e-pasts nebloķē admin ceļu.
 * Produkcijas maršruts nemainīts - Stripe, KV/DB un pasts ir pilnībā mockoti.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { B2B_WALLET_TOPUP_FULFILLMENT } from "@/lib/b2b-partner-orders";
import { MANUAL_ORDER_PAYMENT_FULFILLMENT } from "@/lib/manual-order-payment";
import { stripeCheckoutProductMetadata } from "@/lib/stripe-checkout-metadata";
import { getTestPricingPlan, TEST_PRICING_PLANS } from "@/lib/test-pricing-plans";

const FAKE_PARTNER_ID = "ptr_0123456789abcdef";
const TEST_VIN = "WBAFF41030L065449";
const TEST_EMAIL = "klients@example.test";

const state = vi.hoisted(() => ({
  dedupe: new Map<string, string>(),
  lastRetrieveId: "" as string,
  sessions: new Map<string, Record<string, unknown>>(),
}));

const sigState = vi.hoisted(() => ({ sigHeader: "sig_test" as string | null }));

vi.mock("next/headers", () => ({
  headers: async () => {
    const h = new Headers();
    if (sigState.sigHeader) h.set("stripe-signature", sigState.sigHeader);
    return h;
  },
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: (fn: () => unknown) => void fn() };
});

const adjustmentState = vi.hoisted(() => ({
  updates: 0,
}));

const stripeApi = vi.hoisted(() => ({
  constructEvent: vi.fn(),
  retrieve: vi.fn(async (id: string) => {
    state.lastRetrieveId = id;
    const s = state.sessions.get(id);
    if (!s) throw new Error("session_not_found");
    return s;
  }),
  list: vi.fn(async ({ payment_intent }: { payment_intent?: string } = {}) => {
    if (!payment_intent) return { data: [] };
    const match = [...state.sessions.values()].find(
      (s) => (s as { payment_intent?: string }).payment_intent === payment_intent,
    );
    return { data: match ? [match] : [] };
  }),
  retrieveCharge: vi.fn(async () => ({
    payment_intent: "pi_test_charge",
    amount: 9999,
  })),
}));

vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    webhooks: { constructEvent: stripeApi.constructEvent },
    checkout: {
      sessions: { retrieve: stripeApi.retrieve, list: stripeApi.list },
    },
    charges: { retrieve: stripeApi.retrieveCharge },
  }),
}));

vi.mock("@/lib/stripe-payment-adjustments-store", () => ({
  updateStripePaymentAdjustment: vi.fn(async (_sessionId: string, mutate: (c: undefined) => { value: boolean; next?: { sessionId: string } }) => {
    adjustmentState.updates += 1;
    const r = mutate(undefined);
    return r.value ?? true;
  }),
}));

vi.mock("@/lib/stripe-webhook-dedupe-store", () => ({
  tryBeginStripeEvent: vi.fn(async (key: string) => {
    if (state.dedupe.has(key)) return false;
    state.dedupe.set(key, "claimed");
    return true;
  }),
  completeStripeEvent: vi.fn(async (key: string) => void state.dedupe.set(key, "done")),
  releaseStripeEvent: vi.fn(async (key: string) => void state.dedupe.delete(key)),
}));

vi.mock("@/lib/manual-order-fulfill", () => ({ fulfillManualOrderPayment: vi.fn(async () => undefined) }));
vi.mock("@/lib/order-upsell-fulfill", () => ({ fulfillOrderUpsellPayment: vi.fn(async () => undefined) }));
vi.mock("@/lib/admin-orders", () => ({
  upsertPaidCheckoutSessionFromStripe: vi.fn(async () => undefined),
  invalidateUnpaidCheckoutListCache: vi.fn(),
}));
vi.mock("@/lib/invoice-storage", () => ({
  persistPaidOrderInvoice: vi.fn(async () => ({ invoiceNumber: "R-TEST-001" })),
}));
vi.mock("@/lib/email/invoice-email-attachment", () => ({
  getInvoiceEmailAttachment: vi.fn(async () => ({
    filename: "rekins.pdf",
    content: Buffer.from("%PDF-test"),
    contentType: "application/pdf",
  })),
}));
const emailMocks = vi.hoisted(() => ({
  sendPaymentConfirmationEmail: vi.fn(async () => undefined),
  sendB2bWalletTopupInvoiceEmail: vi.fn(async () => undefined),
  notifyAdminEmail: vi.fn(async () => undefined),
  notifyAdminTelegram: vi.fn(async () => undefined),
  sendAdminPush: vi.fn(async () => undefined),
}));
vi.mock("@/lib/email/send-transactional", () => ({
  sendPaymentConfirmationEmail: emailMocks.sendPaymentConfirmationEmail,
  sendB2bWalletTopupInvoiceEmail: emailMocks.sendB2bWalletTopupInvoiceEmail,
}));
vi.mock("@/lib/notify", () => ({
  notifyAdminEmail: emailMocks.notifyAdminEmail,
  notifyAdminTelegram: emailMocks.notifyAdminTelegram,
}));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: emailMocks.sendAdminPush }));
vi.mock("@/lib/meta-capi", () => ({ notifyMetaPurchaseFromStripeSession: vi.fn() }));
vi.mock("@/lib/invoice-counter", () => ({ triggerInvoiceSequenceRepairInBackground: vi.fn() }));
vi.mock("@/lib/business-link-store", () => ({ consumeBusinessLinkByHash: vi.fn() }));
vi.mock("@/lib/client-link-store", () => ({ consumeClientLinkByHash: vi.fn() }));
vi.mock("@/lib/admin-unpaid-orders", () => ({ invalidateUnpaidCheckoutListCache: vi.fn() }));
vi.mock("@/lib/b2b-partner-store", () => ({
  getB2bPartnerById: vi.fn(async () => ({ companyName: "Partnera tests SIA" })),
}));
vi.mock("@/lib/b2b-wallet-store", async () => {
  const { emptyB2bWallet } = await import("@/lib/b2b-wallet");
  return {
    readB2bWallet: vi.fn(async () => ({ ...emptyB2bWallet(), balanceCents: 12_000 })),
    updateB2bWallet: vi.fn(async (_id: string, fn: (w: ReturnType<typeof emptyB2bWallet>) => unknown) => {
      const r = fn(emptyB2bWallet()) as { value: boolean; next?: ReturnType<typeof emptyB2bWallet> };
      return r?.value ? r.next : null;
    }),
  };
});
vi.mock("@/lib/order-auto-intake-core", () => ({
  decideOrderAutoIntakeMode: () => "inline" as const,
  ORDER_AUTO_INTAKE_FUNCTION_BUDGET_MS: 300_000,
  ORDER_AUTO_INTAKE_SAFETY_MS: 5_000,
}));
vi.mock("@/lib/order-auto-intake", () => ({
  canDispatchOrderAutoIntake: () => false,
  dispatchOrderAutoIntake: vi.fn(async () => false),
  runOrderAutoIntake: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/admin-paid-order-source-seed", () => ({ seedPaidOrderAutoSources: vi.fn(async () => ({})) }));
vi.mock("@/lib/quick-eval-service", () => ({ autoImportQuickEvalForPaidOrder: vi.fn(async () => null) }));
vi.mock("@/lib/dealer-data-job", () => ({
  enqueueDealerDataJob: vi.fn(async () => false),
  runDealerDataJob: vi.fn(),
}));
vi.mock("@/lib/csdd-paid-auto", () => ({ enqueueCsddPaidAutoForOrder: vi.fn(async () => null) }));
vi.mock("@/lib/order-dropbox", () => ({ ensureOrderDropboxFolderSafe: vi.fn(async () => undefined) }));
vi.mock("@/lib/order-plate-vin-resolve", () => ({
  ensureOrderDraftEditsFromCheckoutFields: vi.fn(async () => undefined),
  resolveOrderVinFromPlate: vi.fn(),
  dealerNoVinErrorCode: vi.fn(() => "vin_not_found"),
}));
vi.mock("@/lib/admin-consultation-draft-store", () => ({ ensureConsultationDraftSeed: vi.fn(async () => undefined) }));

import { fulfillManualOrderPayment } from "@/lib/manual-order-fulfill";
import { fulfillOrderUpsellPayment } from "@/lib/order-upsell-fulfill";
import { upsertPaidCheckoutSessionFromStripe } from "@/lib/admin-orders";
import { updateStripePaymentAdjustment } from "@/lib/stripe-payment-adjustments-store";
import { GET, POST } from "@/app/api/webhooks/stripe/route";

function baseSession(
  id: string,
  opts: {
    amountCents: number;
    metadata: Record<string, string>;
  },
): Record<string, unknown> {
  return {
    id,
    object: "checkout.session",
    payment_status: "paid",
    amount_total: opts.amountCents,
    currency: "eur",
    customer_details: { email: TEST_EMAIL, phone: "+37120000001" },
    customer_email: TEST_EMAIL,
    livemode: false,
    created: Math.floor(Date.now() / 1000),
    metadata: {
      vin: TEST_VIN,
      phone: "+37120000001",
      report_delivery: "email",
      ...opts.metadata,
    },
  };
}

function checkoutCompletedEvent(sessionId: string, thin: Record<string, unknown>): Stripe.Event {
  return {
    id: `evt_test_${sessionId}`,
    object: "event",
    type: "checkout.session.completed",
    data: { object: thin as unknown as Stripe.Checkout.Session },
  } as Stripe.Event;
}

function postWebhook(body: string, sig: string | null = "sig_ok"): Promise<Response> {
  sigState.sigHeader = sig;
  return POST(
    new Request("https://www.provin.lv/api/webhooks/stripe", {
      method: "POST",
      headers: sig ? { "stripe-signature": sig } : {},
      body,
    }),
  );
}

function wireEvent(event: Stripe.Event): void {
  stripeApi.constructEvent.mockImplementation(() => event);
}

beforeEach(() => {
  state.dedupe.clear();
  state.sessions.clear();
  state.lastRetrieveId = "";
  adjustmentState.updates = 0;
  sigState.sigHeader = "sig_ok";
  vi.clearAllMocks();
  stripeApi.retrieve.mockImplementation(async (id: string) => {
    state.lastRetrieveId = id;
    const s = state.sessions.get(id);
    if (!s) throw new Error("session_not_found");
    return s;
  });
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_test_secret");
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_mock");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/webhooks/stripe", () => {
  it("atgriež 405", async () => {
    const res = await GET();
    expect(res.status).toBe(405);
  });
});

describe("POST /api/webhooks/stripe paraksts", () => {
  it("bez STRIPE_WEBHOOK_SECRET env - 500", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    const res = await postWebhook("{}");
    expect(res.status).toBe(500);
  });

  it("bez stripe-signature - 400", async () => {
    const res = await postWebhook("{}", null);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toContain("stripe-signature");
  });

  it("nederīgs paraksts (constructEvent met kļūdu) - 400", async () => {
    stripeApi.constructEvent.mockImplementation(() => {
      throw new Error("Invalid signature");
    });
    const res = await postWebhook("{}", "sig_bad");
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toContain("Webhook paraksts");
  });

  it("derīgs paraksts izsauc constructEvent ar raw, parakstu un secret", async () => {
    const sessionId = "cs_test_sig";
    const session = baseSession(sessionId, { amountCents: 9999, metadata: stripeCheckoutProductMetadata("premium") });
    state.sessions.set(sessionId, session);
    const event = checkoutCompletedEvent(sessionId, { id: sessionId });
    wireEvent(event);
    const raw = '{"id":"evt"}';
    const res = await postWebhook(raw, "sig_ok");
    expect(res.status).toBe(200);
    expect(stripeApi.constructEvent).toHaveBeenCalledWith(raw, "sig_ok", "whsec_test_secret");
  });
});

describe("POST /api/webhooks/stripe nezināms notikums", () => {
  it("atgriež received: true bez kļūdas", async () => {
    const event = {
      id: "evt_unknown_1",
      object: "event",
      type: "customer.created",
      data: { object: {} },
    } as Stripe.Event;
    wireEvent(event);
    const res = await postWebhook("{}");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });
  });

  it("checkout.session.expired invalidē neapmaksāto sarakstu un atgriež 200", async () => {
    const { invalidateUnpaidCheckoutListCache } = await import("@/lib/admin-unpaid-orders");
    const event = {
      id: "evt_expired_1",
      object: "event",
      type: "checkout.session.expired",
      data: { object: { id: "cs_expired" } },
    } as Stripe.Event;
    wireEvent(event);
    const res = await postWebhook("{}");
    expect(res.status).toBe(200);
    expect(invalidateUnpaidCheckoutListCache).toHaveBeenCalled();
  });
});

describe("POST /api/webhooks/stripe idempotence", () => {
  it("atkārtots checkout.session.completed ar to pašu event id - duplicate: true", async () => {
    const sessionId = "cs_test_dup";
    const session = baseSession(sessionId, { amountCents: 9999, metadata: stripeCheckoutProductMetadata("premium") });
    state.sessions.set(sessionId, session);
    const event = checkoutCompletedEvent(sessionId, { id: sessionId });
    wireEvent(event);
    expect((await postWebhook("{}")).status).toBe(200);
    const second = await postWebhook("{}");
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ received: true, duplicate: true });
    expect(emailMocks.sendPaymentConfirmationEmail).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/webhooks/stripe checkout.session.completed produkti", () => {
  const auditCents = getTestPricingPlan("premium")!.amountCents;

  const productCases: Array<{
    label: string;
    amountCents: number;
    metadata: Record<string, string>;
    assertFulfillment?: () => void;
  }> = [
    {
      label: "legacy audit",
      amountCents: auditCents,
      metadata: { checkout_line: "audit", product_tier: "audits", vin: TEST_VIN },
    },
    ...TEST_PRICING_PLANS.map((plan) => ({
      label: plan.id,
      amountCents: plan.amountCents,
      metadata: { ...stripeCheckoutProductMetadata(plan.id), vin: TEST_VIN },
    })),
    {
      label: "b2b_wallet_topup",
      amountCents: 5000,
      metadata: {
        checkout_line: "business",
        fulfillment: B2B_WALLET_TOPUP_FULFILLMENT,
        partner_id: FAKE_PARTNER_ID,
        topup_cents: "5000",
      },
      assertFulfillment: () => {
        expect(emailMocks.sendB2bWalletTopupInvoiceEmail).toHaveBeenCalled();
        expect(emailMocks.sendPaymentConfirmationEmail).not.toHaveBeenCalled();
      },
    },
    {
      label: "manual_order_payment",
      amountCents: 4500,
      metadata: {
        fulfillment: MANUAL_ORDER_PAYMENT_FULFILLMENT,
        manual_order_id: "manual_order_test_01",
        checkout_line: "audit",
      },
      assertFulfillment: () => {
        expect(vi.mocked(fulfillManualOrderPayment)).toHaveBeenCalled();
        expect(emailMocks.sendPaymentConfirmationEmail).not.toHaveBeenCalled();
      },
    },
    {
      label: "order_upsell",
      amountCents: 2499,
      metadata: { fulfillment: "order_upsell", checkout_line: "dealer", vin: TEST_VIN },
      assertFulfillment: () => {
        expect(vi.mocked(fulfillOrderUpsellPayment)).toHaveBeenCalled();
        expect(emailMocks.sendPaymentConfirmationEmail).not.toHaveBeenCalled();
      },
    },
  ];

  it.each(productCases)("$label: apmaksa amount_total no konfigurācijas un 200", async (c) => {
    vi.mocked(fulfillManualOrderPayment).mockClear();
    vi.mocked(fulfillOrderUpsellPayment).mockClear();
    emailMocks.sendPaymentConfirmationEmail.mockClear();
    emailMocks.sendB2bWalletTopupInvoiceEmail.mockClear();
    state.dedupe.clear();

    const sessionId = `cs_test_${c.label.replace(/\W/g, "_")}`;
    const session = baseSession(sessionId, { amountCents: c.amountCents, metadata: c.metadata });
    state.sessions.set(sessionId, session);
    const event = checkoutCompletedEvent(sessionId, { id: sessionId });
    wireEvent(event);

    const res = await postWebhook("{}");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ received: true });
    expect(state.lastRetrieveId).toBe(sessionId);
    const retrieved = state.sessions.get(sessionId)!;
    expect(retrieved.amount_total).toBe(c.amountCents);

    if (c.assertFulfillment) {
      c.assertFulfillment();
    } else {
      expect(emailMocks.sendPaymentConfirmationEmail).toHaveBeenCalled();
    }
  });
});

describe("POST /api/webhooks/stripe e-pasts", () => {
  it("admin e-pasta kļūda nebloķē 200 (esošā uzvedība)", async () => {
    const sessionId = "cs_test_admin_mail_fail";
    const session = baseSession(sessionId, {
      amountCents: getTestPricingPlan("premium")!.amountCents,
      metadata: stripeCheckoutProductMetadata("premium"),
    });
    state.sessions.set(sessionId, session);
    const event = checkoutCompletedEvent(sessionId, { id: sessionId });
    wireEvent(event);
    emailMocks.notifyAdminEmail.mockRejectedValueOnce(new Error("smtp_down"));

    const res = await postWebhook("{}");
    expect(res.status).toBe(200);
    expect(emailMocks.sendPaymentConfirmationEmail).toHaveBeenCalled();
  });

  it.todo(
    "BUG dokumentēts: route.ts:261-266 `throw e` pēc klienta e-pasta kļūmes → POST handler releaseStripeEvent(event.id) un 500. Sekas: Stripe atkārto webhook; `upsertPaidCheckoutSessionFromStripe` var izpildīties vēlreiz (idempotents upsert, bet lieks darbs); admin/ielases soļi ar `runStripeFulfillmentStepOnce` netiek atkārtoti. Ieteicamais labojums: klienta e-pastu tāpat kā admin Telegram/e-pastu (`notify` solī) noķert bez `throw`, vai atbildēt 200 pēc tam, kad `fulfill:${sessionId}` pabeigts un tikai e-pasta solis atbrīvots atkārtojumam.",
  );

  it("klienta apstiprinājuma e-pasta kļūda šobrīd atgriež 500", async () => {
    const sessionId = "cs_test_client_mail_fail";
    const session = baseSession(sessionId, {
      amountCents: getTestPricingPlan("premium")!.amountCents,
      metadata: stripeCheckoutProductMetadata("premium"),
    });
    state.sessions.set(sessionId, session);
    const event = checkoutCompletedEvent(sessionId, { id: sessionId });
    wireEvent(event);
    emailMocks.sendPaymentConfirmationEmail.mockRejectedValueOnce(new Error("smtp_down"));

    const res = await postWebhook("{}");
    expect(res.status).toBe(500);
  });

  it("Stripe atkārtojums pēc klienta e-pasta kļūmes: e-pasts tiek mēģināts vēlreiz, pasūtījuma indekss upsert vēlreiz", async () => {
    const sessionId = "cs_test_client_mail_retry";
    const eventId = `evt_test_${sessionId}`;
    const session = baseSession(sessionId, {
      amountCents: getTestPricingPlan("premium")!.amountCents,
      metadata: stripeCheckoutProductMetadata("premium"),
    });
    state.sessions.set(sessionId, session);
    const event = checkoutCompletedEvent(sessionId, { id: sessionId });
    event.id = eventId;
    wireEvent(event);

    emailMocks.sendPaymentConfirmationEmail.mockRejectedValueOnce(new Error("smtp_down"));

    expect((await postWebhook("{}")).status).toBe(500);
    expect(vi.mocked(upsertPaidCheckoutSessionFromStripe)).toHaveBeenCalledTimes(1);
    expect(emailMocks.sendPaymentConfirmationEmail).toHaveBeenCalledTimes(1);

    const retry = await postWebhook("{}");
    expect(retry.status).toBe(200);
    expect(vi.mocked(upsertPaidCheckoutSessionFromStripe)).toHaveBeenCalledTimes(2);
    expect(emailMocks.sendPaymentConfirmationEmail).toHaveBeenCalledTimes(2);
    expect(emailMocks.notifyAdminEmail).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/webhooks/stripe charge adjustment", () => {
  it("charge.refunded apstrādā sesiju un atgriež 200", async () => {
    const sessionId = "cs_test_refund_route";
    const session = {
      ...baseSession(sessionId, {
        amountCents: 7999,
        metadata: stripeCheckoutProductMetadata("premium"),
      }),
      payment_intent: "pi_test_refund",
    };
    state.sessions.set(sessionId, session);

    const event = {
      id: "evt_refund_1",
      object: "event",
      type: "charge.refunded",
      created: 1_800_000_000,
      data: {
        object: {
          id: "ch_ref",
          amount: 7999,
          amount_refunded: 7999,
          payment_intent: "pi_test_refund",
        },
      },
    } as Stripe.Event;
    wireEvent(event);

    const res = await postWebhook("{}");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ received: true });
    expect(stripeApi.list).toHaveBeenCalled();
    expect(updateStripePaymentAdjustment).toHaveBeenCalled();
  });

  it("charge.dispute.created atgriež 200", async () => {
    const sessionId = "cs_test_dispute_route";
    const session = {
      ...baseSession(sessionId, {
        amountCents: 7999,
        metadata: stripeCheckoutProductMetadata("premium"),
      }),
      payment_intent: "pi_test_dispute",
    };
    state.sessions.set(sessionId, session);
    stripeApi.retrieveCharge.mockResolvedValueOnce({ payment_intent: "pi_test_dispute", amount: 7999 });

    const event = {
      id: "evt_dispute_1",
      object: "event",
      type: "charge.dispute.created",
      created: 1_800_000_100,
      data: {
        object: {
          id: "dp_1",
          amount: 7999,
          charge: "ch_disp",
          payment_intent: "pi_test_dispute",
          status: "needs_response",
        },
      },
    } as Stripe.Event;
    wireEvent(event);

    const res = await postWebhook("{}");
    expect(res.status).toBe(200);
    expect(updateStripePaymentAdjustment).toHaveBeenCalled();
  });

  it("atkārtots charge notikums ar to pašu event.id - duplicate: true", async () => {
    const sessionId = "cs_test_refund_dup";
    state.sessions.set(sessionId, {
      ...baseSession(sessionId, { amountCents: 5000, metadata: stripeCheckoutProductMetadata("mini") }),
      payment_intent: "pi_dup_ref",
    });
    const event = {
      id: "evt_refund_dup",
      object: "event",
      type: "charge.refunded",
      created: 1_800_000_000,
      data: {
        object: { id: "ch_d", amount: 5000, amount_refunded: 5000, payment_intent: "pi_dup_ref" },
      },
    } as Stripe.Event;
    wireEvent(event);
    expect((await postWebhook("{}")).status).toBe(200);
    const second = await postWebhook("{}");
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ received: true, duplicate: true });
  });
});

describe("POST /api/webhooks/stripe neapstrādātie maksājumu notikumi", () => {
  it("payment_intent.payment_failed netiek apstrādāts un atgriež 200", async () => {
    const event = {
      id: "evt_pi_failed",
      object: "event",
      type: "payment_intent.payment_failed",
      data: { object: { id: "pi_fail" } },
    } as Stripe.Event;
    wireEvent(event);
    const res = await postWebhook("{}");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true });
    expect(updateStripePaymentAdjustment).not.toHaveBeenCalled();
    expect(emailMocks.sendPaymentConfirmationEmail).not.toHaveBeenCalled();
  });
});