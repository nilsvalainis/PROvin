import { sendAdminPush } from "@/lib/admin-push";
import { parseUrgentMetadata } from "@/lib/urgent-order";
import { adminPushNewOrderMessage } from "@/lib/admin-push-shared";
import { headers } from "next/headers";
import { NextResponse, after } from "next/server";
import Stripe from "stripe";
import { sendB2bWalletTopupInvoiceEmail, sendPaymentConfirmationEmail } from "@/lib/email/send-transactional";
import { getInvoiceEmailAttachment } from "@/lib/email/invoice-email-attachment";
import { renderB2bTopupInvoiceEmail } from "@/lib/b2b-topup-invoice";
import { checkoutSessionSiteLang } from "@/lib/checkout-session-site-lang";
import { clientLangSignalsFromSession, decideClientLangForOrder } from "@/lib/client-lang-detect";
import { getB2bPartnerById } from "@/lib/b2b-partner-store";
import { attachB2bWalletTopupInvoice, applyB2bWalletTopup, formatB2bWalletEuro } from "@/lib/b2b-wallet";
import { readB2bWallet, updateB2bWallet } from "@/lib/b2b-wallet-store";
import { notifyAdminEmail, notifyAdminTelegram } from "@/lib/notify";
import { persistPaidOrderInvoice } from "@/lib/invoice-storage";
import {
  completeStripeEvent,
  releaseStripeEvent,
  tryBeginStripeEvent,
} from "@/lib/stripe-webhook-dedupe-store";
import { stripeShouldSendMetaPurchase } from "@/lib/stripe-webhook-dedupe";
import { runStripeFulfillmentStepOnce } from "@/lib/stripe-webhook-step";
import { ensureConsultationDraftSeed } from "@/lib/admin-consultation-draft-store";
import { getCheckoutLineFromSession, getOrderFieldsFromSession } from "@/lib/stripe-session";
import { upsertPaidCheckoutSessionFromStripe } from "@/lib/admin-orders";
import { invalidateUnpaidCheckoutListCache } from "@/lib/admin-unpaid-orders";
import { getStripe } from "@/lib/stripe";
import { seedPaidOrderAutoSources } from "@/lib/admin-paid-order-source-seed";
import {
  canDispatchOrderAutoIntake,
  dispatchOrderAutoIntake,
  runOrderAutoIntake,
} from "@/lib/order-auto-intake";
import {
  decideOrderAutoIntakeMode,
  ORDER_AUTO_INTAKE_FUNCTION_BUDGET_MS,
  ORDER_AUTO_INTAKE_SAFETY_MS,
} from "@/lib/order-auto-intake-core";
import { enqueueCsddPaidAutoForOrder } from "@/lib/csdd-paid-auto";
import { ensureOrderDropboxFolderSafe } from "@/lib/order-dropbox";
import { orderDropboxCategory } from "@/lib/order-dropbox-folder";
import { isTelegramGroupPayment } from "@/lib/admin-customer-identity";
import {
  ensureOrderDraftEditsFromCheckoutFields,
  dealerNoVinErrorCode,
  resolveOrderVinFromPlate,
} from "@/lib/order-plate-vin-resolve";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { autoImportQuickEvalForPaidOrder } from "@/lib/quick-eval-service";
import { enqueueDealerDataJob, runDealerDataJob } from "@/lib/dealer-data-job";
import { markDealerDataNoVin } from "@/lib/dealer-data-alert";
import { isDealerDataAutoFetchOrder } from "@/lib/dealer-data-job-types";
import { fulfillManualOrderPayment } from "@/lib/manual-order-fulfill";
import { isManualOrderPaymentFulfillment } from "@/lib/manual-order-payment";
import { fulfillOrderUpsellPayment } from "@/lib/order-upsell-fulfill";
import { fulfillUrgentAddonPayment } from "@/lib/urgent-addon-fulfill";
import { isUrgentAddonFulfillment } from "@/lib/urgent-addon-fulfillment";
import { businessLinkHashFromStripeMetadata, businessLinkPaidVinMismatch } from "@/lib/business-link";
import { clientLinkHashFromStripeMetadata } from "@/lib/client-link";
import { consumeBusinessLinkByHash } from "@/lib/business-link-store";
import { closeClientLinkByHash, consumeClientLinkByHash } from "@/lib/client-link-store";
import { notifyMetaPurchaseFromStripeSession } from "@/lib/meta-capi";
import { isSafeB2bPartnerId } from "@/lib/b2b-partner-account";
import { isB2bWalletTopupFulfillment } from "@/lib/b2b-partner-orders";
import { handleStripeChargeEvent, isStripeChargeAdjustmentEvent } from "@/lib/stripe-charge-events";
import { updateStripePaymentAdjustment } from "@/lib/stripe-payment-adjustments-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// `after` uzdevumi (dīlera dati, sludinājums, CSDD, DK/EE/SE reģistri) turpina pēc atbildes.
export const maxDuration = 300;

