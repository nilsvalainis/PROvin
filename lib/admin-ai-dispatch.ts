import "server-only";

import {
  aiGenerateExpertText,
  aiGenerateJsonText,
  aiGenerateTextWithVocabulary,
  aiGenerateTextWithWebSearch,
  getAnthropicApiKeyFromEnv,
  resolveAiAdminModel,
} from "@/lib/admin-ai";
import { finalizeGeneratedComment } from "@/lib/admin-ai-polish";
import {
  AiIncompleteCommentError,
  isAiIncompleteCommentError,
} from "@/lib/admin-ai-incomplete";
import {
  geminiGenerateExpertText,
  geminiGenerateJsonText,
  geminiGenerateTextWithGoogleSearch,
  geminiGenerateTextWithVocabulary,
  getGeminiApiKeyFromEnv,
  resolveGeminiAdminModel,
} from "@/lib/admin-gemini";
import { isGeminiAdminTier, type AiAdminModelTier } from "@/lib/ai-admin-model-tier";
import {
  evaluateExpertCommentQuality,
  mentionsVehicleWrapInOrderFacts,
  type CommentQualityIssue,
  type CommentQualityOptions,
} from "@/lib/ai-eval/comment-quality";
import {
  winterSaltRustRequiredInPrompt,
  winterSaltTailgateMaterialFromPrompt,
} from "@/lib/admin-ai-winter-salt-rust";
import {
  AI_ROUTE_BUDGET_MS,
  aiBudgetAllowsRetry,
  createAiRequestBudget,
  type AiRequestBudget,
} from "@/lib/ai-request-budget";
import type { AiTextStream } from "@/lib/ai-text-stream";
import { commentLengthLimitsWaived } from "@/lib/ai-comment-length-budget";
import { parseCommentBreadthFromPrompt } from "@/lib/ai-comment-breadth";
import { isLengthRulesV2Enabled } from "@/lib/feature-flags-v2";
import {
  appendLengthRulesV2ToSystem,
  LENGTH_RULES_V2_CHEAP_RETRY_CODES,
  LENGTH_RULES_V2_CRITICAL_RETRY_CODES,
} from "@/lib/ai-length-rules-v2";

export { isGeminiAdminTier };

export function hasAnyAdminAiProviderKey(): boolean {
  return Boolean(getAnthropicApiKeyFromEnv() || getGeminiApiKeyFromEnv());
}

type GenerateOpts = {
  modelTier?: AiAdminModelTier | null;
  systemInstruction: string;
  userPrompt: string;
  /** Claude only. Gemini rejects temperature / topP / topK. */
  temperature?: number;
  maxLen?: number;
  maxTokens?: number;
  maxSearches?: number;
  /** Lauka tips priekš self-correction pārbaudes (noklusējums: "generic"). */
  qualityField?: CommentQualityOptions["field"];
  budget?: AiRequestBudget;
  stream?: AiTextStream;
  /**
   * Izlaist pēdējo Claude LV pārskatu (JSON / shēmas izeja).
   * Iekšējā Haiku slīpēšana arī tiek izlaista: dispatch dara vienu kopīgu finišu.
   */
  skipLatvianPolish?: boolean;
};

/**
 * Self-correction: faktu kļūdas, iekšējie marķieri un instrukciju noplūde
 * izraisa VIENU korekcijas pieprasījumu. Aizliegtos vārdus, ko var droši
 * aizstāt, labo kods (P13) - bez otra maksas izsaukuma.
 *
 * `markdown_asterisk` te apzināti NAV: `normalizeAiExpertParagraphText` izmet *
 * pirms teksts nonāk laukā, tāpēc otrā ģenerācija maksātu naudu un laiku par
 * simbolu, ko operators nekad neredz.
 */
const SELF_CORRECTION_RETRY_CODES = new Set([
  "invented_repair_eur",
  "summary_price",
  "tech_risks_identity_intro",
  "consultative_wording",
  "wrap_film_missing",
  "wrap_film_risk_incomplete",
  "wrap_film_invented",
  "foreign_audit_fact_copied",
  "winter_salt_rust_missing",
  "winter_salt_rust_spots_missing",
  "winter_salt_plastic_tailgate",
  "paint_gauge_missing",
  "paint_gauge_incomplete",
  "source_field_expansion",
  "planning_leak",
  "dealer_category_as_job",
  "truncated_sentence",
  "internal_riska_karte",
  "internal_dzineja_identifikacija",
  "internal_engine_code_guess",
  "internal_karte",
  "internal_heck",
  "internal_agr_kuhler",
]);

