/**
 * Neapmaksāto pasūtījumu atgādinājums TIKAI Nilam (admin push), nekad klientam.
 * Auth: `Authorization: Bearer CRON_SECRET` (Vercel Cron).
 */
import { NextResponse } from "next/server";

import { runUnpaidOrdersAdminReminder } from "@/lib/admin-unpaid-remind-cron";
import { cronScheduledGate } from "@/lib/cron-bearer";
import { respondCronScheduledGate } from "@/lib/cron-route-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const gate = cronScheduledGate(req.headers.get("authorization"));
  const blocked = respondCronScheduledGate(gate);
  if (blocked) return blocked;
  try {
    const result = await runUnpaidOrdersAdminReminder();
    return NextResponse.json(result, { status: result.ok ? 200 : 502 });
  } catch (e) {
    console.error("[cron/unpaid-orders-remind] failed", e);
    return NextResponse.json({ error: "unpaid_remind_failed" }, { status: 500 });
  }
}
