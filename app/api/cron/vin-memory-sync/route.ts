/**
 * VIN atmiņas papildināšana reizi dienā: izsoļu ielases auto ar īstu VIN (datums + km + avots + modelis)
 * un pasūtījumi ar CSDD modeli. Bez bildēm, bez personas datiem. Sk. `lib/vin-memory.ts`.
 *
 * Env: `CRON_SECRET` (Vercel Cron sūta `Authorization: Bearer …`).
 */
import { NextResponse } from "next/server";

import { cronScheduledGate } from "@/lib/cron-bearer";
import { respondCronScheduledGate } from "@/lib/cron-route-guard";

import { runVinMemorySync } from "@/lib/vin-memory-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: Request) {
  const gate = cronScheduledGate(req.headers.get("authorization"), [process.env.CRON_SECRET, process.env.ADMIN_DRAFT_BACKUP_CRON_SECRET]);
  const blocked = respondCronScheduledGate(gate);
  if (blocked) return blocked;
  try {
    const r = await runVinMemorySync();
    return NextResponse.json(r);
  } catch (err) {
    console.error("[cron vin-memory-sync]", err);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
