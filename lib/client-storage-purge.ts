/**
 * Proaktīva vecu melnrakstu un keša uzturēšana (bez logout melnrakstu masveida dzēšanas).
 */
import { parseOrderEditsFromLocalStorage } from "@/lib/admin-order-edits-persist";
import { parseWorkspaceSnapshotSavedAtMs } from "@/lib/admin-order-workspace-persist";
import { classifyClientStorageKey } from "@/lib/client-storage-registry";
import { getLocalStorage, parseStorageJson, safeGetItem, safeRemoveItem } from "@/lib/safe-browser-storage";
import { IRISS_ORDER_BACKUP_MAX_AGE_MS } from "@/lib/iriss-order-save-status";

export const DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const EXTRA_DRAFT_PREFIXES = [
  "provin-admin-workspace-v3-",
  "provin-admin-workspace-backup-v1-",
  "provin-admin-order-edits-v1-",
  "provin-admin-consultation-ws-v1-",
  "provin-admin-consultation-ws-backup-v1-",
  "provin-admin-consultation-edits-v1-",
  "iriss-order-backup:",
] as const;

function isDraftStorageKey(key: string): boolean {
  return classifyClientStorageKey(key) === "draft" || EXTRA_DRAFT_PREFIXES.some((p) => key.startsWith(p));
}

function savedAtMsFromDraftKey(key: string, raw: string, nowMs: number): number | null | 0 {
  if (key.startsWith("provin-admin-order-edits-v1-")) {
    const ms = parseOrderEditsFromLocalStorage(raw).savedAtMs;
    return ms > 0 ? ms : null;
  }
  if (key.startsWith("provin-admin-workspace-v3-") || key.startsWith("provin-admin-consultation-ws-v1-")) {
    const t = parseWorkspaceSnapshotSavedAtMs(raw);
    return t > 0 ? t : null;
  }
  if (key.startsWith("provin-admin-workspace-backup-v1-") || key.startsWith("provin-admin-consultation-ws-backup-v1-")) {
    const list = parseStorageJson(raw, (v) => (Array.isArray(v) ? v : null));
    if (!list?.length) return null;
    let best = 0;
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const at = (item as { savedAt?: unknown }).savedAt;
      if (typeof at === "string") {
        const t = Date.parse(at);
        if (Number.isFinite(t)) best = Math.max(best, t);
      }
    }
    return best > 0 ? best : null;
  }
  if (key.startsWith("iriss-order-backup:")) {
    const parsed = parseStorageJson(raw, (v) => v);
    if (!parsed || typeof parsed !== "object") return null;
    const at = (parsed as { at?: unknown }).at;
    if (typeof at !== "string") return null;
    const t = Date.parse(at);
    if (!Number.isFinite(t)) return null;
    if (nowMs - t > IRISS_ORDER_BACKUP_MAX_AGE_MS) return 0;
    return t;
  }
  return null;
}

export type PurgeStaleResult = { removed: number; scanned: number };

/** Dzēš melnrakstus vecākus par `maxAgeMs` (noklusējums 30 d), ja atpazīst `savedAt`. */
export function purgeStaleDraftStorage(nowMs = Date.now(), maxAgeMs = DRAFT_MAX_AGE_MS): PurgeStaleResult {
  const storage = getLocalStorage();
  if (!storage) return { removed: 0, scanned: 0 };
  let removed = 0;
  let scanned = 0;
  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k) keys.push(k);
    }
  } catch {
    return { removed: 0, scanned: 0 };
  }

  for (const key of keys) {
    if (!isDraftStorageKey(key)) continue;
    scanned++;
    const raw = safeGetItem(storage, key);
    if (!raw) continue;
    const savedAtMs = savedAtMsFromDraftKey(key, raw, nowMs);
    if (savedAtMs === 0 || (savedAtMs !== null && nowMs - savedAtMs > maxAgeMs)) {
      safeRemoveItem(storage, key);
      removed++;
    }
  }
  return { removed, scanned };
}