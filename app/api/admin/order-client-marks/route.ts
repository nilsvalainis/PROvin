/**
 * Klienta saziņas atzīmes: dīlera datu «Sūtīt klientam» žurnāls un Google atsauksmes lūgums.
 * GET ?sessionId= - atzīmes + automātiskā atsauksmes lūguma stāvoklis.
 * POST action: dealer_send | audit_send | review_request | review_repeat | review_queue | review_scores |
 * review_opt_out | review_settings | client_reaction.
 * Atsauksmes e-pastu automātiski sūta cron (`/api/cron/review-ask`) vai admina poga; WhatsApp tikai atzīmē
 * (ziņu atver admins). `review_opt_out` - «Nelūgt» / «Atcelt».
 */
import { NextResponse } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { getAuditCompletedAtMap } from "@/lib/admin-audit-complete-store";
import { isSafeOrderDraftSessionId, readOrderDraft } from "@/lib/admin-order-draft-store";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { resolveOrderClientLang } from "@/lib/email/client-lang-email-copy";
import { decideClientLangForOrder } from "@/lib/client-lang-detect";
import { trySendReviewAskEmail } from "@/lib/email/send-transactional";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { orderCarFromCsdd } from "@/lib/ltab-auto";
import { CLIENT_REPORT_LANGS, type ClientReportLang } from "@/lib/client-report-i18n";
import {
  auditSendRecordFromInput,
  isClientReaction,
  isDealerSendChannel,
  isOrderCancelledByClientMarks,
  withClientReaction,
  withReviewRepeat,
  isDealerSendSituation,
  withAuditSend,
  withDealerSend,
  withReviewOptOut,
  withReviewRequested,
} from "@/lib/order-client-marks";
import {
  buildReviewAskEmail,
  buildReviewRepeatEmail,
  reviewAskPlannedAt,
  reviewAskPolicyFromDoc,
  reviewCarLabel,
  reviewEmailKey,
  withReviewAsked,
} from "@/lib/review-ask";
import { enqueueReviewAskAfterReport, readReviewAskDoc, readReviewAskEntry, updateReviewAskDoc } from "@/lib/review-ask-store";
import { auditSendReviewDecision } from "@/lib/audits-send-message";
import { readOrderClientMarks, updateOrderClientMarks } from "@/lib/order-client-marks-store";
import { isValidOrderEmail } from "@/lib/order-field-validation";
import { reviewQueueProduct, reviewQueueState } from "@/lib/review-queue";
import { computeReviewQueueScore } from "@/lib/review-queue-server";
import { recordOrderClientMarksStaffAudit } from "@/lib/admin-order-client-marks-staff-audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const QUEUE_MAX_IDS = 300;
/** Reitingu aprēķins lasa melnrakstu - vienā pieprasījumā ne vairāk. */
const SCORES_MAX_IDS = 60;

async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]!);
      }
    }),
  );
  return out;
}

export async function GET(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const sessionId = new URL(req.url).searchParams.get("sessionId")?.trim() ?? "";
  if (!isSafeOrderDraftSessionId(sessionId)) {
    return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  }
  const [marks, doc] = await Promise.all([readOrderClientMarks(sessionId), readReviewAskDoc().catch(() => null)]);
  const entry = doc?.entries[sessionId] ?? null;
  return NextResponse.json({
    marks,
    reviewSettings: { onlyGreen: reviewAskPolicyFromDoc(doc ?? { settings: {} }).onlyGreen },
    reviewAsk: entry
      ? {
          plannedAt: entry.askedAt ? null : reviewAskPlannedAt(entry.reportSentAt),
          skip: entry.skip ?? null,
          askedAt: entry.askedAt ?? null,
          car: entry.car ?? null,
          lang: entry.lang,
        }
      : null,
  });
}

