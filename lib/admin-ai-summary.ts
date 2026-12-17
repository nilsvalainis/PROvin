import "server-only";

import { adminGenerateExpertText } from "@/lib/admin-ai-dispatch";
import { AI_SUMMARY_ANALYSIS_SYSTEM } from "@/lib/admin-ai-prompts";
import { appendAiOperatorNotesSection } from "@/lib/admin-ai-operator-notes";
import {
  buildAiCommentGenerationContext,
  type AiOrderContextInput,
} from "@/lib/admin-ai-order-context";
import { adminRichHtmlToPlainText, stripIrissBrandStamp } from "@/lib/admin-rich-comment-html";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { ADMIN_TECHNICAL_RISKS_LABEL } from "@/lib/admin-workspace-field-labels";
import {
  throwIfBlankGeneratedComment,
  rethrowNormalizedIncompleteComment,
} from "@/lib/admin-ai-incomplete";
import { stripSummaryDualismOpener } from "@/lib/provin-banned-vocabulary";
import {
  normalizeProvinExpertAiComment,
  stripUnauthorizedEuroAmounts,
} from "@/lib/source-summary-comment-format";
import { applyExpertFieldGuards, type ExpertFieldGuardOptions } from "@/lib/ai-expert-field-guards";
import { gearboxPromptBlock, resolveCanonicalGearbox } from "@/lib/gearbox-kind-guard";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import {
  applyReportClosingSentence,
  reportClosingPromptBlock,
  reportClosingSignalsFromFacts,
  resolveReportClosing,
} from "@/lib/report-closing-sentence";
import { dealerServiceRecordsMissing } from "@/lib/dealer-data-absent-guard";
import { buildSituationMap } from "@/lib/ai-situation-map";

function finalizeSummaryComment(text: string, guards: ExpertFieldGuardOptions = {}): string {
  // PROVIN kopsavilkumā nav IRISS zīmoga (zīmolu nošķiršana).
  // 27.11 (S-AI1/S-AI2): EUR, remonta minējumi, bezavota kalibrēšana, kārbai pretrunīgi teikumi.
  return stripIrissBrandStamp(
    applyExpertFieldGuards(
      stripUnauthorizedEuroAmounts(normalizeProvinExpertAiComment(stripSummaryDualismOpener(text))),
      guards,
    ),
  );
}

function expertSection(label: string, html: string): string {
  const t = adminRichHtmlToPlainText(html).trim();
  if (!t) return "";
  return `### ${label}\n${t}`;
}

