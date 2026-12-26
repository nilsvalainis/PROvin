import "server-only";

import { adminGenerateExpertText } from "@/lib/admin-ai-dispatch";
import { AI_PRICE_ANALYSIS_SYSTEM } from "@/lib/admin-ai-prompts";
import { appendAiOperatorNotesSection } from "@/lib/admin-ai-operator-notes";
import {
  buildAiCommentGenerationContext,
  type AiOrderContextInput,
} from "@/lib/admin-ai-order-context";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import { computeMarketFacts, enforceMarketNumbers, marketFactsPromptBlock } from "@/lib/market-facts";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import { buildMarketAnalysisAiContext } from "@/lib/admin-market-ai-context";

export async function generatePriceAnalysisWithAi(input: AiOrderContextInput): Promise<string> {
  const context = await buildAiCommentGenerationContext(input, "summary");
  const { text: marketContext, listingSnapshot, comps } = await buildMarketAnalysisAiContext({
    listingUrl: input.listingUrl,
    sourceBlocks: input.sourceBlocks,
  });

  if (!context.trim() && !marketContext.trim()) {
    throw new Error("empty_order_context");
  }

  // 22.12: dienas, cenas izmaiņu un novirzi no tirgus mediānas rēķina kods, ne AI.
  const canonical = buildCanonicalFacts(input);
  const market = computeMarketFacts({
    tirgus: input.sourceBlocks.tirgus,
    snapshot: listingSnapshot,
    comps,
    makeModel: canonical.makeModel,
    year: canonical.firstReg.date || canonical.year,
    mileageKm: canonical.latestKm ?? canonical.listingMileage?.km ?? null,
  });

  const userPrompt = appendAiOperatorNotesSection(
    `Pasūtījuma ID: ${input.sessionId}

${marketFactsPromptBlock(market)}

${marketContext ? `${marketContext}\n\n---\n\n` : ""}${context}

Novērtē cenas atbilstību Latvijas lietotu auto tirgum (ss.lv), salīdzinot ar Eiropas izsoļu un vairumtirdzniecības cenām (IRISS) un pārējiem avotiem. Sagatavo tekstu laukam „Cenas atbilstība”.`,
    {
      operatorNotes: input.operatorNotes,
      existingDraftPlain:
        input.existingDraftPlain?.trim() ||
        adminRichHtmlToPlainText(input.priceFit ?? "").trim() ||
        undefined,
    },
  );

  const raw = await adminGenerateExpertText({
    modelTier: input.modelTier,
    systemInstruction: AI_PRICE_ANALYSIS_SYSTEM,
    userPrompt,
    temperature: 0.35,
  });
  return enforceMarketNumbers(raw, market, input.manualBasePlain ?? "");
}