function fulfillDedupeKey(sessionId: string): string {
  return `fulfill:${sessionId}`;
}

/**
 * Apstrāde pēc apmaksas: Telegram, admin e-pasts, rēķina PDF, klienta apstiprinājums ar rēķinu.
 * Izsauc tikai tad, kad `payment_status` ir apmaksāts (vai `no_payment_required`).
 */
async function fulfillPaidCheckoutSession(
  stripe: Stripe,
  stripeEventId: string,
  thinSession: Stripe.Checkout.Session,
): Promise<"pending" | "done"> {
  /** Funkcijas sākums - `after()` darbi dalās ar to pašu `maxDuration` (300 s). */
  const fulfillStartedAt = Date.now();
  const session = await stripe.checkout.sessions.retrieve(thinSession.id);
  const ps = session.payment_status;
  if (ps !== "paid" && ps !== "no_payment_required") {
    console.info("[stripe webhook] skip fulfillment - session not paid yet", {
      sessionId: session.id,
      payment_status: ps,
    });
    await releaseStripeEvent(stripeEventId);
    return "pending";
  }

  if (!(await tryBeginStripeEvent(fulfillDedupeKey(session.id)))) {
    console.info("[stripe webhook] fulfillment already recorded for session", { sessionId: session.id });
    return "done";
  }

  /** Piemaksa par jau ieskaitītu pasūtījumu - otra pirkuma konversija nav vajadzīga. */
  const urgentAddon = isUrgentAddonFulfillment(session.metadata?.fulfillment);
  if (!urgentAddon && stripeShouldSendMetaPurchase({ paymentStatus: ps, sessionDedupeAcquired: true })) {
    void notifyMetaPurchaseFromStripeSession(session);
  }

  try {
    if (urgentAddon) {
      await fulfillUrgentAddonPayment(session);
      await completeStripeEvent(fulfillDedupeKey(thinSession.id));
      return "done";
    }

    if ((session.metadata?.fulfillment ?? "").trim() === "order_upsell") {
      await fulfillOrderUpsellPayment(session);
      await completeStripeEvent(fulfillDedupeKey(thinSession.id));
      return "done";
    }

    if (isManualOrderPaymentFulfillment(session.metadata?.fulfillment)) {
      await fulfillManualOrderPayment(session);
      await completeStripeEvent(fulfillDedupeKey(thinSession.id));
      return "done";
    }

    try {
      await upsertPaidCheckoutSessionFromStripe(session);
    } catch (err) {
      console.warn("[stripe webhook] paid index upsert failed:", err);
    }

    const clientLinkHash = clientLinkHashFromStripeMetadata(session.metadata);
    /** Klienta saite (`/s/<token>`) satur adresāta e-pastu un sludinājumu - pēc tiem ātro vērtējumu saista ar pasūtījumu. */
    let linkHint: { email: string; listingUrl: string } = { email: "", listingUrl: "" };
    if (clientLinkHash) {
      try {
        const consumed = await consumeClientLinkByHash(clientLinkHash, session.id);
        if (consumed.ok) {
          linkHint = {
            email: consumed.record.recipientChannel === "email" ? consumed.record.recipient : "",
            listingUrl: consumed.record.prefillListingUrl,
          };
        }
        if (consumed.ok && consumed.record.siblingHash) {
          const closed = await closeClientLinkByHash(consumed.record.siblingHash);
          if (closed.ok && closed.openSessionId) {
            await getStripe().checkout.sessions.expire(closed.openSessionId).catch(() => undefined);
          }
        }
      } catch (err) {
        console.warn("[stripe webhook] client link consume failed:", err);
      }
    }

    const businessLinkHash = businessLinkHashFromStripeMetadata(session.metadata);
    if (businessLinkHash) {
      try {
        const consumed = await consumeBusinessLinkByHash(businessLinkHash, session.id);
        if (consumed.ok && businessLinkPaidVinMismatch(consumed.record, session.metadata)) {
          console.error("[stripe webhook] business link VIN mismatch", { sessionId: session.id });
        }
      } catch (err) {
        console.warn("[stripe webhook] business link consume failed:", err);
      }
    }

    const isWalletTopup = isB2bWalletTopupFulfillment(session.metadata?.fulfillment);
    if (isWalletTopup) {
      await creditB2bWalletTopupFromSession(session);
    }

    const order = getOrderFieldsFromSession(session);
    const email = session.customer_details?.email ?? session.customer_email ?? null;
    const phoneStripe = session.customer_details?.phone ?? null;
    const phone = order.formPhone ?? phoneStripe;

    const payload = {
      sessionId: session.id,
      customerEmail: email,
      customerPhone: phone,
      customerName: order.customerName,
      vin: order.vin,
      listingUrl: order.listingUrl,
      contactMethod: order.contactMethod,
      notes: order.notes,
      heardAbout: order.heardAbout,
      amountTotal:
        session.amount_total != null ? (session.amount_total / 100).toFixed(2) : null,
      currency: session.currency?.toUpperCase() ?? null,
    };

    await runStripeFulfillmentStepOnce("notify", session.id, async () => {
      try {
        await notifyAdminTelegram(payload);
      } catch (e) {
        console.error("Telegram notify:", e);
      }
      try {
        await notifyAdminEmail(payload);
        console.info("[stripe webhook] admin order notification sent", { sessionId: session.id });
      } catch (e) {
        console.error("Email notify:", e);
      }
      await sendAdminPush(adminPushNewOrderMessage({ ...payload, urgent: Boolean(parseUrgentMetadata(session.metadata)) }));
    });

    let persistedInvoice: { invoiceNumber: string } | null = null;
    let invoiceError: unknown = null;
    try {
      persistedInvoice = await persistPaidOrderInvoice(session.id);
    } catch (err) {
      console.error("invoice persist:", err);
      if (isWalletTopup) throw err;
      // Rēķina kļūda neaptur pasūtījuma sākšanu; pēc tās - 500, un Stripe atkārto tikai rēķinu un klienta e-pastu.
      invoiceError = err;
    }

    if (isWalletTopup && persistedInvoice) {
      const partnerId = session.metadata?.partner_id?.trim() ?? "";
      if (isSafeB2bPartnerId(partnerId)) {
        await updateB2bWallet(partnerId, (wallet) => ({
          value: true,
          next: attachB2bWalletTopupInvoice(wallet, {
            sessionId: session.id,
            invoiceNumber: persistedInvoice!.invoiceNumber,
          }),
        }));
      }
    }

    /** Klienta e-pasts ir pēdējais solis: tā kļūme (SMTP) nebloķē ielasi, un Stripe atkārtos tikai to. */
    const sendCustomerConfirmation = () =>
      runStripeFulfillmentStepOnce("customer-email", session.id, async () => {
        if (email) {
          try {
            const invoiceAttachment = await getInvoiceEmailAttachment(session.id);
            if (!invoiceAttachment) {
              throw new Error("invoice_attachment_missing");
            }
            if (isWalletTopup) {
              const partnerId = session.metadata?.partner_id?.trim() ?? "";
              const [partner, wallet] = await Promise.all([
                isSafeB2bPartnerId(partnerId) ? getB2bPartnerById(partnerId) : Promise.resolve(null),
                isSafeB2bPartnerId(partnerId) ? readB2bWallet(partnerId) : Promise.resolve(null),
              ]);
              const amountCents = session.amount_total ?? 0;
              const rendered = renderB2bTopupInvoiceEmail({
                summa: formatB2bWalletEuro(amountCents),
                atlikums: formatB2bWalletEuro(wallet?.balanceCents ?? amountCents),
                rekins: persistedInvoice?.invoiceNumber ?? "-",
                uznemums: partner?.companyName ?? "",
              }, checkoutSessionSiteLang(session));
              await sendB2bWalletTopupInvoiceEmail({
                to: email,
                subject: rendered.subject,
                text: rendered.text,
                invoiceAttachment,
                lang: checkoutSessionSiteLang(session),
              });
              console.info("[stripe webhook] B2B top-up invoice email sent", { sessionId: session.id });
            } else {
              await sendPaymentConfirmationEmail({
                to: email,
                sessionId: session.id,
                amountTotal: payload.amountTotal,
                currency: payload.currency,
                vin: payload.vin,
                // Vietnes valoda; EN/DE + Latvijas signāli (maksātājs, IP valsts, +371, .lv, LV numurs) -> LV.
                lang: decideClientLangForOrder({
                  notes: null,
                  locale: checkoutSessionSiteLang(session),
                  vin: session.metadata?.vin ?? null,
                  customerEmail: email,
                  customerDetailsEmail: session.customer_details?.email ?? null,
                  phone: session.metadata?.phone ?? null,
                  customerDetailsPhone: session.customer_details?.phone ?? null,
                  customerName: session.metadata?.customer_name ?? session.customer_details?.name ?? null,
                  clientLangSignals: clientLangSignalsFromSession(session),
                }).lang,
                invoiceAttachment,
                urgent: (() => {
                  const u = parseUrgentMetadata(session.metadata);
                  if (!u) return null;
                  const product = (session.metadata?.checkout_line ?? "").trim() === "dealer" ? "dealer" : "audits";
                  return { product, priceCents: u.priceCents, deadlineIso: u.deadlineIso } as const;
                })(),
              });
              console.info("[stripe webhook] payment confirmation email sent", { sessionId: session.id });
            }
          } catch (e) {
            console.error("[stripe webhook] Customer payment confirmation email failed:", e);
            throw e;
          }
        } else {
          console.warn("[stripe webhook] paid session: no customer email - payment confirmation skipped");
        }
      });

    if (isWalletTopup) {
      await sendCustomerConfirmation();
      console.info("PROVIN order:", orderLogSummary(payload));
      await completeStripeEvent(fulfillDedupeKey(thinSession.id));
      return "done";
    }

    await runStripeFulfillmentStepOnce("downstream", session.id, () =>
      startPaidOrderDownstream(session, { order, email, phone, fulfillStartedAt, linkHint }),
    );
    if (invoiceError) throw invoiceError;

    await sendCustomerConfirmation();
    console.info("PROVIN order:", orderLogSummary(payload));
    await completeStripeEvent(fulfillDedupeKey(thinSession.id));
    return "done";
  } catch (e) {
    await releaseStripeEvent(fulfillDedupeKey(thinSession.id));
    throw e;
  }
}

