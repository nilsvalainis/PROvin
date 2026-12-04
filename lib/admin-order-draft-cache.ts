import "server-only";

import type { OrderDraftState } from "@/lib/admin-order-draft-types";
import { createModuleLruCache } from "@/lib/module-lru-cache";

const DRAFT_TTL_MS = Math.max(
  5_000,
  Number.parseInt(process.env.ADMIN_ORDER_DRAFT_CACHE_TTL_MS ?? "60000", 10) || 60_000,
);

const DRAFT_CACHE_MAX_SESSIONS = 400;
const draftCache = createModuleLruCache<OrderDraftState | null>(DRAFT_CACHE_MAX_SESSIONS);
const draftInflight = new Map<string, Promise<OrderDraftState | null>>();

export function invalidateOrderDraftCache(sessionId: string): void {
  draftCache.delete(sessionId);
  draftInflight.delete(sessionId);
}

export function invalidateAllOrderDraftCache(): void {
  draftCache.clear();
  draftInflight.clear();
}

export async function readOrderDraftCached(
  sessionId: string,
  fetcher: () => Promise<OrderDraftState | null>,
): Promise<OrderDraftState | null> {
  const cached = draftCache.getFresh(sessionId);
  if (cached !== undefined) return cached;

  const inflight = draftInflight.get(sessionId);
  if (inflight) return inflight;

  const promise = fetcher().then((value) => {
    draftCache.set(sessionId, value, DRAFT_TTL_MS);
    return value;
  }).finally(() => {
    draftInflight.delete(sessionId);
  });

  draftInflight.set(sessionId, promise);
  return promise;
}