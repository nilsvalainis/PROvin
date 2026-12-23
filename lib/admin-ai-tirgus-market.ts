import "server-only";

import { normalizeSignedEurText } from "@/lib/adify-listing-history";
import { adminGenerateJsonText } from "@/lib/admin-ai-dispatch";
import { AI_TIRGUS_MARKET_SYSTEM } from "@/lib/admin-ai-prompts";
import { appendAiOperatorNotesSection } from "@/lib/admin-ai-operator-notes";
import {
  buildAiCommentGenerationContext,
  type AiOrderContextInput,
} from "@/lib/admin-ai-order-context";
import { buildMarketAnalysisAiContext } from "@/lib/admin-market-ai-context";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import type { TirgusFormFields } from "@/lib/admin-source-blocks";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import {
  MARKET_FACTS_HEADER,
  computeMarketFacts,
  enforceMarketNumbers,
  marketFactsPromptBlock,
  marketFactsToTirgusFields,
  marketTextWarnings,
} from "@/lib/market-facts";
import { enforceListingStartKm } from "@/lib/listing-history-facts";
import { finalizeProvinExpertAiComment } from "@/lib/source-summary-comment-format";

export type TirgusMarketAiResult = {
  /** Pirmie trīs - kods (`lib/market-facts.ts`), tukšs - nav datu; tikai `comments` raksta AI. */
  listedForSale: string;
  listingCreated: string;
  priceDrop: string;
  comments: string;
  /** Skaitļi, kas nesakrīt ar kodu - tikai piezīmes operatoram. */
  warnings?: string[];
};

function parseTirgusMarketComment(raw: string): string {
  const payload = JSON.parse(raw) as Record<string, unknown>;
  return finalizeProvinExpertAiComment(typeof payload.comments === "string" ? payload.comments : "");
}

export async function generateTirgusMarketWithAi(
  input: AiOrderContextInput,
): Promise<TirgusMarketAiResult> {
  const orderContext = await buildAiCommentGenerationContext(input, "summary");
  const { text: marketContext, listingSnapshot, comps } = await buildMarketAnalysisAiContext({
    listingUrl: input.listingUrl,
    sourceBlocks: input.sourceBlocks,
  });

  if (!orderContext.trim() && !marketContext.trim()) {
    throw new Error("empty_order_context");
  }

  const existingTirgus = input.sourceBlocks.tirgus;
  const { csdd } = input.sourceBlocks;
  const canonical = buildCanonicalFacts(input);
  // 22.12 (likumi kā formulas): dienas, cenas izmaiņu un novirzi rēķina kods; AI skaitļus tikai noformē.
  const market = computeMarketFacts({
    tirgus: existingTirgus,
    snapshot: listingSnapshot,
    comps,
    makeModel: canonical.makeModel || csdd.makeModel,
    year: canonical.firstReg.date || canonical.year,
    mileageKm: canonical.latestKm ?? canonical.listingMileage?.km ?? null,
  });
  const userPrompt = appendAiOperatorNotesSection(
    `Pasūtījuma ID: ${input.sessionId}

${marketFactsPromptBlock(market)}

${marketContext ? `${marketContext}\n\n---\n\n` : ""}${orderContext}

Sagatavo tirgus komentāru latviešu valodā. Dienas pārdošanā, cenas izmaiņu un novirzi no tirgus ņem TIKAI no „${MARKET_FACTS_HEADER}” - pats nerēķini.`,
    {
      operatorNotes: input.operatorNotes,
      existingDraftPlain:
        input.existingDraftPlain?.trim() ||
        [
          adminRichHtmlToPlainText(existingTirgus.comments).trim(),
          existingTirgus.listedForSale.trim() ? `Dienas: ${existingTirgus.listedForSale}` : "",
          existingTirgus.priceDrop.trim()
            ? `Cenas izmaiņa (kritums ar „-”): ${normalizeSignedEurText(existingTirgus.priceDrop)}`
            : "",
        ]
          .filter(Boolean)
          .join("\n") ||
        undefined,
    },
  );

  const raw = await adminGenerateJsonText({
    modelTier: input.modelTier,
    systemInstruction: AI_TIRGUS_MARKET_SYSTEM,
    userPrompt,
    temperature: 0.25,
  });

  const keep = input.manualBasePlain ?? "";
  // 23.12 (BMW 530d): «sākotnējais nobraukums» = pirmais sludinājuma ieraksts, ne jaunākais.
  const comments = enforceListingStartKm(enforceMarketNumbers(parseTirgusMarketComment(raw), market, keep), existingTirgus, keep);
  const parsed: TirgusMarketAiResult = { ...marketFactsToTirgusFields(market), comments, warnings: marketTextWarnings(comments, market) };

  if (!parsed.comments.trim()) {
    throw new Error("empty_tirgus_comment");
  }

  return parsed;
}

export function applyTirgusMarketAiResult(
  prev: TirgusFormFields,
  result: TirgusMarketAiResult,
  commentsHtml: string,
): TirgusFormFields {
  return {
    ...prev,
    listedForSale: result.listedForSale || prev.listedForSale,
    listingCreated: result.listingCreated || prev.listingCreated,
    priceDrop: result.priceDrop ? normalizeSignedEurText(result.priceDrop) : prev.priceDrop,
    comments: commentsHtml,
  };
}
