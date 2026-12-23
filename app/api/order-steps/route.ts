import { NextResponse } from "next/server";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { parseOrderSteps } from "@/lib/order-steps";
import { recordOrderSteps } from "@/lib/order-steps-store";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 10;

/** Pasūtīšanas soļu skaitītājs. Pieņem tikai soļu nosaukumus; viss cits ķermenī tiek ignorēts. */
export async function POST(req: Request) {
  const done = () => new NextResponse(null, { status: 204 });
  const rl = await checkRateLimit(`order-steps:${getClientIpFromRequest(req)}`, 30, 10 * 60 * 1000);
  if (!rl.ok) return done();
  await recordOrderSteps(parseOrderSteps(await req.json().catch(() => null)));
  return done();
}
