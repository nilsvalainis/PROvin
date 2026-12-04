import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { resolveClientEmailLang } from "@/lib/email/client-lang-email-copy";
import { buildClientLinkEmailCopy, clientLinkAbsoluteUrl, isSafeClientLinkToken, isClientLinkUsable } from "@/lib/client-link";
import { readClientLinkByHash } from "@/lib/client-link-store";
import { isValidOrderEmail } from "@/lib/order-field-validation";
import { getPublicSiteOrigin } from "@/lib/site-url";
import { recordAdminRouteStaffAudit, maskedRecipientMeta } from "@/lib/admin-staff-audit-record";
import { isSmtpConfigured, trySendDealerDataOperatorEmail } from "@/lib/email/send-transactional";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
  const id = typeof body.id === "string" ? body.id.trim().toLowerCase() : "";
  const token = typeof body.token === "string" ? body.token.trim() : "";
  const toRaw = typeof body.to === "string" ? body.to.trim() : "";
  if (!/^[a-f0-9]{64}$/.test(id) || !isSafeClientLinkToken(token)) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const record = await readClientLinkByHash(id);
  if (!record || !isClientLinkUsable(record)) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const to = toRaw || (record.recipientChannel === "email" ? record.recipient : "");
  if (!isValidOrderEmail(to)) {
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }
  if (!isSmtpConfigured()) {
    return NextResponse.json({ error: "smtp_not_configured" }, { status: 503 });
  }
  const origin = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim() ? getPublicSiteOrigin() : "http://localhost:3040";
  const url = clientLinkAbsoluteUrl(origin, token);
  // Admina izvēlētā valoda sūtīšanas brīdī, citādi saites ierakstā saglabātā (noklusēti LV).
  const lang = resolveClientEmailLang(typeof body.lang === "string" && body.lang.trim() ? body.lang : (record.lang ?? null));
  const copy = buildClientLinkEmailCopy({
    url,
    productName: record.productName,
    expiresAt: record.expiresAt,
    amountCents: record.amountCents,
    vin: record.prefillVin,
    lang,
  });
  const sent = await trySendDealerDataOperatorEmail({ to, subject: copy.subject, text: copy.text, lang });
  if (!sent) {
    return NextResponse.json({ error: "send_failed" }, { status: 502 });
  }
  await recordAdminRouteStaffAudit({
    req,
    logTag: "admin/client-links/send-email",
    action: "client_link_email",
    target: id,
    meta: { ...maskedRecipientMeta(to), lang },
  });
  return NextResponse.json({ ok: true });
}
