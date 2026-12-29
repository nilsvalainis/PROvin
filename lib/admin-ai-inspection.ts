import "server-only";

import { adminGenerateTextWithVocabulary, adminGenerateTextWithWebSearch } from "@/lib/admin-ai-dispatch";
import { buildAggregateIdentificationBrief } from "@/lib/admin-ai-aggregate-identification";
import { AI_INSPECTION_RECOMMENDATIONS_SYSTEM } from "@/lib/admin-ai-prompts";
import { appendAiOperatorNotesSection } from "@/lib/admin-ai-operator-notes";
import {
  buildAiCommentGenerationContext,
  type AiOrderContextInput,
} from "@/lib/admin-ai-order-context";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import { ADMIN_TECHNICAL_RISKS_LABEL } from "@/lib/admin-workspace-field-labels";
import {
  throwIfBlankGeneratedComment,
  rethrowNormalizedIncompleteComment,
} from "@/lib/admin-ai-incomplete";
import {
  normalizeProvinExpertAiComment,
  stripUnauthorizedEuroAmounts,
} from "@/lib/source-summary-comment-format";
import { applyPaintGaugeStaticBlock } from "@/lib/paint-gauge-static-block";
import { AI_ROUTE_BUDGET_MS, createAiRequestBudget } from "@/lib/ai-request-budget";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { applyExpertFieldGuards, type ExpertFieldGuardOptions } from "@/lib/ai-expert-field-guards";
import { dealerServiceRecordsMissing } from "@/lib/dealer-data-absent-guard";
import { buildSituationMap } from "@/lib/ai-situation-map";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import { oilOemUnknownFromFacts } from "@/lib/law-order-guards";
import { gearboxPromptBlock, resolveCanonicalGearbox } from "@/lib/gearbox-kind-guard";
import { dropRiskInspectionDuplicates } from "@/lib/risk-inspection-dedupe";
import { rewriteRiskKmRanges } from "@/lib/risk-km-range-guard";
import { ensureRecallDealerCheckSentence } from "@/lib/law-29-12-guards";
import { AI_INSPECTION_GENERAL_ETALON_RULES } from "@/lib/admin-ai-tech-risk-v2-prompts";

/**
 * 27.11 (S-AI1/S-AI2): pēc AI - EUR, remonta minējumi, bezavota kalibrēšana un kārbai pretrunīgi
 * teikumi ārā PIRMS statiskā krāsas biezuma bloka (tas ir fiksēts teksts, to neaiztiek).
 */
function finalizeInspectionComment(text: string, guards: ExpertFieldGuardOptions = {}): string {
  // 29.12 (Nils): atsaukumu analīzes nav - klātienes ieteikumos viens teikums par pārbaudi pie oficiālā dīlera (pēc VIN).
  return applyPaintGaugeStaticBlock(
    ensureRecallDealerCheckSentence(
      applyExpertFieldGuards(stripUnauthorizedEuroAmounts(normalizeProvinExpertAiComment(text)), guards),
      guards.manualPlain ?? "",
    ),
  );
}

