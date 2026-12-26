import "server-only";

import { adminGenerateRawTextWithWebSearch } from "@/lib/admin-ai-dispatch";
import { isAiIncompleteCommentError } from "@/lib/admin-ai-incomplete";
import { AI_TECH_RISK_V2_MAP_SYSTEM } from "@/lib/admin-ai-tech-risk-v2-prompts";
import {
  resolveTechRiskV2Tiers,
  TECH_RISK_V2_ANTHROPIC_MAX_SEARCHES,
  type TechRiskV2Tiers,
} from "@/lib/admin-ai-tech-pipeline-config";
import { isGeminiAdminTier } from "@/lib/ai-admin-model-tier";
import {
  parseTechnicalRiskMapFromAiText,
  type TechnicalRiskIdentification,
  type TechnicalRiskMap,
} from "@/lib/admin-ai-technical-risk-map-types";
import { formatEngineIdentificationForPrompt } from "@/lib/admin-ai-engine-identification";
import { formatMatchingProvinKbForPrompt } from "@/lib/provin-kb";
import type { AiAdminModelTier } from "@/lib/ai-admin-model-tier";
import type { AiTextStream } from "@/lib/ai-text-stream";

export function mergeIdentificationIntoMap(
  map: TechnicalRiskMap,
  identification: TechnicalRiskIdentification,
): TechnicalRiskMap {
  const engine =
    identification.engine.confidence === "A" || !map.identification.engine.value
      ? identification.engine
      : map.identification.engine;
  return {
    ...map,
    identification: {
      engine,
      gearbox:
        identification.gearbox.confidence === "A" || !map.identification.gearbox.value
          ? identification.gearbox
          : map.identification.gearbox,
      platform:
        identification.platform.confidence === "A" || !map.identification.platform.value
          ? identification.platform
          : map.identification.platform,
      drive: identification.drive ?? map.identification.drive,
    },
    recalls:
      map.recalls.length > 0
        ? map.recalls
        : [{ id_or_title: "nav atrasts", source: "meklēšana", status_known: false }],
  };
}

/** Kartei vajag vietu meklējumu rezultātiem + JSON; 12k bija par maz (A/B 2026-10-17). */
export const TECH_RISK_MAP_MAX_TOKENS = 20_000;
const TECH_RISK_MAP_COMPACT_RETRY =
  "IEPRIEKŠĒJĀ KARTE BIJA NEDERĪGA VAI PĀRĀK GARA. Tagad: tieši shēmas atslēgas, maks. 8 riski (katram \"component\"), katrs teksta lauks līdz 160 rakstzīmēm, maks. 2 avoti riskam, bez teksta ārpus JSON.";