/** Lētais Gemini Flash piegājiens. Nav vērts atkārtot ar Opus/Sonnet. */
const CHEAP_CORRECTION_RETRY_CODES = new Set(["too_long"]);

/**
 * Flash „saīsini” nogrieza faktus un rindkopas. too_long paliek eval karogs,
 * bet šiem laukiem NAV otrā ģenerācija. Garums seko informācijai.
 */
const CHEAP_LENGTH_SKIP_FIELDS = new Set([
  "source",
  "source_dealer",
  "mileage",
  "incidents",
  "technical_risks",
  "inspection",
  "summary",
  "oil",
  "seller",
]);

function buildSelfCorrectionPrompt(
  originalPrompt: string,
  priorText: string,
  issues: CommentQualityIssue[],
): string {
  const violations = issues.map((i) => `- ${i.message}`).join("\n");
  return `${originalPrompt}

---

TAVĀ IEPRIEKŠĒJĀ ATBILDĒ IR KĻŪDA(-AS):
${violations}

Iepriekšējā atbilde (konteksts, NEATKĀRTO burtiski):
${priorText}

Uzrakstī PILNU teksta versiju no jauna, novēršot minētās kļūdas un saglabājot visu tehnisko precizitāti un pārējo saturu.
Tikai klienta komentārs latviešu valodā. Bez angļu plāna, bez Internal Analysis, bez meklējumu žurnāla.`;
}

function buildCheapLengthCorrectionPrompt(
  originalPrompt: string,
  priorText: string,
  issues: CommentQualityIssue[],
): string {
  const violations = issues.map((i) => `- ${i.message}`).join("\n");
  return `${originalPrompt}

---

TAVĀ IEPRIEKŠĒJĀ ATBILDĒ TEKSTS IR PĀRĀK GARŠ:
${violations}

Iepriekšējā atbilde (saīsini, NEATKĀRTO burtiski visus teikumus):
${priorText}

Uzraksti PILNU īsāku versiju. Saglabā visus faktus, datumus, km un secinājumus. Izmet atkārtošanos un vispārīgus teikumus. NEPIEVIENO jaunus faktus. Ja sākotnējā promptā ir OPERATORA KOMANDAS, to tēmas NEDRĪKST izmest.`;
}

/**
 * j26 kritiskās pārbaudes: drīkst izraisīt VIENU papildu izsaukumu, bet TIKAI ar Gemini
 * (Nils 24.10). Ja izvēlēts Claude līmenis, labojums iet uz `gemini-flash`; bez Gemini
 * atslēgas atkārtojuma nav (paliek karodziņš).
 */
export const GEMINI_ONLY_RETRY_CODES: ReadonlySet<string> = new Set([
  "canonical_no_damage_claim",
  "canonical_negated_fact",
]);

function canCheapCorrect(opts: GenerateOpts): boolean {
  if (isGeminiAdminTier(opts.modelTier)) return true;
  return Boolean(getGeminiApiKeyFromEnv());
}

async function finalizeAdminGeneratedComment(opts: GenerateOpts, text: string): Promise<string> {
  if (opts.skipLatvianPolish) return text;
  return finalizeGeneratedComment(text, { budget: opts.budget });
}

async function withSelfCorrection(
  opts: GenerateOpts,
  routeBudgetMs: number,
  generateOnce: (opts: GenerateOpts) => Promise<string>,
): Promise<string> {
  const lengthV2 = isLengthRulesV2Enabled();
  const withBudget: GenerateOpts = {
    ...opts,
    systemInstruction: appendLengthRulesV2ToSystem(opts.systemInstruction, opts.qualityField),
    budget: opts.budget ?? createAiRequestBudget(routeBudgetMs),
  };
  const finish = (text: string) => finalizeAdminGeneratedComment(withBudget, text);
  try {
    return finish(await runSelfCorrection(withBudget, generateOnce, lengthV2));
  } catch (e) {
    if (isAiIncompleteCommentError(e) && e.partialText.trim()) {
      throw new AiIncompleteCommentError(await finish(e.partialText), e.reason);
    }
    throw e;
  }
}

