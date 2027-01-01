/**
 * Ātrā vērtējuma darba zona: bezmaksas avotu kopsavilkums, atjaunošana, eksports uz pasūtījumu,
 * iepriekš nopirkto datu atkārtota izmantošana pēc VIN.
 */
import { NextResponse, after } from "next/server";

import { getAdminSession } from "@/lib/admin-auth";
import { updateListingPeekListingUrl } from "@/lib/listing-peek-store";
import { isSmtpConfigured, renderListingPeekCustomerEmail, sendListingPeekReminderEmail } from "@/lib/email/send-transactional";
import { listingPeekReminderDue, listingPeekReminderUnsendable } from "@/lib/listing-peek-reminder";
import { LISTING_PEEK_CLOSED_REASONS } from "@/lib/listing-peek-closed-reason";
import { clearListingPeekReminderSent, getListingPeekById, markListingPeekCommentSent, markListingPeekReminderSent, updateListingPeekContact, updateListingPeekStatus, type ListingPeekStatus } from "@/lib/listing-peek-store";
import { parseListingPeekSendCommentInput } from "@/lib/listing-peek-send-comment-input";
import { quickEvalBasics } from "@/lib/quick-eval-view";
import { canonicalizeListingUrl, isPlausibleListingUrl, isValidOrderEmail, isValidOrderPhone } from "@/lib/order-field-validation";
import { answerHasOwnText } from "@/lib/listing-peek-answer";
import { buildListingPeekLibrary } from "@/lib/listing-peek-library";
import { readMessageTemplatesDoc } from "@/lib/messages/message-templates-store";
import { warmMessageTemplatesCache } from "@/lib/messages/message-runtime";
import { renderWhatsappPrefillText } from "@/lib/messages/whatsapp-prefill-server";
import {
  exportQuickEvalToOrder,
  listQuickEvalExportCandidates,
  quickEvalBlockSummaries,
  seedQuickEval,
  setQuickEvalCcVin,
  setQuickEvalLtabMark,
} from "@/lib/quick-eval-service";
import { runQuickEvalAuto } from "@/lib/quick-eval-auto";
import { readQuickEval, updateQuickEval } from "@/lib/quick-eval-store";
import { generateQuickEvalClientComment, generateQuickEvalProblems, quickEvalVehicleFacts, refreshQuickEvalListingSpecs } from "@/lib/quick-eval-summary-server";
import {
  QUICK_EVAL_PROBLEM_NODES,
  parseQuickEvalOffer,
  parseSignalsState,
  type QuickEvalProblemLine,
  type QuickEvalSignal,
} from "@/lib/quick-eval-summary";
import { findVinHistory, reuseVehicleData } from "@/lib/vin-history";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const STATUSES: readonly ListingPeekStatus[] = ["new", "in_progress", "completed", "rejected"];
const SAFE_SESSION = /^[A-Za-z0-9_]{6,200}$/;

export async function GET(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const peekId = (url.searchParams.get("peekId") ?? "").trim();
  const peek = await getListingPeekById(peekId);
  if (!peek) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const doc = await readQuickEval(peek.id);
  const [candidates, vinHistory] = await Promise.all([
    listQuickEvalExportCandidates(peek.id).catch(() => []),
    findVinHistory(
      [peek.vin, doc?.vin, doc?.sourceBlocks.csdd.registrationNumber, doc?.sourceBlocks.csdd.vin],
      { peekId: peek.id },
    ).catch(() => []),
  ]);
  return NextResponse.json({
    ok: true,
    vin: doc?.vin || peek.vin || "",
    seed: doc?.seed ?? null,
    blocks: quickEvalBlockSummaries(doc),
    exports: doc?.exports ?? [],
    reusedFrom: doc?.reusedFrom ?? [],
    candidates,
    vinHistory,
  });
}

