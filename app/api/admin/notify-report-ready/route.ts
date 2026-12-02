import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { handleNotifyReportReady } from "@/lib/notify-report-ready-handler";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const maxDuration = 60;

/**
 * Nosūta klientam „audits gatavs” ar pielikumiem (nodemailer + SMTP). Loģika: `lib/notify-report-ready-handler.ts`
 * (to pašu izsauc arī admin fona darbs `report_send`).
 */
export async function POST(req: Request) {
  if (!(await getAdminSession())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return handleNotifyReportReady(req);
}
