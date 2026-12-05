/**
 * Droša piekļuve pārlūka krātuvei (SSR, iOS privātais režīms, kvota).
 * Neuzspiež jaunu JSON aploksni — lasa/ raksta esošos stringus.
 */

export type BrowserStorageSlot = Pick<Storage, "getItem" | "setItem"> & Partial<Pick<Storage, "removeItem">>;

export const DEFAULT_STORAGE_MAX_CHARS = 2_500_000;

export function isQuotaExceededError(e: unknown): boolean {
  if (!(e instanceof DOMException)) return false;
  return e.code === 22 || e.code === 1014 || e.name === "QuotaExceededError";
}

function readStorage(prop: "localStorage" | "sessionStorage"): Storage | null {
  if (typeof window !== "undefined") {
    try {
      return window[prop];
    } catch {
      /* ignore */
    }
  }
  try {
    const g = globalThis as { localStorage?: Storage; sessionStorage?: Storage };
    return g[prop] ?? null;
  } catch {
    return null;
  }
}

export function getLocalStorage(): Storage | null {
  return readStorage("localStorage");
}

export function getSessionStorage(): Storage | null {
  return readStorage("sessionStorage");
}

export function safeGetItem(storage: BrowserStorageSlot | Storage | null | undefined, key: string): string | null {
  if (!storage || !key) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetItem(
  storage: BrowserStorageSlot | Storage | null | undefined,
  key: string,
  value: string,
  opts: { maxChars?: number } = {},
): boolean {
  if (!storage || !key) return false;
  const max = opts.maxChars ?? DEFAULT_STORAGE_MAX_CHARS;
  if (value.length > max) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch (e) {
    if (isQuotaExceededError(e)) return false;
    return false;
  }
}

export function safeRemoveItem(storage: BrowserStorageSlot | Storage | null | undefined, key: string): void {
  if (!storage || !key) return;
  try {
    storage.removeItem?.(key);
  } catch {
    /* ignore */
  }
}

/** JSON.parse ar validāciju; nederīgs -> null (nekad nemeta). */
export function parseStorageJson<T>(
  raw: string | null | undefined,
  validate: (value: unknown) => T | null,
): T | null {
  if (!raw?.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed !== null && typeof parsed === "object" && "v" in (parsed as object)) {
      const o = parsed as { v?: unknown; payload?: unknown; data?: unknown };
      const inner = o.payload !== undefined ? o.payload : o.data !== undefined ? o.data : parsed;
      const fromInner = validate(inner);
      if (fromInner !== null) return fromInner;
    }
    return validate(parsed);
  } catch {
    return null;
  }
}

export function stringifyStorageJson(
  value: unknown,
  opts: { maxChars?: number; schemaVersion?: number } = {},
): string | null {
  try {
    const body =
      typeof opts.schemaVersion === "number" ?
        JSON.stringify({ v: opts.schemaVersion, payload: value })
      : JSON.stringify(value);
    const max = opts.maxChars ?? DEFAULT_STORAGE_MAX_CHARS;
    if (body.length > max) return null;
    return body;
  } catch {
    return null;
  }
}

export function parseJsonArray<T>(
  raw: string | null | undefined,
  mapItem: (item: unknown) => T | null,
  maxItems: number,
): T[] {
  const arr = parseStorageJson(raw, (v) => (Array.isArray(v) ? v : null));
  if (!arr) return [];
  const out: T[] = [];
  for (const item of arr) {
    const mapped = mapItem(item);
    if (mapped !== null) out.push(mapped);
    if (out.length >= maxItems) break;
  }
  return out;
}