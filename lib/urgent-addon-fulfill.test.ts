/** Webhook: apmaksāta «Steidzami» piemaksa - viens ieraksts, viens rēķins, viena push ziņa, viens e-pasts. */
import type Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";

const st = vi.hoisted(() => ({
  result: "recorded" as "recorded" | "duplicate",
  delivered: [] as string[],
  steps: new Set<string>(),
  push: [] as { title: string; body: string; url: string }[],
  mail: [] as Record<string, unknown>[],
  invoices: [] as string[],
}));
vi.mock("@/lib/urgent-addon-service", () => ({
  recordUrgentAddonPayment: async () => ({
    parentSessionId: "cs_parent",
    result: st.result,
    deadlineIso: "2026-12-05T22:00:00.000Z",
    priceCents: 1999,
  }),
}));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: async (m: never) => void st.push.push(m) }));
vi.mock("@/lib/order-delivered-at", () => ({ readOrderDeliveredAts: async () => st.delivered }));
vi.mock("@/lib/invoice-storage", () => ({ persistPaidOrderInvoice: async (id: string) => void st.invoices.push(id) }));
vi.mock("@/lib/email/invoice-email-attachment", () => ({
  getInvoiceEmailAttachment: async () => ({ filename: "r.pdf", content: Buffer.from("x"), contentType: "application/pdf" }),
}));
vi.mock("@/lib/email/send-transactional", () => ({ sendPaymentConfirmationEmail: async (o: never) => void st.mail.push(o) }));
vi.mock("@/lib/stripe-webhook-step", () => ({
  runStripeFulfillmentStepOnce: async (step: string, id: string, fn: () => Promise<void>) => {
    if (st.steps.has(`${step}:${id}`)) return "skipped";
    st.steps.add(`${step}:${id}`);
    await fn();
    return "ran";
  },
}));

import { fulfillUrgentAddonPayment } from "@/lib/urgent-addon-fulfill";

const session = {
  id: "cs_addon",
  currency: "eur",
  locale: "lv",
  customer_details: { email: "klients@example.test" },
  metadata: { checkout_line: "premium", vin: "WBAFF41000L090020", fulfillment: "urgent_addon", upgrade_of: "cs_parent" },
} as unknown as Stripe.Checkout.Session;

beforeEach(() => {
  Object.assign(st, { result: "recorded", delivered: [], push: [], mail: [], invoices: [] });
  st.steps.clear();
});

describe("fulfillUrgentAddonPayment", () => {
  it("push uz sākotnējo pasūtījumu, piemaksas rēķins, e-pasts ar termiņu; atkārtojums neko nedubulto", async () => {
    await fulfillUrgentAddonPayment(session);
    await fulfillUrgentAddonPayment(session);
    expect(st.push).toHaveLength(1);
    expect(st.push[0]).toMatchObject({ title: "Pasūtījums tagad STEIDZAMI", url: "/admin/orders/cs_parent" });
    expect(st.mail).toHaveLength(1);
    expect(st.mail[0]).toMatchObject({
      to: "klients@example.test",
      sessionId: "cs_addon",
      amountTotal: "19.99",
      urgent: { product: "audits", priceCents: 1999, addon: true },
    });
    expect(new Set(st.invoices)).toEqual(new Set(["cs_addon"]));
  });
  it("otra piemaksa vai jau nosūtīts pasūtījums - push to pasaka; dublikātam klientam neraksta", async () => {
    st.result = "duplicate";
    await fulfillUrgentAddonPayment(session);
    expect(st.push[0]!.body).toContain("jāatmaksā");
    expect(st.mail).toHaveLength(0);
    st.result = "recorded";
    st.steps.clear();
    st.delivered = ["2026-12-05T12:00:00Z"];
    await fulfillUrgentAddonPayment(session);
    expect(st.push[1]!.body).toContain("jau nosūtīts");
  });
});
