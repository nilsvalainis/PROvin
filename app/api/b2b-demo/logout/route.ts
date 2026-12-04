import { NextResponse } from "next/server";
import { requireB2bDemoActor } from "@/lib/b2b-demo-api";
import { clearB2bDemoSessionCookie } from "@/lib/b2b-demo-auth";
import { recordActorStaffAudit } from "@/lib/admin-staff-audit-record";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const gate = await requireB2bDemoActor();
  if (gate.ok) {
    await recordActorStaffAudit({
      req,
      userId: gate.actor.user.userId,
      logTag: "b2b-demo/logout",
      action: "b2b_demo_session_ended",
      target: gate.actor.session.tenantId,
      meta: {},
    });
  }
  await clearB2bDemoSessionCookie();
  return NextResponse.json({ ok: true });
}
