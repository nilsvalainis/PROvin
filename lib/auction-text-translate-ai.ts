import "server-only";

import { adminGenerateJsonText } from "@/lib/admin-ai-dispatch";
import { getAnthropicApiKeyFromEnv } from "@/lib/admin-ai";
import { getGeminiApiKeyFromEnv } from "@/lib/admin-gemini";
import type { AiAdminModelTier } from "@/lib/ai-admin-model-tier";
import type { ClientReportLang } from "@/lib/client-report-i18n";
import {
  AUCTION_TEXT_TRANSLATE_SYSTEM_LV,
  auctionTextTranslateSystemFor,
  auctionTextTranslateUserPrompt,
  parseAuctionTextTranslateItems,
} from "@/lib/auction-text-translate-prompt";
import { acceptAuctionTextTranslation } from "@/lib/auction-text-translations";

/**
 * Izsoļu aprakstu / stāvokļa piezīmju / aprīkojuma nosaukumu AI tulkojums (AUTO1, Openlane, BCA, Autobid …).
 *
 * 02.12 (Nils, A): tulkojumam jābūt dabiskam latviski - kā auto tehniķis to pateiktu, ne burtisks mašīntulkojums.
 * Tāpēc kvalitatīvs modelis - Claude Sonnet (tas pats admin AI ceļš `adminGenerateJsonText`, līmenis «flash»),
 * ja nav Anthropic atslēgas vai tas neatbild - Gemini Flash. Rezultātu saglabā `auction-text-translation-store`,
 * tāpēc katrs teksts tiek tulkots vienreiz (nevis katrā PDF).
 */

const TRANSLATE_MAX = 40;
/** Izsaukumu griesti vienam pieprasījumam (40 rindas katrā) - visām valodām, arī LV (citādi PDF pa pusei oriģinālvalodā). */
const TRANSLATE_BATCHES = 3;

type Generate = (args: { userPrompt: string; systemInstruction: string; modelTier: AiAdminModelTier }) => Promise<string>;

/** Modeļu secība: kvalitatīvais (Claude Sonnet), tad Gemini Flash. Tikai tie, kam ir atslēga. */
export function auctionTextTranslateTiers(): AiAdminModelTier[] {
  const tiers: AiAdminModelTier[] = [];
  if (getAnthropicApiKeyFromEnv()) tiers.push("flash");
  if (getGeminiApiKeyFromEnv()) tiers.push("gemini-flash");
  return tiers.length > 0 ? tiers : ["gemini-flash"];
}

const TIER_LABEL: Record<AiAdminModelTier, string> = {
  flash: "claude-sonnet",
  "gemini-flash": "gemini-flash",
  gemini: "gemini-pro",
  lite: "claude-haiku",
  pro: "claude-opus",
};

const defaultGenerate: Generate = ({ userPrompt, systemInstruction, modelTier }) =>
  adminGenerateJsonText({ modelTier, systemInstruction, userPrompt, skipLatvianPolish: true });

async function translateBatch(
  unique: readonly string[],
  lang: ClientReportLang,
  tiers: readonly AiAdminModelTier[],
  generate: Generate,
): Promise<{ map: Map<string, string>; model: string }> {
  const out = new Map<string, string>();
  if (unique.length === 0) return { map: out, model: "" };
  const systemInstruction = lang === "lv" ? AUCTION_TEXT_TRANSLATE_SYSTEM_LV : auctionTextTranslateSystemFor(lang);
  const userPrompt = auctionTextTranslateUserPrompt(unique, lang);
  // 2 mēģinājumi: kvalitatīvais modelis; ja kļūda / nepareizs rindu skaits - nākamais (vai tas pats vēlreiz).
  const attempts = [tiers[0]!, tiers[1] ?? tiers[0]!];
  for (const modelTier of attempts) {
    try {
      const items = parseAuctionTextTranslateItems(await generate({ userPrompt, systemInstruction, modelTier }), unique.length);
      if (!items) continue;
      let rejected = 0;
      unique.forEach((t, i) => {
        // Pārāk garš / pazudis skaitlis -> atmet (oriģināls); remonta EUR summas izņem; nedalāmās atstarpes skaitļos.
        const v = acceptAuctionTextTranslation(t, items[i]!);
        if (v) out.set(t, v);
        else if (items[i]!.trim()) rejected += 1;
      });
      if (rejected > 0) console.warn("[auction-text-translate] tulkojumi atmesti (garums / skaitļi)", { rejected, of: unique.length });
      return { map: out, model: TIER_LABEL[modelTier] };
    } catch (e) {
      console.warn("[auction-text-translate] tulkojums neizdevās", modelTier, e instanceof Error ? e.message.slice(0, 120) : "error");
    }
  }
  console.warn("[auction-text-translate] tulkojums izlaists (rindu skaits nesakrīt / kļūda)", { expected: unique.length });
  return { map: out, model: "" };
}

/**
 * Teksti -> tulkojumi (rindu skaita pārbaude #1133 V5: nepareizs skaits - nākamais mēģinājums, tad oriģināls,
 * nekad nobīdīti tulkojumi). `generate` - testiem (mock).
 */
export async function translateAuctionArchiveTextsWithModel(
  texts: readonly string[],
  lang: ClientReportLang = "lv",
  generate: Generate = defaultGenerate,
  tiers: readonly AiAdminModelTier[] = auctionTextTranslateTiers(),
): Promise<{ map: Map<string, string>; model: string }> {
  const out = new Map<string, string>();
  const all = [...new Set(texts.map((t) => t.trim()).filter(Boolean))].slice(0, TRANSLATE_MAX * TRANSLATE_BATCHES);
  const batches: string[][] = [];
  for (let i = 0; i < all.length; i += TRANSLATE_MAX) batches.push(all.slice(i, i + TRANSLATE_MAX));
  const parts = await Promise.all(batches.map((b) => translateBatch(b, lang, tiers, generate)));
  const models = new Set<string>();
  for (const part of parts) {
    for (const [k, v] of part.map) out.set(k, v);
    if (part.model) models.add(part.model);
  }
  return { map: out, model: [...models].join("+") };
}

/** Saderība ar vecajiem izsaucējiem / testiem: `generate` bez modeļa līmeņa. */
export async function translateAuctionArchiveTexts(
  texts: readonly string[],
  generate?: (args: { userPrompt: string; systemInstruction: string }) => Promise<string>,
  lang: ClientReportLang = "lv",
): Promise<Map<string, string>> {
  const gen: Generate | undefined = generate ? ({ userPrompt, systemInstruction }) => generate({ userPrompt, systemInstruction }) : undefined;
  const { map } = await translateAuctionArchiveTextsWithModel(texts, lang, gen, generate ? ["flash"] : undefined);
  return map;
}