/**
 * Ielases un melnraksta sākšana pēc apmaksas (dīlera dati, sludinājums, CSDD, reģistri).
 * Izpilda vienreiz katrai sesijai; atkārtots webhook to neatkārto.
 */
async function startPaidOrderDownstream(
  session: Stripe.Checkout.Session,
  ctx: {
    order: ReturnType<typeof getOrderFieldsFromSession>;
    email: string | null;
    phone: string | null;
    /** Funkcijas sākums (webhook laika budžetam). */
    fulfillStartedAt: number;
    /** Klienta saites adresāta e-pasts un sludinājums - ātrā vērtējuma saistīšanai. */
    linkHint?: { email: string; listingUrl: string };
  },
): Promise<void> {
  const { order, email, phone, fulfillStartedAt } = ctx;
  const linkHint = ctx.linkHint ?? { email: "", listingUrl: "" };
  const checkoutLine = getCheckoutLineFromSession(session);
  const fulfillment = session.metadata?.fulfillment?.trim() ?? "";
  const partnerId = session.metadata?.partner_id?.trim() ?? "";
  const packQtyRaw = Number.parseInt(session.metadata?.pack_qty ?? "", 10);

  /**
   * Vecās kredītu pakas: tikai Stripe sesijām, kurām `fulfillment=b2b_pack` ielika
   * serveris (partneru paku ceļš slēgts). Publiskais checkout šīs atslēgas vairs
   * nepieņem no klienta ievades.
   */
  if (
    fulfillment === "b2b_pack" &&
    (checkoutLine === "dealer" || checkoutLine === "business") &&
    partnerId
  ) {
    const qty = Number.isFinite(packQtyRaw) && packQtyRaw > 0 ? Math.min(packQtyRaw, 50) : 1;
    after(async () => {
      try {
        const { grantB2bCredits, walletHasGrantedSession } = await import("@/lib/b2b-partner-credits");
        const { updateB2bCreditWallet } = await import("@/lib/b2b-partner-credit-store");
        await updateB2bCreditWallet(partnerId, (wallet) => {
          if (walletHasGrantedSession(wallet, session.id)) return { value: false };
          return {
            wallet: grantB2bCredits(wallet, checkoutLine, qty, new Date(), session.id),
            value: true,
          };
        });
        console.info("[stripe webhook] b2b pack credits granted", {
          sessionId: session.id,
          partnerId,
          checkoutLine,
          qty,
        });
      } catch (err) {
        console.error("[stripe webhook] b2b pack credits:", err);
      }
    });
  }

  /**
   * Dīlera produkts: OE servisa vēsture jāielasa automātiski; ja ir ieraksti,
   * arī OE VIN Lookup. VIN Decoder netiek ielasīts. OneAuto pollings
   * ir par lēnu webhook atbildei, tāpēc darbu atzīmējam sinhroni un izpildām
   * pēc atbildes; cron slaucītājs pārņem, ja fona izpilde nepaspēj.
   * B2B paka (bez VIN) šeit NEIELASA - ielase sākas tikai pie VIN iesniegšanas.
   */
  if (
    fulfillment !== "b2b_pack" &&
    order.vin &&
    isDealerDataAutoFetchOrder({ checkoutLine, amountTotalCents: session.amount_total })
  ) {
    const vin = order.vin;
    const queued = await enqueueDealerDataJob({ sessionId: session.id, vin }).catch((err) => {
      console.error("[stripe webhook] dealer data enqueue:", err);
      return false;
    });
    if (queued) {
      after(async () => {
        try {
          const r = await runDealerDataJob({ sessionId: session.id, vin, trigger: "webhook" });
          console.info("[stripe webhook] dealer data job", { sessionId: session.id, ...r });
        } catch (err) {
          console.error("[stripe webhook] dealer data job:", err);
        }
      });
    }
  }

  // Dropbox pasūtījuma mape uzreiz (Nils 23.11): AUDITI / MINI / BUSINESS atsevišķās virsmapēs; dīlera datiem tikai
  // ieraksts - mapi izveido pirmais saglabātais fails (Nils 27.11).
  const isDealerData =
    fulfillment !== "b2b_pack" && isDealerDataAutoFetchOrder({ checkoutLine, amountTotalCents: session.amount_total });
  const dropboxCategory = orderDropboxCategory({
    checkoutLine,
    fulfillment,
    isDealerData,
    amountTotalCents: session.amount_total,
  });
  // Nils 02.12 (dublikāti): mapes ieraksts jāuzraksta PIRMS avotu ielases. Citādi LTAB / AutoDNA PDF, kas atnāk
  // pirmais, neredz ierakstu un izveido otru mapi `/_PROv` saknē («VW TOUAREG 2022 WVG…» + «BUSINESS/VW TOUAREG_…»).
  const dropboxFolderReady: Promise<void> = dropboxCategory
    ? ensureOrderDropboxFolderSafe(session.id, {
        category: dropboxCategory,
        createdMs: (session.created ?? Math.floor(Date.now() / 1000)) * 1000,
        vin: order.vin,
      })
    : Promise.resolve();
  if (dropboxCategory) after(() => dropboxFolderReady);

  if (checkoutLine === "provin_select") {
    void ensureConsultationDraftSeed(session.id).catch((err) => {
      console.error("[stripe webhook] consultation draft seed:", err);
    });
  } else {
    // `after`, nevis `void`: ielase (relejs, CapSolver, mnt.ee) var ilgt pēc atbildes Stripe.
    // Visi avoti vienā piegājienā (paralēli zvani, viena saglabāšana), lai iekļautos 300 s.
    after(async () => {
      await ensureOrderDraftEditsFromCheckoutFields(session.id, {
        vinOrPlate: order.vin,
        listingUrl: order.listingUrl,
        customerEmail: email,
        customerPhone: phone,
        customerName: order.customerName,
        notes: order.notes,
      }).catch((err) => {
        console.error("[stripe webhook] order draft seed:", err);
      });

      // Dropbox mape (ieraksts) gatava, pirms sākas avoti, kas saglabā PDF (LTAB, CSDD, dīlera dati).
      await dropboxFolderReady;

      let effectiveVin = order.vin?.trim() ? normalizeVin(order.vin) : "";
      const dealerOrder =
        fulfillment !== "b2b_pack" &&
        isDealerDataAutoFetchOrder({ checkoutLine, amountTotalCents: session.amount_total });
      const enteredValidVin = Boolean(effectiveVin && isValidVin(effectiveVin));
      let plateForDealer: string | null = null;
      let plateFailReason: string | null = null;
      let plateInProgress = false;
      if (effectiveVin && !isValidVin(effectiveVin)) {
        try {
          const resolved = await resolveOrderVinFromPlate(session.id, {
            stripeVin: order.vin,
            listingUrl: order.listingUrl,
            runDownstream: false,
          });
          if (resolved.effectiveVin) effectiveVin = resolved.effectiveVin;
          plateForDealer = resolved.resolution?.plate ?? null;
          plateInProgress = resolved.reason === "in_progress";
          plateFailReason =
            resolved.resolution?.status === "failed"
              ? dealerNoVinErrorCode(resolved.resolution)
              : (resolved.reason ?? null);
          console.info("[stripe webhook] plate→vin", {
            sessionId: session.id,
            ok: resolved.ok,
            status: resolved.resolution?.status ?? null,
            reason: resolved.reason ?? null,
            vinFound: Boolean(resolved.effectiveVin),
          });
        } catch (err) {
          plateFailReason = "csdd_unreachable";
          console.error("[stripe webhook] plate→vin:", err);
        }
      }

      // Dīlera dati ar numurzīmi (Nils 20.11): pēc atrastā VIN automātiski tā pati pilnā ielase
      // kā VIN pasūtījumam. VIN neatrasts -> statuss «Nav VIN» + admina paziņojums.
      const dealerPlateRun = (async () => {
        // Cita palaišana (atkārtots webhook) jau vaicā CSDD - tā pati arī pabeigs dīlera darbu.
        if (!dealerOrder || enteredValidVin || plateInProgress) return;
        try {
          if (effectiveVin && isValidVin(effectiveVin)) {
            // Atsevišķi no šī webhook laika budžeta (seed/VIN SCAN): cron ≤5 min palaiž ar savu 300 s.
            const queuedPlate = await enqueueDealerDataJob({
              sessionId: session.id,
              vin: effectiveVin,
              cronAfterMs: 0,
            });
            console.info("[stripe webhook] dealer data job queued (plate)", { sessionId: session.id, queuedPlate });
          } else {
            await markDealerDataNoVin({
              sessionId: session.id,
              plate: plateForDealer,
              reason: plateFailReason || "vin_not_found",
            });
            console.warn("[stripe webhook] dealer data: no VIN", { sessionId: session.id });
          }
        } catch (err) {
          console.error("[stripe webhook] dealer data (plate):", err);
        }
      })();

      // Ātrais vērtējums ar to pašu VIN + e-pastu → dati pāriet automātiski (pirms bezmaksas ielases).
      try {
        const qe = await autoImportQuickEvalForPaidOrder(session.id, {
          vin: effectiveVin || order.vin,
          email,
          linkEmail: linkHint.email,
          listingUrl: order.listingUrl || linkHint.listingUrl,
        });
        if (qe) console.info("[stripe webhook] quick eval auto import", { sessionId: session.id, ...qe });
      } catch (err) {
        console.error("[stripe webhook] quick eval auto import:", err);
      }
      const vinForAuto = effectiveVin && isValidVin(effectiveVin) ? effectiveVin : order.vin;
      // 25.11: VIN SCAN iet PĒC CSDD sēklas (ne paralēli), lai saņem LV numurzīmi un 1. reģ. datumu.
      const [seedRes] = await Promise.allSettled([
        seedPaidOrderAutoSources(session.id, {
          vin: vinForAuto,
          listingUrl: order.listingUrl,
        }),
      ]);
      if (seedRes.status === "fulfilled") {
        const r = seedRes.value;
        console.info("[stripe webhook] paid order auto sources", { sessionId: session.id, ...r });
        if (r.mnt_ee === "no_solver" || r.lkf_ee === "no_solver") {
          console.warn("[stripe webhook] Estonia registry seed skipped: nav CAPSOLVER_API_KEY");
        }
      } else {
        console.error("[stripe webhook] paid order auto sources:", seedRes.reason);
      }
      await dealerPlateRun;
      // Pēc CSDD sēklas: mapes nosaukums ar marku/modeli + automātiskā CSDD maksas izziņa (AUDITS / Business ar LV numuru).
      if (dropboxCategory) await ensureOrderDropboxFolderSafe(session.id, { vin: vinForAuto });
      try {
        const paidJob = await enqueueCsddPaidAutoForOrder(session.id, {
          checkoutLine,
          fulfillment,
          isDealerData,
          isTelegram: isTelegramGroupPayment(session.amount_total),
          orderVinOrPlate: order.vin,
          livemode: session.livemode,
        });
        if (paidJob) console.info("[stripe webhook] csdd paid auto queued", { sessionId: session.id, state: paidJob.state });
      } catch (err) {
        console.error("[stripe webhook] csdd paid auto:", err);
      }
      // 25.11: VIN SCAN (ar numurzīmi un 1. reģ. datumu) + bezmaksas imports blokos (izsoles, TheCarApi, foto,
      // CSDD, sludinājums) + viena push ziņa ar AutoDNA / CARFAX priekšskatījumu. Ja šajā 300 s budžetā vairs
      // nepietiek laika - fona maršrutā ar savu budžetu. Nekādu pirkumu.
      const intakeBody = { vin: vinForAuto, listingUrl: order.listingUrl, skipPush: isDealerData };
      const mode = decideOrderAutoIntakeMode({
        elapsedMs: Date.now() - fulfillStartedAt,
        canDispatch: canDispatchOrderAutoIntake(),
      });
      const dispatched = mode === "background" && (await dispatchOrderAutoIntake(session.id, intakeBody));
      if (dispatched) {
        console.info("[stripe webhook] auto intake -> background", { sessionId: session.id });
      } else {
        try {
          const r = await runOrderAutoIntake(session.id, {
            ...intakeBody,
            trigger: "webhook",
            deadlineAt: fulfillStartedAt + ORDER_AUTO_INTAKE_FUNCTION_BUDGET_MS - ORDER_AUTO_INTAKE_SAFETY_MS,
          });
          console.info("[stripe webhook] auto intake", { sessionId: session.id, ...r });
        } catch (err) {
          console.error("[stripe webhook] auto intake:", err);
        }
      }
    });
  }
}

