import { checkRateLimit, type RateLimitResult } from "@/lib/rate-limit";

/** Worker aptauja ~2-10 s; dāsns kopējais Bearer koplietots limits. */
export const IRISS_AIVARS_API_RATE_MAX = 300;
export const IRISS_AIVARS_API_RATE_WINDOW_MS = 60 * 1000;

const KEY = "iriss-aivars-api:bearer";

export async function checkIrissAivarsApiRateLimit(): Promise<RateLimitResult> {
  return checkRateLimit(KEY, IRISS_AIVARS_API_RATE_MAX, IRISS_AIVARS_API_RATE_WINDOW_MS);
}