export async function POST(req: Request) {
  if (!(await getAdminSession())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const peekId = String(b.peekId ?? "").trim();
  const peek = await getListingPeekById(peekId);
  if (!peek) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const action = String(b.action ?? "");

  // Statuss un kontakti iet caur API, ne servera darbību: lapai no apakšas aizveroties, pārlūka vēsture pakāpjas atpakaļ,
  // un Next tad atmet iesāktu servera darbību (atbilde nepienāk, «Atsaukt» neparādās).
  if (action === "set_status") {
    const status = STATUSES.find((s) => s === b.status);
    if (!status) return NextResponse.json({ error: "invalid" }, { status: 400 });
    // «Pabeigts» tikai ar nosūtītu atbildi (e-pasts vai WhatsApp) vai ar iemeslu - lai nekas nepazūd.
    const reason = LISTING_PEEK_CLOSED_REASONS.find((r) => r === b.reason);
    if (status === "completed" && !peek.commentSentAt && !reason && !peek.closedReason) return NextResponse.json({ error: "reason_required" }, { status: 400 });
    const saved = await updateListingPeekStatus(peek.id, status, reason);
    return NextResponse.json({ ok: Boolean(saved) }, { status: saved ? 200 : 502 });
  }
  if (action === "change_listing") {
    // Klients atsūtīja jaunu sludinājumu: saite nomainās, vecā paliek vēsturē, sludinājumu pārlasa (fonā).
    const url = canonicalizeListingUrl(String(b.url ?? "").trim());
    if (!url || !isPlausibleListingUrl(url)) return NextResponse.json({ error: "invalid" }, { status: 400 });
    const before = peek.listingUrl;
    const saved = await updateListingPeekListingUrl(peek.id, url);
    if (!saved) return NextResponse.json({ ok: false }, { status: 502 });
    if (canonicalizeListingUrl(before) !== url) {
      after(async () => {
        try {
          await updateQuickEval(peek.id, (d) => {
            const { listingSpecs: _old, ...summary } = d.summary ?? {};
            return { ...d, summary: { ...summary, listingRemoved: false } };
          });
          await seedQuickEval(peek.id, { only: "listing" });
          await refreshQuickEvalListingSpecs(peek.id, url);
        } catch (err) {
          console.error("[quick-evals] listing reread failed", err instanceof Error ? err.message : "unknown");
        }
      });
    }
    return NextResponse.json({ ok: true });
  }
  if (action === "save_contact") {
    const email = String(b.email ?? "").trim();
    const phone = String(b.phone ?? "").trim();
    if (!isValidOrderEmail(email) || (phone && !isValidOrderPhone(phone))) return NextResponse.json({ error: "invalid" }, { status: 400 });
    const saved = await updateListingPeekContact(peek.id, { email, phone });
    return NextResponse.json({ ok: Boolean(saved) }, { status: saved ? 200 : 502 });
  }
  if (action === "refresh") {
    const only = String(b.only ?? "").trim();
    const doc = await seedQuickEval(peek.id, only ? { only } : { refresh: true });
    return NextResponse.json({ ok: Boolean(doc), parts: doc?.seed?.parts ?? null });
  }
  if (action === "auto_retry") {
    // «Atkārtot»: tā pati automātika fonā (savs 300 s budžets); kartīte rāda «Apstrādā…».
    after(async () => {
      try {
        await runQuickEvalAuto(peek.id, { retry: true });
      } catch (err) {
        console.error("[quick-evals] auto retry failed", err instanceof Error ? err.message : "unknown");
      }
    });
    return NextResponse.json({ ok: true, queued: true }, { status: 202 });
  }
  if (action === "ltab") {
    const mark = b.mark === "clean" || b.mark === "claims" ? b.mark : null;
    const doc = await setQuickEvalLtabMark(peek.id, mark);
    return NextResponse.json({ ok: Boolean(doc), ltab: doc?.ltab ?? null });
  }
  if (action === "ccvin") {
    const count = typeof b.count === "number" && Number.isFinite(b.count) ? Math.max(0, Math.trunc(b.count)) : null;
    const doc = await setQuickEvalCcVin(peek.id, count, typeof b.error === "string" ? b.error.slice(0, 160) : undefined);
    return NextResponse.json({ ok: Boolean(doc) });
  }
  if (action === "export") {
    const sessionId = String(b.sessionId ?? "").trim();
    if (!SAFE_SESSION.test(sessionId)) return NextResponse.json({ error: "invalid_session" }, { status: 400 });
    const r = await exportQuickEvalToOrder(peek.id, sessionId, "manual");
    return NextResponse.json(r, { status: r.ok ? 200 : 502 });
  }
  if (action === "reuse") {
    const fromId = String(b.fromId ?? "").trim();
    if (!fromId) return NextResponse.json({ error: "missing_from" }, { status: 400 });
    const r = await reuseVehicleData(fromId, { kind: "quick", peekId: peek.id });
    return NextResponse.json(r, { status: r.ok ? 200 : 502 });
  }
  // ── Kopsavilkuma logs (04.12) ──
  if (action === "summary_problems") {
    // «Ģenerēt vēlreiz» / dzinēja koda ievade: zināšanu bāze + lēts AI trūkstošajam (tikai pēc admina klikšķa).
    const engineCode = typeof b.engineCode === "string" ? b.engineCode : undefined;
    const problems = await generateQuickEvalProblems(peek.id, { allowAi: true, ...(engineCode !== undefined ? { engineCode } : {}) });
    return NextResponse.json({ ok: Boolean(problems), problems }, { status: problems ? 200 : 502 });
  }
  if (action === "summary_signals") {
    const signals = parseSignalsState(b.signals);
    const doc = await updateQuickEval(peek.id, (d) => ({ ...d, summary: { ...d.summary, signals } }));
    return NextResponse.json({ ok: Boolean(doc), signals });
  }
  if (action === "summary_save") {
    const offer = b.offer !== undefined ? parseQuickEvalOffer(b.offer) : undefined;
    const text = typeof b.comment === "string" ? b.comment.slice(0, 6000) : undefined;
    const source = b.source === "ai" || b.source === "template" ? b.source : "manual";
    const removed = typeof b.listingRemoved === "boolean" ? b.listingRemoved : undefined;
    // Tikai piedāvājuma rindkopa nav melnraksts (nosūta arī pirms 01.01.2027 atvērta lapa): iepriekšējo tekstu noņem, tukšu neglabā.
    const empty = text !== undefined && !answerHasOwnText(text, buildListingPeekLibrary(await readMessageTemplatesDoc().catch(() => null)));
    const doc = await updateQuickEval(peek.id, (d) => ({
      ...d,
      summary: {
        ...d.summary,
        ...(offer ? { offer } : {}),
        ...(text !== undefined ? { comment: empty ? undefined : { text, at: new Date().toISOString(), source } } : {}),
        ...(removed !== undefined ? { listingRemoved: removed } : {}),
      },
    }));
    return NextResponse.json({ ok: Boolean(doc) });
  }
  if (action === "send_preview") {
    // Tieši tas, ko saņems klients; neko nesūta un nesaglabā.
    const comment = String(b.comment ?? "").slice(0, 6000).trim();
    const offer = parseQuickEvalOffer(b.offer);
    const email = await renderListingPeekCustomerEmail({
      comment,
      offer,
      // Tā pati saite un foto, ko sūta `sendListingPeekCustomerComment`.
      listingUrl: peek.listingUrl,
      photoIds: (peek.photos ?? []).map((p) => p.id),
    });
    const whatsapp = renderWhatsappPrefillText({ templateId: "wa.listing_peek", comment }, await warmMessageTemplatesCache());
    return NextResponse.json({ ok: true, email: { subject: email.subject, text: email.text }, whatsapp: whatsapp ?? "" });
  }
  if (action === "reminder_preview" || action === "reminder_send") {
    // Atgādinājums klientam: tikai pēc 3 dienām, nopirkušam nē, vienreiz un tikai ar admina klikšķi (nekādas automātikas).
    const reminderDoc = await readQuickEval(peek.id).catch(() => null);
    if (!listingPeekReminderDue(peek, { bought: (reminderDoc?.exports?.length ?? 0) > 0 })) return NextResponse.json({ error: "not_due" }, { status: 409 });
    const text = String(b.comment ?? "").trim();
    if (listingPeekReminderUnsendable(text)) return NextResponse.json({ error: "invalid" }, { status: 400 });
    if (action === "reminder_preview") {
      const mail = await renderListingPeekCustomerEmail({ comment: text, listingUrl: peek.listingUrl, offer: "none" });
      return NextResponse.json({ ok: true, email: { subject: mail.subject, text: mail.text } });
    }
    if (!isSmtpConfigured()) return NextResponse.json({ error: "smtp" }, { status: 503 });
    if (!isValidOrderEmail(peek.email)) return NextResponse.json({ error: "missing_email" }, { status: 400 });
    if (!(await markListingPeekReminderSent(peek.id))) return NextResponse.json({ error: "already" }, { status: 409 });
    try {
      await sendListingPeekReminderEmail({ to: peek.email, comment: text, listingUrl: peek.listingUrl });
    } catch (err) {
      console.error("[quick-evals] reminder send failed", err instanceof Error ? err.message : "unknown");
      await clearListingPeekReminderSent(peek.id).catch(() => undefined);
      return NextResponse.json({ error: "send_failed" }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  }
  if (action === "mark_sent") {
    // WhatsApp ziņu nosūta operators savā lietotnē; te tikai atzīme, teksts un kanāls.
    const parsed = parseListingPeekSendCommentInput({ id: peek.id, comment: b.comment, offer: b.offer });
    if (!parsed.ok) return NextResponse.json({ error: "invalid" }, { status: 400 });
    const saved = await markListingPeekCommentSent(peek.id, parsed.comment, "whatsapp");
    return NextResponse.json({ ok: Boolean(saved) }, { status: saved ? 200 : 502 });
  }
  if (action === "summary_comment_ai") {
    const signals: QuickEvalSignal[] = (Array.isArray(b.signals) ? b.signals : []).slice(0, 40).flatMap((x) => {
      const r = (x ?? {}) as Record<string, unknown>;
      const title = typeof r.title === "string" ? r.title.slice(0, 160) : "";
      if (!title) return [];
      const source = ["mileage", "ltab", "flag", "problems", "nodata", "manual"].includes(String(r.source)) ? (r.source as QuickEvalSignal["source"]) : "manual";
      return [{ id: String(r.id ?? "").slice(0, 60), title, text: typeof r.text === "string" ? r.text.slice(0, 600) : "", source, tag: "", checked: r.checked !== false }];
    });
    const doc = await readQuickEval(peek.id);
    const problems: QuickEvalProblemLine[] = (doc?.summary?.problems?.lines ?? []).filter((l) => QUICK_EVAL_PROBLEM_NODES.includes(l.node));
    const hasInspections = quickEvalBasics({ peek, doc, listingUrl: canonicalizeListingUrl(peek.listingUrl), now: Date.now() }).hasInspections;
    const r = await generateQuickEvalClientComment(peek.id, { vehicle: doc ? quickEvalVehicleFacts(doc, canonicalizeListingUrl(peek.listingUrl)).makeModel : "", signals, offer: parseQuickEvalOffer(b.offer), problems, hasInspections });
    return NextResponse.json({ ok: true, ...r });
  }
  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