/** Maka papildinājums: summa uz partnera atlikumu. Idempotents pēc Stripe sesijas id. */
async function creditB2bWalletTopupFromSession(session: Stripe.Checkout.Session): Promise<void> {
  const partnerId = session.metadata?.partner_id?.trim() ?? "";
  const amountCents = session.amount_total ?? 0;
  if (!isSafeB2bPartnerId(partnerId) || amountCents <= 0) {
    console.error("[stripe webhook] wallet topup: invalid partner or amount", { sessionId: session.id });
    return;
  }
  const applied = await updateB2bWallet(partnerId, (wallet) => {
    const r = applyB2bWalletTopup(wallet, { amountCents, sessionId: session.id });
    return r.applied ? { value: true, next: r.wallet } : { value: false };
  });
  console.info("[stripe webhook] wallet topup", { sessionId: session.id, partnerId, amountCents, applied });
}

/** Žurnālam bez personas datiem (vārds, e-pasts, tālrunis Vercel žurnālos nepaliek). */
function orderLogSummary(p: {
  sessionId?: string | null;
  vin?: string | null;
  amountTotal?: string | null;
  currency?: string | null;
}): Record<string, unknown> {
  return {
    sessionId: p.sessionId ?? null,
    vin: p.vin ?? null,
    amountTotal: p.amountTotal ?? null,
    currency: p.currency ?? null,
  };
}