async function customerEmailFor(
  sessionId: string,
): Promise<{ to: string; vin: string; car: string; lang: ReturnType<typeof resolveOrderClientLang> } | null> {
  const order = await getCheckoutSessionDetail(sessionId);
  if (!order) return null;
  const draft = await readOrderDraft(sessionId);
  const to =
    [draft?.orderEdits?.customerEmail, order.customerEmail, order.customerDetailsEmail]
      .find((v) => typeof v === "string" && isValidOrderEmail(v.trim()))
      ?.trim() ?? "";
  const vin = [draft?.orderEdits?.vin, order.vin].find((v) => typeof v === "string" && v.trim())?.trim() ?? "";
  const entry = await readReviewAskEntry(sessionId);
  const csddCar = orderCarFromCsdd(mergeSourceBlocksWithDefaults(draft?.workspace?.sourceBlocks ?? {}).csdd, "", vin);
  const car = entry?.car ?? reviewCarLabel(csddCar.make, csddCar.model);
  const lang = entry?.lang ?? decideClientLangForOrder(order, draft).lang;
  return { to, vin, car, lang };
}

export async function POST(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const action = String(body.action ?? "");

  if (action === "review_queue") {
    const ids = (Array.isArray(body.ids) ? body.ids : [])
      .filter((v): v is string => typeof v === "string" && isSafeOrderDraftSessionId(v))
      .slice(0, QUEUE_MAX_IDS);
    const completed = await getAuditCompletedAtMap(ids);
    const nowMs = Date.now();
    const items = await mapLimit(ids, 12, async (id) => {
      const completedAt = completed.get(id) ?? null;
      const marks = completedAt ? await readOrderClientMarks(id) : {};
      const item = {
        id,
        completedAt,
        reviewRequestedAt: marks.reviewRequestedAt ?? null,
        reviewRequestChannel: marks.reviewRequestChannel ?? null,
        reviewRepeatAt: marks.reviewRepeatAt ?? null,
        reviewOptOutAt: marks.reviewOptOutAt ?? null,
        clientComplaintAt: marks.clientComplaintAt ?? null,
        clientPositiveAt: marks.clientPositiveAt ?? null,
        reviewReceivedAt: marks.reviewReceivedAt ?? null,
        cancelled: isOrderCancelledByClientMarks(marks),
      };
      return { ...item, state: reviewQueueState(item, nowMs) };
    });
    return NextResponse.json({ items });
  }

  // Reitings (ieraksti + labas atsauksmes iespējamība) sarakstā redzamajiem pasūtījumiem.
  if (action === "review_scores") {
    const raw = Array.isArray(body.orders) ? body.orders : [];
    const orders = raw
      .filter((v): v is { id: string; line?: unknown } => Boolean(v) && typeof v === "object" && typeof (v as { id?: unknown }).id === "string")
      .filter((v) => isSafeOrderDraftSessionId(v.id))
      .slice(0, SCORES_MAX_IDS);
    const askDoc = await readReviewAskDoc().catch(() => null);
    const scores = await mapLimit(orders, 6, async (o) => {
      const entry = askDoc?.entries[o.id];
      const lang = entry?.lang ?? "lv";
      const car = entry?.car ?? null;
      try {
        const s = await computeReviewQueueScore(o.id, reviewQueueProduct(typeof o.line === "string" ? o.line : ""));
        return { id: o.id, ...s, lang, car };
      } catch {
        return { id: o.id, score: null, records: null, excluded: false, lang, car };
      }
    });
    return NextResponse.json({ scores });
  }

  if (action === "review_settings") {
    if (typeof body.onlyGreen !== "boolean") return NextResponse.json({ error: "invalid_settings" }, { status: 400 });
    const onlyGreen = body.onlyGreen;
    try {
      await updateReviewAskDoc((doc) => ({
        value: null,
        next: { ...doc, settings: { ...doc.settings, onlyGreen, updatedAt: new Date().toISOString() } },
      }));
    } catch {
      return NextResponse.json({ error: "store_failed" }, { status: 503 });
    }
    await recordOrderClientMarksStaffAudit({
      req,
      logTag: "admin/order-client-marks",
      sessionId: "review_settings",
      op: "review_settings",
      meta: { onlyGreen },
    });
    return NextResponse.json({ ok: true, reviewSettings: { onlyGreen } });
  }

  const sessionId = String(body.sessionId ?? "").trim();
  if (!isSafeOrderDraftSessionId(sessionId)) {
    return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  }

  if (action === "client_reaction") {
    if (!isClientReaction(body.reaction)) return NextResponse.json({ error: "invalid_reaction" }, { status: 400 });
    const reaction = body.reaction;
    const on = body.on !== false;
    const marks = await updateOrderClientMarks(sessionId, (cur) => withClientReaction(cur, reaction, on, new Date().toISOString()));
    if (!marks) return NextResponse.json({ error: "store_failed" }, { status: 503 });
    await recordOrderClientMarksStaffAudit({
      req,
      logTag: "admin/order-client-marks",
      sessionId,
      op: "client_reaction",
      meta: { reaction, on: body.on !== false },
    });
    return NextResponse.json({ ok: true, marks });
  }

  if (action === "review_opt_out") {
    const optOut = body.optOut === true;
    const marks = await updateOrderClientMarks(sessionId, (cur) => withReviewOptOut(cur, optOut, new Date().toISOString()));
    if (!marks) return NextResponse.json({ error: "store_failed" }, { status: 503 });
    await recordOrderClientMarksStaffAudit({
      req,
      logTag: "admin/order-client-marks",
      sessionId,
      op: "review_opt_out",
      meta: { optOut: body.optOut === true },
    });
    return NextResponse.json({ ok: true, marks });
  }

  const channel = body.channel;
  if (!isDealerSendChannel(channel)) {
    return NextResponse.json({ error: "invalid_channel" }, { status: 400 });
  }
  const nowIso = new Date().toISOString();

  if (action === "dealer_send") {
    if (!isDealerSendSituation(body.situation)) {
      return NextResponse.json({ error: "invalid_situation" }, { status: 400 });
    }
    const situation = body.situation;
    const offer = situation === "ready" && body.offer === true;
    const review = situation === "ready" && body.review === true;
    const marks = await updateOrderClientMarks(sessionId, (cur) =>
      withDealerSend(cur, { at: nowIso, channel, situation, offer, review }),
    );
    if (!marks) return NextResponse.json({ error: "store_failed" }, { status: 503 });
    await recordOrderClientMarksStaffAudit({
      req,
      logTag: "admin/order-client-marks",
      sessionId,
      op: "dealer_send",
      meta: { channel, situation },
    });
    return NextResponse.json({ ok: true, marks });
  }

  // AUDITS «Sūtīt atskaiti» ar WhatsApp: ziņu atver admins, šeit tikai žurnāla ieraksts (e-pastu ieraksta serveris).
  if (action === "audit_send") {
    const lang: ClientReportLang = (CLIENT_REPORT_LANGS as readonly string[]).includes(String(body.lang))
      ? (body.lang as ClientReportLang)
      : "lv";
    const rec = auditSendRecordFromInput(
      { situation: body.situation, consult: body.consult, kind: body.kind },
      {
        channel,
        atIso: nowIso,
        lang,
        b2b: body.b2b === true,
        ...(typeof body.pdf === "string" && body.pdf.trim() ? { pdf: body.pdf } : {}),
      },
    );
    // Google atsauksmes lūgums (Nils 28.11, kā e-pasta ceļā): ķeksis -> rindā (cron vēlreiz pārbauda B2B, demo,
    // atmaksu, «Nelūgt»); noņemts -> «Nelūgt». Vecie pieprasījumi bez `review` - tikai žurnāls (kā līdz šim).
    const decision = "review" in body ? auditSendReviewDecision({ review: body.review === true, b2b: body.b2b === true }) : "skip";
    const marks = await updateOrderClientMarks(sessionId, (cur) => {
      const next = withAuditSend(cur, rec);
      return decision === "opt_out" ? withReviewOptOut(next, true, nowIso) : next;
    });
    if (!marks) return NextResponse.json({ error: "store_failed" }, { status: 503 });
    if (decision === "enqueue") {
      const who = await customerEmailFor(sessionId).catch(() => null);
      if (who?.to) {
        await enqueueReviewAskAfterReport({ sessionId, reportSentAt: nowIso, email: who.to, lang, car: who.car, vin: who.vin || null });
      }
    }
    await recordOrderClientMarksStaffAudit({
      req,
      logTag: "admin/order-client-marks",
      sessionId,
      op: "audit_send",
      meta: { channel, reviewDecision: decision },
    });
    return NextResponse.json({ ok: true, marks });
  }

  if (action === "review_request") {
    const current = await readOrderClientMarks(sessionId);
    if (current.reviewRequestedAt) {
      return NextResponse.json({ error: "already_requested", marks: current }, { status: 409 });
    }
    if (channel === "email") {
      const who = await customerEmailFor(sessionId);
      if (!who) return NextResponse.json({ error: "not_found" }, { status: 404 });
      if (!who.to) return NextResponse.json({ error: "no_customer_email" }, { status: 400 });
      // Tas pats e-pasts ar pogu «Novērtēt Google», ko sūta automātiski (klienta valodā, ar auto nosaukumu).
      const content = buildReviewAskEmail({ lang: who.lang, car: who.car, vin: who.vin });
      const sent = await trySendReviewAskEmail({ to: who.to, ...content, lang: who.lang });
      if (!sent) return NextResponse.json({ error: "email_failed" }, { status: 502 });
      // Automātiskā rinda: šo pasūtījumu vairs nesūtīt; 60 dienu noteikums skaita arī šo lūgumu.
      await updateReviewAskDoc((doc) => {
        const entry = doc.entries[sessionId];
        const key = reviewEmailKey(who.to);
        return {
          value: null,
          next: {
            ...doc,
            entries: entry ? { ...doc.entries, [sessionId]: withReviewAsked(entry, nowIso) } : doc.entries,
            lastAskByEmail: key ? { ...doc.lastAskByEmail, [key]: { at: nowIso, sessionId } } : doc.lastAskByEmail,
          },
        };
      }).catch(() => null);
    }
    const marks = await updateOrderClientMarks(sessionId, (cur) => withReviewRequested(cur, channel, nowIso));
    if (!marks) return NextResponse.json({ error: "store_failed" }, { status: 503 });
    await recordOrderClientMarksStaffAudit({
      req,
      logTag: "admin/order-client-marks",
      sessionId,
      op: "review_request",
      meta: { channel, emailSent: channel === "email" },
    });
    return NextResponse.json({ ok: true, marks });
  }

  // «Lūgt vēlreiz» (Nils 02.12): tikai ar admina pogu; serveris pārbauda tos pašus noteikumus kā saraksts.
  if (action === "review_repeat") {
    const current = await readOrderClientMarks(sessionId);
    const completedAt = (await getAuditCompletedAtMap([sessionId])).get(sessionId) ?? null;
    const state = reviewQueueState(
      { ...current, completedAt, cancelled: isOrderCancelledByClientMarks(current) },
      Date.now(),
    );
    if (state.kind !== "repeat") {
      return NextResponse.json({ error: state.kind === "hidden" ? state.reason : "not_asked_yet", marks: current }, { status: 409 });
    }
    if (channel === "email") {
      const who = await customerEmailFor(sessionId);
      if (!who) return NextResponse.json({ error: "not_found" }, { status: 404 });
      if (!who.to) return NextResponse.json({ error: "no_customer_email" }, { status: 400 });
      const content = buildReviewRepeatEmail({ lang: who.lang, car: who.car, vin: who.vin });
      const sent = await trySendReviewAskEmail({ to: who.to, ...content, lang: who.lang });
      if (!sent) return NextResponse.json({ error: "email_failed" }, { status: 502 });
      await updateReviewAskDoc((doc) => {
        const key = reviewEmailKey(who.to);
        return key
          ? { value: null, next: { ...doc, lastAskByEmail: { ...doc.lastAskByEmail, [key]: { at: nowIso, sessionId } } } }
          : { value: null };
      }).catch(() => null);
    }
    const marks = await updateOrderClientMarks(sessionId, (cur) => withReviewRepeat(cur, channel, nowIso));
    if (!marks) return NextResponse.json({ error: "store_failed" }, { status: 503 });
    await recordOrderClientMarksStaffAudit({
      req,
      logTag: "admin/order-client-marks",
      sessionId,
      op: "review_repeat",
      meta: { channel, emailSent: channel === "email" },
    });
    return NextResponse.json({ ok: true, marks });
  }

  return NextResponse.json({ error: "invalid_action" }, { status: 400 });
}
