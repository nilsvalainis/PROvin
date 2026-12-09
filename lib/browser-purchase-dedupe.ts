/**
 * Pārlūka pirkuma konversiju dedupe (Google Ads, Meta Pixel) ar TTL.
 * localStorage ir kopīgs starp cilnēm; sessionStorage dedupe atstāts novecojušam ierakstam.
 */

/** Atbilst `/paldies` httpOnly sesijas sīkdatnes derīgumam (7 d.). */
export const BROWSER_PURCHASE_DEDUPE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const RECORD_PREFIX = "t:";

export function parsePurchaseDedupeRecord(raw: string | null, nowMs: number, ttlMs = BROWSER_PURCHASE_DEDUPE_TTL_MS): boolean {
  if (!raw) return false;
  if (raw === "1") return true;
  if (!raw.startsWith(RECORD_PREFIX)) return false;
  const firedAt = Number(raw.slice(RECORD_PREFIX.length));
  if (!Number.isFinite(firedAt) || firedAt <= 0) return false;
  return nowMs - firedAt < ttlMs;
}

export function formatPurchaseDedupeRecord(nowMs: number): string {
  return `${RECORD_PREFIX}${nowMs}`;
}

export function hasPurchaseConversionFired(
  storage: Pick<Storage, "getItem"> | null | undefined,
  key: string,
  nowMs = Date.now(),
  ttlMs = BROWSER_PURCHASE_DEDUPE_TTL_MS,
): boolean {
  if (!storage) return false;
  try {
    return parsePurchaseDedupeRecord(storage.getItem(key), nowMs, ttlMs);
  } catch {
    return false;
  }
}

export function markPurchaseConversionFired(
  storage: Pick<Storage, "setItem"> | null | undefined,
  key: string,
  nowMs = Date.now(),
): void {
  if (!storage) return;
  try {
    storage.setItem(key, formatPurchaseDedupeRecord(nowMs));
  } catch {
    /* ignore quota / private mode */
  }
}