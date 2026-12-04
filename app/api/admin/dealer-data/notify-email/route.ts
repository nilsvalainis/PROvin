/**
 * Nosūta dīlera klienta e-pastu bez atmaksas.
 * Operators rediģē subject/text adminā; nauda netiek skarta.
 * Pēc veiksmīgas sūtīšanas ieraksta klienta saziņas žurnālā (situation: no_data | cancelled | ready).
 *
 * Nils 29.11 (incidents WDC1641221A079595 - «Datu nav (atmaksa)» aizgāja, nauda nē): B2C Stripe
 * pasūtījumam ziņu «datu nav / atcelts» (tekstā «atmaksājām») šeit sūta TIKAI, ja atmaksa jau
 * ierakstīta. Atmaksu + ziņu vienā darbībā dara `/api/admin/dealer-data/refund`.
 */
import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { maskedRecipientMeta, recordAdminRouteStaffAudit } from "@/lib/admin-staff-audit-record";
import { isSafeOrderDraftSessionId, readOrderDraft } from "@/lib/admin-order-draft-store";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { canNotifyClientOrder } from "@/lib/admin-notify-client-eligibility";
import { parsePartnerCompanyFromNotes, parsePartnerIdFromNotes } from "@/lib/b2b-partner-orders";
import { CLIENT_REPORT_LANGS, type ClientReportLang } from "@/lib/client-report-i18n";
import { isB2bDealerReadyEmailOrder } from "@/lib/dealer-data-client-email";
import { trySendDealerDataOperatorEmail } from "@/lib/email/send-transactional";
import { dealerSendRecordFromInput, isDealerSendSituation } from "@/lib/order-client-marks";
import { recordDealerSendOnServer } from "@/lib/order-client-marks-store";
import { readDealerDataJob, upsertDealerDataJob } from "@/lib/dealer-data-job-store";
import { dealerSendRecipientErrorBody, resolveDealerSendRecipient } from "@/lib/dealer-send-recipient";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SUBJECT_MAX = 180;
const TEXT_MAX = 12_000;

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

  const subject = String(o.subject ?? "").trim().slice(0, SUBJECT_MAX);
  const text = String(o.text ?? "").trim().slice(0, TEXT_MAX);
  if (!subject || !text) {
    return NextResponse.json({ error: "missing_subject_or_text" }, { status: 400 });
  }

  // Statusa karte pēc situācijas (datu nav / atcelts / gatavs); bez situācijas - tikai teksts rāmī.
  const situation = isDealerSendSituation(o.situation) ? o.situation : null;
  const job = await readDealerDataJob(sessionId);
  if (sessionId.startsWith("cs_") && (situation === "no_data" || situation === "cancelled") && !job?.refund) {
    return NextResponse.json(
      {
        error: "refund_not_done",
        message: "Atmaksa vēl nav veikta - ziņu par atmaksu nesūta. Sūti caur «Atmaksāt … un sūtīt» vai «Atgriezt maksājumu».",
      },
      { status: 409 },
    );
  }

  const order = await getCheckoutSessionDetail(sessionId);
  if (!order) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const draft = await readOrderDraft(sessionId);
  const draftEmail = draft?.orderEdits?.customerEmail?.trim() ?? "";
  const fromOrder = (order.customerEmail ?? order.customerDetailsEmail ?? "").trim();
  const recipient = await resolveDealerSendRecipient({
    logTag: "api/admin/dealer-data/notify-email",
    sessionId,
    requested: String(o.customerEmail ?? ""),
    confirmOverride: o.confirmRecipientOverride === true,
    draftEmail,
    orderEmail: fromOrder,
    order: { partnerId: order.partnerId, notes: order.notes },
  });
  if (!recipient.ok) {
    return NextResponse.json(dealerSendRecipientErrorBody(recipient), { status: recipient.status });
  }
  const to = recipient.to;

  if (!canNotifyClientOrder(order, to)) {
    return NextResponse.json(
      { error: "order_not_eligible", message: "Nepieciešams derīgs klienta e-pasts (un apmaksa, ja nav manuāls)." },
      { status: 400 },
    );
  }

  const vinRaw = (order.vin ?? "").trim() || (draft?.orderEdits?.vin ?? "").trim();
  // Klienta valoda (galvene/kājene) un B2B zīmols - tāpat kā «Dati gatavi» (send-pdf).
  const langRaw = String(o.lang ?? "").trim().toLowerCase();
  const lang: ClientReportLang = (CLIENT_REPORT_LANGS as readonly string[]).includes(langRaw)
    ? (langRaw as ClientReportLang)
    : "lv";
  const mergedNotes = draft?.orderEdits?.notes || order.notes || "";
  const b2bClient = isB2bDealerReadyEmailOrder({
    notes: mergedNotes,
    partnerId: order.partnerId || parsePartnerIdFromNotes(mergedNotes),
    partnerCompanyName: parsePartnerCompanyFromNotes(mergedNotes) || order.companyName,
  });
  const emailSent = await trySendDealerDataOperatorEmail({
    to,
    subject,
    text,
    lang,
    b2bClient,
    // Tekstu rediģē un sūta cilvēks - bez «nosūtīts automātiski».
    humanSent: true,
    context: situation
      ? {
          situation,
          productKind: "dealer",
          vin: vinRaw || null,
          // Līguma rinda kājenē (Nils 02.12) - tikai «Dati gatavi» un checkout ar `withdrawal_waiver_ack`.
          ...(situation === "ready" && order.withdrawalWaiverAck === true && !b2bClient ? { contractNote: true } : {}),
        }
      : null,
  });
  if (!emailSent) {
    return NextResponse.json({ error: "email_failed" }, { status: 502 });
  }
  // Atmaksa jau veikta, e-pasts aiziet atkārtoti (vai «Datu nav» ar signāliem): atzīmē, ka signāli
  // klientam aizgāja, lai tos nesūta otrreiz (Nils 29.11). Tikai esošai atmaksai - jaunu ierakstu neveido.
  if (o.signalsIncluded === true && situation === "no_data") {
    if (job?.refund && !job.refund.signalsSentAt) {
      await upsertDealerDataJob(sessionId, {
        vin: job.vin,
        refund: { ...job.refund, signalsSentAt: new Date().toISOString(), signalsChannel: "email" },
      });
    }
  }
  // Sūtīšanas vēsture pasūtījumā (bez e-pasta adreses): laiks, veids, kanāls.
  const marks = await recordDealerSendOnServer(
    sessionId,
    dealerSendRecordFromInput(o, "email", new Date().toISOString(), "no_data"),
  );
  await recordAdminRouteStaffAudit({
    req,
    logTag: "admin/dealer-data/notify-email",
    action: "dealer_client_email_sent",
    target: sessionId,
    meta: {
      ...(situation ? { situation } : {}),
      ...maskedRecipientMeta(to),
    },
  });
  return NextResponse.json({ ok: true, emailSent: true, to, ...(marks ? { marks } : {}) });
}
