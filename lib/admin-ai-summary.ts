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
  applyReportOpeningSentence,
  reportClosingPromptBlock,
  reportClosingSignalsFromFacts,
  resolveReportClosing,
} from "@/lib/report-closing-sentence";
import { dealerServiceRecordsMissing } from "@/lib/dealer-data-absent-guard";
import { buildSituationMap } from "@/lib/ai-situation-map";
import { summaryVariantFromClientKind } from "@/lib/summary-shape";
import { resolveSummaryNextStep, summaryShapePromptBlocks } from "@/lib/summary-prompt-blocks";
import { formatReportNextStepBlock } from "@/lib/report-next-step-by-country";
import { formatRateSummarySentenceLv } from "@/lib/mileage-rate-segments";
import { odometerActualKmSentenceLv } from "@/lib/odometer-correction-estimate";
import { postprocessSummaryText } from "@/lib/summary-postprocess";
import { buildSummaryAlerts } from "@/lib/summary-alerts";
import { stripRecallText } from "@/lib/recall-text-law";
import { oilOemUnknownFromFacts } from "@/lib/law-order-guards";
import { ManualFactsLostError, findLostManualFacts } from "@/lib/ai-field-origin";
import { stripDamageMoneyAmounts } from "@/lib/tech-risk-text-postprocess";
import { identifyEngineGearboxPlatform } from "@/lib/admin-ai-engine-identification";
import { lookupTimingDrive, timingDrivePromptBlock } from "@/lib/unit-facts/timing-drive";

function finalizeSummaryComment(text: string, guards: ExpertFieldGuardOptions = {}): string {
  // PROVIN kopsavilkumā nav IRISS zīmoga (zīmolu nošķiršana).
  // 27.11 (S-AI1/S-AI2): EUR, remonta minējumi, bezavota kalibrēšana, kārbai pretrunīgi teikumi.
  // 01.01.2027 (Nils): ražotāja atsaukumus kopsavilkumā neraksta (arī dīlera kampaņas neatkārto).
  return stripIrissBrandStamp(
    stripRecallText(
      applyExpertFieldGuards(
        stripUnauthorizedEuroAmounts(normalizeProvinExpertAiComment(stripSummaryDualismOpener(text))),
        guards,
      ),
      "synthesis",
      guards.manualPlain ?? "",
    ),
  );
}

/**
 * 17.12: tas pats «SADALES PIEDZIŅA» bloks kā risku sadaļā (tikai tabula, bez maksas verifikācijas) -
 * kopsavilkuma riska rindkopa nevar pateikt ķēde/siksna pretēji tabulai; nezināmam kodam - nenosaukt.
 */
