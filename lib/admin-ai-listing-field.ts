import "server-only";

import { adminGenerateExpertText } from "@/lib/admin-ai-dispatch";
import {
  AI_LISTING_PHOTO_ANALYSIS_SYSTEM,
  AI_LISTING_SALES_CONTEXT_SYSTEM,
} from "@/lib/admin-ai-prompts";
import { appendAiOperatorNotesSection } from "@/lib/admin-ai-operator-notes";
import {
  LISTING_PHOTO_NO_DEFECTS_TEXT,
  hasListingPhotoNoDefectsMark,
  isListingPhotoNoDefectsOnly,
} from "@/lib/admin-listing-photo-comment-presets";
import {
  buildAiCommentGenerationContext,
  type AiOrderContextInput,
} from "@/lib/admin-ai-order-context";
import { LISTING_ANALYSIS_SUBSECTIONS, mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import { findLostManualSentences, manualTextKeptMessage, withManualAugmentNotes } from "@/lib/ai-field-origin";
import {
  LISTING_PHOTO_MAX_SENTENCES,
  buildListingPhotoShortenPrompt,
  compactListingPhotoText,
  listingPhotoTextFits,
  listingPhotoBodySentences,
} from "@/lib/listing-photo-length";
import { applyProvinReportCopyVocabulary, finalizeProvinExpertAiComment } from "@/lib/source-summary-comment-format";

export const AI_LISTING_COMMENT_FIELDS = ["photoAnalysis", "listingSalesContext"] as const;
export type AiListingCommentField = (typeof AI_LISTING_COMMENT_FIELDS)[number];

export function isAiListingCommentField(v: string): v is AiListingCommentField {
  return (AI_LISTING_COMMENT_FIELDS as readonly string[]).includes(v);
}

/**
 * Foto laukā virsraksta nav: kopīgais formatētājs īsu pirmo teikumu pārvērstu virsrakstā («Uz kreisā sliekšņa ir rūsa»
 * bez punkta), un tas saīsinot pazustu.
 */
function plainPhotoText(raw: string): string {
  return applyProvinReportCopyVocabulary((raw ?? "").replace(/\*\*|__/g, "").trim());
}

export async function generateListingFieldCommentWithAi(
  input: AiOrderContextInput & { field: AiListingCommentField },
): Promise<string> {
  const manual = input.field === "photoAnalysis" ? (input.manualBasePlain ?? "").trim() : "";
  const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
  const listing = blocks.listing_analysis;
  const listingPaste = listing.listingPasteRaw.trim();
  const photoGroups = listing.photoGroups ?? [];
  const photoCount = photoGroups.reduce((n, g) => n + (g.photos?.length ?? 0), 0);

  if (input.field === "listingSalesContext" && !listingPaste) {
    throw new Error("missing_listing_paste");
  }

  if (input.field === "photoAnalysis") {
    const marked =
      input.existingDraftPlain ?? adminRichHtmlToPlainText(listing.photoAnalysis).trim();
    // Operators atzīmējis „Nav vizuālo defektu”: fiksēts Nila teksts, modeli neizsauc.
    if (hasListingPhotoNoDefectsMark(marked)) {
      // 25.12: pie pogas teksta ar roku pierakstīts vēl kaut kas - to neizmet, lauks paliek kā ir.
      if (manual && !isListingPhotoNoDefectsOnly(marked)) throw new Error(manualTextKeptMessage());
      return LISTING_PHOTO_NO_DEFECTS_TEXT;
    }
  }

  const context = await buildAiCommentGenerationContext(input, "summary");
  const fieldLabel =
    input.field === "photoAnalysis"
      ? LISTING_ANALYSIS_SUBSECTIONS.photoAnalysis
      : LISTING_ANALYSIS_SUBSECTIONS.listingSalesContext;

  const focusBlock =
    input.field === "photoAnalysis"
      ? `Lauks: ${fieldLabel}
Foto grupu skaits: ${photoGroups.length}; fotogrāfiju skaits: ${photoCount}.
${photoCount === 0 ? "Pievienoto fotogrāfiju nav — raksti no sludinājuma teksta, saites un pārējiem pasūtījuma datiem. Nesaki, ka esi redzējis konkrētas bildes." : ""}
Iekopētais sludinājuma teksts (ja ir):
${listingPaste || "(tukšs)"}`
      : `Lauks: ${fieldLabel}
Iekopētais sludinājuma teksts:
${listingPaste}`;

  const existing =
    input.existingDraftPlain ??
    adminRichHtmlToPlainText(
      input.field === "photoAnalysis" ? listing.photoAnalysis : listing.listingSalesContext,
    ).trim();

  const userPrompt = appendAiOperatorNotesSection(
    `Pasūtījuma ID: ${input.sessionId}

${context}

---

${focusBlock}`,
    { operatorNotes: input.operatorNotes, existingDraftPlain: existing },
  );

  const systemInstruction =
    input.field === "photoAnalysis"
      ? AI_LISTING_PHOTO_ANALYSIS_SYSTEM
      : AI_LISTING_SALES_CONTEXT_SYSTEM;

  const raw = await adminGenerateExpertText({
    modelTier: input.modelTier,
    systemInstruction,
    userPrompt,
    temperature: 0.3,
  });
  if (input.field !== "photoAnalysis") return finalizeProvinExpertAiComment(raw);
  const text = plainPhotoText(raw);

  // 25.12 (Nils): AI foto analīze 1-2 teikumi, BET ar roku rakstītu / papildinātu tekstu neīsina nekad.
  if (manual) {
    const added = listingPhotoBodySentences(text).length - listingPhotoBodySentences(manual).length;
    if (findLostManualSentences(manual, text).length > 0 || added > LISTING_PHOTO_MAX_SENTENCES) {
      throw new Error(manualTextKeptMessage());
    }
    return text;
  }
  if (listingPhotoTextFits(text)) return compactListingPhotoText(text, null);
  // Vienreiz pārprasa īsāku; ja arī tad par garu vai pazudis atradums - veseli teikumi pēc noteikuma, ne nogriešana.
  let shorter: string | null = null;
  try {
    shorter = plainPhotoText(
      await adminGenerateExpertText({
        modelTier: input.modelTier,
        systemInstruction,
        userPrompt: buildListingPhotoShortenPrompt(text),
        temperature: 0.2,
      }),
    );
  } catch (e) {
    console.warn("[ai/listing-field] foto teksta saīsināšana neizdevās", e instanceof Error ? e.message.slice(0, 120) : "error");
  }
  return compactListingPhotoText(text, shorter);
}

/**
 * Tiešais ✨ maršruts (bez fona darba) pats nezina, vai lauks labots ar roku - to nosaka tas pats nospiedums, ko
 * fona darbi. Nav nospieduma (vecs pasūtījums, krātuves kļūda) = aizsargāts.
 */
export async function withListingPhotoManualBase<T extends AiOrderContextInput & { field: AiListingCommentField }>(input: T): Promise<T> {
  const existing = (input.existingDraftPlain ?? "").trim();
  if (input.field !== "photoAnalysis" || !existing || input.manualBasePlain) return input;
  const { classifyFieldOrigin, isProtectedFieldOrigin } = await import("@/lib/ai-field-origin");
  const { readFieldOriginStamps } = await import("@/lib/ai-field-origin-store");
  const stamps = await readFieldOriginStamps(input.sessionId).catch(() => ({}) as Awaited<ReturnType<typeof readFieldOriginStamps>>);
  if (!isProtectedFieldOrigin(classifyFieldOrigin(existing, stamps.listing_photo))) return input;
  return { ...input, manualBasePlain: existing, operatorNotes: withManualAugmentNotes(input.operatorNotes, existing) };
}
