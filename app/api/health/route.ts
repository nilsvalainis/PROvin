import { NextResponse } from "next/server";

import { buildHealthResponseBody } from "@/lib/health-response";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PER_WINDOW = 60;
const WINDOW_MS = 60_000;

const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET(req: Request) {
  const ip = getClientIpFromRequest(req);
  const rl = await checkRateLimit(`health:${ip}`, MAX_PER_WINDOW, WINDOW_MS);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "rate_limited" },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(rl.retryAfterSec) } },
    );
  }
  return NextResponse.json(buildHealthResponseBody(), { headers: NO_STORE });
}