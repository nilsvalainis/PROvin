/**
 * Tehnisko risku v2 pipeline (karte → LV teksts → QA → lint).
 *
 * Nils 17.12 (A): risku KARTES (faktu) solis pēc noklusējuma ir spēcīgāks modelis - Gemini 2.5 Pro
 * (+~0,08 € / pasūtījums). QA (salīdzina tekstu ar karti un sadales piedziņas tabulu) arī Pro;
 * teksta solis raksta tikai no kartes, tāpēc paliek operatora izvēlētais Gemini (Smart = Flash).
 * - Smart (`gemini-flash`, noklusējums) → karte + QA `gemini` (2.5 Pro), teksts `gemini-flash`;
 * - `gemini` (2.5 Pro) → visi soļi Pro;
 * - Claude līmenis (`lite` / `flash` / `pro`, PRO poga) → KARTE ar šo Claude modeli (web meklēšana);
 *   teksts Smart, QA Gemini Pro. Operatora komanda `Claude: N57, ZF 8HP` tikai sašaurina kartes fokusu.
 * Atpakaļceļš bez koda: env `TECH_RISK_V2_MAP_TIER=gemini-flash` (karte + QA atpakaļ uz Flash).
 */
import { isGeminiAdminTier, parseAiModelTier, type AiAdminModelTier } from "@/lib/ai-admin-model-tier";
import { AI_ADMIN_FIELD_DEFAULT_TIER } from "@/lib/ai-admin-field-defaults";

export type PipelineField = "technical_risks" | "inspection" | "summary";

export type TechRiskV2Tiers = {
  /** Kartes (fakti + meklēšana) solis. Noklusējums Gemini 2.5 Pro; PRO poga - Claude. */
  facts: AiAdminModelTier;
  /** Latviešu teksts (raksta tikai no kartes). Vienmēr Gemini. */
  lv: AiAdminModelTier;
  /** QA pret karti + tabulu. Vienmēr Gemini. */
  qa: AiAdminModelTier;
  /**
   * @deprecated 17.12: Claude vairs nav atsevišķs papildinājums - PRO izvēlē Claude dara visu karti.
   * Vienmēr null (lauks paliek saderībai).
   */
  anthropicComponentsTier: AiAdminModelTier | null;
};

/** Noklusējums = esošais admin iestatījums tehnisko risku laukam. */
export const TECH_RISK_V2_DEFAULT_TIER: AiAdminModelTier = AI_ADMIN_FIELD_DEFAULT_TIER.technical_risks;

/** Kartes + QA noklusējums (Nils 17.12, A). */
export const TECH_RISK_V2_MAP_DEFAULT_TIER: AiAdminModelTier = "gemini";

function mapTierFromEnv(env: NodeJS.ProcessEnv): AiAdminModelTier {
  const raw = env.TECH_RISK_V2_MAP_TIER?.trim();
  if (!raw) return TECH_RISK_V2_MAP_DEFAULT_TIER;
  const t = parseAiModelTier(raw);
  return isGeminiAdminTier(t) ? t : TECH_RISK_V2_MAP_DEFAULT_TIER;
}

export function resolveTechRiskV2Tiers(
  selected?: AiAdminModelTier | null,
  env: NodeJS.ProcessEnv = process.env,
): TechRiskV2Tiers {
  const textFallback = isGeminiAdminTier(TECH_RISK_V2_DEFAULT_TIER) ? TECH_RISK_V2_DEFAULT_TIER : "gemini-flash";
  const mapTier = mapTierFromEnv(env);
  if (!selected || selected === "gemini-flash") {
    return { facts: mapTier, lv: selected ?? textFallback, qa: mapTier, anthropicComponentsTier: null };
  }
  if (selected === "gemini") {
    return { facts: "gemini", lv: "gemini", qa: "gemini", anthropicComponentsTier: null };
  }
  // PRO / Claude: operatora apzināta izvēle - karte ar Claude (ar web meklēšanu).
  return { facts: selected, lv: textFallback, qa: mapTier, anthropicComponentsTier: null };
}

/** Operatora komandas rinda `Claude: agregāts1, agregāts2` (arī `Anthropic:`). */
export function parseAnthropicComponentsFromOperatorNotes(notes?: string | null): string[] {
  if (!notes) return [];
  const out: string[] = [];
  for (const line of notes.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:claude|anthropic)\s*:\s*(.+)$/i);
    if (!m?.[1]) continue;
    for (const part of m[1].split(/[,;]/)) {
      const t = part.trim();
      if (t && !out.includes(t)) out.push(t);
    }
  }
  return out.slice(0, 6);
}

/** Meklējumu limits Claude kartei (Gemini grounding limitu nosaka pats modelis). */
export const TECH_RISK_V2_ANTHROPIC_MAX_SEARCHES = 6;

/** @deprecated v2 vairs neizmanto cietos līmeņus; atstāts saderībai. Lieto `resolveTechRiskV2Tiers`. */
export const TECH_PIPELINE: Record<
  PipelineField,
  { facts: AiAdminModelTier; lv: AiAdminModelTier; qa: AiAdminModelTier; maxSearches: number }
> = {
  technical_risks: { facts: "gemini", lv: "gemini", qa: "gemini", maxSearches: 0 },
  inspection: { facts: "gemini", lv: "gemini", qa: "gemini", maxSearches: 0 },
  summary: { facts: "gemini", lv: "gemini", qa: "gemini", maxSearches: 0 },
};

/** Feature flag; noklusējumā izslēgts. */
export function isTechRiskV2Enabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.TECH_RISK_V2 === "1";
}

export const TECH_RISK_V2_ENABLED = isTechRiskV2Enabled();

/** EUR joslas: tikai verificēta KB + datums; šis env ieslēdz ģenerēšanu. */
export function allowCostBands(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.ALLOW_COST_BANDS === "true" || env.ALLOW_COST_BANDS === "1";
}
