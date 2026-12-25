/**
 * Admin: AI — avota bloka „Komentāri” ģenerēšana (tikai DEMO pasūtījumi).
 */
import { NextResponse } from "next/server";
import { nextJsonWithAiUsage } from "@/lib/admin-ai-route-response";

import { getAdminSession } from "@/lib/admin-auth";
import { assertAiAllowedForSession } from "@/lib/admin-ai-demo-guard";
import { hasAnyAdminAiProviderKey } from "@/lib/admin-ai-dispatch";
import {
  generateSourceCommentWithAi,
  isAiSourceCommentBlockKey,
} from "@/lib/admin-ai-source-comment";
import { withoutUnreviewedPhotoText } from "@/lib/listing-photo-review";
import { mergeSourceBlocksFromBody } from "@/lib/admin-ai-api-body";
import { parseAiModelTier } from "@/lib/ai-admin-model-tier";
import { parseCommentBreadth } from "@/lib/ai-comment-breadth";
import {
  isAiSourceCommentTargetField,
  sourceBlockCommentsPlainForAi,
} from "@/lib/admin-source-comment-blocks";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";

export const maxDuration = 300;
export const runtime = "nodejs";

type BodyShape = {
  sessionId?: unknown;
  blockKey?: unknown;
  vin?: unknown;
  listingUrl?: unknown;
  customerName?: unknown;
  notes?: unknown;
  sourceBlocks?: unknown;
  iriss?: unknown;
  apskatesPlāns?: unknown;
  tehniskoRiskuAnalize?: unknown;
  cenasAtbilstiba?: unknown;
  internalComment?: unknown;
  mileageComment?: unknown;
  sourcesComparisonComment?: unknown;
  operatorNotes?: unknown;
  existingDraftPlain?: unknown;
  citiAvotiSectionIndex?: unknown;
  targetField?: unknown;
  modelTier?: unknown;
  commentBreadth?: unknown;
  checkoutLine?: unknown;
  amountTotalCents?: unknown;
  isolateDealerComments?: unknown;
};

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

export async function POST(req: Request) {
  const ok = await getAdminSession();
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  if (!hasAnyAdminAiProviderKey()) {
    return NextResponse.json({ error: "missing_ai_key" }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const b = body as BodyShape;
  const sessionId = str(b.sessionId).trim();
  const blockKeyRaw = str(b.blockKey).trim();
  if (!isAiSourceCommentBlockKey(blockKeyRaw)) {
    return NextResponse.json({ error: "invalid_block_key" }, { status: 400 });
  }

  const guard = await assertAiAllowedForSession(sessionId);
  if (!guard.ok) {
    return NextResponse.json(
      { error: guard.error, ...(guard.detail ? { detail: guard.detail } : {}) },
      { status: guard.status },
    );
  }

  const sourceBlocks = withoutUnreviewedPhotoText(mergeSourceBlocksFromBody(b), false);
  const citiAvotiSectionIndex =
    typeof b.citiAvotiSectionIndex === "number" && Number.isInteger(b.citiAvotiSectionIndex) ?
      Math.max(0, b.citiAvotiSectionIndex)
    : undefined;
  const targetFieldRaw = str(b.targetField).trim();
  const targetField = isAiSourceCommentTargetField(targetFieldRaw) ? targetFieldRaw : "comments";
  if (
    (targetField === "serviceHistoryNotes" || targetField === "oilChangeIntervalNotes") &&
    blockKeyRaw !== "auto_records"
  ) {
    return NextResponse.json({ error: "invalid_target_field" }, { status: 400 });
  }
  const existingDraftPlain =
    str(b.existingDraftPlain).trim() ||
    adminRichHtmlToPlainText(
      sourceBlockCommentsPlainForAi(blockKeyRaw, sourceBlocks, citiAvotiSectionIndex, targetField),
    ).trim();

  try {
    return await nextJsonWithAiUsage(() => generateSourceCommentWithAi({
      sessionId,
      blockKey: blockKeyRaw,
      citiAvotiSectionIndex,
      targetField,
      vin: str(b.vin).trim() || null,
      listingUrl: str(b.listingUrl).trim() || null,
      customerName: str(b.customerName).trim() || null,
      notes: str(b.notes).trim() || null,
      sourceBlocks,
      iriss: str(b.iriss),
      apskatesPlāns: str(b.apskatesPlāns),
      tehniskoRiskuAnalize: str(b.tehniskoRiskuAnalize),
      cenasAtbilstiba: str(b.cenasAtbilstiba),
      internalComment: str(b.internalComment),
      mileageComment: str(b.mileageComment),
      sourcesComparisonComment: str(b.sourcesComparisonComment),
      operatorNotes: str(b.operatorNotes),
      existingDraftPlain,
      modelTier: parseAiModelTier(b.modelTier),
      commentBreadth: parseCommentBreadth(b.commentBreadth),
      checkoutLine: str(b.checkoutLine).trim() || null,
      amountTotalCents:
        typeof b.amountTotalCents === "number" && Number.isFinite(b.amountTotalCents)
          ? b.amountTotalCents
          : null,
      isolateDealerComments:
        typeof b.isolateDealerComments === "boolean" ? b.isolateDealerComments : null,
    }));
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    if (msg === "empty_source_data") {
      return NextResponse.json({ error: "empty_source_data" }, { status: 400 });
    }
    console.error("[ai/source-comment]", blockKeyRaw, targetField, msg);
    return NextResponse.json({ error: "generation_failed", detail: msg }, { status: 502 });
  }
}
