/**
 * Manuāla dīlera pasūtījuma atmaksa, kad OEM datu par VIN nav.
 *
 * B2C Stripe `cs_*` (Nils 26.11): tikai no atmaksas loga - Nils redz un labo klienta tekstu.
 *   Kārtība: teksts + saņēmējs pārbaudīti -> slēdzene (CAS) -> Stripe atmaksa -> TIKAI tad e-pasts
 *   ar Nila apstiprināto tekstu. Ja Stripe neizdodas - e-pastu nesūta. Dubulta atmaksa nav iespējama.
 *   Nils 29.11: arī sūtīšanas logs «Datu nav (atmaksa)» / «Atcelts» iet caur šo maršrutu - atmaksa
 *   un ziņa vienā darbībā. Ja atmaksa jau ir (job ieraksts vai Stripe pārvaldē veikta) - otrreiz
 *   neatmaksā: ārējo atmaksu pieraksta job, un ar `sendIfAlreadyRefunded` sūta tikai ziņu.
 *   «Steidzami» piemaksa (arī atsevišķi samaksāta pēc pasūtījuma) tiek atgriezta kopā ar pasūtījumu; ja tā jau
 *   automātiski atmaksāta nokavēta termiņa dēļ, atmaksā tikai atlikumu (`planDealerRefund`).
 * B2B manuālais VIN (manual_order_*): 1 kredīts atpakaļ partnera kontā.
 * B2B maka pirkums (wallet_txn=): summa atpakaļ partnera atlikumā + IRISS e-pasts.
 */
import { NextResponse } from "next/server";

import {
  dealerRefundEmailFacts,
  externalStripeRefundRecord,
  parseDealerStripeRefundMessage,
  resolveDealerRefundClientEmail,
  type DealerRefundPrep,
} from "@/lib/admin-dealer-data-refund";
import { getAdminSession } from "@/lib/admin-auth";
import { isSafeOrderDraftSessionId, readOrderDraft } from "@/lib/admin-order-draft-store";
import { isManualOrderId } from "@/lib/admin-manual-orders";
import { rememberB2bDebitKey, restoreB2bCredit, walletHasDebitKey } from "@/lib/b2b-partner-credits";
import { updateB2bCreditWallet } from "@/lib/b2b-partner-credit-store";
import { isSafeB2bPartnerId } from "@/lib/b2b-partner-account";
import { parseB2bWalletOrderMarks } from "@/lib/b2b-wallet";
import { notifyB2bWalletRefundEmail, refundB2bWalletOrder } from "@/lib/b2b-wallet-refund";
import {
  claimDealerRefundLock,
  readDealerDataJob,
  releaseDealerRefundLock,
  upsertDealerDataJob,
  writeDealerDataJob,
} from "@/lib/dealer-data-job-store";
import {
  DEALER_REFUND_MAX_CENTS,
  decideDealerRefund,
  decideDealerRefundLock,
  isDealerDataAutoFetchOrder,
  type DealerRefundRecord,
} from "@/lib/dealer-data-job-types";
import { trySendDealerDataOperatorEmail } from "@/lib/email/send-transactional";
import { dealerSendRecordFromInput } from "@/lib/order-client-marks";
import { recordDealerSendOnServer } from "@/lib/order-client-marks-store";
import { dealerSendRecipientErrorBody, resolveDealerSendRecipient } from "@/lib/dealer-send-recipient";
import { checkoutSessionSiteLang } from "@/lib/checkout-session-site-lang";
import { clientLangSignalsFromSession, decideClientLangForOrder } from "@/lib/client-lang-detect";
import { getStripe } from "@/lib/stripe";
import { planDealerRefund, type DealerRefundPlan } from "@/lib/dealer-refund-surcharge";
import { readStripeExistingRefund } from "@/lib/stripe-existing-refund";
import { getCheckoutLineFromSession } from "@/lib/stripe-session";
import { readUrgentAddonEntry } from "@/lib/urgent-addon-store";
import { readUrgentRefundRecord } from "@/lib/urgent-order-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const REFUND_REASON_MAX = 300;

function partnerIdFromNotes(notes: string | undefined): string | null {
  const m = (notes ?? "").match(/partner_id=(ptr_[a-f0-9]{16})/);
  return m?.[1] && isSafeB2bPartnerId(m[1]) ? m[1] : null;
}

