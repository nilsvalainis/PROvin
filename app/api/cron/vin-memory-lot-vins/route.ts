/**
 * Lotu VIN no ielogotām Autobid / Openlane lotes lapām -> VIN atmiņa. Brālis `vin-memory-auction-ingest`:
 * tas saraksta lotes bez VIN ieliek rindā, šis pa mazām partijām prasa relejam `/lot-vins`.
 * Grafiks vercel.json: ik pēc 5 minūtēm, stundās 0-4 UTC. Releja dienas limits: `LISTINGS_LOTVIN_MAX_PER_DAY`.
 *
 * Env: `CRON_SECRET`. Neobligāti `VIN_MEMORY_LOT_VIN_BATCH` (1-12, noklusējums 8).
 */
import { NextResponse } from "next/server";

import { cronScheduledGate } from "@/lib/cron-bearer";
import { respondCronScheduledGate } from "@/lib/cron-route-guard";

import { runVinMemoryLotVins } from "@/lib/vin-memory-lot-vins-run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const gate = cronScheduledGate(req.headers.get("authorization"), [process.env.CRON_SECRET, process.env.ADMIN_DRAFT_BACKUP_CRON_SECRET]);
  const blocked = respondCronScheduledGate(gate);
  if (blocked) return blocked;
  try {
    const r = await runVinMemoryLotVins();
    return NextResponse.json(r);
  } catch (err) {
    console.error("[cron vin-memory-lot-vins]", err);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
