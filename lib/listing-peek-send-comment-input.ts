export const LISTING_PEEK_COMMENT_MIN_LEN = 8;

export type ListingPeekSendOffer = "audits" | "dealer" | "none";

export function parseListingPeekSendCommentInput(raw: {
  id?: unknown;
  comment?: unknown;
  offer?: unknown;
}): { ok: true; id: string; comment: string; offer?: ListingPeekSendOffer } | { ok: false; reason: "invalid" } {
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  const comment = typeof raw.comment === "string" ? raw.comment.trim() : "";
  if (!id || comment.length < LISTING_PEEK_COMMENT_MIN_LEN) {
    return { ok: false, reason: "invalid" };
  }
  const offer = raw.offer === "audits" || raw.offer === "dealer" || raw.offer === "none" ? raw.offer : undefined;
  return { ok: true, id, comment, ...(offer ? { offer } : {}) };
}