export async function generateSummaryAnalysisWithAi(input: AiOrderContextInput): Promise<string> {
  const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
  const sellerPortrait = blocks.listing_analysis.sellerPortrait;
  const technicalRisks = input.technicalRiskAnalysis ?? "";
  const inspectionPlan = input.inspectionPlan ?? "";
  const priceFit = input.priceFit ?? "";

  const sellerText = expertSection("Pārdevēja portrets", sellerPortrait);
  const techText = expertSection(`1. ${ADMIN_TECHNICAL_RISKS_LABEL}`, technicalRisks);
  const inspectionText = expertSection("2. Ieteikumi klātienes apskatei", inspectionPlan);
  const priceText = expertSection("Cenas atbilstība", priceFit);

  const orderContext = await buildAiCommentGenerationContext(
    {
      ...input,
      irissSummary: undefined,
    },
    "summary",
  );

  if (!orderContext.trim() && !sellerText && !techText && !inspectionText && !priceText) {
    throw new Error("empty_order_context");
  }

  const makeModel = blocks.csdd.makeModel.trim();
  const fuel = blocks.csdd.fuelType.trim();
  const vehicleHint = [makeModel, fuel].filter(Boolean).join(", ");
  const gearbox = resolveCanonicalGearbox({ sourceBlocks: blocks, vin: input.vin, contextText: orderContext });
  const gearboxBlock = gearboxPromptBlock(gearbox);
  // Avotu teksts kalibrēšanas pārbaudei: konteksts + jau sagatavotās sadaļas.
  const guards: ExpertFieldGuardOptions = {
    gearbox,
    sourceText: [orderContext, techText, inspectionText].filter(Boolean).join("\n"),
    dealerDataMissing: dealerServiceRecordsMissing(blocks),
    // 17.12: starpnieku ķēde no SITUĀCIJAS KARTES (strukturēti dati), ne regex no prompta teksta.
    intermediaryImport: buildSituationMap(input).intermediaryImport,
  };
  // 01.12 (Nils A): noslēguma teikums pēc deterministiskiem faktiem - tikai konstatētais, bez verdikta.
  const closing = resolveReportClosing(reportClosingSignalsFromFacts(buildCanonicalFacts(input)));
  const finalize = (t: string) => applyReportClosingSentence(finalizeSummaryComment(t, guards), closing.sentence);

  const userPrompt = appendAiOperatorNotesSection(
    `Pasūtījuma ID: ${input.sessionId}
${vehicleHint ? `Identificētais auto (CSDD): ${vehicleHint}` : ""}
${gearboxBlock ? `\n${gearboxBlock}\n` : ""}
${orderContext ? `${orderContext}\n\n---\n\n` : ""}Sagatavo gala kopsavilkumu klientam laukam „3. Kopsavilkums”.

Uzdevums: apspriestie **fakti** + **tikai ja vajag** ieteikumi ar **pārbaudi servisā**. Sāc ar faktu, ne ar vēstures vērtējumu. Bez dual-history ievada, bez on-one-hand pretstatījuma.

OBLIGĀTI:
- Šī ir vieta, kur avotu dati tiek sasaistīti - pārējos laukos katrs avots pastāsta tikai savu daļu.
- NEATKĀRTO un neapkopo jau ģenerētos teikumus no avotiem / nobraukuma / negadījumiem / „${ADMIN_TECHNICAL_RISKS_LABEL}” / apskates.
- Neveido „CSDD… AutoDNA… CarVertical…” katalogu.
- „Fakti” (fiksētais, apspriestais) + „Rekomendācija” TIKAI ja kāds punkts nav 100% pierādīts un prasa servisa / klātienes pārbaudi. Ja ieteikuma nav vajadzības, rekomendāciju IZLAID.
- Neapgalvo defektu, kas datos nav fiksēts. Nav pirkuma lēmuma (buy / do-not-buy) - PROVIN dod ieteikumus, lēmumu pieņem klients.
- Tonis atturīgs un profesionāls: bez „kritisks”, „anomālija”, „katastrofāls”, bez izsaukuma zīmēm.
- NESĀC ar „Sveiki” vai sarunas uzrunu. NESĀC ar dual-history / on-one-hand ievadu.
- NERAKSTI cenas, tirgus EUR joslas, remonta/apkopes izmaksas - tās ir „Cenas vērtējums” un 1. sadaļa. Bez € / EUR skaitļiem.
- Īpašnieku skaitu ņem no sadaļas „Īpašnieku skaits (reconcilēts)” - neskaiti AutoDNA+CarVertical+reģistrus kopā.
- Neraksti nekādu zīmolu zīmogu / parakstu beigās (nekad „Inspected by IRISS”).
- WRAP_FILM: tikai ja ŠĪ pasūtījuma datos jau ir fiksēta aplīmēšana. Šī rinda NAV fakts. Ja datos nav - par plēvi NERAKSTI.
- Eļļas maiņas intervālu tabulu / matemātiku NEATKĀRTO - tas ir laukā „Eļļas maiņas intervāli”.

${reportClosingPromptBlock(closing)}`,
    {
      operatorNotes: input.operatorNotes,
      existingDraftPlain:
        input.existingDraftPlain?.trim() ||
        adminRichHtmlToPlainText(input.irissSummary ?? "").trim() ||
        undefined,
    },
  );

  try {
    // Bez tīmekļa meklēšanas: kopsavilkums sintezē jau sagatavotās sadaļas.
    // Gemini Flash + Google Search + thinking pie 8192 izejas tokeniem nogrieza
    // tekstu (MAX_TOKENS) — daļa palika laukā ar ai_incomplete_comment.
    const raw = await adminGenerateExpertText({
      modelTier: input.modelTier,
      systemInstruction: AI_SUMMARY_ANALYSIS_SYSTEM,
      userPrompt,
      qualityField: "summary",
      temperature: 0.3,
      stream: input.stream,
    });
    return throwIfBlankGeneratedComment(finalize(raw));
  } catch (e) {
    rethrowNormalizedIncompleteComment(e, finalize);
  }
}
