/**
 * Iknedēļas VIN kodu pašmācība (svētdienās): VIN atmiņa + pasūtījumi -> `vin_memory/_learned.json`.
 * Sk. `lib/vin-model-learn.ts` (2+ sakritības, bez konfliktiem).
 *
 * Env: `CRON_SECRET` (Vercel Cron sūta `Authorization: Bearer …`).
 */
import { NextResponse } from "next/server";

import { cronSecretGate } from "@/lib/cron-bearer";
import { runVinModelLearn } from "@/lib/vin-model-learn-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: Request) {
  const gate = cronSecretGate(req.headers.get("authorization"), [
    process.env.CRON_SECRET,
    process.env.ADMIN_DRAFT_BACKUP_CRON_SECRET,
  ]);
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
  try {
    return NextResponse.json(await runVinModelLearn());
  } catch (err) {
    console.error("[cron vin-model-learn]", err);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
