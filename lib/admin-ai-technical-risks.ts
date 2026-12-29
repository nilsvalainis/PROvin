import "server-only";

import {
  adminGenerateExpertText,
  adminGenerateRawTextWithWebSearch,
  adminGenerateTextWithWebSearch,
} from "@/lib/admin-ai-dispatch";
import { buildAggregateIdentificationBrief } from "@/lib/admin-ai-aggregate-identification";
import { AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM } from "@/lib/admin-ai-prompts";
import { appendAiOperatorNotesSection } from "@/lib/admin-ai-operator-notes";
import {
  buildAiCommentGenerationContext,
  type AiOrderContextInput,
} from "@/lib/admin-ai-order-context";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import { enforceSmallOdometerDropText } from "@/lib/odometer-small-drop";
import { ensureParticulateRiskSection } from "@/lib/csdd-inspection-emissions";
import { ensureDpfForeignInspectionRisk } from "@/lib/dpf-foreign-inspection-law";
import { lintTechRiskChecklist, techRiskChecklistPromptBlock, type TechRiskChecklistItem } from "@/lib/tech-risk-checklist";
import { buildTechRiskChecklistForOrder, serviceIntervalsForOrder } from "@/lib/tech-risk-checklist-facts";
import { applyServiceIntervalGuards, serviceIntervalsPromptBlock, type ServiceIntervalEntry } from "@/lib/kb-service-intervals";
import { stripRecallAnalysis } from "@/lib/law-29-12-guards";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { ADMIN_TECHNICAL_RISKS_LABEL } from "@/lib/admin-workspace-field-labels";
import {
  throwIfBlankGeneratedComment,
  rethrowNormalizedIncompleteComment,
} from "@/lib/admin-ai-incomplete";
import {
  dropTechnicalRisksSectionTitle,
  normalizeProvinExpertAiComment,
  stripUnauthorizedEuroAmounts,
} from "@/lib/source-summary-comment-format";
import {
  allowCostBands,
  isTechRiskV2Enabled,
  parseAnthropicComponentsFromOperatorNotes,
  resolveTechRiskV2Tiers,
  type TechRiskV2Tiers,
} from "@/lib/admin-ai-tech-pipeline-config";
import { buildTechRiskSourceFactsBrief } from "@/lib/admin-ai-tech-risk-source-facts";
import { identifyEngineGearboxPlatform } from "@/lib/admin-ai-engine-identification";
import { generateTechnicalRiskMapWithAi } from "@/lib/admin-ai-technical-risk-map";
import {
  buildDealerFactsBrief,
  checkMapAgainstDealerFacts,
  collectForeignDealerLanguageFlags,
  extractDealerFacts,
  fillAlreadyDoneEvidenceFromDealer,
  redactDealerOriginalLanguage,
  replaceForeignAlreadyDoneEvidenceFromDealer,
  type DealerFacts,
  type DealerMapIssue,
} from "@/lib/admin-ai-dealer-facts";
import {
  formatTechnicalRiskLintErrors,
  lintTechnicalRiskText,
} from "@/lib/admin-ai-technical-risk-lint";
import { AI_RISK_LANGUAGE_ETALON_RULES, AI_TECH_RISK_V2_TEXT_SYSTEM } from "@/lib/admin-ai-tech-risk-v2-prompts";
import { qaTechnicalRiskText } from "@/lib/admin-ai-technical-risk-qa";
import {
  buildTechRiskOperatorFlags,
  stripTechnicalRiskEurSentences,
  verifiedKbCostBandsFromMap,
  type TechnicalRiskMap,
} from "@/lib/admin-ai-technical-risk-map-types";
import { PROVIN_KB_EUR_ACTIVE } from "@/lib/provin-kb";
import {
  gearboxPromptBlock,
  resolveCanonicalGearbox,
  stripGearboxContradictions,
  textContradictsGearbox,
  type CanonicalGearbox,
} from "@/lib/gearbox-kind-guard";
import { stripRepairSpeculation } from "@/lib/ai-expert-field-guards";
import { dealerServiceRecordsMissing, stripDealerDataMentions } from "@/lib/dealer-data-absent-guard";
import { softenDealerAbsenceWording, stripRiskSectionAbsenceAndInspection } from "@/lib/dealer-wording-guard";
import { formatApplicableUnitFactsForPrompt, parseVehicleYear } from "@/lib/unit-facts/check";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import { buildSituationMap } from "@/lib/ai-situation-map";
import { dedupeOilThoughts } from "@/lib/oil-interval-dealer-notes";
import { ensureOilNotSkippedNote, oilOemUnknownFromFacts, stripOemOilIntervalClaims } from "@/lib/law-order-guards";
import { isGeminiAdminTier } from "@/lib/ai-admin-model-tier";
import {
  checkTimingDriveText,
  normalizeEngineCode,
  canonicalizeTimingDriveSentences,
  stripTimingDriveContradictions,
  timingDrivePromptBlock,
  type TimingDriveFact,
} from "@/lib/unit-facts/timing-drive";
import {
  formatMissingKnownIssuesLintError,
  missingConfirmedKnownIssues,
  timingDriveOperatorFlag,
  verifyCodeKnownIssues,
  type VerifyGenerate,
} from "@/lib/tech-risk-verify";
import { postprocessTechnicalRiskText } from "@/lib/tech-risk-text-postprocess";
import { clientVisibleComment } from "@/lib/client-comment-sanitize";
import { buildVehicleWrapFactsBrief } from "@/lib/vehicle-wrap-facts";
import { rewriteRiskKmRanges } from "@/lib/risk-km-range-guard";
import {
  dealerComponentSet,
  ensureDealerEvidenceMentioned,
  gearboxTermLv,
  groundingDropFlags,
  groundRiskSections,
  isObligatoryRiskHeading,
  type RiskGroundSignals,
} from "@/lib/tech-risk-grounding";
import { buildRiskGroundSignals, powertrainKnowledgeBriefForOrder } from "@/lib/tech-risk-ground-signals";
import {
  commentContradictsPowertrain,
  extractLoadedPowertrainIdentity,
  powertrainIdentityPromptBlock,
} from "@/lib/comment-powertrain-guard";

