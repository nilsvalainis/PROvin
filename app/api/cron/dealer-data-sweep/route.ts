/**
 * Slaucītājs dīlera datu ielasēm, kuras webhook fona izpilde nepabeidza
 * (funkcija apturēta, deploy vidū, OneAuto pollings pārtrūka).
 * Ik 5 min: OneAuto 202 «apstrādē» atkārto pēc ~3 min, OneAuto 5xx / taimauts («retry_wait») pēc
 * 10 min, 30 min, 2 h, citas kļūdas pēc 30 min (`nextRetryAt`).
 *
 * Env: `ADMIN_DEALER_DATA_CRON_SECRET`.
 */
import { NextResponse } from "next/server";

import { bearerMatchesAnySecret } from "@/lib/cron-bearer";
import { runDealerDataSweepCron } from "@/lib/dealer-data-sweep-cron";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function isAuthorized(req: Request): { ok: true } | { ok: false; status: number; error: string } {
  // Vercel Cron sūta Bearer CRON_SECRET; papildus atbalstām projekta ADMIN_DEALER_DATA_CRON_SECRET.
  const candidates = [
    process.env.ADMIN_DEALER_DATA_CRON_SECRET?.trim() ?? "",
    process.env.CRON_SECRET?.trim() ?? "",
  ].filter(Boolean);
  if (candidates.length === 0) return { ok: false, status: 503, error: "missing_cron_secret" };
  const auth = req.headers.get("authorization")?.trim() ?? "";
  if (!auth) return { ok: false, status: 401, error: "missing_authorization" };
  if (!bearerMatchesAnySecret(auth, candidates)) {
    return { ok: false, status: 403, error: "forbidden" };
  }
  return { ok: true };
}

export async function GET(req: Request) {
  const startedAt = Date.now();
  const gate = isAuthorized(req);
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

  const result = await runDealerDataSweepCron(startedAt);
  if (!result.ok) {
    console.error("[cron/dealer-data-sweep] failed", result.detail);
    return NextResponse.json({ error: result.error, detail: result.detail }, { status: 500 });
  }

  const { ok: _ok, ...body } = result;
  void _ok;
  return NextResponse.json(body);
}