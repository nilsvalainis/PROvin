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
import { readOrderVinIndex } from "@/lib/order-vin-index-store";

export async function loadListingPeekConversionStats(): Promise<ListingPeekConversionStats> {
  try {
    const [peeks, paid] = await Promise.all([
      listListingPeeks(500),
      listPaidCheckoutSessions().catch((err) => {
        console.warn("[listing-peek-conversion] paid sessions failed", err);
        return [];
      }),
    ]);
    let indexDoc: Awaited<ReturnType<typeof readOrderVinIndex>> | null = null;
    if (isOrderVinIndexReadEnabled()) {
      const doc = await readOrderVinIndex().catch(() => null);
      if (doc && Object.keys(doc.paidContact).length > 0) indexDoc = doc;
    }
    const paidIdsNeedingDraft = indexDoc
      ? paid.filter((r) => !indexDoc.paidContact[r.id]).map((r) => r.id)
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
        const indexed = indexDoc?.paidContact[row.id];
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
