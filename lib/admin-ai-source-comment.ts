import "server-only";

import { applySourceCommentFactGuards } from "@/lib/source-comment-fact-guards";
import { softenDealerAbsenceWording } from "@/lib/dealer-wording-guard";
import { buildSituationMap } from "@/lib/ai-situation-map";
import { findSellerHistoryAsks, rewriteSellerHistoryAsks } from "@/lib/intermediary-import-guard";
import { oilBlockIsBev, oilIntervalNotesWithRequiredNotes, oilOemUnknownForBlock } from "@/lib/oil-change-interval-chart";
import { buildOilCommentFromFacts } from "@/lib/oil-comment-template";
import { detectOilNoteLang } from "@/lib/oil-interval-dealer-notes";
import { OIL_OEM_UNPROVEN_RULE, stripUnprovenOemFromOilText } from "@/lib/oil-unproven-oem";
import { stripOemOilIntervalClaims } from "@/lib/law-order-guards";
import { ensureDealerCommentCodeFacts } from "@/lib/dealer-comment-code-facts";
import { BEV_OIL_FIELD_DIRECTIVE_LV } from "@/lib/vehicle-bev";
import { dropDealerRecommendationSentences } from "@/lib/dealer-comments-review-core";
import { adminGenerateExpertText } from "@/lib/admin-ai-dispatch";
import {
  aiAutoRecordsOilIntervalSystemPrompt,
  aiAutoRecordsServiceHistorySystemPrompt,
  aiSourceCommentSystemPrompt,
} from "@/lib/admin-ai-prompts";
import { appendAiOperatorNotesSection } from "@/lib/admin-ai-operator-notes";
import { buildAiCommentGenerationContext } from "@/lib/admin-ai-order-context";
import {
  orderHasOilIntervalDataForAi,
  sourceBlockPlainTextForAi,
  type AiSourceCommentBlockKey,
  type AiSourceCommentTargetField,
} from "@/lib/admin-source-comment-blocks";
import { aiSourceBlockLabel, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { buildEngineOilChangeListForPrompt, OIL_FACTS_SHEET_TITLE } from "@/lib/engine-oil-prompt-list";

const OIL_FACTS_TITLE_SHORT = "Dzinēja eļļas maiņas no koda";
import { buildDealerCodeFactsForPrompt } from "@/lib/dealer-code-facts-prompt";
import { extractVehicleDrivetrain, stripAwdClaimsForTwoWheelDrive } from "@/lib/registry-drivetrain";
import { keepSourceCommentAfterExpansionStrip } from "@/lib/source-summary-comment-format";
import { extractVehicleReportFingerprint } from "@/lib/admin-vehicle-report-fingerprint";
import {
  commentContradictsPowertrain,
  extractLoadedPowertrainIdentity,
  powertrainIdentityPromptBlock,
  salvageCommentAfterPowertrainContradiction,
} from "@/lib/comment-powertrain-guard";
import type { AiAdminModelTier } from "@/lib/ai-admin-model-tier";
import { sourceCommentLengthLineForBreadth, type CommentBreadth } from "@/lib/ai-comment-breadth";
import {
  dealerCommentLanguageDirective,
  type DealerCommentOutputLang,
} from "@/lib/dealer-data-job-types";
import {
  DEALER_ISOLATED_COMMENT_DIRECTIVE,
  shouldIsolateDealerComments,
} from "@/lib/dealer-product-scope";

export type AiSourceCommentInput = {
  sessionId: string;
  blockKey: AiSourceCommentBlockKey;
  vin?: string | null;
  listingUrl?: string | null;
  customerName?: string | null;
  notes?: string | null;
  sourceBlocks: WorkspaceSourceBlocks;
  iriss?: string | null;
  apskatesPlāns?: string | null;
  tehniskoRiskuAnalize?: string | null;
  cenasAtbilstiba?: string | null;
  internalComment?: string | null;
  mileageComment?: string | null;
  /** Ar roku labots lauks papildināšanas režīmā - tā teikumus sargi nemaina. */
  manualBasePlain?: string | null;
  sourcesComparisonComment?: string | null;
  operatorNotes?: string | null;
  existingDraftPlain?: string | null;
  citiAvotiSectionIndex?: number;
  targetField?: AiSourceCommentTargetField;
  modelTier?: AiAdminModelTier;
  commentBreadth?: CommentBreadth | null;
  /**
   * Tikai automātiskajai API ielasei (auto_records/oneauto, targetField "comments"):
   * fold eļļas maiņas intervālu matemātiku vienā papildu rindkopā šajā pašā laukā,
   * lai atsevišķais „Eļļas maiņas intervāli” lauks paliktu tukšs.
   */
  includeOilIntervalSummary?: boolean;
  checkoutLine?: string | null;
  amountTotalCents?: number | null;
  /**
   * Dīlera-datu automātika: vienmēr izolē. Admin ✨ ņem checkout līniju.
   * Pēc jauninājuma uz auditu paliek false.
   */
  isolateDealerComments?: boolean | null;
  /** B2B dīlera automātika: PRO = klienta valoda, RAW = OEM oriģināls. Admin ✨ atstāj tukšu = LV. */
  outputLang?: DealerCommentOutputLang | null;
  /**
   * Dīlera automātiskā ielase (Nils 20.11): lielos mezglus (dzinējs, kārba, sadales u.c.) nosaukt
   * skaidri. Treknraksts tikai virsrakstu rindās (17.12) - kods vidus tekstā to noņem.
   */
  highlightMajorAssemblies?: boolean;
};

/** Dīlera automātiskās ielases papildu norāde abiem laukiem (eļļa + komentāri). */
export const DEALER_MAJOR_ASSEMBLIES_DIRECTIVE =
  "LIELIE MEZGLI: ja oficiālā dīlera datos ir darbi pie lielajiem mezgliem (dzinējs, ātrumkārba, sadales mehānisms - zobsiksna vai ķēde, turbokompresors, sajūgs / divmasu spararats, diferenciālis / reduktors, mehatronika, augstsprieguma akumulators), nosauc mezglu skaidri ar datumu un km. Neizdomā mezglu darbus, kas nav datos. Tikai īsā defise „-”, nekad garā.";

/** Avota komentāru ģenerēšana — Pro vai Flash (admin izvēle). */
/**
 * Abiem dīlera laukiem (Nils 22.11.2026): tikai fakti. Ieteikumi pieder pilnajai audita atskaitei.
 */
export const DEALER_FACTS_ONLY_DIRECTIVE = `Ierakstu un vizīšu skaitu raksti kā to, ko redzam: «Mums pieejamie dati uzrāda ...», nevis «Automašīnai fiksētas tikai ...». Neraksti, ka kādai markai datu pārklājums ir nepilnīgs. TIKAI FAKTI, NEKĀDU IETEIKUMU (Nils 22.11.2026): ieteikumi un „ko pārbaudīt” ir pilnajā audita atskaitē, ne šeit. AIZLIEGTS: „jāpārbauda”, „ieteicams”, „iesakām”, „pārdevējam jālūdz”, „jāprasa dokumenti / rēķini”, „pārbaudīt apskatē”, padomi pircējam, vērtējoši stāsti un minējumi par iemesliem („raksturīga prakse”, „visticamāk apkopts citur”). Īsi, strukturēti, tikai tas, kas ir datos. Raksti bezpersoniski: nekad «mēs», «mums», «nevaram» (vienīgais izņēmums: «Mums pieejamie dati uzrāda ...») (pareizi: «ierakstos tas nav apstiprināts», ne «to nevaram apliecināt»).
POZĪCIJA NAV DARBĪBA: dīlera rindas bieži ir detaļu / pozīciju saraksts. Rinda tikai ar nosaukumu bez darbības vārda (piem. „Particulate filter.”) = „ierakstā ir pozīcija: kvēpu filtrs (darbība nav norādīta)”. NERAKSTI „pārbaudīts”, „nomainīts”, „uzstādīts”, ja rindā tā nav.
SERVISA VIETA: vietu sauc par oficiālo dīleri / servisu tikai, ja nosaukumā ir ražotāja zīmols vai dīlera / servisa pazīme. Ja koda faktu sarakstā vieta atzīmēta „nav autoserviss”, to NESAUC par servisu - raksti tikai „ieraksts (vieta: <nosaukums>)” vai vietu neraksti.
TERMINI: nelieto vārdu „robs” / „robi” (žargons) - raksti „periods bez ierakstiem”.
SKAITĻI: ierakstu skaitu, eļļas maiņu skaitu, mēnešus kopš pēdējā ieraksta, odometra nesakritības un lielo mezglu reizes ņem TIKAI no „Koda faktu saraksta” - cits skaits aizliegts.`;

/**
 * Dīlera „Komentāri” (Nils 22.11.2026): PDF jau drukā transportlīdzekļa informāciju, katru servisa
 * vizīti un eļļas intervālu tabulu + atsevišķu eļļas komentāru. Šis lauks raksta tikai secinājumus.
 */
export const DEALER_COMMENTS_NO_TABLE_REPEAT_DIRECTIVE = `DĪLERA „KOMENTĀRI” - NEDUBLĒT TABULAS UN EĻĻAS LAUKU:
PDF jau drukā „Transportlīdzekļa informācija” (modelis, gads, VIN, dzinējs, kārba, krāsa, salons), „Servisa un remontu vēsture” (katra vizīte ar datumu, km un darbiem) un „Eļļas maiņas intervāli” (tabula + atsevišķs komentārs). Tos NEPĀRRAKSTI: nekādas identifikācijas rindkopas, nekāda vizīšu saraksta, nekādu kārtējo apkopju (eļļa, filtri, bremžu šķidrums, apkope A/B) uzskaitījuma, NEKO par eļļas maiņām un intervāliem.
STRUKTŪRA: lielos mezglus raksti PA MEZGLIEM - katram mezglam īss virsraksts savā rindā (piem. «Dzinēja dzesēšana (EGR)», «Virsbūve / stikls»), zem tā 1-2 teikumi ar datumu un km; mezgli atdalīti ar tukšu rindu. NEKAD viena blīva rindkopa ar daudz datumiem; nekā vairāk par vajadzīgo (viens mezgls - viens īss bloks). Treknrakstu (** vai <strong>) nelieto nekur teikumu vidū - tikai virsraksta rindā.
Raksti tikai faktus, ko tabulas pašas nepasaka: lielie mezgli un ne-kārtējie remonti (datums, km), atsaukumi / kampaņas / garantijas darbi, nobraukuma ierakstu nesakritības (kā fakts, no koda faktu saraksta), rūpnīcas taksometra / nomas aprīkojums (kods un nozīme, ja koda faktu sarakstā ir). Ja ir tikai kārtējās apkopes - 1-2 īsi teikumi (pēdējais dīlera ieraksts ar datumu un km).
${DEALER_FACTS_ONLY_DIRECTIVE}`;

function isOfficialDealerBlock(blockKey: AiSourceCommentBlockKey): boolean {
  return blockKey === "auto_records" || blockKey === "oneauto";
}

/**
 * 22.12: starpnieku ķēdes likums (Nils 17.12) arī avotu komentāros - «pajautājiet pārdevējam par 2014. g. remontu» ->
 * fiziska pārbaude un dokumenti. Izolētam dīlera produktam (bez sludinājuma / pārdevēja) nav vajadzīgs.
 */
export async function generateSourceCommentWithAi(input: AiSourceCommentInput): Promise<string> {
  const generated = await generateSourceCommentRaw(input);
  // 29.12 (Nils): dīkstāvi un acīmredzamas nobraukuma ievades kļūdas dīlera komentārā raksta kods (AI tās palaida garām).
  const raw =
    isOfficialDealerBlock(input.blockKey) && (input.targetField ?? "comments") === "comments" && !input.manualBasePlain?.trim()
      ? ensureDealerCommentCodeFacts(
          generated,
          input.sourceBlocks.auto_records.serviceWorks ?? [],
          input.outputLang === "source" ? detectOilNoteLang(generated) : (input.outputLang ?? "lv"),
        )
      : generated;
  // 23.12 (BMW 530d / 540i): mērījums pie savas apskates, remonta aplēse nav atlīdzība, «pēdējais ieraksts» pēc datiem.
  const text =
    (input.targetField ?? "comments") === "comments" && (input.outputLang ?? "lv") === "lv"
      ? applySourceCommentFactGuards(raw, { blockKey: input.blockKey, sourceBlocks: input.sourceBlocks, keep: input.manualBasePlain })
      : raw;
  if (findSellerHistoryAsks(text).length === 0) return text;
  const { intermediaryImport } = buildSituationMap({
    vin: input.vin ?? null,
    sourceBlocks: input.sourceBlocks,
    notes: input.notes ?? null,
    listingUrl: input.listingUrl ?? null,
  });
  return rewriteSellerHistoryAsks(text, intermediaryImport, input.manualBasePlain ?? "");
}

async function generateSourceCommentRaw(input: AiSourceCommentInput): Promise<string> {
  const blockLabel =
    input.blockKey === "oneauto" ? "OFICIĀLĀ DĪLERA DATI" : aiSourceBlockLabel(input.blockKey, input.sourceBlocks);
  const targetField = input.targetField ?? "comments";
  const focusDataText = sourceBlockPlainTextForAi(
    input.blockKey,
    input.sourceBlocks,
    input.citiAvotiSectionIndex,
  );
  const isOilInterval = isOfficialDealerBlock(input.blockKey) && targetField === "oilChangeIntervalNotes";
  /**
   * 23.11.2026 (W1K2132161A909201): FLASH MAX / ✨ padeva esošo lauka tekstu kā „Esošais melnraksts
   * (operators jau uzrakstījis - NEĪSINĀT, saglabā visus faktus)”. Dīlera laukos tas bija 21.11 vecā prompta
   * teksts (identifikācija, vizīšu uzskaite, 4MATIC), un jaunais prompts to tikai pārkārtoja. Dīlera laukus
   * vienmēr raksta no jauna no datiem; operatora norādes paliek („Papildu piezīmes AI”).
   */
  const draftForPrompt = isOfficialDealerBlock(input.blockKey) ? null : input.existingDraftPlain;
  const isolateDealer =
    isOfficialDealerBlock(input.blockKey) &&
    shouldIsolateDealerComments({
      checkoutLine: input.checkoutLine,
      amountTotalCents: input.amountTotalCents,
      isolateOverride: input.isolateDealerComments,
    });
  const oilFingerprint = isOilInterval
    ? extractVehicleReportFingerprint(input.sourceBlocks, { vin: input.vin })
    : null;
  const oilIdentityBlock = oilFingerprint
    ? [
        oilFingerprint.engineCode && `Dzinēja kods: ${oilFingerprint.engineCode}`,
        oilFingerprint.makeModel && `Marka / modelis: ${oilFingerprint.makeModel}`,
        oilFingerprint.year != null && `Gads: ${oilFingerprint.year}`,
        oilFingerprint.fuelType && `Degviela: ${oilFingerprint.fuelType}`,
        oilFingerprint.engineDisplacementCm3 && `Tilpums: ${oilFingerprint.engineDisplacementCm3} cm³`,
        oilFingerprint.enginePowerKw && `Jauda: ${oilFingerprint.enginePowerKw} kW`,
      ]
        .filter(Boolean)
        .join("\n")
    : "";
  const powertrainIdentity = extractLoadedPowertrainIdentity(input.sourceBlocks, { vin: input.vin });
  // Nils 27.11.2026: elektroauto (BEV) - eļļas lauka AI neraksta rindkopu par eļļas maiņu.
  const bevFingerprint =
    oilFingerprint ??
    (isOfficialDealerBlock(input.blockKey) ? extractVehicleReportFingerprint(input.sourceBlocks, { vin: input.vin }) : null);
  const isBev =
    isOfficialDealerBlock(input.blockKey) &&
    oilBlockIsBev(input.sourceBlocks.auto_records, {
      fuel: [bevFingerprint?.fuelType, powertrainIdentity.fuelRaw],
      engineCodes: [bevFingerprint?.engineCode, powertrainIdentity.engineCode],
      models: [bevFingerprint?.makeModel],
      oilText: "",
    });
  const powertrainBlock = powertrainIdentityPromptBlock(powertrainIdentity);

  // 29.12 (Nils: «Nav pirmā reize!!!» - viena doma trīs reizes, trīs dažādi skaitļi): eļļas komentāru veido kods no faktiem.
  // AI paliek tikai: ar roku labota teksta slīpēšanai, operatora norādēm, elektroauto un auditam bez dīlera ierakstiem;
  // Nils 01.01.2027: ražotāja intervāls tikai no pierādīta avota (`resolveOilIntervalOemWithSource`); AI to nemeklē un neraksta.
  const oilTemplateOpts = {
    lang: input.outputLang === "source" ? null : (input.outputLang ?? "lv"),
    bev: isBev,
    engineCode: powertrainIdentity.engineCode || oilFingerprint?.engineCode || null,
    nowMs: Date.now(),
  } as const;
  const oilTemplate = isOilInterval ? buildOilCommentFromFacts(input.sourceBlocks.auto_records, oilTemplateOpts) : null;
  const sameText = (a: string, b: string) => a.replace(/[\s\u00a0]+/g, " ").trim() === b.replace(/[\s\u00a0]+/g, " ").trim();
  const useOilTemplate =
    oilTemplate != null &&
    (input.manualBasePlain?.trim() ? sameText(input.manualBasePlain, oilTemplate) : !input.operatorNotes?.trim());
  if (useOilTemplate) return oilTemplate;
  const oemProven = !isBev && !oilOemUnknownForBlock(input.sourceBlocks.auto_records);
  /** Nav pierādīts -> ražotāja rindu un vērtējumus pret to no AI teksta izņem kods, ne prompta lūgums. */
  const dropUnprovenOem = (text: string) => {
    if (isBev || oemProven) return text;
    if (isOilInterval) return stripUnprovenOemFromOilText(text);
    return isOfficialDealerBlock(input.blockKey) ? stripOemOilIntervalClaims(text) : text;
  };

  const portfolioContext = isolateDealer
    ? ""
    : await buildAiCommentGenerationContext(
        {
          sessionId: input.sessionId,
          vin: input.vin?.trim() || null,
          listingUrl: input.listingUrl?.trim() || null,
          customerName: input.customerName?.trim() || null,
          notes: input.notes?.trim() || null,
          sourceBlocks: input.sourceBlocks,
          commentBreadth: input.commentBreadth,
          irissSummary: input.iriss ?? undefined,
          inspectionPlan: input.apskatesPlāns ?? undefined,
          technicalRiskAnalysis: input.tehniskoRiskuAnalize ?? undefined,
          priceFit: input.cenasAtbilstiba ?? undefined,
          internalComment: input.internalComment ?? undefined,
          mileageComment: input.mileageComment ?? undefined,
          sourcesComparisonComment: input.sourcesComparisonComment ?? undefined,
          // CSDD reģistra signāli (liegumi, OCTA, TA defekti) ir AUDITS/PRO komentāriem, ne dīlera datiem.
          omitCsddRegistrySignals: isOfficialDealerBlock(input.blockKey),
          // 04.12: eļļas lauku raksta no jauna - vecais eļļas teksts (piem. «eļļas maiņa nav izdalīta») kontekstā nav.
          omitOilFieldComment: isOilInterval,
        },
        isOilInterval ? "summary" : "source",
      );

  if (isOilInterval) {
    if (!portfolioContext.trim() && !focusDataText && !orderHasOilIntervalDataForAi(input.sourceBlocks)) {
      throw new Error("empty_source_data");
    }
  } else if (!focusDataText) {
    throw new Error("empty_source_data");
  }

  const mileageHint = input.mileageComment?.trim()
    ? `Esošais „NOBRAUKUMA VĒSTURES KOMENTĀRS” jau ir kontekstā — NEATKĀRTO tā nobraukuma forenziku; ja km sakrīt, pietiek ar vienu teikumu.
`
    : `Pilno nobraukuma hronoloģiju, vidējos km/gadā un motorstundu profilu NEIEKĻAUJ šeit — to raksta tikai „NOBRAUKUMA VĒSTURES KOMENTĀRS”.
`;

  const isServiceHistory =
    isOfficialDealerBlock(input.blockKey) && targetField === "serviceHistoryNotes";
  const isDealerComments = isOfficialDealerBlock(input.blockKey) && targetField === "comments";
  const includeOilIntervalRole = isDealerComments && Boolean(input.includeOilIntervalSummary) && !isBev;
  const oilRoleOemRule = oemProven
    ? "Pirmā rinda: „Ražotāja intervāls: X XXX km / Y mēn.” - TIEŠI skaitlis no eļļas faktu lapas."
    : OIL_OEM_UNPROVEN_RULE;
  const oilRoleHint = includeOilIntervalRole
    ? isolateDealer
      ? `\n\nPAPILDU LOMA ŠAJĀ PAŠĀ LAUKĀ (tikai automātiskās API ielases reizē): pievieno vienu papildu lomu ar virsrakstu tieši „<strong>Eļļas maiņas intervāli</strong><br>” (bez papildinājumiem virsrakstā), kur ar faktiem apraksti eļļas maiņas. ${oilRoleOemRule} Rēķini TIKAI no eļļas faktu lapas („Dzinēja eļļas maiņas no koda”) - tā pati, ko PDF tabula; tur «pēc ražotāja apkopes programmas» rindas IR eļļas maiņas. Citus avotus ignorē. Ja datu nav vai ir pārāk maz - tā arī saki, neizdomā maiņas. Bez EUR šajā lomā.`
      : `\n\nPAPILDU LOMA ŠAJĀ PAŠĀ LAUKĀ (tikai automātiskās API ielases reizē): pievieno vienu papildu lomu ar virsrakstu tieši „<strong>Eļļas maiņas intervāli</strong><br>” (bez papildinājumiem virsrakstā), kur ar faktiem apraksti eļļas maiņas. ${oilRoleOemRule} Maiņu skaitu, intervālus un ražotāja intervālu ņem no eļļas faktu lapas („Dzinēja eļļas maiņas no koda”) - tā pati, ko PDF tabula; tur «pēc ražotāja apkopes programmas» rindas IR eļļas maiņas. Kontekstam drīkst izmantot AutoDNA/CarVertical/RAW un nobraukuma profilu. Ja datu nav vai ir pārāk maz - tā arī saki, neizdomā maiņas. Bez EUR šajā lomā.`
    : "";

  const isolateBanner = isolateDealer ? `${DEALER_ISOLATED_COMMENT_DIRECTIVE}\n\n` : "";
  // 04.12: tā pati eļļas faktu lapa, kas kanoniskajā lapā (portfolioContext) - nedublē, ja tā jau tur ir.
  const oilFactsForPrompt = portfolioContext.includes(OIL_FACTS_SHEET_TITLE)
    ? `(Eļļas faktu lapa - „${OIL_FACTS_TITLE_SHORT}” kanoniskajā faktu lapā augstāk.)`
    : buildEngineOilChangeListForPrompt(input.sourceBlocks);
  const userPrompt = isOilInterval
    ? appendAiOperatorNotesSection(
        `Pasūtījuma ID: ${input.sessionId}
Lauks: OFICIĀLĀ DĪLERA DATI - Eļļas maiņas intervāli (PDF)
${isolateBanner}${
          isolateDealer
            ? `=== Oficiālā dīlera dati (vienīgais avots šajā produktā) ===
${focusDataText || "(dīlera tabulā nav atsevišķu rindu)"}`
            : `=== Pilns pasūtījuma konteksts (VISI avoti - rēķini no visa, kas iegūts) ===
${portfolioContext}

=== Oficiālā dīlera dati ===
${focusDataText || "(dīlera tabulā nav atsevišķu rindu - rēķini no pārējiem avotiem)"}`
        }

=== Identifikācija šim motoram (OEM intervālam) ===
${oilIdentityBlock || "(dzinēja kods / marka šajos datos nav fiksēti)"}

${isBev ? `${BEV_OIL_FIELD_DIRECTIVE_LV}\n` : oilFactsForPrompt}

${buildDealerCodeFactsForPrompt(input.sourceBlocks)}

Sagatavo lauku „Eļļas maiņas intervāli” klienta PDF.
EĻĻAS FAKTU LAPA („${OIL_FACTS_TITLE_SHORT}”) ir vienīgā patiesība par eļļas maiņām, intervāliem un ražotāja intervālu - tā pati, ko PDF tabula un faktu pārbaude. Dīlera rindas, kas tur atzīmētas «pēc ražotāja apkopes programmas» (piem. Toyota/Lexus «Mazā apkope»), IR eļļas maiņas: NEraksti, ka eļļas maiņa «nav izdalīta», «nav fiksēta» vai ka intervālu nevar aprēķināt.
Uzdevums: ĪSI un PRECĪZI izrēķini un izanalizē ŠĪ auto eļļas maiņas intervālus ${
          isolateDealer
            ? "TIKAI no oficiālā dīlera servisa tabulas (citi avoti šajā produktā nav)."
            : "no VISIEM iegūtajiem datiem (dīlera servisa tabula, AutoDNA/CarVertical/RAW servisa teksti, nobraukuma līkne, motorstundu / pilsētas-šosejas profils, ražotāja intervāls no konteksta vai agregātu pakas)."
        }
${
          oemProven
            ? "PIRMĀ rinda (obligāti): Ražotāja intervāls: [km] km / [mēneši] mēn. ([motora kods]) - TIEŠI skaitlis no eļļas faktu lapas; citu nenosauc."
            : OIL_OEM_UNPROVEN_RULE
        }
PDF virs šī teksta jau drukā tabulu ar KATRU eļļas maiņu (datums, km, intervāls km, mēneši, josla) un kopsavilkuma kartītes (skaits, vidējais km, vidējais laiks). Tabulas rindas NEPĀRRAKSTI: nekādu „26 435 km (9 mēn.), 25 005 km (8 mēn.) …” uzskaitījumu un nekādu visu datumu saraksta.
Jāatbild tālāk (tikai secinājumi):
- kopējā aina: intervālu starp eļļas maiņām diapazons (piem. „Intervāli starp tām ir no 29 660 līdz 38 620 km un 10-17 mēneši.”)${
          oemProven
            ? " un vai tas atbilst ražotāja intervālam. Ražotāja intervālu (km / mēn.) tekstā NEATKĀRTO - tas jau ir pirmajā rindā un PDF tabulā;\n- kuri intervāli ir garāki par ražotāja intervālu un par cik (nosauc ne vairāk kā 1-2 lielākos ar datumiem);"
            : ";"
        }
- pēdējā eļļas maiņa dīlera datos (datums, km) - kā fakts, bez vērtējuma. NERAKSTI «kopš tās pagājuši N mēneši» / «līdz šodienai pagājuši» (laiks kopš pēdējā ieraksta jau ir PDF kartītē);
${
          oemProven
            ? `- PERIODS PĒC PĒDĒJĀS EĻĻAS MAIŅAS: ja no pēdējās fiksētās eļļas maiņas līdz pēdējam dīlera ierakstam nobraukts vairāk km vai pagājis vairāk mēnešu nekā ražotāja intervāls, rindkopā par pēdējo ierakstu to nosauc skaidri kā pārsniegumu ar skaitļiem (piem. „No 06.05.2021 (78 095 km) līdz pēdējam dīlera ierakstam 15.07.2026 (197 857 km) nobraukti 119 762 km un pagājuši 62 mēneši - tas pārsniedz ražotāja intervālu.”). Teikums „visi intervāli iekļaujas / neviens nepārsniedz” attiecas TIKAI uz intervāliem starp eļļas maiņām - ja periods pēc pēdējās maiņas ir pārsniegts, raksti „visi intervāli starp eļļas maiņām iekļaujas…”, nevis vispārīgi „neviens nepārsniedz”.`
            : "- PERIODS PĒC PĒDĒJĀS EĻĻAS MAIŅAS: ja tas ir garš, nosauc tikai faktu (no kura datuma un km līdz kuram, cik km un mēnešu) un ka eļļas maiņa šajā laikā dīlera datos nav norādīta. Bez vērtējuma."
        }
Ja eļļas maiņu ierakstu nav vai to ir par maz - tā arī saki; NEIZDOMĀ apkopes.
Garš periods bez ierakstiem ir fakta iztrūkums datos, ne pierādījums, ka eļļa nav mainīta. Piebildi, ka apkope varēja netikt ievadīta starptautiskajā sistēmā, un piebildi par ierakstiem bez darbu apraksta pievieno kods - pats to neraksti. To NESAUC par pirkuma risku, NEAPGALVO, ka intervāls ir pārkāpts, un NEDOD ieteikumus (rēķinu prasīšana, pilsētas intervāli u.tml.).
${DEALER_FACTS_ONLY_DIRECTIVE}
Neiekļauj remonta/apkopes EUR. Neatkārto pilnu nobraukuma eseju un neatkārto „Servisa vēsture” žurnālu vārds vārdā — šeit ir TIKAI intervālu analīze.
Lielos mezglus, kārbas eļļu, remontus, kampaņas un citus darbus šeit NERAKSTI (nekādas rindkopas „Lielo mezglu apkopes”) - tie pieder atsevišķajam laukam „Komentāri”.
VĀRDI: raksti „intervāls / intervāli starp eļļas maiņām”, NEKAD „solis”, „soļi”, „soļu diapazons”, „nobraukuma solis” (EN „interval(s) between oil changes”, ne „step”; RU „интервал(ы) между заменами масла”, ne „шаг”; DE „Intervall(e) zwischen den Ölwechseln”, ne „Schritt”).
Garums: 2–3 īsas rindkopas. Bez virsraksta pirms pirmās rindas: ${oemProven ? "teksts sākas tieši ar „Ražotāja intervāls:”" : "teksts sākas ar virsrakstu „Eļļas maiņu regularitāte”"}. Pārējām rindkopām virsraksts savā rindā, tad rindkopa. Bez *, **.${
          input.highlightMajorAssemblies ? `\n\n${DEALER_MAJOR_ASSEMBLIES_DIRECTIVE}` : ""
        }${input.outputLang ? `\n\n${dealerCommentLanguageDirective(input.outputLang)}` : ""}`,
        {
          operatorNotes: input.operatorNotes,
          existingDraftPlain: draftForPrompt,
        },
      )
    : isServiceHistory
    ? appendAiOperatorNotesSection(
        `Pasūtījuma ID: ${input.sessionId}
Lauks: OFICIĀLĀ DĪLERA DATI - Servisa vēsture (PDF)
${isolateBanner}${
          isolateDealer
            ? ""
            : `=== Pilns pasūtījuma konteksts ===
${portfolioContext}

`
        }=== Oficiālā dīlera dati ===
${focusDataText}

Sagatavo „Servisa vēsture” lauku klienta PDF - faktu saraksts ${
          isolateDealer
            ? "TIKAI no oficiālā dīlera ierakstiem."
            : "no dīlera / AutoDNA / RAW / Outvin servisa ierakstiem."
        }
Formāts: katra rinda „DD.MM.YYYY | XXXXX km | darbi / komentārs” (ja km nav — izlaid km daļu).
Tikai fakti no konteksta; neizdomā apkopes. Bez ievada, bez kopsavilkuma, bez bold virsrakstiem.`,
        {
          operatorNotes: input.operatorNotes,
          existingDraftPlain: draftForPrompt,
        },
      )
    : appendAiOperatorNotesSection(
        `Pasūtījuma ID: ${input.sessionId}
Avota sadaļa (fokuss): ${blockLabel}
${isolateBanner}${
          isolateDealer
            ? ""
            : `=== Pasūtījuma konteksts (kanoniskie fakti + secinājumi; NEATKĀRTO eseju) ===
${portfolioContext}

`
        }=== Konkrētā avota „${blockLabel}” dati (bez esošajiem komentāriem) ===
${focusDataText}
${isDealerComments ? `
${buildDealerCodeFactsForPrompt(input.sourceBlocks)}
` : ""}${includeOilIntervalRole && !portfolioContext.includes(OIL_FACTS_SHEET_TITLE) ? `
${buildEngineOilChangeListForPrompt(input.sourceBlocks)}
` : ""}
Sagatavo komentāru TIKAI šai avota sadaļai klienta atskaitei.
Galvenais jautājums, uz ko atbildi: ko tieši šis avots fiksē? To pasaki pirmajā rindkopā un apstājies pie fakta.
Tikai fakti, ko ŠIS avots fiksējis. NEpapildini teikumus. NEraksti virsrakstu „Datu specifika”. NEraksti, ka ierakstu trūkums neizslēdz bojājumus vai remontu pirms importa. NEraksti krāsas biezuma mērītāju, mikronus vai virsbūves pārbaudi klātienē. Paplašinājumi un atrunas ir TIKAI kopsavilkuma sadaļās (3. Kopsavilkums, nobraukuma / negadījumu kopsavilkums) vai „2. Ieteikumos”.
${
  isDealerComments
    ? `${DEALER_COMMENTS_NO_TABLE_REPEAT_DIRECTIVE}\n`
    : ""
}${
  isDealerComments && !isolateDealer
    ? "IZŅĒMUMS - negadījumu sasaiste: ja kontekstā ir „Dīlera remonta un negadījumu sasaiste”, stikla / virsbūves / elementu remontu SASAISTI ar negadījumu tabulas datumu un avotu. Tas ir šī dīlera faktu konteksts, ne sveša avota eseja.\n"
    : ""
}
${
  sourceCommentLengthLineForBreadth(input.commentBreadth ?? null, isDealerComments)
} ${
  isolateDealer
    ? "Citus avotus nesalīdzini. Raksti tikai to, ko fiksē oficiālā dīlera dati."
    : isDealerComments
      ? "Salīdzinājums ar citiem avotiem: stikla / virsbūves sasaiste ar negadījumu tabulu NAV 1 teikuma griestos. Pārējiem avotiem maksimums viens teikums, ja pretruna maina secinājumu."
      : "Salīdzinājums ar citiem avotiem - maksimums VIENS teikums un tikai tad, ja pretruna maina secinājumu; plašo kopainu veidojam „3. Kopsavilkumā”."
}
${
  isolateDealer
    ? ""
    : `Avotiem JĀPAPILDINA viens otru - NEKĀDĀ GADĪJUMĀ nepārraksti gandrīz to pašu eseju 4× (negadījums / km / īpašniecība), ja tas jau ir citā komentārā.
Ja šis avots tikai apstiprina jau uzrakstīto: viens īss teikums.
`
}Tonis atturīgs: bez „kritisks”, „anomālija”, „katastrofāls”; raksti, ko dati uzrāda, nevis ko tie „pierāda” vai „neizslēdz”.
${isolateDealer ? "" : mileageHint}Ja OPERATORA KOMANDĀS ir plašs teksts - pārkārto PROVIN stilā, bet NEAPGRAIZI detalizāciju (datumi, km, servisi, intervāli).
${
  isolateDealer
    ? ""
    : `Ja OPERATORA KOMANDAS nosauc citu avotu vai lauku („tikai CSDD”, „AutoDNA”, „oficiālais dīleris”, „pārdevēja portrets”) - tās rindkopas ŠEIT NEKOPĒ. Drīksti ņemt datumus/km kā kontekstu, bet neatkarīgu rindkopu no tā neraksti.
`
}Neizdomā faktus. Neparafrāzē citu avotu komentārus gandrīz tādā pašā garumā.${oilRoleHint}${
          isDealerComments && input.highlightMajorAssemblies ? `\n\n${DEALER_MAJOR_ASSEMBLIES_DIRECTIVE}` : ""
        }${
          powertrainBlock ? `\n\n${powertrainBlock}` : ""
        }${
          input.outputLang ? `\n\n${dealerCommentLanguageDirective(input.outputLang)}` : ""
        }`,
        {
          operatorNotes: input.operatorNotes,
          existingDraftPlain: draftForPrompt,
        },
      );

  const generated = await adminGenerateExpertText({
    modelTier: input.modelTier,
    systemInstruction: isOilInterval
      ? aiAutoRecordsOilIntervalSystemPrompt()
      : isServiceHistory
        ? aiAutoRecordsServiceHistorySystemPrompt()
        : aiSourceCommentSystemPrompt(blockLabel, {
            unlimitedLength: isDealerComments,
            includeOilIntervalRole,
          }),
    userPrompt,
    qualityField: isDealerComments ? "source_dealer" : "source",
    temperature: 0.25,
  });
  // Drošības tīkls (Nils 23.11.2026): dati saka 4x2 / RWD / FWD - pilnpiedziņas vārdus izmet.
  const drivetrain = isOfficialDealerBlock(input.blockKey) ? extractVehicleDrivetrain(input.sourceBlocks) : null;
  const dropAwd = (text: string) => stripAwdClaimsForTwoWheelDrive(text, drivetrain);
  // 16.12 (Nils): dīlera blokos «nav fiksēts» -> «mums pieejamajos ierakstos nav redzams» (ieraksti var būt nepilnīgi).
  const softenDealer = (text: string) =>
    isOfficialDealerBlock(input.blockKey) ? softenDealerAbsenceWording(text, { dealerContext: true }) : text;
  if (isOilInterval) {
    // Nils 26.11.2026: pārsniegts OEM intervāls -> deterministiska piebilde, ne prompta lūgums.
    const lang = input.outputLang && input.outputLang !== "source" ? input.outputLang : null;
    // 27.11 (BMW WBANX71070CS69827): prompts aizliedz ieteikumus (#1118), bet AI tos joprojām rakstīja
    // («Ieteicams pieprasīt pārdevējam apkopju dokumentus…») - ✨ / FLASH MAX / dīlera pārbaude gāja bez filtra.
    return oilIntervalNotesWithRequiredNotes(
      input.sourceBlocks.auto_records,
      softenDealer(dropDealerRecommendationSentences(dropAwd(dropUnprovenOem(generated)))),
      lang,
      isBev
        ? { bev: true, engineCode: bevFingerprint?.engineCode || powertrainIdentity.engineCode }
        : // 01.12 (A1): garš periods bez dīlera ierakstiem līdz šodienai -> piebilde par apkopēm ārpus oficiālā servisa.
          { nowMs: Date.now() },
    );
  }
  if (isServiceHistory) return dropAwd(generated);
  // 27.11: dīlera „Komentāri” - tikai fakti (#1118), deterministiski arī ārpus dīlera ielases darba.
  const factsOnly = (text: string) => softenDealer(isDealerComments ? dropDealerRecommendationSentences(text) : text);
  const cleaned = factsOnly(dropAwd(keepSourceCommentAfterExpansionStrip(dropUnprovenOem(generated))));
  if (!commentContradictsPowertrain(cleaned, powertrainIdentity)) return cleaned;
  const retryPrompt = `${userPrompt}\n\n${powertrainBlock}\nVALIDATOR: iepriekšējā izeja runāja pretī ielādētajai degvielai vai dzinēja kodam. Pārraksti bez pretrunas.`;
  const retried = keepSourceCommentAfterExpansionStrip(
    dropUnprovenOem(await adminGenerateExpertText({
      modelTier: input.modelTier,
      systemInstruction: aiSourceCommentSystemPrompt(blockLabel, {
        unlimitedLength: isDealerComments,
        includeOilIntervalRole,
      }),
      userPrompt: retryPrompt,
      qualityField: isDealerComments ? "source_dealer" : "source",
      temperature: 0.15,
    })),
  );
  if (commentContradictsPowertrain(retried, powertrainIdentity)) {
    // 05.12 (Nils): bez kļūmes - izmetam pretrunīgos teikumus; tukšam avotam īss neitrāls teksts.
    const salvaged = salvageCommentAfterPowertrainContradiction(retried, powertrainIdentity, focusDataText);
    if (!salvaged) throw new Error("powertrain_contradiction");
    return factsOnly(dropAwd(salvaged));
  }
  return factsOnly(dropAwd(retried));
}

export { isAiSourceCommentBlockKey } from "@/lib/admin-source-comment-blocks";

