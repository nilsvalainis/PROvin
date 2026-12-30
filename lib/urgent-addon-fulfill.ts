import "server-only";

import type Stripe from "stripe";
import { sendAdminPush } from "@/lib/admin-push";
import { pushVinTail } from "@/lib/admin-push-shared";
import { checkoutSessionSiteLang } from "@/lib/checkout-session-site-lang";
import { clientLangSignalsFromSession, decideClientLangForOrder } from "@/lib/client-lang-detect";
import { getInvoiceEmailAttachment } from "@/lib/email/invoice-email-attachment";
import { sendPaymentConfirmationEmail } from "@/lib/email/send-transactional";
import { persistPaidOrderInvoice } from "@/lib/invoice-storage";
import { readOrderDeliveredAts } from "@/lib/order-delivered-at";
import { runStripeFulfillmentStepOnce } from "@/lib/stripe-webhook-step";
import { recordUrgentAddonPayment } from "@/lib/urgent-addon-service";
import { formatUrgentEur, urgentWhen } from "@/lib/urgent-order-copy";

/**
 * Apmaksāta «Steidzami» piemaksa esošam pasūtījumam: pasūtījums kļūst steidzams, piemaksai savs rēķins, viena push ziņa
 * adminam un viens e-pasts klientam. Jaunu pasūtījumu, datu ielasi un konversijas NEsāk.
 */
export async function fulfillUrgentAddonPayment(session: Stripe.Checkout.Session): Promise<void> {
  const nowMs = Date.now();
  const { parentSessionId, result, deadlineIso, priceCents } = await recordUrgentAddonPayment(session, nowMs);
  const vin = session.metadata?.vin?.trim() || null;
  const email = session.customer_details?.email ?? session.customer_email ?? null;

  await runStripeFulfillmentStepOnce("notify", session.id, async () => {
    const delivered = await readOrderDeliveredAts(parentSessionId).catch(() => []);
    const tail = pushVinTail(vin);
    const note =
      result === "duplicate"
        ? "otra piemaksa šim pasūtījumam - jāatmaksā"
        : delivered.length > 0
          ? "pasūtījums jau nosūtīts - piemaksa jāizvērtē"
          : urgentWhen(deadlineIso, nowMs, "lv");
    await sendAdminPush({
      title: "Pasūtījums tagad STEIDZAMI",
      body: `${tail ? `VIN ${tail} · ` : ""}+${formatUrgentEur(priceCents, "lv")} · ${note}`,
      url: `/admin/orders/${encodeURIComponent(parentSessionId)}`,
      tag: `urgent-addon-${session.id}`,
      audience: "pro",
    });
  });

  await persistPaidOrderInvoice(session.id);
  if (result === "duplicate" || !email) return;

  await runStripeFulfillmentStepOnce("customer-email", session.id, async () => {
    const invoiceAttachment = await getInvoiceEmailAttachment(session.id);
    if (!invoiceAttachment) throw new Error("invoice_attachment_missing");
    await sendPaymentConfirmationEmail({
      to: email,
      sessionId: session.id,
      amountTotal: (priceCents / 100).toFixed(2),
      currency: session.currency?.toUpperCase() ?? null,
      vin,
      lang: decideClientLangForOrder({
        notes: null,
        locale: checkoutSessionSiteLang(session),
        vin,
        customerEmail: email,
        customerDetailsEmail: session.customer_details?.email ?? null,
        phone: session.metadata?.phone ?? null,
        customerDetailsPhone: session.customer_details?.phone ?? null,
        customerName: session.metadata?.customer_name ?? session.customer_details?.name ?? null,
        clientLangSignals: clientLangSignalsFromSession(session),
      }).lang,
      invoiceAttachment,
      urgent: {
        product: (session.metadata?.checkout_line ?? "").trim() === "dealer" ? "dealer" : "audits",
        priceCents,
        deadlineIso,
        addon: true,
      },
    });
  });
}
