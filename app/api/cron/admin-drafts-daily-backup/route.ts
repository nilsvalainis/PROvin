import { NextResponse } from "next/server";
import { runDailyAdminDraftBackup } from "@/lib/admin-drafts-daily-backup";
import { cronScheduledGate } from "@/lib/cron-bearer";
import { respondCronScheduledGate } from "@/lib/cron-route-guard";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Vercel Cron sūta `CRON_SECRET`; manuāli/ārējie izsaukumi var lietot `ADMIN_DRAFT_BACKUP_CRON_SECRET`. */
function isAuthorized(req: Request) {
  return cronScheduledGate(req.headers.get("authorization"), [
    process.env.CRON_SECRET,
    process.env.ADMIN_DRAFT_BACKUP_CRON_SECRET,
  ]);
}

export async function GET(req: Request) {
  const gate = isAuthorized(req);
  const blocked = respondCronScheduledGate(gate);
  if (blocked) return blocked;
  try {
    const result = await runDailyAdminDraftBackup();
    const status = result.ok ? 200 : 500;
    return NextResponse.json(result, { status });
  } catch (e) {
    console.error("[cron/admin-drafts-daily-backup] failed", e);
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: "backup_failed", detail: msg }, { status: 500 });
  }
}
