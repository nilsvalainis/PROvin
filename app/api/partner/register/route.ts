import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { B2bPartnerWriteInput } from "@/lib/b2b-partner-account";
import { consumeB2bInvite, getOpenB2bInvite, settleB2bInviteClaim } from "@/lib/b2b-partner-invite-store";
import { isSafeB2bInviteToken, partnerPricingFromInvite } from "@/lib/b2b-partner-invite";
import { createB2bPartner } from "@/lib/b2b-partner-store";
import { B2B_PARTNER_TERMS_VERSION, isB2bPartnerTermsAccepted } from "@/lib/b2b-partner-terms";
import { dispatchAdminNewPartnerEmail } from "@/lib/b2b-partner-notify-mail";
import { dispatchPartnerVerifyEmail } from "@/lib/b2b-partner-verify-mail";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const REGISTER_MAX_PER_WINDOW = 12;
const REGISTER_WINDOW_MS = 15 * 60 * 1000;

function readWriteInput(raw: Record<string, unknown>): B2bPartnerWriteInput {
  const str = (key: string) => (typeof raw[key] === "string" ? raw[key] : "");
  return {
    companyName: str("companyName"),
    companyReg: str("companyReg"),
    companyAddress: str("companyAddress"),
    contactName: str("contactName"),
    email: str("email"),
    phone: str("phone"),
  };
}

export async function POST(req: Request) {
  const ip = getClientIpFromRequest(req);
  const limited = await checkRateLimit(`partner-register:${ip}`, REGISTER_MAX_PER_WINDOW, REGISTER_WINDOW_MS);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } },
    );
  }

  let raw: Record<string, unknown>;
  try {
    raw = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const token = typeof raw.token === "string" ? raw.token.trim() : "";
  const password = typeof raw.password === "string" ? raw.password : "";
  const locale = typeof raw.locale === "string" ? raw.locale : "";
  if (!isSafeB2bInviteToken(token)) {
    return NextResponse.json({ error: "invalid_invite" }, { status: 400 });
  }

  const invite = await getOpenB2bInvite(token);
  if (!invite) {
    return NextResponse.json({ error: "invalid_invite" }, { status: 400 });
  }

  // Partneru sadarbības noteikumi + DPA obligāti (audits P7); versija un laiks paliek ierakstā.
  if (!isB2bPartnerTermsAccepted(raw.termsAccepted)) {
    return NextResponse.json({ error: "terms_required" }, { status: 400 });
  }

  const pricing = partnerPricingFromInvite(invite, raw);
  const claimId = `claim_${randomUUID()}`;
  if (!(await consumeB2bInvite(token, claimId))) {
    return NextResponse.json({ error: "invalid_invite" }, { status: 400 });
  }
  let result: Awaited<ReturnType<typeof createB2bPartner>>;
  try {
    result = await createB2bPartner(readWriteInput(raw), password, {
      requireEmailVerification: true,
      termsVersion: B2B_PARTNER_TERMS_VERSION,
      walletPrices: pricing.walletPrices,
      prices: pricing.prices,
    });
  } catch (err) {
    await settleB2bInviteClaim(token, claimId, null);
    throw err;
  }
  // Konts jau ir izveidots: ielūguma ieraksta kļūda vairs nedrīkst nogāzt reģistrāciju (ielūgums paliek izmantots).
  await settleB2bInviteClaim(token, claimId, result.ok ? result.partner.id : null).catch((err) => {
    console.error("[partner-register] invite settle:", err instanceof Error ? err.message.slice(0, 160) : "error");
  });
  if (!result.ok) {
    const status = result.error === "email_taken" ? 409 : 400;
    return NextResponse.json({ error: result.error }, { status });
  }

  if (result.verifyToken) {
    await dispatchPartnerVerifyEmail({
      to: result.partner.email,
      token: result.verifyToken,
      locale,
      purpose: "signup",
    });
  }

  await dispatchAdminNewPartnerEmail(result.partner);

  return NextResponse.json({
    ok: true,
    pendingVerification: true,
    email: result.partner.email,
  });
}
