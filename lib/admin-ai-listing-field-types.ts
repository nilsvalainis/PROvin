export const AI_LISTING_COMMENT_FIELDS = ["photoAnalysis", "listingSalesContext"] as const;
export type AiListingCommentField = (typeof AI_LISTING_COMMENT_FIELDS)[number];

export function isAiListingCommentField(v: string): v is AiListingCommentField {
  return (AI_LISTING_COMMENT_FIELDS as readonly string[]).includes(v);
}