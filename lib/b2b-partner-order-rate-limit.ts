import { NextResponse } from "next/server";

import { checkRateLimit } from "@/lib/rate-limit";

/**
 * Partnera pasūtījumi (pa vienam un sarakstā) kopā: 80 pieprasījumi 10 minūtēs uz partnera kontu, nevis IP -
 * viena dīlera darbinieki aiz viena NAT viens otram netraucē, un saraksts ar 20 VIN ir viens pieprasījums.
 * Aptur tikai skriptu vai iestrēgušu atkārtojumu; kredītus joprojām sargā maks.
 */
export const B2B_PARTNER_ORDER_RATE_MAX = 80;
export const B2B_PARTNER_ORDER_RATE_WINDOW_MS = 10 * 60 * 1000;

/** 429, ja limits pārsniegts (pirms jebkādas kredīta norakstīšanas), citādi `null`. */
export async function partnerOrderRateLimitResponse(partnerId: string): Promise<NextResponse | null> {
  const rl = await checkRateLimit(`partner-orders:${partnerId}`, B2B_PARTNER_ORDER_RATE_MAX, B2B_PARTNER_ORDER_RATE_WINDOW_MS);
  if (rl.ok) return null;
  return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } });
}
