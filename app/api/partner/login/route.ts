import { NextResponse } from "next/server";
import { toPublicPartner } from "@/lib/b2b-partner-account";
import { writeB2bPartnerServerSession } from "@/lib/b2b-partner-server-session";
import { authenticateB2bPartner } from "@/lib/b2b-partner-store";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { gatePartnerLoginTurnstile } from "@/lib/turnstile";
import { recordPartnerRouteStaffAudit } from "@/lib/admin-staff-audit-record";

export const runtime = "nodejs";

const LOGIN_MAX_PER_WINDOW = 20;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
/** Viena konta paroles minēšana no daudziem IP. */
const LOGIN_ACCOUNT_MAX_PER_WINDOW = 10;

function rateLimited(retryAfterSec: number) {
  return NextResponse.json(
    { error: "rate_limited" },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  );
}

export async function POST(req: Request) {
  const ip = getClientIpFromRequest(req);

  let email = "";
  let password = "";
  let turnstileToken: unknown = null;
  try {
    const body = (await req.json()) as { email?: unknown; password?: unknown; turnstileToken?: unknown };
    email = typeof body.email === "string" ? body.email : "";
    password = typeof body.password === "string" ? body.password : "";
    turnstileToken = body.turnstileToken;
  } catch {
    return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  }

  // Captcha pirms rate-limit: bez derīga tokena svešinieki nevar triggerot lockout.
  const captcha = await gatePartnerLoginTurnstile({ token: turnstileToken, remoteIp: ip });
  if (!captcha.ok) {
    return NextResponse.json({ error: captcha.error }, { status: captcha.status });
  }

  const limited = await checkRateLimit(`partner-login:${ip}`, LOGIN_MAX_PER_WINDOW, LOGIN_WINDOW_MS);
  if (!limited.ok) return rateLimited(limited.retryAfterSec);

  const accountKey = email.trim().toLowerCase().slice(0, 200);
  if (accountKey) {
    const limitedAccount = await checkRateLimit(
      `partner-login-acc:${accountKey}`,
      LOGIN_ACCOUNT_MAX_PER_WINDOW,
      LOGIN_WINDOW_MS,
    );
    if (!limitedAccount.ok) return rateLimited(limitedAccount.retryAfterSec);
  }

  const result = await authenticateB2bPartner(email, password);
  if (!result.ok) {
    if (result.error === "unverified") {
      return NextResponse.json({ error: "email_unverified" }, { status: 403 });
    }
    return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  }

  await writeB2bPartnerServerSession({ partnerId: result.partner.id, email: result.partner.email, passwordHash: result.partner.passwordHash });
  await recordPartnerRouteStaffAudit({
    req,
    partnerId: result.partner.id,
    logTag: "partner/login",
    action: "partner_login_success",
    target: result.partner.id,
  });
  return NextResponse.json({ ok: true, partner: toPublicPartner(result.partner) });
}