export async function generateInspectionRecommendationsWithAi(
  input: AiOrderContextInput,
): Promise<string> {
  const context = await buildAiCommentGenerationContext(input, "summary");
  if (!context.trim()) {
    throw new Error("empty_order_context");
  }

  const techPlain = adminRichHtmlToPlainText(input.technicalRiskAnalysis ?? "").trim();
  const techSection = techPlain
    ? `\n\n---\n\nJau sagatavotā „${ADMIN_TECHNICAL_RISKS_LABEL}” (pārvērt par klātienes soļiem; nedublē visu eseju):\n\n${techPlain}\n`
    : "";

  const identificationBrief = buildAggregateIdentificationBrief({
    sourceBlocks: input.sourceBlocks,
    vin: input.vin,
  });
  const gearbox = resolveCanonicalGearbox({ sourceBlocks: input.sourceBlocks, vin: input.vin, contextText: context });
  const gearboxBlock = gearboxPromptBlock(gearbox);
  const facts = buildCanonicalFacts(input);
  const guards: ExpertFieldGuardOptions = {
    gearbox,
    sourceText: context,
    dealerDataMissing: dealerServiceRecordsMissing(mergeSourceBlocksWithDefaults(input.sourceBlocks)),
    // 17.12: starpnieku ķēde no SITUĀCIJAS KARTES (strukturēti dati), ne regex no prompta teksta.
    intermediaryImport: buildSituationMap(input, { facts }).intermediaryImport,
    oilOemUnknown: oilOemUnknownFromFacts(facts),
    manualPlain: input.manualBasePlain,
  };
  // 17.12 (Nils): kaišu skaidrojumos bez tipiskā nobraukuma diapazoniem - «šajā nobraukuma posmā».
  // 22.12: riska skaidrojums apskatē netiek atkārtots burtiski (deterministisks sargs).
  const finalize = (t: string) =>
    dropRiskInspectionDuplicates(rewriteRiskKmRanges(finalizeInspectionComment(t, guards), context), techPlain, input.manualBasePlain ?? "");

  const userPrompt = appendAiOperatorNotesSection(
    `Pasūtījuma ID: ${input.sessionId}

${identificationBrief}
${gearboxBlock ? `\n${gearboxBlock}\n` : ""}
${AI_INSPECTION_GENERAL_ETALON_RULES}

${context}
${techSection}
---

Sagatavo ieteikumus klātienes apskatei (lauks „2. Ieteikumi klātienes apskatei”).

OBLIGĀTI sintezē no VISIEM pieejamajiem avotiem un konteksta blokiem augstāk:
- visi avotu bloki / tabulas / esošie komentāri;
- tehnisko risku sadaļa (ja ir);
- nobraukums, negadījumi, TA, dīleris, pārdevējs, cena;
- vēsturiskie līdzīgo auto auditi un agregātu mācījumi (ja ir).

Katra rindkopa - konkrēta pārbaude + kāpēc šim auto. Garums: tik soļu, cik šim auto ir darāmu (tipiski 6-12; noklusējuma 350-800 NEATTIECAS). NE pa vienai rindkopai katram risku blokam - grupē pēc tā, ko pircējs redz, dzird, izmēra vai vaicā.
NERAKSTI krāsas biezuma lekciju un neizdomā citus mikronu diapazonus. Statiskais bloks „Virsbūves stāvoklis un krāsas biezums” (100 līdz 150 µm; starpība 50 līdz 150 µm; iekšējās ailes uz pusi mazāk) tiek pievienots renderēšanas laikā. Šis bloks neaizstāj citus soļus. Neizdomā, ka rūsa vai pārkrāsojums jau ir.
Ja kontekstā ir „Ziemas sāls / rūsas ekspozīcija” ar OBLIGĀTI - extra sadaļa ar vietām no brīfa (arkas, sliekšņu apakšas, apakšdaļa; bagāžnieka vāks pie numura zīmes gaismām TIKAI ja brīfs saka tērauds). Nosauc tikai brīfa valstis. Ja bloka NAV, par Lietuvu/Igauniju/Zviedriju un „turpmāko sāli” NERAKSTI.
Ja kontekstā ir „Itālija / Francija: vizuālā piesardzība” ar VIZUĀLA PIESARDZĪBA - īsa piezīme par pārkrāsotiem paneļiem un kosmētiku, ne rūsas joslas šablons. Ja bloka NAV, Itāliju/Franciju neizdomā.
Ja aprīkojumā / sludinājumā / identifikācijas datos ir lūka vai panorāmas lūka - OBLIGĀTI atsevišķa rindkopa par grīdas paklājiem, mitrumu un iespējami cietām jumta lūkas drenāžām (VW grupā, īpaši Volkswagen, tas ir tipiski). Ja lūkas datos nav - šo tēmu neizdomā.
Kārbas tēmas TIKAI pēc IELĀDĒTĀS ĀTRUMKĀRBAS (ja bloks augstāk ir): manuālajai kārbai DSG / divsajūga / S tronic / automāta soļus NERAKSTI; automātam sajūga pedāļa soļus NERAKSTI.
Ja šim auto ir 7 pakāpju S-Tronic / divsajūgs: ieteikumos jābūt lēnai uzsākšanai pēc bremžu atlaišanas un vieglas gāzes, plus straujai apstāšanās pēc brauciena (bez grūdieniem). Ja ir divmasu spararats: graboņa pie kreisā priekšējā riteņa, aukstam un siltam, un vibrācija paātrinoties. Ja ir Audi/VW 3.0 V6 TDI no ~2012: dzesēšanas / termostata / starpdzesētāja noplūdes GAN pirms, GAN pēc dinamiska brauciena. Sajūga stāstu NEKOPĒ uz Tiptronic.
PIRMS ieteikt zobsiksnas, ķēdes, ūdenssūkņa vai kārbas eļļas maiņu (jebkura marka): izlasi dīlera Veiktos darbus un Komentārus. Ja darbs jau fiksēts, to kā „jāmaina” NERAKSTI. Ķēde pret zobsiksnu - tikai pēc šī motora koda vai fiksētas maiņas.
${!techPlain ? "Tehnisko risku sadaļas vēl nav - vispirms web meklēšana šīs paaudzes/motora tipiskajām kaitēm (Eiropas forumi), tad pārvērt tās par klātienes soļiem. Neizdomā defektus." : ""}
Tonis atturīgs: bez „kritisks”, „anomālija”, „katastrofāls” un bez izsaukuma zīmēm.
NEATKĀRTO jau uzrakstīto tehnisko risku eseju, avotu komentārus, nobraukuma/negadījumu tekstu vai kopsavilkuma verdiktu - tikai pārvērt signālus par klātienes soļiem.`,
    {
      operatorNotes: input.operatorNotes,
      existingDraftPlain:
        input.existingDraftPlain?.trim() ||
        adminRichHtmlToPlainText(input.inspectionPlan ?? "").trim() ||
        undefined,
    },
  );

  const generate = techPlain ? adminGenerateTextWithVocabulary : adminGenerateTextWithWebSearch;
  try {
    const raw = await generate({
      modelTier: input.modelTier,
      systemInstruction: AI_INSPECTION_RECOMMENDATIONS_SYSTEM,
      userPrompt,
      qualityField: "inspection",
      temperature: 0.35,
      stream: input.stream,
      budget: createAiRequestBudget(AI_ROUTE_BUDGET_MS.text),
      ...(techPlain ? {} : { maxSearches: 4 }),
    });
    return throwIfBlankGeneratedComment(finalize(raw));
  } catch (e) {
    rethrowNormalizedIncompleteComment(e, finalize);
  }
}