/** Atmaksa / strīds: atzīme pasūtījumam, maka korekcija papildinājumam, push par strīdu. */
async function handleChargeAdjustmentEvent(stripe: Stripe, event: Stripe.Event): Promise<void> {
  const r = await handleStripeChargeEvent(event, {
    async findSessionByPaymentIntent(paymentIntentId) {
      const res = await stripe.checkout.sessions.list({ payment_intent: paymentIntentId, limit: 1 });
      const s = res.data[0];
      if (!s) return null;
      const partnerId = s.metadata?.partner_id?.trim() ?? "";
      return {
        id: s.id,
        fulfillment: s.metadata?.fulfillment?.trim() || null,
        partnerId: partnerId || null,
        vin: getOrderFieldsFromSession(s).vin,
        amountTotalCents: s.amount_total ?? null,
      };
    },
    async retrieveCharge(chargeId) {
      const ch = await stripe.charges.retrieve(chargeId);
      const pi = typeof ch.payment_intent === "string" ? ch.payment_intent : ch.payment_intent?.id ?? "";
      return { paymentIntentId: pi, amountCents: ch.amount };
    },
    updateAdjustment: updateStripePaymentAdjustment,
    updateWallet: (partnerId, mutate) => updateB2bWallet(partnerId, mutate),
    push: (msg) => sendAdminPush(msg),
    now: () => new Date(),
  });
  console.info("[stripe webhook] charge adjustment", { type: event.type, eventId: event.id, ...r });
}

