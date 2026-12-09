import "server-only";

import { invalidateStripePaidListCache, invalidateStripeSessionCache } from "@/lib/admin-stripe-cache";
import { invalidateUnpaidCheckoutListCache } from "@/lib/admin-unpaid-orders";

/** Tikai admin kešu dzēšana pēc Stripe checkout sesijas mainīšanās (webhook, bez biznesa loģikas). */
export function invalidateAdminOrderCachesAfterStripeCheckout(sessionId: string | null | undefined): void {
  const id = typeof sessionId === "string" ? sessionId.trim() : "";
  if (id) invalidateStripeSessionCache(id);
  invalidateStripePaidListCache();
  invalidateUnpaidCheckoutListCache();
}