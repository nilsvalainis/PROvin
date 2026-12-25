import "server-only";

import { normalizeFieldPlain, type FieldOriginStamps } from "@/lib/ai-field-origin";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import { hasListingPhotoNoDefectsMark } from "@/lib/admin-listing-photo-comment-presets";
import { FIELD_STAMPS_SINCE_MS, isReviewedPhotoText } from "@/lib/listing-photo-review";

/**
 * Vai pasūtījuma foto lauka tekstu apstiprinājis cilvēks (sk. `isReviewedPhotoText`). Kļūda vai neskaidrība = nē:
 * teksts laukā paliek, tikai AI to nesaņem kā faktu.
 */
export async function readPhotoTextReviewed(
  sessionId: string,
  photoAnalysis: string | null | undefined,
  stamps?: FieldOriginStamps,
): Promise<boolean> {
  const plain = normalizeFieldPlain(adminRichHtmlToPlainText(photoAnalysis ?? ""));
  if (!plain) return false;
  if (hasListingPhotoNoDefectsMark(plain)) return true;
  try {
    const known = stamps ?? (await (await import("@/lib/ai-field-origin-store")).readFieldOriginStamps(sessionId));
    if (known.listing_photo) return isReviewedPhotoText(plain, { stamp: known.listing_photo });
    const { getCachedCheckoutSessionDetail } = await import("@/lib/admin-stripe-cache");
    const { getCheckoutSessionDetail } = await import("@/lib/admin-orders");
    const order = await getCachedCheckoutSessionDetail(sessionId, () => getCheckoutSessionDetail(sessionId));
    const orderCreatedMs = (order?.created ?? 0) * 1000;
    if (orderCreatedMs < FIELD_STAMPS_SINCE_MS) return false;
    const { readBgJobDoc } = await import("@/lib/admin-bg-jobs-core");
    const { adminBgJobStore } = await import("@/lib/admin-bg-jobs-store");
    const doc = await readBgJobDoc(adminBgJobStore, sessionId);
    const aiTexts = doc.jobs.flatMap((j) => (j.scope === "listing_photo" && typeof j.result?.text === "string" ? [j.result.text] : []));
    return isReviewedPhotoText(plain, { aiTexts, orderCreatedMs });
  } catch (e) {
    console.warn("[listing-photo-review] nav nosakāms", { message: (e instanceof Error ? e.message : String(e)).slice(0, 120) });
    return false;
  }
}
