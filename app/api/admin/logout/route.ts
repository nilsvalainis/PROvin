import { NextResponse } from "next/server";
import { clearAdminSessionCookie, readAdminGoogleCookiePayload } from "@/lib/admin-auth";
import { revokeAdminGoogleSession } from "@/lib/admin-google-sessions";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { adminStaffActorUserId, recordAdminRouteStaffAudit } from "@/lib/admin-staff-audit-record";
import { getAdminOrStaffActor, logoutStaffSessionIfAny } from "@/lib/staff-auth";
import { ENV_ADMIN_USER_ID } from "@/lib/staff-roles";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const actor = await getAdminOrStaffActor();
  await logoutStaffSessionIfAny();
  const google = await readAdminGoogleCookiePayload();
  if (actor) {
    await recordAdminRouteStaffAudit({
      req,
      logTag: "admin/logout",
      action: "admin_session_ended",
      target: adminStaffActorUserId(actor),
      meta: { kind: actor.kind, google: Boolean(google) },
      actor,
    });
  } else if (google) {
    await recordAdminRouteStaffAudit({
      req,
      logTag: "admin/logout",
      action: "admin_session_ended",
      target: ENV_ADMIN_USER_ID,
      meta: { kind: "google", google: true },
    });
  }
  if (google) {
    await revokeAdminGoogleSession(google.sid, {
      ip: getClientIpFromRequest(req),
      userAgent: (req.headers.get("user-agent") ?? "").slice(0, 400),
    }).catch(() => undefined);
  }
  await clearAdminSessionCookie();
  return NextResponse.json({ ok: true });
}
