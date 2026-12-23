import { beforeEach, describe, expect, it, vi } from "vitest";

/** 23.12: rēķina kļūda -> 500, Stripe atkārto; Nila ziņa un pasūtījuma ielase notiek uzreiz un tikai vienreiz. */
const h = vi.hoisted(() => ({
  invoice: vi.fn(),
  notify: vi.fn(async () => undefined),
  push: vi.fn(async () => ({ sent: 1, removed: 0 })),
  dropbox: vi.fn(async () => undefined),
  email: vi.fn(async () => undefined),
  session: {
    id: "cs_test_a1B2c3", object: "checkout.session", payment_status: "paid", created: 1_781_000_000, amount_total: 7999,
    currency: "eur", livemode: false, metadata: { checkout_line: "audit" }, custom_fields: [],
    customer_details: { email: "klients@example.test" },
  },
}));
vi.mock("@vercel/blob", async () => (await import("@/lib/test-fake-blob")).fakeBlobModule);
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "stripe-signature": "x" }) }));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: () => undefined }));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    webhooks: { constructEvent: (raw: string) => JSON.parse(raw) as unknown },
    checkout: { sessions: { retrieve: async () => h.session } },
  }),
}));
vi.mock("@/lib/invoice-storage", () => ({ persistPaidOrderInvoice: h.invoice }));
vi.mock("@/lib/invoice-counter", () => ({ triggerInvoiceSequenceRepairInBackground: () => undefined }));
vi.mock("@/lib/notify", () => ({ notifyAdminEmail: h.notify, notifyAdminTelegram: async () => undefined }));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: h.push }));
vi.mock("@/lib/order-dropbox", () => ({ ensureOrderDropboxFolderSafe: h.dropbox }));
vi.mock("@/lib/email/invoice-email-attachment", () => ({ getInvoiceEmailAttachment: async () => ({ filename: "r.pdf", content: Buffer.from("x"), contentType: "application/pdf" }) }));
vi.mock("@/lib/email/send-transactional", () => ({ sendPaymentConfirmationEmail: h.email, sendB2bWalletTopupInvoiceEmail: async () => undefined }));
vi.mock("@/lib/admin-orders", () => ({ upsertPaidCheckoutSessionFromStripe: async () => undefined }));
vi.mock("@/lib/admin-unpaid-orders", () => ({ invalidateUnpaidCheckoutListCache: () => undefined }));
vi.mock("@/lib/meta-capi", () => ({ notifyMetaPurchaseFromStripeSession: async () => undefined }));
vi.mock("@/lib/quick-eval-service", () => ({ autoImportQuickEvalForPaidOrder: async () => null }));
vi.mock("@/lib/order-auto-intake", () => ({ canDispatchOrderAutoIntake: () => false, dispatchOrderAutoIntake: async () => false, runOrderAutoIntake: async () => ({}) }));
vi.mock("@/lib/dealer-data-job", () => ({ enqueueDealerDataJob: async () => false, runDealerDataJob: async () => ({}) }));
vi.mock("@/lib/dealer-data-alert", () => ({ markDealerDataNoVin: async () => undefined }));
vi.mock("@/lib/admin-paid-order-source-seed", () => ({ seedPaidOrderAutoSources: async () => ({}) }));
vi.mock("@/lib/csdd-paid-auto", () => ({ enqueueCsddPaidAutoForOrder: async () => null }));
vi.mock("@/lib/order-plate-vin-resolve", () => ({ ensureOrderDraftEditsFromCheckoutFields: async () => undefined, dealerNoVinErrorCode: () => "", resolveOrderVinFromPlate: async () => ({}) }));
vi.mock("@/lib/order-upsell-fulfill", () => ({ fulfillOrderUpsellPayment: async () => undefined }));
vi.mock("@/lib/manual-order-fulfill", () => ({ fulfillManualOrderPayment: async () => undefined }));

import { fakeBlob } from "@/lib/test-fake-blob";
import { POST } from "@/app/api/webhooks/stripe/route";

const send = () =>
  POST(new Request("http://x/api/webhooks/stripe", { method: "POST", body: JSON.stringify({ id: "evt_1", type: "checkout.session.completed", data: { object: { id: h.session.id } } }) }));

beforeEach(() => {
  fakeBlob.reset();
  vi.clearAllMocks();
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test-token");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_test");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

describe("Stripe webhook: rēķina kļūda", () => {
  it("500, bet Nils un ielase saņem pasūtījumu; atkārtojums pabeidz bez dublētiem e-pastiem", async () => {
    h.invoice.mockRejectedValueOnce(new Error("invoice_number_store_failed")).mockResolvedValue({ invoiceNumber: "PRV-2026-0001" });
    expect((await send()).status).toBe(500);
    expect(h.notify).toHaveBeenCalledTimes(1);
    expect(h.dropbox).toHaveBeenCalledTimes(1);
    expect(h.email).not.toHaveBeenCalled();

    expect((await send()).status).toBe(200);
    expect(h.email).toHaveBeenCalledTimes(1);
    expect(await (await send()).json()).toEqual({ received: true, duplicate: true });
    expect([h.notify, h.push, h.dropbox, h.email].map((f) => f.mock.calls.length)).toEqual([1, 1, 1, 1]);
  });
});
