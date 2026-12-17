import "server-only";

import { CLAUDE_MODEL_OPUS, aiGenerateText } from "@/lib/admin-ai";
import { buildCanonicalFacts, type CanonicalFactsInput } from "@/lib/canonical-facts-sheet";
import { buildSituationMap } from "@/lib/ai-situation-map";
import { aiErrorMessage } from "@/lib/ai-model-failover";
import { PROVIN_AI_PROMPT_VERSION } from "@/lib/ai-prompt-version";
import type { AiRequestBudget } from "@/lib/ai-request-budget";
import {
  FLASH_MAX_FINAL_REVIEW_SYSTEM,
  FLASH_MAX_REVIEW_MAX_TOKENS,
  buildFlashMaxReviewUserPrompt,
  parseFlashMaxReviewResponse,
  type FlashMaxReviewField,
  type FlashMaxReviewFinding,
} from "@/lib/flash-max-final-review";

const LOG_PREFIX = "[flash-max-final-review]";

export type FlashMaxFinalReviewResult =
  | { ok: true; findings: FlashMaxReviewFinding[] }
  | { ok: false; error: string };

/**
 * Viens Claude Opus izsaukums pāri visiem FLASH MAX laukiem. Nekādu atkārtojumu: ja atbilde nederīga
 * vai izsaukums neizdodas, atgriež kļūdu (FLASH MAX teksti paliek, kā bija).
 */
export async function runFlashMaxFinalReview(
  input: {
    fields: FlashMaxReviewField[];
    facts: CanonicalFactsInput;
    budget?: AiRequestBudget;
    /** Papildu avota dati faktu lapas beigās (piem. oficiālā dīlera tabula automātiskajai ielasei). */
    extraFactsText?: string;
    /** Papildu pārbaudes likumi sistēmas promptā (piem. dīlera lauku atkārtojumu izmešana). */
    extraSystemRules?: string;
    /** 01.12 (A8/A11): visi ielasītie avoti bez AI komentāriem (sludinājums, aprīkojums, CSDD u.c.). */
    sourceEvidence?: string;
    /** 01.12: jau aizpildītie citu lauku komentāri (nav fakti - tikai pretrunām). */
    otherComments?: string;
  },
  generate: typeof aiGenerateText = aiGenerateText,
): Promise<FlashMaxFinalReviewResult> {
  if (input.fields.length === 0) return { ok: true, findings: [] };
  try {
    const extra = input.extraFactsText?.trim() ?? "";
    const facts = buildCanonicalFacts(input.facts);
    // 17.12: SITUĀCIJAS KARTE pirms faktu lapas - pārbaude redz kopainu (neizpildāmi ieteikumi, starpnieku ķēde).
    const situation = buildSituationMap(input.facts, { facts }).text;
    const factsSheet = [situation, facts.sheet, extra].filter((t) => t.trim()).join("\n\n");
    const raw = await generate({
      model: CLAUDE_MODEL_OPUS,
      systemInstruction: input.extraSystemRules?.trim()
        ? `${FLASH_MAX_FINAL_REVIEW_SYSTEM}\n\n${input.extraSystemRules.trim()}`
        : FLASH_MAX_FINAL_REVIEW_SYSTEM,
      userPrompt: buildFlashMaxReviewUserPrompt(input.fields, factsSheet, {
        sourceEvidence: input.sourceEvidence,
        otherComments: input.otherComments,
      }),
      maxTokens: FLASH_MAX_REVIEW_MAX_TOKENS,
      budget: input.budget,
      skipLatvianPolish: true,
    });
    const evidenceText = [factsSheet, input.sourceEvidence ?? ""].join("\n");
    return { ok: true, findings: parseFlashMaxReviewResponse(raw, input.fields, { evidenceText }) };
  } catch (e) {
    const message = aiErrorMessage(e).slice(0, 240);
    console.warn(`${LOG_PREFIX} failed`, { promptVersion: PROVIN_AI_PROMPT_VERSION, message });
    return { ok: false, error: message.includes("invalid_json") ? "final_review_invalid_json" : "final_review_failed" };
  }
}
