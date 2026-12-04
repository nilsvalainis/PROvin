/**
 * Dīlera datu zināšanu bāzes ikmēneša pārrēķins (katra mēneša 1. datumā): visi pasūtījumu melnraksti + repo
 * bāzes novērojumi -> Blob `dealer_coverage/kb.json` + `dealer_coverage/kb-YYYY-MM.md` (kopsavilkums ar
 * izmaiņām; e-pastā nesūta). Sk. lib/dealer-coverage-kb-store.ts. Prod pasūtījumus nemaina.
 *
 * Env: `CRON_SECRET` (Vercel Cron sūta `Authorization: Bearer …`).
 */
import { recordCronRouteFailure } from "@/lib/cron-route-failure";

import { NextResponse } from "next/server";

import { bearerMatchesAnySecret } from "@/lib/cron-bearer";
import { runDealerCoverageRefresh } from "@/lib/dealer-coverage-kb-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const secrets = [process.env.CRON_SECRET, process.env.ADMIN_DRAFT_BACKUP_CRON_SECRET].map((s) => s?.trim() ?? "").filter(Boolean);
  if (secrets.length === 0) return NextResponse.json({ error: "missing_cron_secret" }, { status: 503 });
  const auth = req.headers.get("authorization")?.trim() ?? "";
  if (!bearerMatchesAnySecret(auth, secrets)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  try {
    return NextResponse.json(await runDealerCoverageRefresh());
  } catch (err) {
    recordCronRouteFailure("cron dealer-coverage-refresh", err);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
