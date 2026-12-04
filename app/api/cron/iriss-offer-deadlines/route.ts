/**
 * Reizi 15 min: push Nilam par IRISS piedāvājumiem, kuru termiņš beidzies bez klienta atbildes.
 * Auth: `Authorization: Bearer` = `CRON_SECRET` vai `ADMIN_DRAFT_BACKUP_CRON_SECRET`.
 */
import { NextResponse } from "next/server";

import { cronScheduledGate } from "@/lib/cron-bearer";
import { respondCronScheduledGate } from "@/lib/cron-route-guard";

import { runIrissOfferExpiryNotices } from "@/lib/iriss-offer-expiry-run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const gate = cronScheduledGate(req.headers.get("authorization"), [process.env.CRON_SECRET, process.env.ADMIN_DRAFT_BACKUP_CRON_SECRET]);
  const blocked = respondCronScheduledGate(gate);
  if (blocked) return blocked;
  try {
    return NextResponse.json(await runIrissOfferExpiryNotices());
  } catch (e) {
    console.error("[cron/iriss-offer-deadlines] failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "offer_deadlines_failed" }, { status: 500 });
  }
}
