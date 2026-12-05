/**
 * PROVIN Business pogas dienas kopsavilkums uz info@provin.lv (vakardiena, Europe/Riga).
 * Auth: `Authorization: Bearer` = `CRON_SECRET` vai `ADMIN_DRAFT_BACKUP_CRON_SECRET`.
 */
import { NextResponse } from "next/server";

import { cronScheduledGate } from "@/lib/cron-bearer";
import { respondCronScheduledGate } from "@/lib/cron-route-guard";

import { runBusinessPogaDigest } from "@/lib/business-poga-digest-run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const gate = cronScheduledGate(req.headers.get("authorization"), [process.env.CRON_SECRET, process.env.ADMIN_DRAFT_BACKUP_CRON_SECRET]);
  const blocked = respondCronScheduledGate(gate);
  if (blocked) return blocked;
  try {
    return NextResponse.json(await runBusinessPogaDigest());
  } catch (e) {
    console.error("[cron/business-poga-digest] failed", e);
    return NextResponse.json({ error: "digest_failed" }, { status: 500 });
  }
}
