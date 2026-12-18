import { checkRateLimit, type RateLimitResult } from "@/lib/rate-limit";
import type { B2bDemoSession } from "@/lib/b2b-demo-types";

/** Demo rakstīšana: dāsns limits aktīvai sesijai (nav īstu pirkumu). */
export const B2B_DEMO_WRITE_RATE_MAX = 60;
export const B2B_DEMO_WRITE_RATE_WINDOW_MS = 10 * 60 * 1000;

export function b2bDemoWriteRateLimitKey(session: B2bDemoSession): string {
  return `b2b-demo-write:${session.tenantId}:${session.userId}`;
}

export async function checkB2bDemoWriteRateLimit(session: B2bDemoSession): Promise<RateLimitResult> {
  return checkRateLimit(b2bDemoWriteRateLimitKey(session), B2B_DEMO_WRITE_RATE_MAX, B2B_DEMO_WRITE_RATE_WINDOW_MS);
}