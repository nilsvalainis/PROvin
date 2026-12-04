/**
 * Dīlera datu zināšanu bāzes ikmēneša pārrēķins (katra mēneša 1. datumā): visi pasūtījumu melnraksti + repo
 * bāzes novērojumi -> Blob `dealer_coverage/kb.json` + `dealer_coverage/kb-YYYY-MM.md` (kopsavilkums ar
 * izmaiņām; e-pastā nesūta). Sk. lib/dealer-coverage-kb-store.ts. Prod pasūtījumus nemaina.
 *
 * Env: `CRON_SECRET` (Vercel Cron sūta `Authorization: Bearer …`).
 */
import { NextResponse } from "next/server";

import { cronSecretGate } from "@/lib/cron-bearer";
import { runDealerCoverageRefresh } from "@/lib/dealer-coverage-kb-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const gate = cronSecretGate(req.headers.get("authorization"), [
    process.env.CRON_SECRET,
    process.env.ADMIN_DRAFT_BACKUP_CRON_SECRET,
  ]);
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
  try {
    return NextResponse.json(await runDealerCoverageRefresh());
  } catch (err) {
    console.error("[cron dealer-coverage-refresh]", err);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