async function runSelfCorrection(
  withBudget: GenerateOpts,
  generateOnce: (opts: GenerateOpts) => Promise<string>,
  lengthV2: boolean,
): Promise<string> {
  const raw = await generateOnce(withBudget);
  const field = withBudget.qualityField ?? "generic";
  const allIssues = evaluateExpertCommentQuality(raw, {
    field,
    wrapPresentInContext: mentionsVehicleWrapInOrderFacts(withBudget.userPrompt),
    winterSaltRustRequiredInContext: winterSaltRustRequiredInPrompt(withBudget.userPrompt),
    winterSaltTailgateMaterial: winterSaltTailgateMaterialFromPrompt(withBudget.userPrompt) ?? undefined,
    sourcePrompt: withBudget.userPrompt,
  });
  const critical = allIssues.filter(
    (i) =>
      i.code.startsWith("internal_") ||
      i.code.startsWith("canonical_") ||
      SELF_CORRECTION_RETRY_CODES.has(i.code) ||
      (lengthV2 && LENGTH_RULES_V2_CRITICAL_RETRY_CODES.has(i.code)),
  );
  const skipLegacyCheapLength =
    CHEAP_LENGTH_SKIP_FIELDS.has(field) &&
    parseCommentBreadthFromPrompt(withBudget.userPrompt) !== "compact" &&
    !lengthV2;
  const cheap =
    commentLengthLimitsWaived(withBudget.userPrompt) || skipLegacyCheapLength
      ? []
      : allIssues.filter(
          (i) =>
            CHEAP_CORRECTION_RETRY_CODES.has(i.code) ||
            (lengthV2 && LENGTH_RULES_V2_CHEAP_RETRY_CODES.has(i.code)),
        );

  if (critical.length === 0 && cheap.length === 0) return raw;
  if (!aiBudgetAllowsRetry(withBudget.budget)) {
    console.warn("[admin-ai-dispatch] self_correction_skipped_no_budget", {
      field,
      codes: [...critical, ...cheap].map((i) => i.code),
    });
    return raw;
  }

  const geminiOnly = critical.length > 0 && critical.every((i) => GEMINI_ONLY_RETRY_CODES.has(i.code));
  if (geminiOnly && !isGeminiAdminTier(withBudget.modelTier)) {
    if (!canCheapCorrect(withBudget)) {
      console.warn("[admin-ai-dispatch] gemini_only_retry_skipped_no_gemini", {
        field,
        codes: critical.map((i) => i.code),
      });
      return raw;
    }
    console.warn("[admin-ai-dispatch] gemini_only_retry", { field, codes: critical.map((i) => i.code) });
    try {
      return await generateOnce({
        ...withBudget,
        modelTier: "gemini-flash",
        userPrompt: buildSelfCorrectionPrompt(withBudget.userPrompt, raw, [...critical, ...cheap]),
      });
    } catch {
      return raw;
    }
  }

  if (critical.length > 0) {
    console.warn("[admin-ai-dispatch] self_correction_retry", {
      field,
      codes: critical.map((i) => i.code),
    });
    try {
      return await generateOnce({
        ...withBudget,
        userPrompt: buildSelfCorrectionPrompt(withBudget.userPrompt, raw, [...critical, ...cheap]),
      });
    } catch {
      return raw;
    }
  }

  if (!canCheapCorrect(withBudget)) {
    console.warn("[admin-ai-dispatch] cheap_correction_skipped_no_gemini", { field });
    return raw;
  }

  console.warn("[admin-ai-dispatch] cheap_correction_retry", {
    field,
    codes: cheap.map((i) => i.code),
  });
  try {
    return await generateOnce({
      ...withBudget,
      modelTier: "gemini-flash",
      userPrompt: buildCheapLengthCorrectionPrompt(withBudget.userPrompt, raw, cheap),
    });
  } catch {
    return raw;
  }
}

async function generateExpertTextOnce(opts: GenerateOpts): Promise<string> {
  if (isGeminiAdminTier(opts.modelTier)) {
    return geminiGenerateExpertText({
      model: resolveGeminiAdminModel(opts.modelTier === "gemini-flash" ? "flash" : "pro"),
      systemInstruction: opts.systemInstruction,
      userPrompt: opts.userPrompt,
      maxLen: opts.maxLen,
      budget: opts.budget,
      stream: opts.stream,
    });
  }
  return aiGenerateExpertText({
    model: resolveAiAdminModel(opts.modelTier),
    systemInstruction: opts.systemInstruction,
    userPrompt: opts.userPrompt,
    temperature: opts.temperature,
    maxLen: opts.maxLen,
    maxTokens: opts.maxTokens,
    budget: opts.budget,
    stream: opts.stream,
    skipLatvianPolish: true,
  });
}