/** Riska komponenta salīdzināšanai (reģistrs, atstarpes). */
function componentKey(c: string): string {
  return c.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Aizstāj/papildina kartes riskus ar Claude riskiem tikai norādītajiem agregātiem. */
export function mergeAnthropicComponentRisks(
  map: TechnicalRiskMap,
  extra: TechnicalRiskMap | null,
): TechnicalRiskMap {
  if (!extra || extra.risks.length === 0) return map;
  const byKey = new Map(extra.risks.map((r) => [componentKey(r.component), r]));
  const kept = map.risks.filter((r) => !byKey.has(componentKey(r.component)));
  return { ...map, risks: [...kept, ...extra.risks], recalls: map.recalls };
}

export async function generateTechnicalRiskMapWithAi(input: {
  modelTier?: AiAdminModelTier | null;
  orderContext: string;
  identification: TechnicalRiskIdentification;
  identificationBrief: string;
  /** OFICIĀLĀ DĪLERA FAKTI ar ID (D1…); tukšs, ja OneAuto datu nav. */
  dealerFactsBrief?: string;
  /** Kompakts „Pārbaudīti fakti” bloks (tikai verificēti, kas attiecas uz šo auto). */
  unitFactsBrief?: string;
  /** Operatora izvēlētie līmeņi (`resolveTechRiskV2Tiers`); ja nav, no `modelTier`. */
  tiers?: TechRiskV2Tiers;
  /** Operatora komanda `Claude: …`: kartes fokuss uz šiem agregātiem (PRO / Claude kartei). */
  anthropicComponents?: string[];
  /** 17.12 (B): SADALES PIEDZIŅA bloks no tabulas / verifikācijas (`timingDrivePromptBlock`). */
  timingDriveBrief?: string;
  /** 27.11 (S-AI1): IELĀDĒTĀ ĀTRUMKĀRBA bloks (gearboxPromptBlock). */
  gearboxBrief?: string;
  stream?: AiTextStream;
}): Promise<TechnicalRiskMap> {
  const tiers = input.tiers ?? resolveTechRiskV2Tiers(input.modelTier);
  const kbBlock = formatMatchingProvinKbForPrompt([
    input.identification.engine.value,
    ...input.identification.engine.candidates,
    input.identification.gearbox.value,
    ...input.identification.gearbox.candidates,
  ]);
  const components = input.anthropicComponents?.filter((c) => c.trim()) ?? [];
  const userPrompt = `IDENTIFIKĀCIJA (jau noteikta, neizdomā citu kodu):
${formatEngineIdentificationForPrompt(input.identification)}
${input.gearboxBrief?.trim() ? `\n${input.gearboxBrief.trim()}\n` : ""}${input.timingDriveBrief?.trim() ? `\n${input.timingDriveBrief.trim()}\n` : ""}
${input.identificationBrief}

${kbBlock}

${input.unitFactsBrief?.trim() ? `${input.unitFactsBrief.trim()}\n\n` : ""}${input.dealerFactsBrief?.trim() ? `${input.dealerFactsBrief.trim()}\n\n` : ""}${input.orderContext}

---

Sastādi RISKA KARTI. ATSAUKUMU solis ir obligāts: meklē ražotāja / KBA / EU Safety Gate (NHTSA tikai, ja attiecas uz šo tirgu/VIN).
Ja atsaukums nav atrasts, recalls = [{"id_or_title":"nav atrasts","source":"KBA/NHTSA/EU Safety Gate","status_known":false}].
Neizdomā kampaņu numurus. Maksas detaļu katalogu cenas nav avots. Ja datu nav, unknowns[] un neuzminēt.
code_known_issues ir OBLIGĀTS: 3-6 tieši šī dzinēja (un kārbas) KODA tipiskās problēmas ar avotu; citu kodu / paaudžu problēmas neliec.
${components.length > 0 ? `\nOPERATORA IZVĒLE: padziļināti šie agregāti: ${components.join(", ")}.\n` : ""}
Izeja: tikai JSON.`;

  // Kartes solis: viens meklēšanas izsaukums ar izvēlēto modeli (Gemini grounding vai Claude web search).
  const claudeMap = !isGeminiAdminTier(tiers.facts);
  const run = (extra = "") =>
    adminGenerateRawTextWithWebSearch({
      modelTier: tiers.facts,
      systemInstruction: AI_TECH_RISK_V2_MAP_SYSTEM,
      userPrompt: extra ? `${userPrompt}\n\n${extra}` : userPrompt,
      maxTokens: TECH_RISK_MAP_MAX_TOKENS,
      stream: input.stream,
      ...(claudeMap ? { temperature: 0.1, maxSearches: TECH_RISK_V2_ANTHROPIC_MAX_SEARCHES, skipLatvianPolish: true } : {}),
    });
  let raw: string;
  try {
    raw = await run();
  } catch (e) {
    if (!isAiIncompleteCommentError(e)) throw e;
    raw = await run(TECH_RISK_MAP_COMPACT_RETRY);
  }
  let parsed = parseTechnicalRiskMapFromAiText(raw);
  if (!parsed || parsed.risks.length === 0) {
    // Tukša/nederīga karte (A/B 17.10: 16/20) — viens kompakts atkārtojums ar to pašu Gemini.
    parsed = parseTechnicalRiskMapFromAiText(await run(TECH_RISK_MAP_COMPACT_RETRY)) ?? parsed;
  }
  if (!parsed) {
    throw new Error("ai_invalid_json");
  }
  return mergeIdentificationIntoMap(parsed, input.identification);
}
