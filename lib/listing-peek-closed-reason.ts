/** «Pabeigts» bez nosūtītas atbildes: atļautie iemesli (bez servera atkarībām, lai lietotu arī lapā). */
export const LISTING_PEEK_CLOSED_REASONS = ["answered_elsewhere", "duplicate", "listing_removed", "other"] as const;
export type ListingPeekClosedReason = (typeof LISTING_PEEK_CLOSED_REASONS)[number];

export const LISTING_PEEK_CLOSED_REASON_LABEL: Record<ListingPeekClosedReason, string> = {
  answered_elsewhere: "Atbildēts citā veidā",
  duplicate: "Dublikāts",
  listing_removed: "Sludinājums izņemts",
  other: "Cits iemesls",
};
