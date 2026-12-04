/**
 * 3 h pirms sagatavošanas termiņa (audits 48 h, dīlera dati 24 h).
 * Nav IRISS LIST izsoļu atgādinājums (tos Nils noraidīja).
 *
 * Auth: `Authorization: Bearer` = `CRON_SECRET` vai `ADMIN_DRAFT_BACKUP_CRON_SECRET`.
 * Paziņojumi: esošais admin e-pasts (ADMIN_NOTIFY_EMAIL / SMTP) un Telegram.
 * Nav jaunu ārējo API atslēgu. Ja Blob/FS nav rakstāms, nesūta (lai nespaidītu).
 */
import { NextResponse } from "next/server";

import { cronScheduledGate } from "@/lib/cron-bearer";
import { respondCronScheduledGate } from "@/lib/cron-route-guard";

import { runAdminAuditSlaWarnings } from "@/lib/admin-audit-sla-warning-run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: Request) {
  const gate = cronScheduledGate(req.headers.get("authorization"), [
    process.env.CRON_SECRET,
    process.env.ADMIN_DRAFT_BACKUP_CRON_SECRET,
  ]);
  const blocked = respondCronScheduledGate(gate);
  if (blocked) return blocked;
  try {
    const result = await runAdminAuditSlaWarnings();
    return NextResponse.json(result);
  } catch (e) {
    console.error("[cron/admin-audit-sla-warning] failed", e);
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: "sla_warning_failed", detail: msg }, { status: 500 });
  }
}
