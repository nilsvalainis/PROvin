import { NextResponse } from "next/server";

import { cronScheduledGate } from "@/lib/cron-bearer";
import { respondCronScheduledGate } from "@/lib/cron-route-guard";
import { formatFetchError } from "@/lib/iriss-listings-fetch-error";
import { irissListingsAutomaticSlot, irissListingsClockInContinuationWindow } from "@/lib/iriss-listings-schedule";
import { runIrissListingsDailySync } from "@/lib/iriss-listings-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** 300 s ir Vercel griesti. 92 avoti ar 4 s virknes pauzi ir 364 s, tāpēc sync lasa paralēli (3) un partijās. */
export const maxDuration = 300;

export async function GET(req: Request) {
  const gate = cronScheduledGate(req.headers.get("authorization"), [
    process.env.ADMIN_IRISS_LISTINGS_CRON_SECRET,
    process.env.CRON_SECRET,
  ]);
  const blocked = respondCronScheduledGate(gate);
  if (blocked) return blocked;
  const now = new Date();
  const slot = irissListingsAutomaticSlot(now);
  if (!slot && !irissListingsClockInContinuationWindow(now)) {
    return NextResponse.json({ ok: true, skipped: "not_target_hour" });
  }
  try {
    const out = slot
      ? await runIrissListingsDailySync({ automaticSlot: slot })
      : await runIrissListingsDailySync({ continuation: true });
    return NextResponse.json(
      { ok: out.ok, skipped: out.skipped, warnings: out.warnings, summary: out.summary, progress: out.progress, slot: slot || undefined },
      { status: out.ok ? 200 : 500 },
    );
  } catch (e) {
    console.error("[cron/iriss-listings-daily-sync] failed", e);
    return NextResponse.json(
      { error: "sync_failed", detail: formatFetchError(e, "sync_failed") },
      { status: 500 },
    );
  }
}
