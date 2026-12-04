/**
 * Ātro vērtējumu saraksta servera query (?tab=, ?q=).
 */
export const LISTING_PEEK_Q_MAX = 200;

export const LISTING_PEEK_TAB_IDS = ["pending", "completed", "rejected", "all"] as const;
export type ListingPeekTabId = (typeof LISTING_PEEK_TAB_IDS)[number];

export function parseListingPeekTab(raw: string | null | undefined): ListingPeekTabId {
  const v = (raw ?? "").trim();
  return ((LISTING_PEEK_TAB_IDS as readonly string[]).includes(v) ? v : "pending") as ListingPeekTabId;
}

export function parseListingPeekSearchQuery(raw: string | null | undefined): string {
  return (raw ?? "").trim().slice(0, LISTING_PEEK_Q_MAX);
}