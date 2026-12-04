import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { maskedRecipientMeta, recordAdminRouteStaffAudit } from "@/lib/admin-staff-audit-record";
import { decideClientLangForOrder } from "@/lib/client-lang-detect";
import { canNotifyClientOrder } from "@/lib/admin-notify-client-eligibility";
import { isSafeOrderDraftSessionId, readOrderDraft } from "@/lib/admin-order-draft-store";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { trySendDealerDataOperatorEmail } from "@/lib/email/send-transactional";
import { isValidOrderEmail } from "@/lib/order-field-validation";
import { ensureOrderUpsellStripePaymentUrl } from "@/lib/order-upsell-checkout";
import { ensureUpsellUrlInText, isOrderUpsellKind, upsellPublicPath } from "@/lib/order-upsell";
import { readSessionUpsellDoc } from "@/lib/order-upsell-store";
import { getPublicSiteOrigin } from "@/lib/site-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SUBJECT_MAX = 180;
const TEXT_MAX = 12_000;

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
  const sessionId = String(body.sessionId ?? "").trim();
  const kindRaw = String(body.kind ?? "").trim();
  const subject = String(body.subject ?? "").trim().slice(0, SUBJECT_MAX);
  const text = String(body.text ?? "").trim().slice(0, TEXT_MAX);
  const to = String(body.to ?? "").trim();
  if (!isSafeOrderDraftSessionId(sessionId) || !isOrderUpsellKind(kindRaw) || !subject || !text) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  if (!isValidOrderEmail(to)) {
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }
  const order = await getCheckoutSessionDetail(sessionId);
  if (!order || !canNotifyClientOrder(order, to)) {
    return NextResponse.json({ error: "order_not_eligible" }, { status: 400 });
  }
  const doc = await readSessionUpsellDoc(sessionId);
  const offer = doc?.offers[kindRaw];
  if (!offer || offer.status !== "open") {
    return NextResponse.json({ error: "offer_not_open" }, { status: 400 });
  }
  const draft = await readOrderDraft(sessionId).catch(() => null);
  const lang = decideClientLangForOrder(order, draft).lang;
  let url = `${getPublicSiteOrigin()}${upsellPublicPath(offer.token, lang)}`;
  if (kindRaw === "mini_to_audit") {
    const pay = await ensureOrderUpsellStripePaymentUrl({
      parentSessionId: sessionId,
      email: to,
      vin: order.vin,
      phone: order.phone,
      offer,
      lang,
    });
    if (!pay.ok) {
      return NextResponse.json({ error: pay.error }, { status: 503 });
    }
    url = pay.url;
  }
  const sent = await trySendDealerDataOperatorEmail({
    to,
    subject,
    text: ensureUpsellUrlInText(text, url),
    lang,
  });
  if (!sent) return NextResponse.json({ error: "email_failed" }, { status: 502 });
  await recordAdminRouteStaffAudit({
    req,
    logTag: "admin/order-upsell/send",
    action: "order_upsell_email_sent",
    target: sessionId,
    meta: { kind: kindRaw, ...maskedRecipientMeta(to) },
  });
  return NextResponse.json({ ok: true, to });
}
