/**
 * Nekonvertēto ātro vērtējumu avotu datu dzēšana pēc 30 dienām (eksportētie paliek).
 * Pats pieprasījums (kontakti, vēstule) paliek konversijas statistikai; dzēš tikai darba zonu.
 *
 * Env: `CRON_SECRET` (Vercel Cron sūta `Authorization: Bearer …`).
 */
import { NextResponse } from "next/server";

import { cleanupExpiredQuickEvals } from "@/lib/quick-eval-service";
import { cronSecretGate } from "@/lib/cron-bearer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: Request) {
  const gate = cronSecretGate(req.headers.get("authorization"), [
    process.env.CRON_SECRET,
    process.env.ADMIN_DEALER_DATA_CRON_SECRET,
    process.env.ADMIN_DRAFT_BACKUP_CRON_SECRET,
  ]);
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
  try {
    const r = await cleanupExpiredQuickEvals();
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    console.error("[cron quick-eval-cleanup]", err);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
