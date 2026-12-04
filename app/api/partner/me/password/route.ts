import { NextResponse } from "next/server";
import { resolveActiveB2bPartner } from "@/lib/b2b-partner-auth";
import { writeB2bPartnerServerSession } from "@/lib/b2b-partner-server-session";
import { changeB2bPartnerPassword, getB2bPartnerById } from "@/lib/b2b-partner-store";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { recordPartnerRouteStaffAudit } from "@/lib/admin-staff-audit-record";

export const runtime = "nodejs";

const PASSWORD_MAX_PER_WINDOW = 8;
const PASSWORD_WINDOW_MS = 15 * 60 * 1000;

export async function POST(req: Request) {
  const ip = getClientIpFromRequest(req);
  const limited = await checkRateLimit(`partner-password:${ip}`, PASSWORD_MAX_PER_WINDOW, PASSWORD_WINDOW_MS);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  const partner = await resolveActiveB2bPartner();
  if (!partner) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let currentPassword = "";
  let nextPassword = "";
  try {
    const body = (await req.json()) as { currentPassword?: unknown; nextPassword?: unknown };
    currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    nextPassword = typeof body.nextPassword === "string" ? body.nextPassword : "";
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const result = await changeB2bPartnerPassword(partner.id, currentPassword, nextPassword);
  if (!result.ok) {
    const status = result.error === "invalid_current" ? 403 : 400;
    return NextResponse.json({ error: result.error }, { status });
  }
  // Citas ierīces ar veco paroli tiek izrakstītas; šī sesija saņem jauno versiju.
  const updated = await getB2bPartnerById(partner.id);
  if (updated) {
    await writeB2bPartnerServerSession({
      partnerId: updated.id,
      email: updated.email,
      passwordHash: updated.passwordHash,
    });
  }
  await recordPartnerRouteStaffAudit({
    req,
    partnerId: partner.id,
    logTag: "partner/me/password",
    action: "partner_password_changed",
    target: partner.id,
    meta: {},
  });
  return NextResponse.json({ ok: true });
}
