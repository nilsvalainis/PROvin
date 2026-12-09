import type { AdminBadgeCounts } from "@/lib/admin-badge-counts";
import { loadAdminBadgeCounts } from "@/lib/admin-badge-counts";

const TTL_MS = 25_000;
const MAX_ENTRIES = 32;

type CacheEntry = { atMs: number; counts: AdminBadgeCounts };

const cacheByAdminKey = new Map<string, CacheEntry>();

function pruneBadgeCache(nowMs: number) {
  if (cacheByAdminKey.size <= MAX_ENTRIES) return;
  for (const [key, entry] of cacheByAdminKey) {
    if (nowMs - entry.atMs > TTL_MS) cacheByAdminKey.delete(key);
  }
  while (cacheByAdminKey.size > MAX_ENTRIES) {
    const oldest = cacheByAdminKey.keys().next().value as string | undefined;
    if (!oldest) break;
    cacheByAdminKey.delete(oldest);
  }
}

/**
 * Īss processa kešs (25 s) vienam adminam: mazāk Blob lasījumu, ja vairākas cilnes
 * vai polling ātrāk par HTTP `max-age=30`.
 */
export async function loadAdminBadgeCountsCached(adminKey: string): Promise<AdminBadgeCounts> {
  const key = adminKey.trim();
  if (!key) return loadAdminBadgeCounts();

  const nowMs = Date.now();
  const hit = cacheByAdminKey.get(key);
  if (hit && nowMs - hit.atMs < TTL_MS) return hit.counts;

  const counts = await loadAdminBadgeCounts();
  cacheByAdminKey.set(key, { atMs: nowMs, counts });
  pruneBadgeCache(nowMs);
  return counts;
}

/** Tikai testiem. */
export function resetAdminBadgeCountsCacheForTests() {
  cacheByAdminKey.clear();
}