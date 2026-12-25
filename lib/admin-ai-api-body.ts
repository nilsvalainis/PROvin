import "server-only";

import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { strFromBody } from "@/lib/admin-ai-operator-notes";
import { parseAiModelTier } from "@/lib/ai-admin-model-tier";
import { parseCommentBreadth } from "@/lib/ai-comment-breadth";
import type { AiOrderContextInput } from "@/lib/admin-ai-order-context";
import { withoutUnreviewedPhotoText } from "@/lib/listing-photo-review";

export function parseAiOrderContextFromBody(
  b: Record<string, unknown>,
  sourceBlocks: WorkspaceSourceBlocks,
  /**
   * `photoTextReviewed`: foto lauka tekstu apstiprinājis cilvēks (`readPhotoTextReviewed`). Noklusējums - nē, tad AI to
   * nesaņem. Šo bloku kopiju nedrīkst saglabāt pasūtījumā.
   */
  opts: { photoTextReviewed?: boolean } = {},
): AiOrderContextInput {
  return {
    sessionId: strFromBody(b.sessionId).trim(),
    vin: strFromBody(b.vin).trim() || null,
    listingUrl: strFromBody(b.listingUrl).trim() || null,
    customerName: strFromBody(b.customerName).trim() || null,
    notes: strFromBody(b.notes).trim() || null,
    sourceBlocks: withoutUnreviewedPhotoText(sourceBlocks, opts.photoTextReviewed === true),
    irissSummary: strFromBody(b.iriss),
    inspectionPlan: strFromBody(b.apskatesPlāns),
    technicalRiskAnalysis: strFromBody(b.tehniskoRiskuAnalize),
    priceFit: strFromBody(b.cenasAtbilstiba),
    extraSellerName: strFromBody(b.extraSellerName),
    internalComment: strFromBody(b.internalComment),
    mileageComment: strFromBody(b.mileageComment),
    sourcesComparisonComment: strFromBody(b.sourcesComparisonComment),
    operatorNotes: strFromBody(b.operatorNotes),
    existingDraftPlain: strFromBody(b.existingDraftPlain),
    modelTier: parseAiModelTier(b.modelTier),
    commentBreadth: parseCommentBreadth(b.commentBreadth),
    ...(b.hideTechnicalRiskCostBands === true ? { hideTechnicalRiskCostBands: true } : {}),
  };
}

export function mergeSourceBlocksFromBody(b: Record<string, unknown>): WorkspaceSourceBlocks {
  return mergeSourceBlocksWithDefaults((b.sourceBlocks ?? {}) as Partial<WorkspaceSourceBlocks>);
}

export function existingDraftPlainFromHtml(html: string | undefined): string {
  return adminRichHtmlToPlainText(html ?? "").trim();
}