export async function GET() {
  return NextResponse.json(
    { error: "Izmanto POST. Stripe webhook nosūta tikai POST." },
    { status: 405, headers: { Allow: "POST" } },
  );
}

export async function POST(req: Request) {
  const whSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!whSecret) {
    return NextResponse.json({ error: "STRIPE_WEBHOOK_SECRET nav iestatīts" }, { status: 500 });
  }

  const raw = await req.text();
  const sig = (await headers()).get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "Nav stripe-signature" }, { status: 400 });
  }

  let stripe: ReturnType<typeof getStripe>;
  try {
    stripe = getStripe();
  } catch {
    return NextResponse.json({ error: "STRIPE_SECRET_KEY nav iestatīts" }, { status: 500 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, sig, whSecret);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    return NextResponse.json({ error: `Webhook paraksts: ${msg}` }, { status: 400 });
  }

  if (event.type === "checkout.session.expired") {
    invalidateUnpaidCheckoutListCache();
    return NextResponse.json({ received: true });
  }

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    try {
      if (!(await tryBeginStripeEvent(event.id))) {
        return NextResponse.json({ received: true, duplicate: true });
      }
    } catch (e) {
      console.error("[stripe webhook] dedupe begin failed:", e);
      return NextResponse.json({ error: "dedupe_unavailable" }, { status: 500 });
    }

    try {
      const thin = event.data.object as Stripe.Checkout.Session;
      const state = await fulfillPaidCheckoutSession(stripe, event.id, thin);
      if (state === "done") await completeStripeEvent(event.id);
    } catch (e) {
      await releaseStripeEvent(event.id);
      console.error(`[stripe webhook] ${event.type}:`, e);
      return NextResponse.json({ error: "Apstrādes kļūda" }, { status: 500 });
    }
  }

  if (isStripeChargeAdjustmentEvent(event.type)) {
    try {
      if (!(await tryBeginStripeEvent(event.id))) {
        return NextResponse.json({ received: true, duplicate: true });
      }
    } catch (e) {
      console.error("[stripe webhook] dedupe begin failed:", e);
      return NextResponse.json({ error: "dedupe_unavailable" }, { status: 500 });
    }
    try {
      await handleChargeAdjustmentEvent(stripe, event);
      await completeStripeEvent(event.id);
    } catch (e) {
      await releaseStripeEvent(event.id);
      console.error(`[stripe webhook] ${event.type}:`, e);
      return NextResponse.json({ error: "Apstrādes kļūda" }, { status: 500 });
    }
  }

  return NextResponse.json({ received: true });
}
