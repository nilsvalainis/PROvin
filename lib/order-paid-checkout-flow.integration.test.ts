/**
 * Integrācija: checkout -> parakstīts Stripe webhook -> melnraksta sēkla -> atskaites sūtīšana (e-pasts mock).
 * Tīkls, īstie maksājumi un ārējie API netiek lietoti.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";

import { mockStripeConstructEvent, signStripeWebhookPayload, TEST_STRIPE_WEBHOOK_SECRET } from "@/lib/test-stripe-webhook-sign";

const ids = vi.hoisted(() => ({
  vin: "WDCZZZ000000TEST1",
  session: "cs_test_orderflow000000000001",
  email: "klients@example.com",
}));

const h = vi.hoisted(() => ({
  eventLocks: new Map<string, "claimed" | "done">(),
  fulfillLocks: new Map<string, "claimed" | "done">(),
  afterFns: [] as Array<() => unknown>,
  draftSeed: [] as Record<string, unknown>[],
  paymentEmails: [] as Record<string, unknown>[],
  reportEmails: [] as Record<string, unknown>[],
  invoicePersisted: 0,
}));

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => unknown) => {
    h.afterFns.push(fn);
  },
}));
const webhookHeaders = vi.hoisted(() => ({ signature: "" }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "stripe-signature": webhookHeaders.signature }),
}));

vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        retrieve: async (id: string) => sessionFixture(id),
        list: async () => ({ data: [] }),
      },
    },
    webhooks: {
      constructEvent: (raw: string, sig: string, secret: string) => mockStripeConstructEvent(raw, sig, secret),
    },
    charges: { retrieve: async () => null },
  }),
}));

function sessionFixture(id: string): Stripe.Checkout.Session {
  return {
    id,
    object: "checkout.session",
    payment_status: "paid",
    amount_total: 9999,
    currency: "eur",
    customer_email: ids.email,
    customer_details: { email: ids.email, phone: "+37120000001", name: "Tests Klients" },
    metadata: {
      checkout_line: "audit",
      vin: ids.vin,
      listing_url: "",
      phone: "37120000001",
      withdrawal_waiver_ack: "true",
    },
    locale: "lv",
    created: Math.floor(Date.now() / 1000),
  } as unknown as Stripe.Checkout.Session;
}

function checkoutCompletedEvent(): Stripe.Event {
  return {
    id: "evt_test_orderflow_completed",
    object: "event",
    type: "checkout.session.completed",
    created: Math.floor(Date.now() / 1000),
    data: { object: sessionFixture(ids.session) },
  } as Stripe.Event;
}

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

vi.mock("@/lib/stripe-webhook-step", async () => {
  const actual = await vi.importActual<typeof import("@/lib/stripe-webhook-step")>("@/lib/stripe-webhook-step");
  return actual;
});

vi.mock("@/lib/admin-orders", () => ({
  upsertPaidCheckoutSessionFromStripe: vi.fn(async () => undefined),
  getCheckoutSessionDetail: async () => ({
    id: ids.session,
    vin: ids.vin,
    customerEmail: ids.email,
    paymentStatus: "paid",
    isManual: false,
    notes: null,
    partnerId: null,
    isDemo: false,
  }),
}));
vi.mock("@/lib/invoice-storage", () => ({
  persistPaidOrderInvoice: vi.fn(async () => {
    h.invoicePersisted += 1;
    return { invoiceNumber: "INV-TEST-0001" };
  }),
}));
vi.mock("@/lib/email/invoice-email-attachment", () => ({
  getInvoiceEmailAttachment: vi.fn(async () => ({
    filename: "rekins.pdf",
    content: Buffer.from("%PDF-rekins"),
    contentType: "application/pdf",
  })),
}));
vi.mock("@/lib/notify", () => ({
  notifyAdminTelegram: vi.fn(async () => undefined),
  notifyAdminEmail: vi.fn(async () => undefined),
  getAdminOrderNotifyEmail: () => "",
}));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: vi.fn(async () => ({ sent: 1, removed: 0 })) }));
vi.mock("@/lib/meta-capi", () => ({ notifyMetaPurchaseFromStripeSession: vi.fn(async () => undefined) }));
vi.mock("@/lib/email/send-transactional", () => ({
  sendPaymentConfirmationEmail: vi.fn(async (opts: Record<string, unknown>) => {
    h.paymentEmails.push(opts);
  }),
  isSmtpConfigured: () => true,
  sendReportReadyEmail: vi.fn(async (opts: Record<string, unknown>) => {
    h.reportEmails.push(opts);
  }),
}));
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => true }));
vi.mock("@/lib/admin-order-draft-store", () => ({
  readOrderDraft: async () => ({
    orderEdits: { customerEmail: ids.email, vin: ids.vin },
    workspaceRevision: 1,
  }),
}));
vi.mock("@/lib/b2b-partner-store", () => ({ getB2bPartnerByEmail: async () => null }));
vi.mock("@/lib/email/notify-blob-attachments-fetch", () => ({
  deleteNotifyBlobUrls: async () => undefined,
  fetchNotifyBlobAttachmentsForEmail: async () => [],
}));
vi.mock("@/lib/admin-notify-client-eligibility", () => ({ canNotifyClientOrder: () => true }));
vi.mock("@/lib/partner-client-report-storage", () => ({ persistClientReportFromNotify: async () => true }));
vi.mock("@vercel/blob", () => ({
  get: vi.fn(async () => ({ statusCode: 200, stream: new Response(new Uint8Array([37, 80, 68])).body })),
  del: vi.fn(async () => undefined),
}));
vi.mock("@/lib/client-report-sends", () => ({
  readClientReportSends: async () => [],
  recordClientReportSend: async (_s: string, e: object) => ({ ...e, version: 1 }),
  readClientReportCommentSnapshots: async () => [],
  recordClientReportCommentSnapshot: async () => undefined,
}));
vi.mock("@/lib/dropbox-client", () => ({ getDropboxClient: () => null }));
vi.mock("@/lib/ltab-dropbox", () => ({
  saveFileToProvOrderFolder: vi.fn(async () => ({ path: "/mock/report.pdf", name: "x", size: 3, folderCreated: false })),
}));
vi.mock("@/lib/admin-audit-complete-store", () => ({ setAuditDeadlineComplete: async () => ({ ok: true, completedAt: "x" }) }));
vi.mock("@/lib/review-ask-store", () => ({ enqueueReviewAskAfterReport: vi.fn(async () => true) }));
vi.mock("@/lib/order-client-marks-store", () => ({
  recordDealerSendOnServer: vi.fn(),
  recordAuditSendOnServer: vi.fn(async () => null),
  updateOrderClientMarks: vi.fn(async (_s: string, fn: (c: Record<string, unknown>) => Record<string, unknown>) => fn({})),
}));
vi.mock("@/lib/invoice-counter", () => ({ triggerInvoiceSequenceRepairInBackground: () => undefined }));
vi.mock("@/lib/admin-unpaid-orders", () => ({ invalidateUnpaidCheckoutListCache: vi.fn() }));
vi.mock("@/lib/order-dropbox", () => ({
  ensureOrderDropboxFolderSafe: vi.fn(async () => undefined),
  moveOrderDropboxFolderToCategory: vi.fn(async () => null),
  saveFileToOrderFolderOrLegacy: vi.fn(async () => ({ path: "/mock", duplicate: false, legacy: false })),
}));
vi.mock("@/lib/order-plate-vin-resolve", () => ({
  ensureOrderDraftEditsFromCheckoutFields: vi.fn(async (sessionId: string, fields: Record<string, unknown>) => {
    h.draftSeed.push({ sessionId, ...fields });
  }),
  resolveOrderVinFromPlate: vi.fn(async () => ({ effectiveVin: ids.vin, reason: null, resolution: null })),
  dealerNoVinErrorCode: () => "no_vin",
}));
vi.mock("@/lib/order-auto-intake", () => ({
  canDispatchOrderAutoIntake: () => false,
  dispatchOrderAutoIntake: vi.fn(async () => ({ ok: true })),
  runOrderAutoIntake: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/admin-paid-order-source-seed", () => ({ seedPaidOrderAutoSources: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/csdd-paid-auto", () => ({ enqueueCsddPaidAutoForOrder: vi.fn(async () => null) }));
vi.mock("@/lib/quick-eval-service", () => ({ autoImportQuickEvalForPaidOrder: vi.fn(async () => null) }));
vi.mock("@/lib/dealer-data-job", () => ({ enqueueDealerDataJob: vi.fn(), runDealerDataJob: vi.fn() }));
vi.mock("@/lib/ecsdd-auto", () => ({ startEcsddLookup: vi.fn(async () => ({ ok: true, skipped: true })) }));
vi.mock("@/lib/ltab-auto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ltab-auto")>();
  return { ...actual, startLtabLookup: vi.fn(async () => ({ ok: true, skipped: true })) };
});

async function flushAfter() {
  const fns = h.afterFns.splice(0);
  for (const fn of fns) await fn();
}

async function postStripeWebhook(event: Stripe.Event) {
  const raw = JSON.stringify(event);
  const sig = signStripeWebhookPayload(raw);
  webhookHeaders.signature = sig;
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", TEST_STRIPE_WEBHOOK_SECRET);
  vi.stubEnv("STRIPE_SECRET_KEY", `sk_test_${"b".repeat(24)}`);
  const { POST } = await import("@/app/api/webhooks/stripe/route");
  const req = new Request("https://www.provin.lv/api/webhooks/stripe", {
    method: "POST",
    headers: { "stripe-signature": sig, "content-type": "application/json" },
    body: raw,
  });
  return POST(req);
}

describe("apmaksāta pasūtījuma plūsma (integrācija)", () => {
  beforeEach(() => {
    h.eventLocks.clear();
    h.fulfillLocks.clear();
    h.afterFns.length = 0;
    h.draftSeed.length = 0;
    h.paymentEmails.length = 0;
    h.reportEmails.length = 0;
    h.invoicePersisted = 0;
    vi.unstubAllEnvs();
  });

  it("checkout.session.completed: rēķins, klienta apstiprinājums, melnraksta sēkla", async () => {
    const res = await postStripeWebhook(checkoutCompletedEvent());
    expect(res.status).toBe(200);
    expect(h.invoicePersisted).toBe(1);
    expect(h.paymentEmails).toHaveLength(1);
    expect(h.paymentEmails[0]).toMatchObject({ to: ids.email, vin: ids.vin, sessionId: ids.session });
    await flushAfter();
    expect(h.draftSeed).toHaveLength(1);
    expect(h.draftSeed[0]).toMatchObject({ sessionId: ids.session, customerEmail: ids.email, vinOrPlate: ids.vin });
  });

  it("atkārtots webhook (tas pats event id): duplicate, bez otra e-pasta", async () => {
    const event = checkoutCompletedEvent();
    expect((await postStripeWebhook(event)).status).toBe(200);
    const dup = await postStripeWebhook(event);
    const body = (await dup.json()) as { duplicate?: boolean };
    expect(dup.status).toBe(200);
    expect(body.duplicate).toBe(true);
    expect(h.paymentEmails).toHaveLength(1);
  });

  it("pēc apmaksas: servera PDF un sūtīšana (notify-report-ready, mock)", async () => {
    await postStripeWebhook(checkoutCompletedEvent());
    await flushAfter();

    const { POST: notifyPost } = await import("@/app/api/admin/notify-report-ready/route");
    const notifyRes = await notifyPost(
      new Request("https://www.provin.lv/api/admin/notify-report-ready", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: ids.session,
          serverPdfPathname: `admin-report-pdf/${ids.session}/1700000000001-PROVIN_AUDITS_${ids.vin}.pdf`,
          markComplete: true,
          customSubject: "PROVIN audits gatavs",
          customText: "Pielikumā atskaite.",
          lang: "lv",
        }),
      }),
    );
    expect(notifyRes.status).toBe(200);
    expect(h.reportEmails).toHaveLength(1);
    expect(h.reportEmails[0]).toMatchObject({ to: ids.email });
  });
});