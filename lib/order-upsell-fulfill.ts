import "server-only";

import type Stripe from "stripe";
import { setAuditDeadlineComplete } from "@/lib/admin-audit-complete-store";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { enqueueDealerDataJob } from "@/lib/dealer-data-job";
import { trySendDealerDataOperatorEmail } from "@/lib/email/send-transactional";
import { notifyAdminTelegram } from "@/lib/notify";
import { buildUpsellPaidEmail, isOrderUpsellKind, isUpsellSettledByStripeSession } from "@/lib/order-upsell";
import { readUpsellByToken, recordUpsellStripePaymentMismatch, settleUpsellOffer } from "@/lib/order-upsell-store";
import { buildStripePaymentReview, stripePaymentMismatchLog } from "@/lib/stripe-checkout-payment-match";

/**
 * Stripe piepirkuma sesija papildina esošo pasūtījumu.
 * Darba zona, komentāri un PDF paliek. Jauna pasūtījuma rinda netiek veidota.
 */
export async function fulfillOrderUpsellPayment(session: Stripe.Checkout.Session): Promise<void> {
  const parentSessionId =
    session.metadata?.upgrade_of?.trim() || session.metadata?.order_id?.trim() || "";
  const kindRaw = session.metadata?.upgrade_kind?.trim() ?? "";
  const token = session.metadata?.upgrade_token?.trim() ?? "";
  if (!isSafeOrderDraftSessionId(parentSessionId) || !isOrderUpsellKind(kindRaw)) {
    throw new Error("upsell_metadata_missing");
  }

  const found = await readUpsellByToken(token);
  if (found.state !== "ok" || found.parentSessionId !== parentSessionId || found.offer.kind !== kindRaw) {
    throw new Error("upsell_offer_missing");
  }

  const already = found.offer.status === "paid" || found.offer.status === "manual";
  if (already && found.offer.stripeSessionId && found.offer.stripeSessionId !== session.id) {
    console.error("[order-upsell] extra payment on a settled order", {
      parentSessionId,
      kind: kindRaw,
      stripeSessionId: session.id,
    });
    return;
  }

  if (!already) {
    if (found.offer.stripePaymentReview?.stripeSessionId === session.id) {
      return;
    }
    const checked = buildStripePaymentReview({
      stripeSessionId: session.id,
      expectedCents: found.offer.chargeCents,
      amountTotal: session.amount_total,
      currency: session.currency,
      nowIso: new Date().toISOString(),
    });
    if (!checked.ok && checked.review) {
      const saved = await recordUpsellStripePaymentMismatch({
        sessionId: parentSessionId,
        kind: kindRaw,
        review: checked.review,
      });
      if (!saved.ok) throw new Error(saved.error);
      console.error(
        stripePaymentMismatchLog({
          scope: "order_upsell",
          parentId: parentSessionId,
          stripeSessionId: session.id,
          reason: checked.review.reason,
          expectedCents: checked.review.expectedCents,
          actualCents: checked.review.actualCents,
          currency: checked.review.currency,
        }),
      );
      return;
    }
    const settled = await settleUpsellOffer({
      sessionId: parentSessionId,
      kind: kindRaw,
      status: "paid",
      stripeSessionId: session.id,
    });
    if (!settled.ok) throw new Error(settled.error);
  }

  const cleared = await setAuditDeadlineComplete(parentSessionId, false);
  if (!cleared.ok) throw new Error(cleared.error);

  const vin = session.metadata?.vin?.trim() || null;
  const email = session.customer_details?.email ?? session.customer_email ?? null;
  const paidCopy = buildUpsellPaidEmail({ vin, chargeCents: found.offer.chargeCents });

  if (email) {
    try {
      await trySendDealerDataOperatorEmail({ to: email, subject: paidCopy.subject, text: paidCopy.text });
    } catch (err) {
      console.error("[order-upsell] paid email failed", err);
    }
  }

  try {
    await notifyAdminTelegram({
      sessionId: parentSessionId,
      customerEmail: email,
      customerPhone: session.metadata?.phone?.trim() || null,
      customerName: null,
      vin,
      listingUrl: null,
      contactMethod: null,
      notes: "Piepirkums apmaksāts. Pasūtījums atkal neizpildīts, jaunas 48 h. Iepriekš ievadītie dati paliek.",
      heardAbout: null,
      amountTotal: (found.offer.chargeCents / 100).toFixed(2),
      currency: "EUR",
    });
  } catch (err) {
    console.error("[order-upsell] telegram failed", err);
  }

  // Atkārtojumā pēc daļējas kļūmes piedāvājums jau ir "paid" ar šo sesiju - dīlera dati vēl jāieliek rindā.
  if (kindRaw === "mini_to_dealer" && vin && isUpsellSettledByStripeSession(found.offer, session.id)) {
    try {
      await enqueueDealerDataJob({ sessionId: parentSessionId, vin });
    } catch (err) {
      console.error("[order-upsell] dealer enqueue failed", err);
    }
  }
}