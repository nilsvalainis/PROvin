/**
 * PVN/CSDD termiņu atgādinājumi Nilam (push) 7, 3 un 1 dienu pirms termiņa.
 * Kalendārs: `data/termini-kalendars.json`. Auth: `Authorization: Bearer CRON_SECRET`.
 */
import { NextResponse } from "next/server";

import { cronScheduledGate } from "@/lib/cron-bearer";
import { respondCronScheduledGate } from "@/lib/cron-route-guard";
import { runTerminiReminders } from "@/lib/termini/run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const gate = cronScheduledGate(req.headers.get("authorization"));
  const blocked = respondCronScheduledGate(gate);
  if (blocked) return blocked;
  try {
    return NextResponse.json(await runTerminiReminders());
  } catch (e) {
    console.error("[cron/termini-atgadinajumi] failed", e);
    return NextResponse.json({ error: "termini_failed" }, { status: 500 });
  }
}
