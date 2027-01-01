/**
 * Bezmaksas sludinājumu vērtējumu rinda. Forma vienmēr ir atvērta (Nils 01.01.2027): garas rindas laikā klientu tikai
 * brīdinām par ilgāku gaidīšanu un blakus piedāvājam auditu un dīlera datus.
 */

/** Tik neatbildētu pieteikumu jau ir rinda. */
export const LISTING_PEEK_QUEUE_BUSY_COUNT = 3;
/** Vai arī vecākais gaida ilgāk par šo. */
export const LISTING_PEEK_QUEUE_BUSY_AGE_MS = 24 * 60 * 60 * 1000;

export type ListingPeekQueueStatus = "new" | "in_progress" | "completed" | "rejected";

/** Same pending split as `/admin/atras-vertesanas` („Gaida atbildi”). */
export function isOpenListingPeekWork(entry: {
  status: ListingPeekQueueStatus | string;
}): boolean {
  return entry.status === "new" || entry.status === "in_progress";
}

export function countOpenListingPeeks(
  entries: ReadonlyArray<{ status: ListingPeekQueueStatus | string }>,
): number {
  let n = 0;
  for (const entry of entries) {
    if (isOpenListingPeekWork(entry)) n += 1;
  }
  return n;
}

/** Vecākā neatbildētā pieteikuma laiks (ISO) vai null. */
export function oldestOpenListingPeekAt(
  entries: ReadonlyArray<{ status: ListingPeekQueueStatus | string; createdAt?: string }>,
): string | null {
  let best: { ms: number; iso: string } | null = null;
  for (const entry of entries) {
    if (!isOpenListingPeekWork(entry) || !entry.createdAt) continue;
    const ms = Date.parse(entry.createdAt);
    if (!Number.isFinite(ms)) continue;
    if (!best || ms < best.ms) best = { ms, iso: entry.createdAt };
  }
  return best?.iso ?? null;
}

/** Vai klientu brīdināt, ka atbilde var pienākt pēc vairākām dienām. */
export function isListingPeekQueueBusy(
  entries: ReadonlyArray<{ status: ListingPeekQueueStatus | string; createdAt?: string }>,
  now: number = Date.now(),
): boolean {
  if (countOpenListingPeeks(entries) >= LISTING_PEEK_QUEUE_BUSY_COUNT) return true;
  const oldest = oldestOpenListingPeekAt(entries);
  return oldest !== null && now - Date.parse(oldest) > LISTING_PEEK_QUEUE_BUSY_AGE_MS;
}
