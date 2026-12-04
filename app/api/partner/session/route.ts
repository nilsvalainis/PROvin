import { NextResponse } from "next/server";
import { clearB2bPartnerServerSession } from "@/lib/b2b-partner-server-session";
import { resolveActiveB2bPartner } from "@/lib/b2b-partner-auth";
import { recordPartnerRouteStaffAudit } from "@/lib/admin-staff-audit-record";

export const runtime = "nodejs";

export async function POST() {
  return NextResponse.json({ error: "use_login" }, { status: 405, headers: { Allow: "DELETE" } });
}

export async function DELETE(req: Request) {
  const partner = await resolveActiveB2bPartner();
  await clearB2bPartnerServerSession();
  if (partner) {
    await recordPartnerRouteStaffAudit({
      req,
      partnerId: partner.id,
      logTag: "partner/session",
      action: "partner_session_ended",
      target: partner.id,
    });
  }
  return NextResponse.json({ ok: true });
}