function withDealerFlags(flags: string[], issues: DealerMapIssue[]): string[] {
  return [...flags, ...issues.map((i) => `${i.id}: ${i.message}`)];
}

export type TechnicalRiskAnalysisResult = {
  text: string;
  technicalRiskMap?: TechnicalRiskMap | null;
  lintWarning?: string | null;
  operatorFlags?: string[];
};

const TECH_RISK_COMMENT_OPTS = { splitDealerRoleHeadings: false } as const;

function finalizeText(raw: string, keepVerifiedEur = false): string {
  const withoutTitle = dropTechnicalRisksSectionTitle(raw);
  const normalized = normalizeProvinExpertAiComment(withoutTitle, TECH_RISK_COMMENT_OPTS);
  const cleaned = keepVerifiedEur ? normalized : stripUnauthorizedEuroAmounts(normalized);
  return throwIfBlankGeneratedComment(cleaned);
}

function unitFactsPromptBlock(input: AiOrderContextInput, identificationBrief: string): string {
  const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
  return formatApplicableUnitFactsForPrompt({
    contextText: [identificationBrief, blocks.csdd.makeModel, blocks.csdd.fuelType, input.vin ?? ""]
      .filter((s) => s.trim())
      .join("\n"),
    vehicleLabel: blocks.csdd.makeModel.trim() || undefined,
    year: parseVehicleYear(blocks.csdd.modelYear, blocks.csdd.firstRegistration),
  });
}

