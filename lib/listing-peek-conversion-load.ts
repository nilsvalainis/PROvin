import "server-only";

import { readOrderDraftSummaries } from "@/lib/admin-order-draft-summaries";
import { listPaidCheckoutSessions } from "@/lib/admin-orders";
import {
  buildListingPeekConversionStats,
  emptyListingPeekConversionStats,
  type ListingPeekConversionStats,
} from "@/lib/listing-peek-conversion";
import { isListingPeekRateLimitExempt, listListingPeeks } from "@/lib/listing-peek-store";
import { isOrderVinIndexReadEnabled } from "@/lib/order-vin-index-flag";
import { readPaidContactForOrder } from "@/lib/order-vin-index-store";

export async function loadListingPeekConversionStats(): Promise<ListingPeekConversionStats> {
  try {
    const [peeks, paid] = await Promise.all([
      listListingPeeks(500),
      listPaidCheckoutSessions().catch((err) => {
        console.warn("[listing-peek-conversion] paid sessions failed", err);
        return [];
      }),
    ]);
    const indexedContacts = isOrderVinIndexReadEnabled()
      ? new Map(
          (
            await Promise.all(
              paid.map(async (r) => {
                const c = await readPaidContactForOrder(r.id).catch(() => null);
                return c ? ([r.id, c] as const) : null;
              }),
            )
          ).filter((x): x is [string, NonNullable<Awaited<ReturnType<typeof readPaidContactForOrder>>>] => x != null),
        )
      : null;
    const paidIdsNeedingDraft = indexedContacts
      ? paid.filter((r) => !indexedContacts.has(r.id)).map((r) => r.id)
      : paid.map((r) => r.id);
    const drafts =
      paidIdsNeedingDraft.length > 0
        ? await readOrderDraftSummaries(paidIdsNeedingDraft).catch((err) => {
            console.warn("[listing-peek-conversion] draft summaries failed", err);
            return new Map();
          })
        : new Map();
    return buildListingPeekConversionStats(
      peeks,
      paid.map((row) => {
        const draft = drafts.get(row.id);
        const indexed = indexedContacts?.get(row.id);
        return {
          id: row.id,
          created: row.created,
          amountTotal: row.amountTotal,
          checkoutLine: row.checkoutLine ?? null,
          isDemo: row.isDemo,
          emails: [row.customerEmail, indexed?.customerEmail, draft?.customerEmail],
          phones: [indexed?.customerPhone, draft?.customerPhone],
        };
      }),
      { skipPeek: (p) => isListingPeekRateLimitExempt(p.email, p.phone) },
    );
  } catch (err) {
    console.warn("[listing-peek-conversion] load failed", err);
    return emptyListingPeekConversionStats();
  }
}