function paymentIntentIdOf(session: { payment_intent?: string | { id?: string } | null }): string {
  return typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? "");
}

type LoadedRefundPlan = {
  plan: DealerRefundPlan;
  existing: Awaited<ReturnType<typeof readStripeExistingRefund>>;
  addon: { sessionId: string; paymentIntentId: string } | null;
};

/** Kas šim pasūtījumam jau atmaksāts un kas vēl jāatmaksā. Tikai lasa; lasīšanas kļūda tiek mesta. */
async function loadRefundPlan(
  stripe: ReturnType<typeof getStripe>,
  sessionId: string,
  paymentIntentId: string,
  parentCents: number,
): Promise<LoadedRefundPlan> {
  const [existing, surcharge, addonEntry] = await Promise.all([
    readStripeExistingRefund(stripe, paymentIntentId),
    readUrgentRefundRecord(sessionId),
    readUrgentAddonEntry(sessionId),
  ]);
  let addon: LoadedRefundPlan["addon"] = null;
  let addonAmounts: { priceCents: number; refundedCents: number } | null = null;
  if (addonEntry.paid) {
    const addonSession = await stripe.checkout.sessions.retrieve(addonEntry.paid.sessionId);
    const pi = paymentIntentIdOf(addonSession);
    if (!pi) throw new Error("addon_payment_intent_missing");
    addon = { sessionId: addonEntry.paid.sessionId, paymentIntentId: pi };
    addonAmounts = {
      priceCents: addonEntry.paid.priceCents,
      refundedCents: (await readStripeExistingRefund(stripe, pi))?.amountRefundedCents ?? 0,
    };
  }
  const plan = planDealerRefund({
    parentCents,
    parentRefundedCents: existing?.amountRefundedCents ?? 0,
    autoSurchargeCents: surcharge?.status === "refunded" ? surcharge.amountCents : 0,
    addon: addonAmounts,
  });
  return { plan, existing, addon };
}

function lotIdFromNotes(notes: string | undefined): string | null {
  const m = (notes ?? "").match(/lot=([a-zA-Z0-9_-]+)/);
  return m?.[1] ?? null;
}

/**
 * Atmaksas loga sākuma dati (tikai lasa, naudu neaiztiek): summa, klienta valoda (vietnes lapa),
 * e-pasts, VIN un vai atmaksa vispār atļauta.
 */
