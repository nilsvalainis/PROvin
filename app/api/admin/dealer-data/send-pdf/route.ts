/**
 * Nosūta dīlera PDF klientam no oficiālā dīlera bloka (vienas pogas plūsma).
 * PDF ģenerē operators (Drukāt → saglabāt), tad šeit pievieno un nosūta ar rediģējamu tekstu.
 */
import { after, NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { isSafeOrderDraftSessionId, readOrderDraft } from "@/lib/admin-order-draft-store";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { canNotifyClientOrder } from "@/lib/admin-notify-client-eligibility";
import { buildProvinDilerisPdfFilename } from "@/lib/audit-report-pdf-filename";
import { parsePartnerCompanyFromNotes, parsePartnerIdFromNotes } from "@/lib/b2b-partner-orders";
import { CLIENT_REPORT_LANGS, type ClientReportLang } from "@/lib/client-report-i18n";
import { isB2bDealerReadyEmailOrder } from "@/lib/dealer-data-client-email";
import { trySendDealerDataOperatorEmail, type ReportReadyMailAttachment } from "@/lib/email/send-transactional";
import { loadReportEmailExtras } from "@/lib/email/dealer-email-context-server";
import { dealerSendRecordFromInput } from "@/lib/order-client-marks";
import { recordDealerSendOnServer } from "@/lib/order-client-marks-store";
import { reviewCarLabel } from "@/lib/review-ask";
import { orderCarFromCsdd } from "@/lib/ltab-auto";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { enqueueReviewAskAfterReport } from "@/lib/review-ask-store";
import { dealerSendRecipientErrorBody, resolveDealerSendRecipient } from "@/lib/dealer-send-recipient";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { saveOrderDocumentToDropboxSafe } from "@/lib/order-documents-dropbox";
import { readDealerDataJob } from "@/lib/dealer-data-job-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SUBJECT_MAX = 180;
const TEXT_MAX = 12_000;
const PDF_MAX_BYTES = 18 * 1024 * 1024;

export async function POST(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form" }, { status: 400 });
  }

  const sessionId = String(form.get("sessionId") ?? "").trim();
  if (!isSafeOrderDraftSessionId(sessionId)) {
    return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  }

  const subject = String(form.get("subject") ?? "").trim().slice(0, SUBJECT_MAX);
  const text = String(form.get("text") ?? "").trim().slice(0, TEXT_MAX);
  if (!subject || !text) {
    return NextResponse.json({ error: "missing_subject_or_text" }, { status: 400 });
  }

  const pdfEntry = form.get("reportPdf");
  if (!(pdfEntry instanceof File) || pdfEntry.size <= 0) {
    return NextResponse.json({ error: "missing_pdf" }, { status: 400 });
  }
  if (pdfEntry.size > PDF_MAX_BYTES) {
    return NextResponse.json({ error: "pdf_too_large" }, { status: 413 });
  }
  const mime = (pdfEntry.type || "").trim().toLowerCase();
  if (mime && mime !== "application/pdf") {
    return NextResponse.json({ error: "unsupported_file_type" }, { status: 400 });
  }

  const order = await getCheckoutSessionDetail(sessionId);
  if (!order) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const draft = await readOrderDraft(sessionId);
  const draftEmail = draft?.orderEdits?.customerEmail?.trim() ?? "";
  const fromOrder = (order.customerEmail ?? order.customerDetailsEmail ?? "").trim();
  const recipient = await resolveDealerSendRecipient({
    logTag: "api/admin/dealer-data/send-pdf",
    sessionId,
    requested: String(form.get("customerEmail") ?? ""),
    confirmOverride: String(form.get("confirmRecipientOverride") ?? "").trim() === "true",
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

  // 02.12: «Dati gatavi» PDF nedrīkst aiziet, ja dīlera ielase beidzās ar «nav datu» un pasūtījumā nav
  // neviena dīlera ieraksta (tad pareizi ir «Datu nav (atmaksa)»). Apzināti apiet - confirmNoDataSend=true.
  if (String(form.get("confirmNoDataSend") ?? "").trim() !== "true") {
    const job = await readDealerDataJob(sessionId).catch(() => null);
    const ws = draft?.workspace as { sourceBlocks?: { auto_records?: { serviceWorks?: Array<Record<string, unknown>> } } } | null | undefined;
    const realRows = (ws?.sourceBlocks?.auto_records?.serviceWorks ?? []).filter((r) =>
      ["date", "odometer", "works"].some((k) => String(r?.[k] ?? "").trim()),
    );
    if (job?.status === "no_data" && realRows.length === 0) {
      return NextResponse.json(
        {
          error: "dealer_no_data",
          message: "Dīlera datu nav - sūti «Datu nav (atmaksa)», nevis gatavu atskaiti.",
        },
        { status: 409 },
      );
    }
  }

  const draftVin = draft?.orderEdits?.vin?.trim() ?? "";
  const vinRaw = (order.vin ?? "").trim() || draftVin;
  const vin = vinRaw && isValidVin(vinRaw) ? normalizeVin(vinRaw) : "";
  const langRaw = String(form.get("lang") ?? "").trim().toLowerCase();
  const lang: ClientReportLang = (CLIENT_REPORT_LANGS as readonly string[]).includes(langRaw)
    ? (langRaw as ClientReportLang)
    : "lv";
  const filename = buildProvinDilerisPdfFilename(vin || null, lang);

  const buf = Buffer.from(await pdfEntry.arrayBuffer());
  const attachments: ReportReadyMailAttachment[] = [
    { filename, content: buf, contentType: "application/pdf" },
  ];

  const mergedNotes = draft?.orderEdits?.notes || order.notes || "";
  const b2bClient = isB2bDealerReadyEmailOrder({
    notes: mergedNotes,
    partnerId: order.partnerId || parsePartnerIdFromNotes(mergedNotes),
    partnerCompanyName: parsePartnerCompanyFromNotes(mergedNotes) || order.companyName,
  });

  const extras = await loadReportEmailExtras({ sessionId, productKind: "dealer", lang, text, draft }).catch(() => null);
  const emailSent = await trySendDealerDataOperatorEmail({
    to,
    subject,
    text,
    attachments,
    b2bClient,
    lang,
    context: {
      situation: "ready",
      productKind: "dealer",
      vin: vin || null,
      facts: extras?.facts ?? [],
      offerExpiresAt: extras?.offerExpiresAt ?? null,
      // Līguma rinda kājenē (Nils 02.12) - tikai checkout ar `withdrawal_waiver_ack`.
      ...(order.withdrawalWaiverAck === true && !b2bClient ? { contractNote: true } : {}),
    },
  });
  if (!emailSent) {
    return NextResponse.json({ error: "email_failed" }, { status: 502 });
  }
  // Nils 27.11: visi pasūtījuma faili arī pasūtījuma Dropbox mapē (dīlera datiem mape rodas šeit).
  after(() => saveOrderDocumentToDropboxSafe(sessionId, filename, new Uint8Array(buf)));
  const marks = await recordDealerSendOnServer(
    sessionId,
    dealerSendRecordFromInput(
      { situation: form.get("situation"), offer: form.get("offer"), review: form.get("review") },
      "email",
      new Date().toISOString(),
      "ready",
    ),
  );
  // Google atsauksmes lūgums nākamajā darba dienā (B2B - nē). Kļūda sūtījumu neaptur.
  if (!b2bClient && !order.isDemo) {
    const car = orderCarFromCsdd(mergeSourceBlocksWithDefaults(draft?.workspace?.sourceBlocks ?? {}).csdd, "", vin);
    await enqueueReviewAskAfterReport({
      sessionId,
      reportSentAt: new Date().toISOString(),
      email: to,
      lang,
      car: reviewCarLabel(car.make, car.model),
      vin,
    });
  }
  return NextResponse.json({ ok: true, emailSent: true, to, filename, ...(marks ? { marks } : {}) });
}