function buildLegacyUserPrompt(
  input: AiOrderContextInput,
  identificationBrief: string,
  orderContext: string,
  /** 29.12: KB «atrasts pēc ģimenes» / IDENTIFIKĀCIJAS LAPA, ja precīzā koda bāzē nav. */
  knowledgeBrief = "",
): string {
  const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
  const makeModel = blocks.csdd.makeModel.trim();
  const identity = extractLoadedPowertrainIdentity(blocks, { vin: input.vin });
  const fuel = identity.fuelRaw || blocks.csdd.fuelType.trim();
  const vehicleHint = [makeModel, fuel, identity.engineCode].filter(Boolean).join(", ");
  const powertrainBlock = [
    powertrainIdentityPromptBlock(identity),
    gearboxPromptBlock(resolveCanonicalGearbox({ sourceBlocks: blocks, vin: input.vin, contextText: orderContext })),
  ]
    .filter((s) => s.trim())
    .join("\n\n");
  const verifiedFacts = unitFactsPromptBlock(input, identificationBrief);
  // j26: v1 (noklusējums, ja TECH_RISK_V2 != "1") saņem to pašu dīlera faktu brīfu kā v2.
  const dealerFactsBrief = buildDealerFactsBrief(
    extractDealerFacts({ oneauto: blocks.oneauto, autoRecords: blocks.auto_records }),
  );
  return appendAiOperatorNotesSection(
    `Pasūtījuma ID: ${input.sessionId}
${vehicleHint ? `Identificētais auto (CSDD): ${vehicleHint}` : ""}

${identificationBrief}
${powertrainBlock ? `\n${powertrainBlock}\n` : ""}
${verifiedFacts ? `\n${verifiedFacts}\n` : ""}
${dealerFactsBrief.trim() ? `\n${dealerFactsBrief}\n` : ""}
${knowledgeBrief.trim() ? `\n${knowledgeBrief.trim()}\n` : ""}
${orderContext}

---

Sagatavo tehnisko risku analīzi laukam „${ADMIN_TECHNICAL_RISKS_LABEL}”. Šī ir atskaites svarīgākā komentāru sadaļa. Garums seko datiem: 4-7 sadaļas, 1 200-2 500 rakstz. Īsāka analīze nav kļūda.

OBLIGĀTI:
- Identificē agregātu **iekšēji** (tilpums, jauda kW, degviela, izmešu klase, gads, dzinēja kods, kārba, piedziņa). Ja koda NAV: tajā pašā markā un līdzīgā gadu joslā ņem **kW + cm³ + degvielu** kā 1. kandidātu (modeļi var atšķirties) un meklē to. IZVADĒ nesāc ar sadaļas nosaukumu un nesāc ar slavinošu prezentāciju („viens no veiksmīgākajiem”, „uzticamākais”, „veiksmīgākā konstrukcija”, „Dzinēja konstrukcija un resurss”, „Agregātu identifikācija”, „Dzinēja identifikācija”, „Riska kartē”). Faktu teikums par aprīkojumu + šī mezgla risku ir atļauts. Tīra markas tūre bez riska fakta - aizliegta. Pirmā sadaļa = konkrēts riska fakts, ar km un vecuma kalibrāciju tajā pašā sadaļā. Dzinēja/kārbas fakti tikai tad, kad tie izskaidro risku. Ja precīzs kods nav avotos - iekšēji turi 1–2 kandidātus; izvadē nosauc tos tikai pie attiecīgā riska, kā hipotēzi, ne kā reģistrā nolasītu faktu. **PACK RECONCILE:** pirms pakas apgalvojuma salīdzini ar šī auto kW/kodu (D5244T11 = ~158 kW biturbo, ne viens turbo). Atturīgi: nelieto „obligāti”, „kritiski”, „netiek rekomendēts”; vietā „paaugstināts risks”, „var novest pie”.
- Formāts: virsraksts savā rindā, tad 2-4 teikumi. NEKAD neizvadi *, ** vai citus Markdown simbolus.
- **Kalibrē riskus pret šī auto aptuveno nobraukumu un vecumu:** kas šajā vecumā un nobraukumā var būt jau aktuāls (tad svarīgi, vai darbs ir servisa vēsturē), kas var būt sagaidāms nākamajos ~20–40 tūkst. km, un kas ir tikai tāla perspektīva. Sakārto pēc **varbūtības × ietekmes** (BEZ EUR). Piemērs: 300 tūkst. km M57 ar labu eļļu ir ierasts darba mūžs; tas pats km uz N57 ir pavisam cits stāsts; D5244T11 (~158 kW biturbo) - bloka/dzesēšanas risks, NE „viens turbo bez bloka plaisām”.
- **Tikai aktuālie mezgli:** raksti TIKAI šim agregātam, šai kārbai un šim aprīkojumam. Citu kodu kaites NEMINI, pat lai tās noliegtu. Dārgo ekstraprīkojumu nosauc tikai ja SA/dīleris/operators to rāda šim auto. Ja paka konflikte ar kW/kodu - meklē un labo, nekopē paku.
- **Nepārspīlē:** neuzskaiti visu, kas teorētiski var salūzt, un nepasniedz pie 250 000 km tipisku problēmu kā draudu pie 90 000 km. Svarīgākais risks pirmais (varbūtība × ietekme); risku skaitu neierobežo - tik sadaļu, cik ir pamatotu šim auto, nedrošo atzīmē kā iespējamu. Ja aina pēc datiem ir relatīvi labvēlīga, to pasaki kalibrēti. Ilgtermiņa kaprīzi (elektronika, eļļas noplūdes, hidromufte 15-20 gadu vecumā) nošķir no „šis auto tuvākajā laikā būs problemātisks”.
- KODS NAV ZINĀŠANU BĀZĒ (Nils 29.12): tas NAV «nezināms». No markas, paaudzes, tilpuma, jaudas, degvielas un kārbas tipa nosauc ticamāko dzinēju / kārbu ar ticamību un raksti šīs ģimenes tipiskos riskus, nedrošo atzīmējot kā iespējamu. Risku neizlaid tikai tāpēc, ka koda nav bāzē.
- SECĪBA visiem ražotājiem: vispirms ŠĪ auto dzinēja kods (vai 1-2 kandidāti no kW/cm³/gada), tad web meklēšana šim kodam (konstrukcija, ķēde/zobsiksna, tipiskās kaites), tad raksti. Pakas rindkopu lieto tikai ja tā nosauc to pašu kodu/joslu. Neizdomā citātus un kampaņu numurus.
- Garums: tik sadaļu, cik ir atšķirīga agregāta materiāla (4-7; LENGTH CEILINGS). Īsāka analīze nav kļūda. Noklusējuma 350-800 ŠEIT NEATTIECAS. Aizliegts aizpildīt ar TA nosegtiem nodiluma mezgliem. BEZ orientējošām EUR joslām. BEZ * / **.
- Tonis atturīgs un profesionāls: bez „kritisks”, „anomālija”, „katastrofāls”, bez izsaukuma zīmēm. Tipiskās vājās vietas: „šim dzinējam raksturīga”, „var novest pie”.
- Konkrēti mezgli, ne kategorijas (ķēde/zobsiksna un tās puse, turbo/VGT aktuators, iesmidzinātāji (sprauslas), DPF/EGR/AdBlue, kārbas tips un mehatronika, divmasu spararats, ūdens sūknis/termostats/hidromufte, eļļas noplūdes, reduktors un pilnpiedziņas sajūgs (kardānvārpstas krustiņi, karājošais gultnis), gaisa balstiekārta pret Dynamic Drive, EV baterija) — tikai tie, kas šim salikumam relevanti. NERAKSTI aptuvenās remonta izmaksas eiro.
- Izmanto PROVIN agregātu zināšanas un vēsturiskos auditus no konteksta; ja trūkst — web meklēšana tipiskajām vājajām vietām, tad pielāgo AKTĪVAJAM auto. Neizdomā kampaņu numurus, statistiku vai citātus.
- Sadaļu „Stiprās puses” / „Plusi” NERAKSTI (17.12). Apdrošināšanas / zaudējumu / remonta summas NERAKSTI.
- Kaišu skaidrojumā BEZ konkrētiem tipiskā nobraukuma diapazoniem („pie 150 000-200 000 km”) - „šajā nobraukuma posmā var parādīties …” (bez paskaidrojošām iekavām).
- Ja servisa vēsturē attiecīgais darbs ir fiksēts (Veiktie darbi, Servisa vēsture, Komentāri), NEIEKĻAUJ to kā „jāmaina” — pasaki, ka darbs datos jau ir. Ja ieraksta NAV - par to NERAKSTI vispār (ne „nav atrodams”, ne „nav fiksēts”, ne „servisa vēsturē nav”); neraksti „neatliekamu un obligātu” maiņu tikai tāpēc, ka odometrs pārsniedz OEM intervālu.
- TIKAI RISKS (Nils 16.12): katra rindkopa beidzas ar risku. Klātienes soļi („jāpārbauda”, „jāvērtē”, „jāklausās”, „ieteicams”, „vērts pārbaudīt”, „klātienē”, „testa braucienā”, „pārbaudes laikā”, dokumentu lūgšana) ir TIKAI „2. Ieteikumi klātienes apskatei”.
- Neizdomā VIN/km/EUR no šī pasūtījuma. NERAKSTI orientējošas remonta/apkopes EUR joslas.
- Ķēde pret zobsiksnu: tikai pēc šī motora koda vai pēc fiksētas siksnas/ķēdes maiņas šajā pasūtījumā. Nekad abus vienam dzinējam. Citas paaudzes vai cita koda kaites (jebkura marka) NELIEC, ja kods/tilpums nesakrīt.
- NEATKĀRTO jau uzrakstītos avotu/nobraukuma/negadījumu komentārus gandrīz tādā pašā garumā — tikai saisti tipisko agregāta risku ar šī auto datiem.
- Neraksti klātienes checklistu (2. sadaļa) un nedod pirkuma lēmumu (buy / do-not-buy) - PROVIN dod ieteikumus, lēmumu pieņem klients.
- Eļļas maiņas intervālu matemātiku (cik bieži mainīta, km pret OEM) NERAKSTI — tas ir laukā „Eļļas maiņas intervāli”; šeit maksimums viens teikums, ja long-life pret pilsētu ir pirkuma risks.
- WRAP_FILM: tikai ja ŠĪ pasūtījuma datos (sludinājums, avoti, operatora piezīmes) jau ir fiksēta aplīmēšana. Šī rinda NAV fakts par auto. Ja datos nav — par plēvi NERAKSTI.
- Ja kontekstā ir „Ziemas sāls / rūsas ekspozīcija” ar OBLIGĀTI — viena rindkopa: rūsa arkās, sliekšņu apakšās un apakšdaļā ir klimata risks, ne pierādīts defekts; cinkojums un svaiga TA to neatceļ. Bagāžnieka vāku / numura zīmes apgaismojumu nosauc TIKAI ja brīfs saka „Bagāžnieka vāks: tērauds”. Ja bloka NAV, par Lietuvu/Igauniju un „turpmāko sāli Latvijā” NERAKSTI.

${AI_RISK_LANGUAGE_ETALON_RULES}`,
    {
      operatorNotes: input.operatorNotes,
      existingDraftPlain:
        input.existingDraftPlain?.trim() ||
        adminRichHtmlToPlainText(input.technicalRiskAnalysis ?? "").trim() ||
        undefined,
    },
  );
}