export async function GET(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const sessionId = new URL(req.url).searchParams.get("sessionId")?.trim() ?? "";
  if (!isSafeOrderDraftSessionId(sessionId) || !sessionId.startsWith("cs_")) {
    return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  }
  let stripe: ReturnType<typeof getStripe>;
  try {
    stripe = getStripe();
  } catch {
    return NextResponse.json({ error: "stripe_not_configured" }, { status: 503 });
  }
  const [session, job, draft] = await Promise.all([
    stripe.checkout.sessions.retrieve(sessionId).catch(() => null),
    readDealerDataJob(sessionId),
    readOrderDraft(sessionId),
  ]);
  if (!session) return NextResponse.json({ error: "session_not_found" }, { status: 404 });
  const decision = decideDealerRefund({
    job,
    amountTotalCents: session.amount_total,
    paid: session.payment_status === "paid",
    override: job?.status !== "no_data",
    dealerProduct: isDealerDataAutoFetchOrder({
      checkoutLine: getCheckoutLineFromSession(session),
      amountTotalCents: session.amount_total,
    }),
  });
  const lock = decideDealerRefundLock(job);
  // Atmaksa jau veikta: job ieraksts vai Stripe pārvaldē (ārpus sistēmas) - logs tad tikai sūta ziņu.
  let refunded: DealerRefundPrep["refunded"] = job?.refund
    ? { at: job.refund.at, amountCents: job.refund.amountCents, source: "job" }
    : null;
  let partialRefundCents: number | null = null;
  let totalCents: number | null = null;
  const piId = paymentIntentIdOf(session);
  if (!refunded && piId && session.payment_status === "paid") {
    let loaded: LoadedRefundPlan;
    try {
      loaded = await loadRefundPlan(stripe, sessionId, piId, session.amount_total ?? 0);
    } catch {
      return NextResponse.json({ error: "stripe_check_failed" }, { status: 502 });
    }
    const { plan, existing } = loaded;
    if (plan.kind === "full") refunded = { at: existing?.at ?? null, amountCents: plan.totalCents, source: "stripe" };
    if (plan.kind === "partial") partialRefundCents = plan.refundedCents;
    if (plan.kind === "refund") totalCents = plan.totalCents;
  }
  return NextResponse.json({
    ok: true,
    refunded,
    ...(partialRefundCents ? { partialRefundCents } : {}),
    allowed: decision.allowed && lock.ok && partialRefundCents == null && refunded == null,
    ...(partialRefundCents ? { reason: "partially_refunded" } : {}),
    ...(decision.allowed ? {} : { reason: decision.reason }),
    ...(lock.ok ? {} : { reason: lock.reason }),
    amountCents: totalCents ?? session.amount_total ?? null,
    // Klienta valoda: admina izvēle / vietnes lapa, kurā pasūtīja (#1274) / EN-DE + Latvijas signāli -> LV.
    lang: decideClientLangForOrder(
      {
        notes: null,
        locale: checkoutSessionSiteLang(session),
        vin: session.metadata?.vin ?? null,
        customerEmail: session.customer_email ?? null,
        customerDetailsEmail: session.customer_details?.email ?? null,
        phone: session.metadata?.phone ?? null,
        customerDetailsPhone: session.customer_details?.phone ?? null,
        customerName: session.metadata?.customer_name ?? session.customer_details?.name ?? null,
        clientLangSignals: clientLangSignalsFromSession(session),
      },
      draft,
    ).lang,
    customerEmail: resolveDealerRefundClientEmail([
      draft?.orderEdits?.customerEmail,
      session.customer_details?.email,
      session.customer_email,
    ]),
    vin: (job?.vin || draft?.orderEdits?.vin || "").trim(),
    override: job?.status !== "no_data",
  });
}