function summaryTimingDriveBlock(input: AiOrderContextInput): string {
  try {
    const id = identifyEngineGearboxPlatform({ sourceBlocks: input.sourceBlocks, vin: input.vin });
    const code = id.engine.confidence !== "C" ? id.engine.value : "";
    return timingDrivePromptBlock(lookupTimingDrive(code), code);
  } catch {
    return timingDrivePromptBlock(null, "");
  }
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
  const facts = buildCanonicalFacts(input);
  const situation = buildSituationMap(input, { facts });
  const guards: ExpertFieldGuardOptions = {
    gearbox,
    sourceText: [orderContext, techText, inspectionText].filter(Boolean).join("\n"),
    dealerDataMissing: dealerServiceRecordsMissing(blocks),
    // 17.12: starpnieku ķēde no SITUĀCIJAS KARTES (strukturēti dati), ne regex no prompta teksta.
    intermediaryImport: situation.intermediaryImport,
    oilOemUnknown: oilOemUnknownFromFacts(facts),
    manualPlain: input.manualBasePlain,
  };
  // 17.12: B2B (auto tirgotājs) - bez tehniskā riska rindkopas; variantu nosaka situācijas karte.
  const variant = summaryVariantFromClientKind(situation.clientKind);
  // 01.12 (Nils A) + 17.12 (Golf etalons): secinājums pēc deterministiskiem faktiem ir PIRMAIS teikums;
  // beigu «Kopsavilkums: …» vairs nepievieno (modeļa uzrakstīto izņem). B2B - bez pirkuma ietvara.
  const closing = resolveReportClosing(reportClosingSignalsFromFacts(facts), variant);
  const nextStep = resolveSummaryNextStep(facts, situation);
  // 17.12 (reālais tests): pirkuma ievads, kategorisks termiņš, viens nākamais solis, tempi, skaitļi vienreiz, garums.
  const manualBase = input.manualBasePlain?.trim() || "";
  const alerts = buildSummaryAlerts({
    registrationStatus: blocks.csdd.registrationStatus,
    nextInspectionDate: facts.ta.nextInspectionDate || blocks.csdd.nextInspectionDate,
    lastInspectionDate: facts.ta.lastInspectionDate,
    priceHistory: blocks.tirgus.priceHistory,
    photoPlain: adminRichHtmlToPlainText(blocks.listing_analysis.photoAnalysis),
    // 29.12 (Nils): dīkstāves kopsavilkumā obligāti (iepriekš tikai nobraukuma laukā).
    standstills: situation.standstills,
  });
  const finalize = (t: string) => {
    const opened = applyReportOpeningSentence(stripDamageMoneyAmounts(finalizeSummaryComment(t, guards)), closing.sentence);
    const ctx = {
      variant,
      nextStep: nextStep.steps[0] ?? null,
      rateSentence: formatRateSummarySentenceLv(facts.mileageRates, {
        hasRateAnomaly: (facts.mileageRateAnomalies ?? []).length > 0,
      }),
      odometerLowReadings: facts.odometerLowReadings,
      odometerCorrection: facts.odometerCorrection,
      listingKm: facts.listingMileage?.km ?? null,
      entryTypos: facts.entryTypos,
      smallOdometerDrops: facts.smallOdometerDrops,
      rateAnomalies: facts.mileageRateAnomalies,
      alerts,
      ...(manualBase ? { manualPlain: manualBase } : {}),
    };
    // 17.12 (6. kārta): papildināšanas režīmā manuālos faktus pārbauda pirms garuma saīsināšanas - cietie griesti
    // (1 200) strādā arī «manuāli labots» laukam, nevis atstāj garo operatora tekstu.
    if (manualBase) {
      const lost = findLostManualFacts(manualBase, postprocessSummaryText(opened, { ...ctx, skipLengthTrim: true }));
      if (lost.length) throw new ManualFactsLostError(lost);
    }
    return postprocessSummaryText(opened, ctx);
  };
  const shapeBlocks = summaryShapePromptBlocks({
    variant,
    closingBlock: [
      reportClosingPromptBlock(closing),
      // 23.12 (BMW 530d): viens skaitlis par faktisko nobraukumu; pilnais odometra teksts paliek nobraukuma laukā.
      facts.odometerCorrection
        ? `FAKTISKAIS NOBRAUKUMS (2. rindkopas sākumā, burtiski, vienreiz): «${odometerActualKmSentenceLv(facts.odometerCorrection, facts.listingMileage?.km)}» «ODOMETRA ANOMĀLIJA» tekstu un ievades kļūdas šeit NEKOPĒ. Tālāk - īpašnieki, valstis, bojājumi vienā teikumā, svarīgākais tehniskais risks ar iemeslu.`
        : "",
    ]
      .filter(Boolean)
      .join("\n"),
    nextStepBlock: formatReportNextStepBlock(nextStep),
    technicalRisksPlain: adminRichHtmlToPlainText(technicalRisks),
    timingDriveBlock: summaryTimingDriveBlock(input),
  });

  const userPrompt = appendAiOperatorNotesSection(
    `Pasūtījuma ID: ${input.sessionId}
${vehicleHint ? `Identificētais auto (CSDD): ${vehicleHint}` : ""}
${gearboxBlock ? `\n${gearboxBlock}\n` : ""}
${orderContext ? `${orderContext}\n\n---\n\n` : ""}Sagatavo gala kopsavilkumu klientam laukam „3. Kopsavilkums” pēc formas (Golf etalons): secinājums pirmais, tad vēsture un nobraukums ar tempiem, nākamais solis (ja ir), bojājumi vienā teikumā${variant === "PRIVĀTS" ? ", svarīgākais tehniskais risks" : ""}.

OBLIGĀTI:
- NEATKĀRTO jau ģenerētos teikumus no avotiem / nobraukuma / negadījumiem / „${ADMIN_TECHNICAL_RISKS_LABEL}” / apskates - šeit tikai secinājums un loģika.
- Neapgalvo defektu, kas datos nav fiksēts; ja kāds punkts nav pierādīts - konkrēti, ko pārbaudi servisā, bez vispārīga saraksta. Nav pirkuma lēmuma - lēmumu pieņem klients.
- Īpašnieku skaitu ņem no sadaļas „Īpašnieku skaits (reconcilēts)” - neskaiti avotus kopā.
- WRAP_FILM: tikai ja ŠĪ pasūtījuma datos jau ir fiksēta aplīmēšana; citādi par plēvi NERAKSTI.
- Eļļas maiņas intervālu tabulu / matemātiku NEATKĀRTO - tas ir laukā „Eļļas maiņas intervāli”.

${shapeBlocks}`,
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
