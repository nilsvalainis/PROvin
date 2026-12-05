import "server-only";

import type { AdminOrderDetail, AdminOrderRow } from "@/lib/admin-orders";
import { createModuleLruCache } from "@/lib/module-lru-cache";

/** Stripe Checkout session meta — pietiek PATCH/AI guard validācijai bez pilna retrieve. */
export type StripeCheckoutSessionMeta = {
  id: string;
  paymentStatus: string;
  checkoutLine?: AdminOrderRow["checkoutLine"];
  isDemo?: boolean;
};

const PAID_LIST_TTL_MS = Math.max(
  15_000,
  Number.parseInt(process.env.ADMIN_STRIPE_PAID_LIST_CACHE_TTL_MS ?? "15000", 10) || 15_000,
);
const DETAIL_TTL_MS = Math.max(
  30_000,
  Number.parseInt(process.env.ADMIN_STRIPE_DETAIL_CACHE_TTL_MS ?? "300000", 10) || 300_000,
);

const STRIPE_CACHE_MAX_SESSIONS = 800;

let paidListCache: { at: number; value: AdminOrderRow[] } | null = null;
let paidListInflight: Promise<AdminOrderRow[]> | null = null;

const detailCache = createModuleLruCache<AdminOrderDetail>(STRIPE_CACHE_MAX_SESSIONS);
const detailInflight = new Map<string, Promise<AdminOrderDetail | null>>();

const metaCache = createModuleLruCache<StripeCheckoutSessionMeta>(STRIPE_CACHE_MAX_SESSIONS);

function isFreshPaidList(entry: { at: number } | null): entry is { at: number; value: AdminOrderRow[] } {
  return entry != null && Date.now() - entry.at < PAID_LIST_TTL_MS;
}

export function invalidateStripePaidListCache(): void {
  paidListCache = null;
  paidListInflight = null;
}

export function invalidateStripeSessionCache(sessionId: string): void {
  detailCache.delete(sessionId);
  detailInflight.delete(sessionId);
  metaCache.delete(sessionId);
}

export async function getCachedPaidCheckoutSessions(
  fetcher: () => Promise<AdminOrderRow[]>,
): Promise<AdminOrderRow[]> {
  if (isFreshPaidList(paidListCache)) return paidListCache.value;

  if (paidListInflight) return paidListInflight;

  paidListInflight = fetcher()
    .then((rows) => {
      const at = Date.now();
      paidListCache = { at, value: rows };
      for (const row of rows) {
        metaCache.set(
          row.id,
          {
            id: row.id,
            paymentStatus: row.paymentStatus ?? "paid",
            checkoutLine: row.checkoutLine,
            isDemo: row.isDemo,
          },
          DETAIL_TTL_MS,
          at,
        );
      }
      return rows;
    })
    .finally(() => {
      paidListInflight = null;
    });

  return paidListInflight;
}

export async function getCachedCheckoutSessionDetail(
  sessionId: string,
  fetcher: () => Promise<AdminOrderDetail | null>,
): Promise<AdminOrderDetail | null> {
  const cached = detailCache.getFresh(sessionId);
  if (cached) return cached;

  const inflight = detailInflight.get(sessionId);
  if (inflight) return inflight;

  const promise = fetcher().then((detail) => {
    if (detail) {
      const at = Date.now();
      detailCache.set(sessionId, detail, DETAIL_TTL_MS, at);
      metaCache.set(
        sessionId,
        {
          id: detail.id,
          paymentStatus: detail.paymentStatus ?? "paid",
          checkoutLine: detail.checkoutLine,
          isDemo: detail.isDemo,
        },
        DETAIL_TTL_MS,
        at,
      );
    }
    return detail;
  }).finally(() => {
    detailInflight.delete(sessionId);
  });

  detailInflight.set(sessionId, promise);
  return promise;
}

/** Vieglāka sesijas pārbaude — izmanto kešu vai gaida detail fetcher. */
export async function getStripeCheckoutSessionMeta(
  sessionId: string,
  fetcher: () => Promise<AdminOrderDetail | null>,
): Promise<StripeCheckoutSessionMeta | null> {
  const cachedMeta = metaCache.getFresh(sessionId);
  if (cachedMeta) return cachedMeta;

  const detail = await getCachedCheckoutSessionDetail(sessionId, fetcher);
  if (!detail) return null;

  return {
    id: detail.id,
    paymentStatus: detail.paymentStatus ?? "paid",
    checkoutLine: detail.checkoutLine,
    isDemo: detail.isDemo,
  };
}