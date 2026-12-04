import { NextResponse } from "next/server";
import {
  clearAdminSessionCookie,
  readAdminGoogleCookiePayload,
  revokeEnvAdminPasswordSessionToken,
} from "@/lib/admin-auth";
import { revokeAdminGoogleSession } from "@/lib/admin-google-sessions";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { logoutStaffSessionIfAny } from "@/lib/staff-auth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  await logoutStaffSessionIfAny();
  const { cookies } = await import("next/headers");
  const { ADMIN_SESSION_COOKIE_NAME } = await import("@/lib/admin-session-token");
  const adminToken = (await cookies()).get(ADMIN_SESSION_COOKIE_NAME)?.value;
  if (adminToken) await revokeEnvAdminPasswordSessionToken(adminToken).catch(() => undefined);
  const google = await readAdminGoogleCookiePayload();
  if (google) {
    await revokeAdminGoogleSession(google.sid, {
      ip: getClientIpFromRequest(req),
      userAgent: (req.headers.get("user-agent") ?? "").slice(0, 400),
    }).catch(() => undefined);
  }
  await clearAdminSessionCookie();
  return NextResponse.json({ ok: true });
}
