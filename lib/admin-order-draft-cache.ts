import "server-only";

import type { OrderDraftState } from "@/lib/admin-order-draft-types";

/**
 * Melnrakstu kešs (servera procesa atmiņa).
 *
 * 25.12: kešs dzīvo tikai vienā Vercel instancē - `invalidateOrderDraftCache` iztīra tikai to instanci,
 * kas rakstīja. Tāpēc TTL kešu drīkst lietot TIKAI sarakstiem/kopsavilkumiem (`readOrderDraftCached`).
 * Viena pasūtījuma skats, «lasa-maina-raksta», PDF un sūtīšana lasa svaigi (`readOrderDraftShared`):
 * bez TTL, tikai vienlaicīgie lasījumi tajā pašā instancē dala vienu krātuves pieprasījumu.
 */

type CacheEntry = { at: number; value: OrderDraftState | null };

const DRAFT_TTL_MS = Math.max(
  5_000,
  Number.parseInt(process.env.ADMIN_ORDER_DRAFT_CACHE_TTL_MS ?? "60000", 10) || 60_000,
);

const draftCache = new Map<string, CacheEntry>();
const draftInflight = new Map<string, Promise<OrderDraftState | null>>();
/** Palielinās pie katras invalidācijas - lasījums, kas sākās pirms ieraksta, kešā vairs neieliek veco vērtību. */
const draftGeneration = new Map<string, number>();
let globalGeneration = 0;

function generationOf(sessionId: string): string {
  return `${globalGeneration}:${draftGeneration.get(sessionId) ?? 0}`;
}

function isFresh(entry: CacheEntry | undefined): entry is CacheEntry {
  return entry != null && Date.now() - entry.at < DRAFT_TTL_MS;
}

export function invalidateOrderDraftCache(sessionId: string): void {
  draftCache.delete(sessionId);
  draftInflight.delete(sessionId);
  draftGeneration.set(sessionId, (draftGeneration.get(sessionId) ?? 0) + 1);
}

export function invalidateAllOrderDraftCache(): void {
  draftCache.clear();
  draftInflight.clear();
  draftGeneration.clear();
  globalGeneration += 1;
}

function startFetch(
  sessionId: string,
  fetcher: () => Promise<OrderDraftState | null>,
): Promise<OrderDraftState | null> {
  const gen = generationOf(sessionId);
  const promise = fetcher()
    .then((value) => {
      if (generationOf(sessionId) === gen) draftCache.set(sessionId, { at: Date.now(), value });
      return value;
    })
    .finally(() => {
      if (draftInflight.get(sessionId) === promise) draftInflight.delete(sessionId);
    });
  draftInflight.set(sessionId, promise);
  return promise;
}

/** Svaigs lasījums: TTL kešu neizmanto; pievienojas tikai jau notiekošam tās pašas instances lasījumam. */
export async function readOrderDraftShared(
  sessionId: string,
  fetcher: () => Promise<OrderDraftState | null>,
): Promise<OrderDraftState | null> {
  const inflight = draftInflight.get(sessionId);
  if (inflight) return inflight;
  return startFetch(sessionId, fetcher);
}

/** Saraksta lasījums: līdz TTL (60 s) vecs melnraksts pieļaujams (citas instances ieraksts var nebūt redzams). */
export async function readOrderDraftCached(
  sessionId: string,
  fetcher: () => Promise<OrderDraftState | null>,
): Promise<OrderDraftState | null> {
  const cached = draftCache.get(sessionId);
  if (isFresh(cached)) return cached.value;

  const inflight = draftInflight.get(sessionId);
  if (inflight) return inflight;

  return startFetch(sessionId, fetcher);
}
