import { NextResponse } from "next/server";

import type { CronScheduledGateResult } from "@/lib/cron-bearer";

/** Atgriež JSON atbildi vai `null`, ja drīkst turpināt ar cron darbu. */
export function respondCronScheduledGate(gate: CronScheduledGateResult): NextResponse | null {
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  if ("skipped" in gate) {
    return NextResponse.json({ ok: true, skipped: gate.skipped });
  }
  if ("execute" in gate && gate.execute) {
    return null;
  }
  return NextResponse.json({ error: "invalid_cron_gate" }, { status: 500 });
}