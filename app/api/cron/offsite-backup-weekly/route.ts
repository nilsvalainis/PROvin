/**
 * Nedēļas ārējā rezerves kopija uz Dropbox (šifrēta). Izslēgta, kamēr nav `OFFSITE_BACKUP_ENABLED=1`.
 * Cron iet katru nakti pēc dienas kopijas, bet kopiju taisa reizi nedēļā; neizdevusies tiek mēģināta nākamajā naktī.
 * Auth: Vercel Cron `Authorization: Bearer CRON_SECRET`. `?force=1` - uzreiz, arī ja pēdējā ir svaiga.
 */
import { NextResponse } from "next/server";

import { cronSecretGate } from "@/lib/cron-bearer";
import { runOffsiteBackup } from "@/lib/offsite-backup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const gate = cronSecretGate(req.headers.get("authorization"));
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
  try {
    const result = await runOffsiteBackup({ force: new URL(req.url).searchParams.get("force") === "1" });
    return NextResponse.json(result, { status: result.status === "failed" ? 500 : 200 });
  } catch (err) {
    console.error("[cron/offsite-backup-weekly] failed", err);
    return NextResponse.json({ status: "failed", error: "state_unavailable" }, { status: 500 });
  }
}