/** Vieglie uzdevumi — Gemini; smagie — Claude. Izvēle nāk no admin pogas. */
export async function adminGenerateExpertText(opts: GenerateOpts): Promise<string> {
  return withSelfCorrection(opts, AI_ROUTE_BUDGET_MS.text, generateExpertTextOnce);
}

async function generateTextWithVocabularyOnce(opts: GenerateOpts): Promise<string> {
  if (isGeminiAdminTier(opts.modelTier)) {
    return geminiGenerateTextWithVocabulary({
      model: resolveGeminiAdminModel(opts.modelTier === "gemini-flash" ? "flash" : "pro"),
      systemInstruction: opts.systemInstruction,
      userPrompt: opts.userPrompt,
      budget: opts.budget,
      stream: opts.stream,
    });
  }
  return aiGenerateTextWithVocabulary({
    model: resolveAiAdminModel(opts.modelTier),
    systemInstruction: opts.systemInstruction,
    userPrompt: opts.userPrompt,
    temperature: opts.temperature,
    maxTokens: opts.maxTokens,
    budget: opts.budget,
    stream: opts.stream,
    skipLatvianPolish: true,
  });
}

export async function adminGenerateTextWithVocabulary(opts: GenerateOpts): Promise<string> {
  return withSelfCorrection(opts, AI_ROUTE_BUDGET_MS.text, generateTextWithVocabularyOnce);
}

async function generateTextWithWebSearchOnce(opts: GenerateOpts): Promise<string> {
  if (isGeminiAdminTier(opts.modelTier)) {
    return geminiGenerateTextWithGoogleSearch({
      model: resolveGeminiAdminModel(opts.modelTier === "gemini-flash" ? "flash" : "pro"),
      systemInstruction: opts.systemInstruction,
      userPrompt: opts.userPrompt,
      maxOutputTokens: opts.maxTokens,
      budget: opts.budget,
      stream: opts.stream,
    });
  }
  return aiGenerateTextWithWebSearch({
    model: resolveAiAdminModel(opts.modelTier),
    systemInstruction: opts.systemInstruction,
    userPrompt: opts.userPrompt,
    temperature: opts.temperature,
    maxTokens: opts.maxTokens,
    maxSearches: opts.maxSearches,
    budget: opts.budget,
    stream: opts.stream,
    skipLatvianPolish: true,
  });
}

/**
 * Viens meklēšanas izsaukums BEZ self-correction (JSON izejai, piem., tehnisko risku kartei):
 * latviešu klienta teksta pārbaudes JSON nedrīkst "labot".
 */
export async function adminGenerateRawTextWithWebSearch(opts: GenerateOpts): Promise<string> {
  return generateTextWithWebSearchOnce({
    ...opts,
    budget: opts.budget ?? createAiRequestBudget(AI_ROUTE_BUDGET_MS.webSearch),
  });
}

export async function adminGenerateTextWithWebSearch(opts: GenerateOpts): Promise<string> {
  return withSelfCorrection(opts, AI_ROUTE_BUDGET_MS.webSearch, generateTextWithWebSearchOnce);
}

export async function adminGenerateJsonText(opts: GenerateOpts): Promise<string> {
  if (isGeminiAdminTier(opts.modelTier)) {
    return geminiGenerateJsonText({
      model: resolveGeminiAdminModel(opts.modelTier === "gemini-flash" ? "flash" : "pro"),
      systemInstruction: opts.systemInstruction,
      userPrompt: opts.userPrompt,
      // Griesti tikai izsaucējam, kas dod savu laika budžetu (AI kritiķis) - pārējie JSON darbi paliek, kā bija.
      ...(opts.budget ? { budget: opts.budget, maxOutputTokens: opts.maxTokens } : {}),
    });
  }
  return aiGenerateJsonText({
    model: resolveAiAdminModel(opts.modelTier),
    systemInstruction: opts.systemInstruction,
    userPrompt: opts.userPrompt,
    temperature: opts.temperature,
    maxTokens: opts.maxTokens,
  });
}
