import "server-only";

import { sourceBlocksAreBev } from "@/lib/vehicle-bev-blocks";
import { getAuditResultColor } from "@/lib/admin-audit-result-color-store";
import { readOrderDraftForList } from "@/lib/admin-order-draft-store";
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { analyzeCommentDataDensity } from "@/lib/ai-comment-length-budget";
import { readDealerDataJob } from "@/lib/dealer-data-job-store";
import { collectSourceBlockTexts, computeDealerReviewScore } from "@/lib/dealer-review-score";
import { printableDealerServiceWorks } from "@/lib/pdf-dealer-service-visits";
import { computeProvinAlertBannersFromWorkspace } from "@/lib/provin-alert-banners";
import { readOrderClientMarks } from "@/lib/order-client-marks-store";
import {
  adminNoteMentionsComplaint,
  scoreReviewLikelihood,
  type ReviewLikelihood,
  type ReviewQueueProduct,
} from "@/lib/review-queue";

/** Bildes visos avotu blokos (fotogrupas). */
function countWorkspacePhotos(blocks: WorkspaceSourceBlocks): number {
  let n = 0;
  for (const block of Object.values(blocks as Record<string, unknown>)) {
    const groups = (block as { photoGroups?: unknown } | null)?.photoGroups;
    if (!Array.isArray(groups)) continue;
    for (const g of groups) {
      const photos = (g as { photos?: unknown } | null)?.photos;
      if (Array.isArray(photos)) n += photos.length;
    }
  }
  return n;
}

export type ReviewQueueScore = ReviewLikelihood & {
  /** Sūdzība (atzīme vai admina piezīme) vai atmaksa - sarakstā nerāda. */
  excluded: boolean;
};

/** Labas atsauksmes iespējamība vienam pasūtījumam (lasa melnrakstu, dīlera darbu, krāsu, atzīmes). */
export async function computeReviewQueueScore(sessionId: string, product: ReviewQueueProduct): Promise<ReviewQueueScore> {
  const [draft, job, color, marks] = await Promise.all([
    readOrderDraftForList(sessionId).catch(() => null),
    readDealerDataJob(sessionId).catch(() => null),
    getAuditResultColor(sessionId).catch(() => null),
    readOrderClientMarks(sessionId),
  ]);
  const rawBlocks = draft?.workspace?.sourceBlocks ?? {};
  const blocks = mergeSourceBlocksWithDefaults(rawBlocks);
  const dealerRecords = printableDealerServiceWorks(blocks.auto_records?.serviceWorks ?? []).length;

  let dealerScore: number | null = null;
  if (job) {
    try {
      dealerScore =
        computeDealerReviewScore({
          autoRecords: blocks.auto_records,
          job,
          vin: draft?.orderEdits?.vin ?? null,
          context: {
            auditsPurchased: product === "audit",
            extraTexts: collectSourceBlockTexts(rawBlocks),
            bev: sourceBlocksAreBev(rawBlocks, { vin: draft?.orderEdits?.vin ?? null }),
          },
        }).score ?? null;
    } catch {
      dealerScore = null;
    }
  }

  let mileageRows = 0;
  let sourceCount = 0;
  let redAlerts = 0;
  let yellowAlerts = 0;
  if (product !== "dealer") {
    try {
      const d = analyzeCommentDataDensity(blocks);
      mileageRows = d.mileageRowCount;
      sourceCount = d.sourceCount;
    } catch {
      /* nav kritiski */
    }
    try {
      const alerts = computeProvinAlertBannersFromWorkspace(blocks);
      redAlerts = alerts.filter((a) => a.severity === "red").length;
      yellowAlerts = alerts.filter((a) => a.severity === "yellow").length;
    } catch {
      /* nav kritiski */
    }
  }

  const complaint = Boolean(marks.clientComplaintAt) || adminNoteMentionsComplaint(draft?.orderEdits?.adminNote?.text);
  const refunded = Boolean(job?.refund);
  const res = scoreReviewLikelihood({
    product,
    dealerScore,
    dealerRecords,
    mileageRows,
    sourceCount,
    redAlerts,
    yellowAlerts,
    photoCount: countWorkspacePhotos(blocks),
    resultColor: color ?? null,
    positive: Boolean(marks.clientPositiveAt),
    complaint,
    refunded,
  });
  return { ...res, excluded: complaint || refunded };
}