/** 17.12: SITUĀCIJAS KARTE pirms kanoniskās faktu lapas (tas pats kā ✨ kontekstā). */
function situationAndFactsSheet(input: AiOrderContextInput): string {
  const facts = buildCanonicalFacts(input);
  const wrap = buildVehicleWrapFactsBrief({ ...input, notes: clientVisibleComment(input.notes) });
  return [buildSituationMap(input, { facts }).text, facts.sheet, wrap].filter(Boolean).join("\n\n");
}

async function generateV1(input: AiOrderContextInput): Promise<TechnicalRiskAnalysisResult> {
  const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
  const orderContext = await buildAiCommentGenerationContext(
    { ...input, technicalRiskAnalysis: undefined },
    "summary",
  );
  if (!orderContext.trim()) {
    throw new Error("empty_order_context");
  }
  const identificationBrief = buildAggregateIdentificationBrief({
    sourceBlocks: blocks,
    vin: input.vin,
  });
  const gearboxV1 = resolveCanonicalGearbox({ sourceBlocks: blocks, vin: input.vin, contextText: orderContext });
  const identificationV1 = identifyEngineGearboxPlatform({ sourceBlocks: blocks, vin: input.vin });
  const dealerFactsV1 = extractDealerFacts({ oneauto: blocks.oneauto, autoRecords: blocks.auto_records });
  const latestKmV1 = buildCanonicalFacts(input).latestKm;
  const knowledgeBrief = powertrainKnowledgeBriefForOrder({
    sourceBlocks: blocks,
    vin: input.vin,
    identification: identificationV1,
    engineCode: identificationV1.engine.confidence !== "C" ? identificationV1.engine.value : "",
    gearbox: gearboxV1,
    latestKm: latestKmV1,
  });
  const signalsV1 = buildRiskGroundSignals({
    sourceBlocks: blocks,
    vin: input.vin,
    notes: input.notes,
    identification: identificationV1,
    gearbox: gearboxV1,
    engineCode: identificationV1.engine.confidence !== "C" ? identificationV1.engine.value : "",
    dealerFacts: dealerFactsV1,
    latestKm: latestKmV1,
    dataText: buildTechRiskSourceFactsBrief({ vin: input.vin, notes: input.notes, sourceBlocks: blocks, dealerFacts: dealerFactsV1 }),
  });
  try {
    const raw = await adminGenerateTextWithWebSearch({
      modelTier: input.modelTier,
      systemInstruction: AI_TECHNICAL_RISKS_ANALYSIS_SYSTEM,
      userPrompt: buildLegacyUserPrompt(input, identificationBrief, orderContext, knowledgeBrief),
      qualityField: "technical_risks",
      temperature: 0.32,
      maxSearches: 6,
      maxTokens: 16_000,
      stream: input.stream,
    });
    return applyTechRiskFinalGuards(
      { text: finalizeText(raw) },
      gearboxV1,
      orderContext,
      dealerServiceRecordsMissing(blocks),
      undefined,
      dealerFactsV1,
      signalsV1,
    );
  } catch (e) {
    rethrowNormalizedIncompleteComment(e, (t) =>
      stripUnauthorizedEuroAmounts(
        normalizeProvinExpertAiComment(dropTechnicalRisksSectionTitle(t), TECH_RISK_COMMENT_OPTS),
      ),
    );
  }
}

function keepVerifiedEur(map: TechnicalRiskMap): boolean {
  if (!PROVIN_KB_EUR_ACTIVE) return false;
  return (
    allowCostBands() &&
    map.hide_cost_bands !== true &&
    verifiedKbCostBandsFromMap(map).length > 0
  );
}

/** 29.12: KB «atrasts pēc ģimenes» / IDENTIFIKĀCIJAS LAPA arī teksta solim (tas pats AI solis, bez papildu izsaukuma). */
function knowledgeBriefForText(input: AiOrderContextInput, map: TechnicalRiskMap, gearbox?: CanonicalGearbox | null): string {
  const engine = map.identification?.engine;
  const brief = powertrainKnowledgeBriefForOrder({
    sourceBlocks: input.sourceBlocks,
    vin: input.vin,
    identification: map.identification,
    engineCode: engine && engine.confidence !== "C" ? engine.value : "",
    gearbox: gearbox ?? null,
    latestKm: buildCanonicalFacts(input).latestKm,
  });
  return brief.trim() ? `\n${brief.trim()}\n` : "";
}

