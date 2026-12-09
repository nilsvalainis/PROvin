import { checkRateLimit, type RateLimitResult } from "@/lib/rate-limit";

/** Dāsns: ~4 pilni bulk (20 VIN) vai daudz vienību + atkārtojumi 10 min logā. */
export const B2B_PARTNER_ORDER_RATE_MAX = 80;
export const B2B_PARTNER_ORDER_RATE_WINDOW_MS = 10 * 60 * 1000;

export function b2bPartnerOrderRateLimitKey(partnerId: string): string {
  return `partner-orders:${partnerId}`;
}

export async function checkB2bPartnerOrderRateLimit(partnerId: string): Promise<RateLimitResult> {
  return checkRateLimit(
    b2bPartnerOrderRateLimitKey(partnerId),
    B2B_PARTNER_ORDER_RATE_MAX,
    B2B_PARTNER_ORDER_RATE_WINDOW_MS,
  );
}