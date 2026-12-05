/**
 * Mazs moduļa līmeņa kešs serverless instancei: TTL + LRU griests pie piekļuves.
 * Nav setInterval; nav ārēju atkarību.
 */

export type ModuleLruCache<T> = {
  getFresh: (key: string, now?: number) => T | undefined;
  set: (key: string, value: T, ttlMs: number, now?: number) => void;
  delete: (key: string) => void;
  clear: () => void;
  size: () => number;
};

type Entry<T> = { value: T; at: number; expiresAt: number };

export function createModuleLruCache<T>(maxEntries: number): ModuleLruCache<T> {
  const map = new Map<string, Entry<T>>();

  function dropExpired(now: number): void {
    for (const [key, entry] of map) {
      if (now >= entry.expiresAt) map.delete(key);
    }
  }

  function trimSize(): void {
    while (map.size > maxEntries) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  }

  function touch(key: string, entry: Entry<T>): void {
    map.delete(key);
    map.set(key, entry);
  }

  return {
    getFresh(key, now = Date.now()) {
      dropExpired(now);
      const entry = map.get(key);
      if (!entry || now >= entry.expiresAt) {
        if (entry) map.delete(key);
        return undefined;
      }
      touch(key, entry);
      return entry.value;
    },
    set(key, value, ttlMs, now = Date.now()) {
      const safeTtl = Math.max(1, ttlMs);
      dropExpired(now);
      map.delete(key);
      map.set(key, { value, at: now, expiresAt: now + safeTtl });
      trimSize();
    },
    delete(key) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
    size() {
      return map.size;
    },
  };
}