async function generateTextFromMap(
  input: AiOrderContextInput,
  map: TechnicalRiskMap,
  /** Kompakti AVOTU FAKTI (nevis viss konteksts) — teksta solis raksta no kartes. */
  sourceFactsBrief: string,
  tiers: TechRiskV2Tiers,
  lintErrors?: string,
  dealerFactsBrief?: string,
  gearbox?: CanonicalGearbox | null,
  timingBrief?: string,
  b2b = false,
): Promise<string> {
  const hideEur = map.hide_cost_bands === true || !allowCostBands() || !PROVIN_KB_EUR_ACTIVE;
  const verified = PROVIN_KB_EUR_ACTIVE ? verifiedKbCostBandsFromMap(map) : [];
  const costNote = hideEur
    ? "EUR nav: KB EUR joslas nav ieviestas, slēdzis paslēpj, vai ALLOW_COST_BANDS=false."
    : verified.length > 0
      ? "EUR atļauts TIKAI kā atsevišķs teikums no verificētas KB joslas (KB: + dated). Maksas katalogi nav avots."
      : "EUR nav: kartē nav verificētas KB joslas.";
  const userPrompt = appendAiOperatorNotesSection(
    `Pasūtījuma ID: ${input.sessionId}

${situationAndFactsSheet(input)}

${powertrainIdentityPromptBlock(extractLoadedPowertrainIdentity(input.sourceBlocks, { vin: input.vin }))}
${gearbox ? `\n${gearboxPromptBlock(gearbox)}\n` : ""}${timingBrief?.trim() ? `\n${timingBrief.trim()}\n` : ""}
${b2b ? "B2B ATSKAITE: koda tipiskās kaites drīkst apvienot īsāk; noraidītās (rejected) neraksti.\n" : "KLIENTA ATSKAITE (ne-B2B): visas code_known_issues ar verification confirmed / unchecked OBLIGĀTI tekstā.\n"}
${costNote}

Ja kartē unknowns[] vai confidence C: faktus neizdomā un aizpildītāju neraksti, bet nedrošo atzīmē kā iespējamu («visticamāk», «ja dzinējs ir …») - sadaļu neizlaid tikai tāpēc, ka dzinēja kods nav zināms vai nav zināšanu bāzē.
${knowledgeBriefForText(input, map, gearbox)}

RISKA KARTE (JSON, raksti TIKAI no šīs kartes):
${JSON.stringify(map)}
${dealerFactsBrief?.trim() ? `\n${dealerFactsBrief.trim()}\n` : ""}
${sourceFactsBrief}

${lintErrors ? `\n---\nVALIDATORA KĻŪDAS (labo TIKAI šīs, jaunus faktus nepievieno):\n${lintErrors}` : ""}

Sagatavo sadaļu „${ADMIN_TECHNICAL_RISKS_LABEL}” latviski tikai no kartes.`,
    {
      operatorNotes: input.operatorNotes,
      existingDraftPlain:
        input.existingDraftPlain?.trim() ||
        adminRichHtmlToPlainText(input.technicalRiskAnalysis ?? "").trim() ||
        undefined,
    },
  );
  const raw = await adminGenerateExpertText({
    modelTier: tiers.lv,
    systemInstruction: AI_TECH_RISK_V2_TEXT_SYSTEM,
    userPrompt,
    qualityField: "technical_risks",
    temperature: 0.3,
    maxTokens: 16_000,
    stream: input.stream,
  });
  let text = finalizeText(raw, keepVerifiedEur(map));
  if (hideEur) text = finalizeText(stripTechnicalRiskEurSentences(text), false);
  return text;
}

