import { NextResponse } from "next/server";
import { formatFetchError } from "@/lib/iriss-listings-fetch-error";
import { irissListingsAutomaticSlot, irissListingsClockInContinuationWindow } from "@/lib/iriss-listings-schedule";
import { runIrissListingsDailySync } from "@/lib/iriss-listings-sync";

import { recordCronRouteFailure } from "@/lib/cron-route-failure";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** 300 s ir Vercel griesti. 92 avoti ar 4 s virknes pauzi ir 364 s, tāpēc sync lasa paralēli (3) un partijās. */
export const maxDuration = 300;

function isAuthorized(req: Request): { ok: true } | { ok: false; status: number; error: string } {
  // Vercel Cron sūta Bearer CRON_SECRET; papildus atbalstām projekta ADMIN_IRISS_LISTINGS_CRON_SECRET.
  const candidates = [
    process.env.ADMIN_IRISS_LISTINGS_CRON_SECRET?.trim() ?? "",
    process.env.CRON_SECRET?.trim() ?? "",
  ].filter(Boolean);
  if (candidates.length === 0) return { ok: false, status: 503, error: "missing_cron_secret" };
  const auth = req.headers.get("authorization")?.trim() ?? "";
  if (!auth) return { ok: false, status: 401, error: "missing_authorization" };
  if (!candidates.some((s) => auth === `Bearer ${s}`)) return { ok: false, status: 403, error: "forbidden" };
  return { ok: true };
}

export async function GET(req: Request) {
  const gate = isAuthorized(req);
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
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
    recordCronRouteFailure("cron/iriss-listings-daily-sync", e);
    return NextResponse.json(
      { error: "sync_failed", detail: formatFetchError(e, "sync_failed") },
      { status: 500 },
    );
  }
}
