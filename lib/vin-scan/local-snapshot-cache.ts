import { getLocalStorage, parseStorageJson, safeGetItem, safeRemoveItem, safeSetItem } from "@/lib/safe-browser-storage";

export const VIN_SCAN_SNAPSHOT_PREFIX = "provin-vin-scan-v2:";
export const VIN_SCAN_SNAPSHOT_MAX_KEYS = 48;
export const VIN_SCAN_SNAPSHOT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
export const VIN_SCAN_SNAPSHOT_INDEX_KEY = "provin-vin-scan-v2-index";

type VinScanIndexRow = { vin: string; at: number };

function cacheKey(vin: string): string {
  return `${VIN_SCAN_SNAPSHOT_PREFIX}${vin}`;
}

function readIndex(storage: Storage): VinScanIndexRow[] {
  const raw = safeGetItem(storage, VIN_SCAN_SNAPSHOT_INDEX_KEY);
  return (
    parseStorageJson(raw, (v) => {
      if (!Array.isArray(v)) return null;
      const out: VinScanIndexRow[] = [];
      for (const row of v) {
        if (!row || typeof row !== "object") continue;
        const o = row as { vin?: unknown; at?: unknown };
        if (typeof o.vin !== "string" || typeof o.at !== "number" || !Number.isFinite(o.at)) continue;
        out.push({ vin: o.vin, at: o.at });
      }
      return out;
    }) ?? []
  );
}

function writeIndex(storage: Storage, rows: VinScanIndexRow[]): void {
  const trimmed = rows
    .sort((a, b) => b.at - a.at)
    .slice(0, VIN_SCAN_SNAPSHOT_MAX_KEYS);
  safeSetItem(storage, VIN_SCAN_SNAPSHOT_INDEX_KEY, JSON.stringify(trimmed));
}

function evictVinScanCache(storage: Storage, nowMs: number): void {
  const index = readIndex(storage);
  const keep = new Set<string>();
  const nextIndex: VinScanIndexRow[] = [];
  for (const row of index.sort((a, b) => b.at - a.at)) {
    if (nextIndex.length >= VIN_SCAN_SNAPSHOT_MAX_KEYS) {
      safeRemoveItem(storage, cacheKey(row.vin));
      continue;
    }
    if (nowMs - row.at > VIN_SCAN_SNAPSHOT_MAX_AGE_MS) {
      safeRemoveItem(storage, cacheKey(row.vin));
      continue;
    }
    keep.add(row.vin);
    nextIndex.push(row);
  }
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (!k?.startsWith(VIN_SCAN_SNAPSHOT_PREFIX) || k === VIN_SCAN_SNAPSHOT_INDEX_KEY) continue;
    const vin = k.slice(VIN_SCAN_SNAPSHOT_PREFIX.length);
    if (!keep.has(vin)) safeRemoveItem(storage, k);
  }
  writeIndex(storage, nextIndex);
}

export function vinScanSnapshotCacheKey(vin: string): string {
  return cacheKey(vin);
}

export function readVinScanSnapshotCache<T>(vin: string): T | null {
  const storage = getLocalStorage();
  if (!storage || !vin) return null;
  const raw = safeGetItem(storage, cacheKey(vin));
  if (!raw) return null;
  const row = readIndex(storage).find((r) => r.vin === vin);
  if (row && Date.now() - row.at > VIN_SCAN_SNAPSHOT_MAX_AGE_MS) {
    safeRemoveItem(storage, cacheKey(vin));
    return null;
  }
  const parsed = parseStorageJson(raw, (v) => (v !== null && typeof v === "object" && !Array.isArray(v) ? v : null));
  return parsed as T | null;
}

export function writeVinScanSnapshotCache(vin: string, snapshot: unknown): boolean {
  const storage = getLocalStorage();
  if (!storage || !vin) return false;
  const nowMs = Date.now();
  evictVinScanCache(storage, nowMs);
  const payload = JSON.stringify(snapshot);
  if (!safeSetItem(storage, cacheKey(vin), payload, { maxChars: 400_000 })) return false;
  const index = readIndex(storage).filter((r) => r.vin !== vin);
  index.unshift({ vin, at: nowMs });
  writeIndex(storage, index);
  return true;
}