async function generateV2(input: AiOrderContextInput): Promise<TechnicalRiskAnalysisResult> {
  const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
  const orderContext = await buildAiCommentGenerationContext(
    { ...input, technicalRiskAnalysis: undefined },
    "summary",
  );
  if (!orderContext.trim()) {
    throw new Error("empty_order_context");
  }
  const identificationBrief = buildAggregateIdentificationBrief({
    sourceBlocks: blocks,
    vin: input.vin,
  });
  const identification = identifyEngineGearboxPlatform({
    sourceBlocks: blocks,
    vin: input.vin,
  });
  const dealerFacts = extractDealerFacts({
    oneauto: blocks.oneauto,
    autoRecords: blocks.auto_records,
  });
  const dealerFactsBrief = buildDealerFactsBrief(dealerFacts);
  // 17.12 (A): karte + QA Gemini 2.5 Pro pēc noklusējuma; PRO poga - Claude karte (komanda `Claude: …` = fokuss).
  const tiers = resolveTechRiskV2Tiers(input.modelTier);
  const anthropicComponents = !isGeminiAdminTier(tiers.facts)
    ? parseAnthropicComponentsFromOperatorNotes(input.operatorNotes)
    : [];
  const verifiedFacts = unitFactsPromptBlock(input, identificationBrief);
  const sourceFactsBrief = [
    buildTechRiskSourceFactsBrief({
      vin: input.vin,
      notes: input.notes,
      customerName: input.customerName,
      mileageComment: input.mileageComment,
      internalComment: input.internalComment,
      identificationBrief,
      sourceBlocks: blocks,
      dealerFacts,
    }),
    verifiedFacts,
  ]
    .filter((s) => s.trim())
    .join("\n\n");
  const safeOrderContext = redactDealerOriginalLanguage(orderContext, dealerFacts);
  // 27.11 (S-AI1): kanoniskā kārba no dīlera / izsoles / AutoDNA / konteksta.
  const gearbox = resolveCanonicalGearbox({ sourceBlocks: blocks, vin: input.vin, contextText: orderContext });
  const gearboxBrief = gearboxPromptBlock(gearbox);
  // 17.12 (B): sadales piedziņa TIKAI no tabulas / divu modeļu verifikācijas (visiem auditiem).
  const engineCode = identification.engine.confidence !== "C" ? identification.engine.value : "";
  const vehicleLabel = [blocks.csdd.makeModel.trim(), String(blocks.csdd.modelYear ?? "").trim()].filter(Boolean).join(" ");
  const timing = await resolveTimingDriveSafe(engineCode, vehicleLabel);
  const timingBrief = timingDrivePromptBlock(timing, engineCode);
  // 29.12 (Nils: riski «pārāk maigi»): obligātais kontrolsaraksts no datiem - pirms AI (fakti promptam) un pēc AI (brīdinājums).
  const checklist = buildChecklistSafe(input, { engineCode, timing, gearbox });
  const checklistBrief = techRiskChecklistPromptBlock(checklist);
  // 29.12 (Nils): ieteikumu intervāli ar skaitli TIKAI no tabulas / KB.
  const intervalsBrief = serviceIntervalsPromptBlock(serviceIntervalsSafe(input, { engineCode, gearbox, gearboxText: identification.gearbox.value }));
  const factsBrief = [sourceFactsBrief, checklistBrief, intervalsBrief].filter((x) => x.trim()).join("\n\n");
  const b2b = isB2bOrderNotes(input.notes);
  // 29.12: zināšanu meklēšana pēc koda -> ģimenes -> tilpuma/jaudas; ja koda bāzē nav - IDENTIFIKĀCIJAS LAPA kartei.
  const latestKm = buildCanonicalFacts(input).latestKm;
  const knowledgeBrief = powertrainKnowledgeBriefForOrder({ sourceBlocks: blocks, vin: input.vin, identification, engineCode, gearbox, latestKm });
  const groundSignals = buildRiskGroundSignals({
    sourceBlocks: blocks,
    vin: input.vin,
    notes: input.notes,
    identification,
    gearbox,
    timing,
    engineCode,
    dealerFacts,
    latestKm,
    dataText: [sourceFactsBrief, dealerFactsBrief].filter((x) => x.trim()).join("\n"),
  });
  try {
    const rawMap = {
      ...(await generateTechnicalRiskMapWithAi({
        modelTier: input.modelTier,
        orderContext: safeOrderContext,
        identification,
        identificationBrief: [identificationBrief, knowledgeBrief].filter((x) => x.trim()).join("\n\n"),
        dealerFactsBrief,
        unitFactsBrief: [verifiedFacts, checklistBrief].filter((x) => x.trim()).join("\n\n"),
        tiers,
        anthropicComponents,
        gearboxBrief,
        timingDriveBrief: timingBrief,
      })),
      ...(input.hideTechnicalRiskCostBands ? { hide_cost_bands: true as const } : {}),
      timing_drive: timing,
    };
    // 17.12 (C): koda tipiskās kaites verificē OTRS modelis (cits nekā kartes modelis).
    if (rawMap.code_known_issues && rawMap.code_known_issues.length > 0) {
      rawMap.code_known_issues = await verifyCodeKnownIssues({
        code: normalizeEngineCode(engineCode) || rawMap.code_known_issues[0]!.code,
        issues: rawMap.code_known_issues,
        vehicleLabel,
        verifier: knownIssuesVerifier(tiers.facts),
      });
    }
    // Kartes riski, kas runā pretī kārbai (manuālajai - DSG / mehatronika), netiek tālāk tekstā.
    rawMap.risks = rawMap.risks.filter((r) => !textContradictsGearbox(r.component, gearbox));
    const filledMap = fillAlreadyDoneEvidenceFromDealer(rawMap, dealerFacts);
    // 17.12 (2. kārta): DF1 pēc aizpildes - dīlera darbs ir kartes datu atradums, karogs tikai, ja to neizdevās piesaistīt.
    const dealerMapIssues = checkMapAgainstDealerFacts(filledMap, dealerFacts);
    const foreignBefore = collectForeignDealerLanguageFlags(null, filledMap, {
      briefs: [dealerFactsBrief, factsBrief],
      facts: dealerFacts,
    });
    const map = replaceForeignAlreadyDoneEvidenceFromDealer(filledMap, dealerFacts);
    let text = await generateTextFromMap(input, map, factsBrief, tiers, undefined, dealerFactsBrief, gearbox, timingBrief, b2b);
    const qa = await qaTechnicalRiskText({ text, map, dealerFactsBrief, timingDriveBrief: timingBrief, modelTier: tiers.qa });
    if (qa.flagged.length > 0 && qa.rewritten_text.trim()) {
      text = finalizeText(qa.rewritten_text, keepVerifiedEur(map));
      if (map.hide_cost_bands === true || !allowCostBands() || !PROVIN_KB_EUR_ACTIVE) {
        text = finalizeText(stripTechnicalRiskEurSentences(text), false);
      }
    }
    const first = lintTechnicalRiskText({
      text,
      identification: map.identification,
      map,
      allowCostBands: allowCostBands() && map.hide_cost_bands !== true,
      dealerFacts,
      gearbox,
      sourceText: orderContext,
      checklist,
    });
    const extraErrors = timingAndKnownIssueErrors(text, map, timing, engineCode, b2b);
    if (first.errors.length > 0 || extraErrors) {
      text = await generateTextFromMap(
        input,
        map,
        factsBrief,
        tiers,
        [first.errors.length > 0 ? formatTechnicalRiskLintErrors(first.errors) : "", extraErrors].filter(Boolean).join("\n"),
        dealerFactsBrief,
        gearbox,
        timingBrief,
        b2b,
      );
      const second = lintTechnicalRiskText({
        text,
        identification: map.identification,
        map,
        allowCostBands: allowCostBands() && map.hide_cost_bands !== true,
        dealerFacts,
        gearbox,
        sourceText: orderContext,
        checklist,
      });
      if (second.errors.length > 0) {
        return applyTechRiskFinalGuards({
          text,
          technicalRiskMap: map,
          lintWarning: `Tehnisko risku validators joprojām redz kļūdas pēc vienas pārģenerēšanas: ${formatTechnicalRiskLintErrors(second.errors)}`,
          operatorFlags: withDealerFlags(techRiskV2Flags(map, timing, engineCode, b2b, text, checklist), [
            ...dealerMapIssues,
            ...foreignBefore,
            ...collectForeignDealerLanguageFlags(text, map, {
              briefs: [dealerFactsBrief, factsBrief],
              facts: dealerFacts,
            }),
          ]),
        }, gearbox, orderContext, dealerServiceRecordsMissing(blocks), { timing, engineCode }, dealerFacts, groundSignals);
      }
    }
    return applyTechRiskFinalGuards({
      text,
      technicalRiskMap: map,
      operatorFlags: withDealerFlags(techRiskV2Flags(map, timing, engineCode, b2b, text, checklist), [
        ...dealerMapIssues,
        ...foreignBefore,
        ...collectForeignDealerLanguageFlags(text, map, {
          briefs: [dealerFactsBrief, factsBrief],
          facts: dealerFacts,
        }),
      ]),
    }, gearbox, orderContext, dealerServiceRecordsMissing(blocks), { timing, engineCode }, dealerFacts, groundSignals);
  } catch (e) {
    rethrowNormalizedIncompleteComment(e, (t) =>
      stripUnauthorizedEuroAmounts(
        normalizeProvinExpertAiComment(dropTechnicalRisksSectionTitle(t), TECH_RISK_COMMENT_OPTS),
      ),
    );
  }
}

/** B2B pasūtījums (partner_id / «B2B business|dealer» piezīmēs) - tas pats, ko `b2bPartnerAiContextLine`. */
export function isB2bOrderNotes(notes: string | null | undefined): boolean {
  return /partner_id=|^\s*B2B\s+(?:business|dealer)\b/im.test(notes ?? "");
}

