import "server-only";

import { adminGenerateExpertText } from "@/lib/admin-ai-dispatch";
import { AI_LISTING_SALES_CONTEXT_SYSTEM } from "@/lib/admin-ai-prompts";
import { appendAiOperatorNotesSection } from "@/lib/admin-ai-operator-notes";
import { LISTING_PHOTO_NO_DEFECTS_TEXT, isListingPhotoNoDefectsOnly } from "@/lib/admin-listing-photo-comment-presets";
import {
  buildAiCommentGenerationContext,
  type AiOrderContextInput,
} from "@/lib/admin-ai-order-context";
import { LISTING_ANALYSIS_SUBSECTIONS, mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { manualPolishKeptMessage, OWN_NOTES_FAILED_MESSAGE } from "@/lib/ai-field-origin";
import { polishManualField, writeFieldFromOwnNotes } from "@/lib/manual-field-polish";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import { finalizeProvinExpertAiComment } from "@/lib/source-summary-comment-format";

export const AI_LISTING_COMMENT_FIELDS = ["photoAnalysis", "listingSalesContext"] as const;
export type AiListingCommentField = (typeof AI_LISTING_COMMENT_FIELDS)[number];

export function isAiListingCommentField(v: string): v is AiListingCommentField {
  return (AI_LISTING_COMMENT_FIELDS as readonly string[]).includes(v);
}

/** Rāda ✨ poga, ja foto lauks ir tukšs; FLASH MAX tukšu lauku izlaiž jau pirms darba (`shouldSkipFlashMaxJob`). */
export const LISTING_PHOTO_NOT_SEEN_ERROR =
  "Foto analīzi AI pats neraksta. Ieraksti savu tekstu laukā vai ✨ logā (AI to sakārtos) vai spied «Nav vizuālo defektu». Izmēģinājums ar īstām bildēm: ✨ piezīmēs ieraksti «skati bildes».";

export async function generateListingFieldCommentWithAi(
  input: AiOrderContextInput & { field: AiListingCommentField; photoPolishNotes?: string | null; photoOwnNotes?: string | null },
): Promise<string> {
  const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
  const listing = blocks.listing_analysis;

  if (input.field === "photoAnalysis") {
    const current = input.existingDraftPlain ?? adminRichHtmlToPlainText(listing.photoAnalysis).trim();
    // Operators atzīmējis „Nav vizuālo defektu”: fiksēts Nila teksts, modeli neizsauc.
    if (isListingPhotoNoDefectsOnly(current) && !input.photoOwnNotes?.trim()) return LISTING_PHOTO_NO_DEFECTS_TEXT;
    // 27.12 (Nils): ✨ logā ierakstītais ir cilvēka teksts - komentāru raksta no tā, arī ja lauks ir tukšs.
    const own = (input.photoOwnNotes ?? "").trim();
    if (own) {
      const written = await writeFieldFromOwnNotes({ label: LISTING_ANALYSIS_SUBSECTIONS.photoAnalysis, manual: current, notes: own });
      if (!written) throw new Error(OWN_NOTES_FAILED_MESSAGE);
      return written;
    }
    // 27.12 (Nils): ar roku rakstīto noslīpē un sakārto - bildes tam nevajag. 25.12: par neredzētām bildēm klāt neraksta.
    if (current) {
      const polished = await polishManualField({
        label: LISTING_ANALYSIS_SUBSECTIONS.photoAnalysis,
        manual: current,
        operatorNotes: input.photoPolishNotes,
      });
      if (!polished) throw new Error(manualPolishKeptMessage());
      return polished;
    }
    throw new Error(LISTING_PHOTO_NOT_SEEN_ERROR);
  }

  const listingPaste = listing.listingPasteRaw.trim();
  if (!listingPaste) throw new Error("missing_listing_paste");

  const context = await buildAiCommentGenerationContext(input, "summary");
  const existing = input.existingDraftPlain ?? adminRichHtmlToPlainText(listing.listingSalesContext).trim();

  const userPrompt = appendAiOperatorNotesSection(
    `Pasūtījuma ID: ${input.sessionId}

${context}

---

Lauks: ${LISTING_ANALYSIS_SUBSECTIONS.listingSalesContext}
Iekopētais sludinājuma teksts:
${listingPaste}`,
    { operatorNotes: input.operatorNotes, existingDraftPlain: existing },
  );

  const raw = await adminGenerateExpertText({
    modelTier: input.modelTier,
    systemInstruction: AI_LISTING_SALES_CONTEXT_SYSTEM,
    userPrompt,
    temperature: 0.3,
  });
  return finalizeProvinExpertAiComment(raw);
}