export async function POST(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const o = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const sessionId = String(o.sessionId ?? "").trim();
  if (!isSafeOrderDraftSessionId(sessionId)) {
    return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  }

  const job = await readDealerDataJob(sessionId);

  if (isManualOrderId(sessionId)) {
    if (job?.refund) {
      return NextResponse.json({ error: "already_refunded", job }, { status: 409 });
    }
    if (o.override !== true && job?.status !== "no_data") {
      return NextResponse.json({ error: "not_no_data", job }, { status: 409 });
    }
    const draft = await readOrderDraft(sessionId);
    const notes = draft?.orderEdits?.notes ?? "";
    if (parseB2bWalletOrderMarks(notes)) {
      const walletRefund = await refundB2bWalletOrder(sessionId, {
        requireNoData: o.override !== true,
        by: "admin",
        reason: String(o.reason ?? "dealer_data_no_data_wallet").slice(0, REFUND_REASON_MAX),
      });
      if (!walletRefund.refunded && walletRefund.reason !== "already_refunded") {
        return NextResponse.json({ error: walletRefund.reason, job }, { status: 409 });
      }
      const emailSent = await notifyB2bWalletRefundEmail(sessionId);
      const refreshed = await readDealerDataJob(sessionId);
      if (!walletRefund.refunded && !refreshed?.refund) {
        return NextResponse.json({ error: walletRefund.reason, job }, { status: 409 });
      }
      return NextResponse.json({
        ok: true,
        refund: refreshed?.refund ?? null,
        kind: "wallet",
        statePersisted: Boolean(refreshed?.refund),
        emailSent,
        job: refreshed,
      });
    }
    const partnerId = partnerIdFromNotes(notes);
    if (!partnerId) {
      return NextResponse.json({ error: "partner_missing" }, { status: 409 });
    }
    const refundKey = `refund:${sessionId}`;
    await updateB2bCreditWallet(partnerId, (wallet) => {
      if (walletHasDebitKey(wallet, refundKey)) return { value: false };
      return {
        wallet: rememberB2bDebitKey(restoreB2bCredit(wallet, "dealer", lotIdFromNotes(notes)), refundKey),
        value: true,
      };
    });
    const now = new Date().toISOString();
    const record: DealerRefundRecord = {
      at: now,
      amountCents: 0,
      stripeRefundId: `credit_${sessionId}`,
      by: "admin",
      reason: String(o.reason ?? "dealer_data_no_data_credit").slice(0, REFUND_REASON_MAX),
      kind: "credit",
    };
    const persisted = await writeDealerDataJob({
      // Saglabā kļūdu, trigeri un maksas rezultātus (oneautoResults), lai atkārtota
      // ielase neiekasētu vēlreiz un adminā redzams iemesls.
      ...(job ?? {}),
      sessionId,
      vin: job?.vin ?? draft?.orderEdits?.vin ?? "",
      status: job?.status ?? "no_data",
      attempts: job?.attempts ?? 0,
      createdAt: job?.createdAt ?? now,
      updatedAt: now,
      ...(job?.startedAt ? { startedAt: job.startedAt } : {}),
      ...(job?.finishedAt ? { finishedAt: job.finishedAt } : {}),
      serviceEventCount: job?.serviceEventCount ?? 0,
      refund: record,
    });
    return NextResponse.json({
      ok: true,
      refund: record,
      kind: "credit",
      statePersisted: persisted,
      emailSent: false,
      job: await readDealerDataJob(sessionId),
    });
  }

  if (!sessionId.startsWith("cs_")) {
    return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  }

  // Nils 26.11: bez loga teksta atmaksas nav. Kanāls + teksts (+ e-pastam temats) obligāti.
  const parsed = parseDealerStripeRefundMessage(o);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const message = parsed.message;

  let stripe: ReturnType<typeof getStripe>;
  try {
    stripe = getStripe();
  } catch {
    return NextResponse.json({ error: "stripe_not_configured" }, { status: 503 });
  }

  const session = await stripe.checkout.sessions.retrieve(sessionId).catch(() => null);
  if (!session) return NextResponse.json({ error: "session_not_found" }, { status: 404 });

  const sendIfAlreadyRefunded = o.sendIfAlreadyRefunded === true;
  const cancelled = o.cancelled === true;
  const draft = await readOrderDraft(sessionId);
  const vin = (job?.vin || draft?.orderEdits?.vin || "").trim() || null;

  // E-pasta saņēmējs jāzina PIRMS naudas kustības (citādi nauda atgriezta, bet ziņa nekur neaiziet).
  let to = "";
  if (message.channel === "email") {
    const recipient = await resolveDealerSendRecipient({
      logTag: "api/admin/dealer-data/refund",
      sessionId,
      requested: String(o.customerEmail ?? ""),
      confirmOverride: o.confirmRecipientOverride === true,
      draftEmail: draft?.orderEdits?.customerEmail?.trim() ?? "",
      orderEmail: resolveDealerRefundClientEmail([session.customer_details?.email, session.customer_email]),
      order: { notes: draft?.orderEdits?.notes ?? "" },
    });
    if (!recipient.ok) {
      return NextResponse.json(dealerSendRecipientErrorBody(recipient), { status: recipient.status });
    }
    to = recipient.to;
  }

  /**
   * Ziņa klientam pēc (jau) veiktas atmaksas: tieši Nila apstiprinātais teksts. Tikai šeit -
   * nekad pirms atmaksas.
   */
  const deliver = async (record: DealerRefundRecord, extra: { statePersisted: boolean; alreadyRefunded?: "job" | "stripe" }) => {
    const now = new Date().toISOString();
    let emailSent = false;
    let emailError: "send_failed" | undefined;
    if (message.channel === "email") {
      // Aiziet tieši Nila apstiprinātais (rediģētais) teksts - bez «nosūtīts automātiski».
      emailSent = await trySendDealerDataOperatorEmail({
        to,
        subject: message.subject,
        text: message.text,
        lang: message.lang,
        humanSent: true,
        context: {
          situation: cancelled ? "cancelled" : "no_data",
          productKind: "dealer",
          vin,
          facts: dealerRefundEmailFacts(message.lang, record.amountCents),
        },
      });
      if (emailSent) {
        const sentAt = new Date().toISOString();
        await upsertDealerDataJob(sessionId, {
          vin: vin ?? "",
          refund: {
            ...record,
            emailSentAt: sentAt,
            // Signāli bija Nila apstiprinātajā tekstā -> sūtīšanas logs tos otrreiz nepiedāvā (Nils 29.11).
            ...(message.signalsIncluded ? { signalsSentAt: sentAt, signalsChannel: "email" as const } : {}),
          },
        });
      } else {
        emailError = "send_failed";
      }
    } else if (message.signalsIncluded) {
      // WhatsApp: logs atver wa.me ar to pašu tekstu (ar signāliem).
      await upsertDealerDataJob(sessionId, {
        vin: vin ?? "",
        refund: { ...record, signalsSentAt: new Date().toISOString(), signalsChannel: "whatsapp" },
      });
    }
    // Klienta saziņas žurnāls: e-pasts (ja aizgāja) vai WhatsApp (logs atver wa.me ar to pašu tekstu).
    const marks =
      emailSent || message.channel === "whatsapp"
        ? await recordDealerSendOnServer(
            sessionId,
            dealerSendRecordFromInput({ situation: cancelled ? "cancelled" : "no_data" }, message.channel, now, "no_data"),
          )
        : null;
    return NextResponse.json({
      ok: true,
      refund: record,
      kind: "stripe",
      channel: message.channel,
      statePersisted: extra.statePersisted,
      ...(extra.alreadyRefunded ? { alreadyRefunded: extra.alreadyRefunded } : {}),
      emailSent,
      ...(to ? { to } : {}),
      ...(emailError ? { emailError } : {}),
      ...(marks ? { marks } : {}),
      job: await readDealerDataJob(sessionId),
    });
  };

  // Atmaksa jau ierakstīta: otrreiz neatmaksā. Sūtīšanas logs (apzināti) sūta tikai ziņu.
  if (job?.refund) {
    if (!sendIfAlreadyRefunded) {
      return NextResponse.json({ error: "already_refunded", job }, { status: 409 });
    }
    if (job.refundPendingAt) {
      const lockGate = decideDealerRefundLock({ refundPendingAt: job.refundPendingAt });
      if (!lockGate.ok) return NextResponse.json({ error: lockGate.reason, job }, { status: 409 });
    }
    return deliver(job.refund, { statePersisted: true, alreadyRefunded: "job" });
  }

  const decision = decideDealerRefund({
    job,
    amountTotalCents: session.amount_total,
    paid: session.payment_status === "paid",
    override: o.override === true,
    dealerProduct: isDealerDataAutoFetchOrder({
      checkoutLine: getCheckoutLineFromSession(session),
      amountTotalCents: session.amount_total,
    }),
  });
  if (!decision.allowed) {
    return NextResponse.json(
      { error: decision.reason, maxCents: DEALER_REFUND_MAX_CENTS, job },
      { status: 409 },
    );
  }

  const paymentIntentId = paymentIntentIdOf(session);
  if (!paymentIntentId) {
    return NextResponse.json({ error: "payment_intent_missing" }, { status: 409 });
  }

  // Dubulta atmaksa nav iespējama: CAS slēdzene + Stripe idempotences atslēga.
  const lock = await claimDealerRefundLock(sessionId, { vin: job?.vin ?? draft?.orderEdits?.vin ?? "" });
  if (!lock.ok) {
    return NextResponse.json({ error: lock.reason, job }, { status: lock.reason === "store_error" ? 503 : 409 });
  }

  // Atmaksa jau veikta Stripe pārvaldē (ārpus sistēmas)? Tad otrreiz neatmaksā - pieraksta job.
  let loaded: LoadedRefundPlan;
  try {
    loaded = await loadRefundPlan(stripe, sessionId, paymentIntentId, decision.amountCents);
  } catch (e) {
    await releaseDealerRefundLock(sessionId);
    const detail = e instanceof Error ? e.message.slice(0, 300) : "unknown";
    console.error("[admin/dealer-data/refund] stripe refund check failed", { sessionId, detail });
    return NextResponse.json({ error: "stripe_check_failed", detail, emailSent: false }, { status: 502 });
  }
  const { plan, existing, addon } = loaded;
  if (plan.kind === "partial") {
    // Daļēja atmaksa: ziņa «atmaksājām pilnā apmērā» būtu nepatiesa - neko nesūta, neko neatmaksā.
    await releaseDealerRefundLock(sessionId);
    return NextResponse.json(
      { error: "partially_refunded", refundedCents: plan.refundedCents, emailSent: false, job: await readDealerDataJob(sessionId) },
      { status: 409 },
    );
  }
  if (plan.kind === "full" && existing) {
    const record = externalStripeRefundRecord({ ...existing, amountRefundedCents: plan.totalCents }, { paymentIntentId, nowIso: new Date().toISOString() });
    const base = (await readDealerDataJob(sessionId)) ?? lock.job;
    const { refundPendingAt: _l, ...rest } = base;
    void _l;
    const persisted = await writeDealerDataJob({ ...rest, sessionId, updatedAt: new Date().toISOString(), refund: record });
    console.warn("[admin/dealer-data/refund] external Stripe refund detected, not refunding again", {
      sessionId,
      amountRefundedCents: existing.amountRefundedCents,
    });
    if (!sendIfAlreadyRefunded) {
      // Atmaksas logs ar «Atgriezt X €»: nauda jau atgriezta - ziņu sūta tikai pēc apzinātas otrās pogas.
      return NextResponse.json(
        { error: "already_refunded_external", refund: record, statePersisted: persisted, emailSent: false, job: await readDealerDataJob(sessionId) },
        { status: 409 },
      );
    }
    return deliver(record, { statePersisted: persisted, alreadyRefunded: "stripe" });
  }

  if (plan.kind !== "refund") {
    await releaseDealerRefundLock(sessionId);
    return NextResponse.json({ error: "stripe_check_failed", emailSent: false }, { status: 502 });
  }

  let refundId = existing?.refundId ?? "";
  try {
    const metadata = { provin_reason: "dealer_data_no_data", provin_session: sessionId, provin_approved: "admin_dialog" };
    // Vispirms piemaksa: ja pēc tās pamata atmaksa neizdodas, atkārtojums redz piemaksu kā atgrieztu un turpina.
    if (addon && plan.addonCents > 0) {
      const r = await stripe.refunds.create(
        { payment_intent: addon.paymentIntentId, amount: plan.addonCents, reason: "requested_by_customer", metadata },
        { idempotencyKey: `provin-dealer-refund-addon-${addon.sessionId}` },
      );
      refundId = r.id;
    }
    if (plan.parentCents > 0) {
      const r = await stripe.refunds.create(
        { payment_intent: paymentIntentId, amount: plan.parentCents, reason: "requested_by_customer", metadata },
        {
          idempotencyKey:
            plan.parentCents === decision.amountCents
              ? `provin-dealer-refund-${sessionId}`
              : `provin-dealer-refund-${sessionId}-${plan.parentCents}`,
        },
      );
      refundId = r.id;
    }
  } catch (e) {
    await releaseDealerRefundLock(sessionId);
    const detail = e instanceof Error ? e.message.slice(0, 300) : "unknown";
    console.error("[admin/dealer-data/refund] stripe refund failed", { sessionId, detail });
    // Atmaksa neizdevās - e-pastu NESŪTA.
    return NextResponse.json({ error: "refund_failed", detail, emailSent: false }, { status: 502 });
  }

  const record: DealerRefundRecord = {
    at: new Date().toISOString(),
    amountCents: plan.totalCents,
    stripeRefundId: refundId,
    by: "admin",
    reason: String(o.reason ?? "dealer_data_no_data").slice(0, REFUND_REASON_MAX),
    kind: "stripe",
  };

  const now = new Date().toISOString();
  const base = (await readDealerDataJob(sessionId)) ?? lock.job;
  const { refundPendingAt: _lock, ...baseRest } = base;
  void _lock;
  const persisted = await writeDealerDataJob({
    // Saglabā kļūdu, trigeri un maksas rezultātus (oneautoResults), lai atkārtota
    // ielase neiekasētu vēlreiz un adminā redzams iemesls. Slēdzene noņemta, atmaksa ierakstīta.
    ...baseRest,
    sessionId,
    updatedAt: now,
    refund: record,
  });
  if (!persisted) {
    console.error("[admin/dealer-data/refund] refund succeeded but state write failed", {
      sessionId,
      stripeRefundId: refundId,
    });
  }

  return deliver(record, { statePersisted: persisted });
}