async function resolveTimingDriveSafe(engineCode: string, vehicleLabel: string): Promise<TimingDriveFact | null> {
  if (!normalizeEngineCode(engineCode)) return null;
  try {
    const { resolveTimingDriveForOrder } = await import("@/lib/timing-drive-cache-store");
    return await resolveTimingDriveForOrder({ engineCode, vehicleLabel });
  } catch (e) {
    console.warn("[tech-risk-v2] timing_drive_failed", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Otrs, NEATKARĪGS modelis koda kaišu verifikācijai: Gemini karte -> Claude Sonnet; Claude karte -> Gemini Pro. */
function knownIssuesVerifier(factsTier: TechRiskV2Tiers["facts"]): { model: string; generate: VerifyGenerate } {
  if (isGeminiAdminTier(factsTier)) {
    return {
      model: "claude-sonnet",
      generate: (o) =>
        adminGenerateRawTextWithWebSearch({ ...o, modelTier: "flash", temperature: 0.1, maxSearches: 3, skipLatvianPolish: true }),
    };
  }
  return {
    model: "gemini-pro",
    generate: (o) => adminGenerateRawTextWithWebSearch({ ...o, modelTier: "gemini", skipLatvianPolish: true }),
  };
}

/** Deterministiskās kļūdas pārģenerēšanai: ķēde/siksna pret tabulu + trūkstošas koda kaites (ne-B2B). */
export function timingAndKnownIssueErrors(
  text: string,
  map: TechnicalRiskMap,
  timing: TimingDriveFact | null,
  engineCode: string,
  b2b: boolean,
): string {
  const out: string[] = [];
  for (const i of checkTimingDriveText(text, timing, engineCode)) {
    if (i.level === "E") out.push(`${i.message} Teikums: «${i.sentence.slice(0, 160)}»`);
  }
  if (!b2b) {
    const missing = formatMissingKnownIssuesLintError(missingConfirmedKnownIssues(text, map.code_known_issues));
    if (missing) out.push(missing);
  }
  return out.join("\n");
}

/** 29.12: «ieteikumu intervāli» šim auto (tabula + KB); kļūda nedrīkst nogāzt ģenerēšanu. */
function serviceIntervalsSafe(
  input: AiOrderContextInput,
  ctx: { engineCode?: string; gearbox?: CanonicalGearbox | null; gearboxText?: string },
): ServiceIntervalEntry[] {
  try {
    const identity = extractLoadedPowertrainIdentity(input.sourceBlocks, { vin: input.vin });
    const id = ctx.engineCode == null || ctx.gearboxText == null ? identifyEngineGearboxPlatform({ sourceBlocks: input.sourceBlocks, vin: input.vin }) : null;
    return serviceIntervalsForOrder({
      engineCode: ctx.engineCode || (id && id.engine.confidence !== "C" ? id.engine.value : "") || identity.engineCode || "",
      gearboxText: ctx.gearboxText ?? id?.gearbox.value ?? "",
      gearbox: ctx.gearbox ?? resolveCanonicalGearbox({ sourceBlocks: input.sourceBlocks, vin: input.vin }),
      fuelRaw: identity.fuelRaw,
    });
  } catch (e) {
    console.warn("[tech-risk] service_intervals_failed", e instanceof Error ? e.message : e);
    return [];
  }
}

/** Kontrolsaraksts no pasūtījuma datiem; kļūda datu savākšanā nedrīkst nogāzt ģenerēšanu. */
function buildChecklistSafe(
  input: AiOrderContextInput,
  ctx: { engineCode: string; timing: TimingDriveFact | null; gearbox: CanonicalGearbox },
): TechRiskChecklistItem[] {
  try {
    const identity = extractLoadedPowertrainIdentity(input.sourceBlocks, { vin: input.vin });
    return buildTechRiskChecklistForOrder({
      sourceBlocks: input.sourceBlocks,
      engineCode: ctx.engineCode || identity.engineCode || "",
      timing: ctx.timing,
      gearbox: ctx.gearbox,
      latestKm: buildCanonicalFacts(input).latestKm,
      fuelRaw: identity.fuelRaw,
    });
  } catch (e) {
    console.warn("[tech-risk-v2] checklist_failed", e instanceof Error ? e.message : e);
    return [];
  }
}

/** Operatora karogi: esošie + sadales piedziņa + koda kaišu verifikācija. */
export function techRiskV2Flags(
  map: TechnicalRiskMap,
  timing: TimingDriveFact | null,
  engineCode: string,
  b2b: boolean,
  text?: string,
  checklist?: readonly TechRiskChecklistItem[],
): string[] {
  const flags = buildTechRiskOperatorFlags(map);
  const t = timingDriveOperatorFlag(timing, engineCode);
  if (t) flags.push(t);
  for (const k of map.code_known_issues ?? []) {
    if (k.verification === "rejected") {
      flags.push(`OPERATORA KAROG: koda kaite «${k.component_lv}: ${k.issue.slice(0, 80)}» otrs modelis (${k.verified_by ?? "?"}) NEapstiprināja - tekstā nav.`);
    } else if (k.verification === "unchecked") {
      flags.push(`OPERATORA KAROG: koda kaite «${k.component_lv}» nav pārbaudīta ar otru modeli - pārbaudi.`);
    }
  }
  if (text != null && checklist && checklist.length > 0) {
    for (const i of lintTechRiskChecklist(text, checklist)) flags.push(`OPERATORA KAROG: ${i.message}`);
  }
  if (text != null && !b2b) {
    for (const m of missingConfirmedKnownIssues(text, map.code_known_issues)) {
      flags.push(`OPERATORA KAROG: tekstā trūkst šī koda tipiskās kaites «${m.component_lv}» (ne-B2B atskaitē jābūt).`);
    }
  }
  return flags;
}

/**
 * 27.11 (S-AI1/S-AI2): pēdējais drošības tīkls pēc lint/pārģenerēšanas - kārbai pretrunīgi teikumi
 * un remonta minējumi ārā (EUR jau apstrādāts finalizeText).
 */
export function applyTechRiskFinalGuards(
  result: TechnicalRiskAnalysisResult,
  gearbox: CanonicalGearbox,
  sourceText: string,
  /** 02.12 (Nils): dīlera ierakstu nav -> teikumi «dīlera datos ... nav fiksēts» ārā. */
  dealerDataMissing = false,
  /** 17.12 (B, D): ķēde/siksna pretrunā tabulai vai nedroša -> teikums ārā. */
  timingCtx?: { timing: TimingDriveFact | null; engineCode: string },
  /** 17.12 (2. kārta): dīlera datos fiksētie mezgli - datu atradums sadaļas pamatojumam. */
  dealerFacts?: Pick<DealerFacts, "rows"> | null,
  /** 29.12 (Nils): pamatojuma datu signāli - sargs patur pamatotās sadaļas, izmet tikai pretrunīgo, ar iemeslu karogos. */
  signals?: RiskGroundSignals | null,
): TechnicalRiskAnalysisResult {
  // 17.12 (reālais tests): «Stiprās puses», summas, neapstiprinātās koda kaites, secība, atsaukumu pretruna - kodā.
  const map = result.technicalRiskMap ?? null;
  let pre = postprocessTechnicalRiskText(result.text, {
    codeKnownIssues: map?.code_known_issues,
    recalls: map?.recalls,
    engineCode: timingCtx?.engineCode || map?.code_known_issues?.[0]?.code || null,
    // 17.12 (5. kārta): atsaukumi tikai no avotu datiem / dīlera kampaņas / verificēta avota (v2 kartei).
    // 29.12: atsaukumi tikai ar attiecināmību šim auto - arī v1 (ja ir dīlera dati / signāli).
    ...(map || dealerFacts || signals
      ? { recallEvidence: { sourceText, dealerCampaign: Boolean(dealerFacts?.rows.some((r) => r.kind === "campaign")) } }
      : {}),
    protectHeading: signals ? (h: string) => isObligatoryRiskHeading(h, signals) : undefined,
  });
  let groundFlags: string[] = [];
  if (map || signals) {
    // 29.12 (Nils): sadaļa paliek, ja tai ir pamats (KB / kontrolsaraksts / dati / identificēts agregāts);
    // izmet tikai pretrunīgo, dublikātus un nepamatotus apgalvojumus - katram iemesls operatora karogos.
    const grounded = groundRiskSections(pre, {
      codeKnownIssues: map?.code_known_issues,
      risks: map?.risks,
      timingDrive: timingCtx?.timing?.status === "verified" ? timingCtx.timing.drive : null,
      dealerComponents: dealerFacts ? dealerComponentSet(dealerFacts.rows) : undefined,
      signals,
    });
    pre = grounded.text;
    groundFlags = groundingDropFlags(grounded.dropped);
    if (map) pre = ensureDealerEvidenceMentioned(pre, map);
  }
  if (timingCtx) pre = canonicalizeTimingDriveSentences(pre, timingCtx.timing, timingCtx.engineCode);
  result = {
    ...result,
    text: pre,
    ...(groundFlags.length > 0 ? { operatorFlags: [...(result.operatorFlags ?? []), ...groundFlags] } : {}),
  };
  let cleaned = stripGearboxContradictions(stripRepairSpeculation(result.text, { sourceText }), gearbox);
  if (timingCtx) cleaned = stripTimingDriveContradictions(cleaned, timingCtx.timing, timingCtx.engineCode);
  // 16.12 (Nils, A): risku sadaļā tikai riski - bez «servisa vēsturē nav …» un bez klātienes soļiem.
  cleaned = stripRiskSectionAbsenceAndInspection(cleaned);
  if (dealerDataMissing) cleaned = stripDealerDataMentions(cleaned);
  cleaned = softenDealerAbsenceWording(cleaned);
  // 17.12 (Nils): kaišu skaidrojumos bez tipiskā nobraukuma diapazoniem; faktiskais km (avotu datos) paliek.
  cleaned = rewriteRiskKmRanges(cleaned, sourceText);
  // 29.12 (Nils, valodas etalons): «ātrumkārba», ne «pārnesumkārba».
  cleaned = gearboxTermLv(cleaned);
  if (cleaned === result.text || !cleaned.trim()) return result;
  return { ...result, text: cleaned };
}

export async function generateTechnicalRiskAnalysisWithAi(
  input: AiOrderContextInput,
): Promise<TechnicalRiskAnalysisResult> {
  const result = isTechRiskV2Enabled() ? await generateV2(input) : await generateV1(input);
  const identity = extractLoadedPowertrainIdentity(input.sourceBlocks, { vin: input.vin });
  if (!commentContradictsPowertrain(result.text, identity)) {
    // 22.12: OEM eļļas intervāls tikai, ja droši zināms; pārsniegums vienmēr ar «Tas nenozīmē …» (Nils 06.12, 26.11).
    const facts = buildCanonicalFacts(input);
    const oilSafe = oilOemUnknownFromFacts(facts) ? stripOemOilIntervalClaims(result.text, input.manualBasePlain ?? "") : result.text;
    // 23.12 (Nils): sīks nobraukuma kritums nav risks.
    const noSmallDrop = enforceSmallOdometerDropText(oilSafe.trim() ? oilSafe : result.text, facts.smallOdometerDrops ?? [], {
      insert: false,
      keep: input.manualBasePlain ?? "",
    });
    const manual = input.manualBasePlain ?? "";
    // 29.12 (Nils): atsaukumu analīzi riskos neraksta; intervālu skaitļi tikai no tabulas / KB, ieteikums pēc servisa fakta.
    const noRecalls = stripRecallAnalysis(noSmallDrop, "synthesis", manual) || noSmallDrop;
    const withIntervals = applyServiceIntervalGuards(noRecalls, serviceIntervalsSafe(input, {}), manual);
    const withOilNote = dedupeOilThoughts(ensureOilNotSkippedNote(withIntervals, manual), manual);
    // 23.12 (BMW 530d): CSDD fiksēts cieto daļiņu pārsniegums - daļiņu filtrs risku sadaļā obligāti (ar roku labotam laukam - tikai brīdinājums).
    const csdd = mergeSourceBlocksWithDefaults(input.sourceBlocks).csdd;
    return { ...result, text: input.manualBasePlain?.trim() ? withOilNote : ensureDpfForeignInspectionRisk(ensureParticulateRiskSection(withOilNote, csdd), csdd) };
  }
  throw new Error("powertrain_contradiction");
}
