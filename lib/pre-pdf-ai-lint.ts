/**
 * C11 - AI komentāru likumi pirms PDF (PRO audits 06.11, 19 atskaišu katalogs).
 * Opus pieslīpēšana pēc ģenerēšanas neievēro garuma/struktūras noteikumus, tāpēc
 * pārbaude ir deterministiska un notiek uz gala teksta, ko redzēs klients.
 * Katram laukam ne vairāk kā viens karodziņš par struktūru (bez trokšņa).
 */
import { findUnfinishedSentences } from "@/lib/broken-sentences";
import {
  ADMIN_MILEAGE_HISTORY_COMMENT_LABEL,
  ADMIN_SOURCES_COMPARISON_LABEL,
  ADMIN_SUMMARY_SECTION_INSPECTION_HEADING,
  ADMIN_SUMMARY_SECTION_RISK_HEADING,
  ADMIN_SUMMARY_SECTION_SUMMARY_HEADING,
} from "@/lib/admin-workspace-field-labels";
import { SOURCE_BLOCK_LABELS } from "@/lib/admin-source-blocks";
import { findRiskSectionViolations } from "@/lib/dealer-wording-guard";
import {
  findEurAmountSentences,
  findExpertWordSentences,
  findKmRangeSentences,
  findOilSkippedClaims,
  findSourceCountClaims,
  lawSentencesOf,
} from "@/lib/law-text-guards";
import { findSellerHistoryAsks } from "@/lib/intermediary-import-guard";
import type { LawOrderContext } from "@/lib/law-order-context";
import { findUnseenPhotoClaims } from "@/lib/listing-photo-review";
import { findSmokeDateMismatches, missesParticulateRisk } from "@/lib/csdd-inspection-emissions";
import { dpfForeignInspectionLaw, missesDpfForeignInspectionDiagnostics } from "@/lib/dpf-foreign-inspection-law";
import { SMALL_ODOMETER_DROP_MAX_KM, findSmallDifferenceCorrectionClaims, findSmallDropCalledCorrection, sentenceIsAboutSmallDrop } from "@/lib/odometer-small-drop";
import { findListingStartKmMismatches } from "@/lib/listing-history-facts";
import { fixLastDealerRecordWording, fixRepairEstimateWording } from "@/lib/source-comment-fact-guards";
import { riskParagraphUnfinished } from "@/lib/summary-postprocess";
import {
  findEntryTypoCalledDrop,
  findOdometerCorrectionMismatches,
  findOemOilIntervalClaims,
  findOilExceededClaims,
  findUncheckedNegativeClaims,
  findOrphanOdometerSentence,
  odometerCorrectionHint,
  oilNotSkippedSaid,
  summaryMissesActualKm,
  summaryMissesRiskParagraph,
} from "@/lib/law-order-guards";
import { findMissingYearFragment } from "@/lib/tech-risk-text-postprocess";
import { DAMAGE_SEVERITY_LV, findDamageAmountMixups, findDamageSeverityMismatches } from "@/lib/damage-severity";
import { findMarketNumberMismatches } from "@/lib/market-facts";
import { findNewCarPowertrainFocus } from "@/lib/new-car-formula";
import { findRiskInspectionDuplicates } from "@/lib/risk-inspection-dedupe";
import { findStandstillReasonGuess, standstillSentenceLv, textMentionsStandstill } from "@/lib/service-standstill";
import { findMisplacedOilNotSkippedNote, findOilThoughtProblem, oilNotSkippedNotePresent, oilTextClaimsExceeded } from "@/lib/oil-interval-dealer-notes";
import { findPurchaseVerdictHits } from "@/lib/provin-banned-vocabulary";
import { findClientWordingHits } from "@/lib/provin-client-wording";
import { LENGTH_RULES_V2_SUMMARY, LENGTH_RULES_V2_TECHNICAL_RISKS, NEXT_100K_HEADING_RE } from "@/lib/ai-length-rules-v2";
import type { ClientPrintedTextField } from "@/lib/pre-pdf-internal-note-check";
import { checkSummaryShape } from "@/lib/summary-shape";
import { findInPersonAdvice, findUnprovenCategoricalClaims } from "@/lib/law-29-12-guards";
import { findRecallSentences } from "@/lib/recall-text-law";
import { SUMMARY_STANDSTILL_MAX } from "@/lib/summary-alerts";
import type { FactCheckFlag } from "@/lib/unit-facts/types";
import { checkTimingDriveText, type TimingDriveFact } from "@/lib/unit-facts/timing-drive";

export type AiLintContext = {
  /** Avotu datos ir pilnīgs zaudējums / norakstīšana (strukturēts trāpījums). */
  totalLossFound: boolean;
  /** Elektroauto (vēsturisks lauks; 17.12 „Nākamajos 100 000 km” vairs neprasa nevienam). */
  isBev?: boolean;
  /** 17.12 (D): dzinēja kods + sadales piedziņas fakts - «ķēde» pret «siksna» arī ar roku labotos laukos. */
  timing?: { engineCode: string; timingDrive: TimingDriveFact | null } | null;
  /** 22.12 (2. daļa): pasūtījuma aprēķini - tie paši, ko redz AI (`buildLawOrderContext`). */
  order?: LawOrderContext | null;
};

const ENGLISH_STAMP_RE = /\b(?:inspected|approved|checked|verified)\s+by\s+iriss\b/i;
const MILES_RE = /\d[\d\s.,]*\s?(?:mi|miles?|jūdz\p{L}*)(?![\p{L}\p{N}])/iu;
const USD_RE = /(?:\$\s?\d|\d[\d\s.,]*\s?(?:USD|\$))/u;
const EURO_PREFIX_RE = /€\s?\d/u;
const TOTAL_LOSS_MENTION_RE =
  /noraksti?t\p{L}*|norakstīšan\p{L}*|pilnīg\p{L}*\s+zaudējum\p{L}*|total\s+loss|bojāej\p{L}*|ekonomiski\s+(?:neizdevīg|iznīcin)\p{L}*/iu;

/**
 * 29.12 (Nils): kopsavilkumu kods vairs negriež (mērķis ~1 500-2 000); brīdinājums adminam tikai virs ~2 500.
 */
const SUMMARY_REVIEW_MAX_CHARS = LENGTH_RULES_V2_SUMMARY.lintMax;

function lintFlag(id: string, message: string, label: string, quote: string): FactCheckFlag {
  return { id, kind: "contradiction", level: "E", message, sentence: `${label}: ${quote}` };
}

function firstMatchQuote(text: string, re: RegExp): string {
  const m = re.exec(text);
  if (!m) return "";
  const start = Math.max(0, m.index - 25);
  const end = Math.min(text.length, m.index + m[0].length + 25);
  return `${start > 0 ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ").trim()}${end < text.length ? "…" : ""}`;
}

/** Lauki, kur eļļas intervāla teksts ir likumīgs (dīlera eļļas / servisa / komentāru lauki). */
const OIL_FIELD_LABELS = new Set(["Eļļas maiņas intervāli", "Servisa vēsture", SOURCE_BLOCK_LABELS.auto_records]);
/** Sintēzes lauki: bez remonta EUR summām un (riski, apskate) bez km diapazoniem kaitēm. */
const SYNTHESIS_LABELS = new Set([
  ADMIN_SUMMARY_SECTION_SUMMARY_HEADING,
  ADMIN_SUMMARY_SECTION_RISK_HEADING,
  ADMIN_SUMMARY_SECTION_INSPECTION_HEADING,
]);
const KM_RANGE_LABELS = new Set([ADMIN_SUMMARY_SECTION_RISK_HEADING, ADMIN_SUMMARY_SECTION_INSPECTION_HEADING]);
/** Koda secinājuma teikums («būtiski šķēršļi … netika konstatēti») nav verdikts (Nils 07.12). */
const CLOSING_SENTENCE_RE = /šķēršļi\s+(?:automašīnas\s+)?iegādei/iu;

/**
 * 18.12 (Nils: «visiem likumiem ir jāstrādā labi»): Nila satura likumi pirms PDF - arī ar roku labotos laukos.
 * Tekstu NEmaina (manuālo lauku aizsardzība) - tikai brīdinājums ar citātu; operators izlemj.
 */
export function checkLawLint(fields: readonly ClientPrintedTextField[] | null | undefined): FactCheckFlag[] {
  const flags: FactCheckFlag[] = [];
  for (const f of fields ?? []) {
    const text = (f.text ?? "").trim();
    if (!text || f.label === ADMIN_SOURCES_COMPARISON_LABEL) continue;
    const first = (xs: readonly string[]) => (xs[0] ?? "").slice(0, 160);
    const push = (id: string, message: string, quote: string) => {
      if (quote) flags.push(lintFlag(id, `Laukā „${f.label}”: ${message}`, f.label, quote));
    };

    push("law_unfinished_sentence", "teikums bez beigām - papildini vai izņem.", first(findUnfinishedSentences(text)));
    push("law_eksperts", "vārds «eksperts» - klienta tekstā nelieto.", first(findExpertWordSentences(text)));
    const verdictSentence = lawSentencesOf(text).find((s) => !CLOSING_SENTENCE_RE.test(s) && findPurchaseVerdictHits(s).length > 0);
    if (verdictSentence) {
      push("law_purchase_verdict", "pirkuma verdikts - PROVIN dod ieteikumus, lēmumu pieņem klients (Nils 25.11).", verdictSentence.slice(0, 160));
    }
    push("law_source_count", "avotu skaits - klienta tekstā neraksta (Nils 25.11).", first(findSourceCountClaims(text)));
    push(
      "law_small_difference_correction",
      `starpība līdz ${SMALL_ODOMETER_DROP_MAX_KM} km nosaukta par korekciju - visticamāk neprecīzi, noapaļoti vai novēloti dati (Nils 29.12).`,
      first(findSmallDifferenceCorrectionClaims(text)),
    );
    // 25.12 (Nils): vārdnīcas vārdi arī ar roku labotos laukos - tikai brīdinājums, teksts nemainās.
    for (const h of findClientWordingHits(text).slice(0, 2)) {
      push(`law_wording_${h.id}`, `vārds «${h.match}» (${h.kind}) - labāk: ${h.good} (Nils 25.12).`, firstMatchQuote(text, new RegExp(h.match.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "u")));
    }
    if (!OIL_FIELD_LABELS.has(f.label)) {
      push(
        "law_oil_skipped",
        "«eļļas maiņa nav veikta / izlaista» - pārsniegts intervāls nenozīmē, ka maiņa nav veikta (Nils 26.11).",
        first(findOilSkippedClaims(text)),
      );
    }
    // Ārpus eļļas laukiem «pārsniedz» var būt par nobraukumu - tur skaita tikai eļļas / apkopes intervālu.
    const claimsExceeded = OIL_FIELD_LABELS.has(f.label) ? oilTextClaimsExceeded(text) : findOilExceededClaims(text).length > 0;
    if (claimsExceeded && !(OIL_FIELD_LABELS.has(f.label) ? oilNotSkippedNotePresent(text) : oilNotSkippedSaid(text))) {
      push(
        "law_oil_note_missing",
        "pārsniegts eļļas intervāls bez piebildes «Tas nenozīmē, ka eļļas maiņa nav veikta …» (Nils 26.11).",
        "pārsniegts intervāls",
      );
    }
    // 29.12 (Nils): atruna tieši aiz teikuma ar pārsniegto intervālu, ne atsevišķā rindā / lauka beigās.
    const misplacedNote = findMisplacedOilNotSkippedNote(text);
    if (misplacedNote) {
      push(
        "law_oil_note_placement",
        "atruna «Tas nenozīmē, ka eļļas maiņa nav veikta …» nav tieši aiz teikuma ar pārsniegto intervālu - pārliec to aiz tā teikuma (Nils 29.12).",
        misplacedNote,
      );
    }
    // 29.12 (Nils): viena doma par eļļu laukā tikai vienreiz un ar vienu skaitli.
    const oilRepeat = findOilThoughtProblem(text);
    if (oilRepeat) push("law_oil_thought_repeat", `${oilRepeat.reason} - atstāj vienu teikumu ar vienu skaitli (Nils 29.12).`, oilRepeat.sentence);
    if (SYNTHESIS_LABELS.has(f.label)) {
      push("law_repair_eur", "EUR summa - remonta / detaļu summas atskaitē neraksta (4.2).", first(findEurAmountSentences(text)));
    }
    // 01.01.2027 (Nils): ražotāja atsaukumu nav nekur, izņemot oficiālā dīlera datus par šo auto.
    if (!OIL_FIELD_LABELS.has(f.label) && f.label !== SOURCE_BLOCK_LABELS.oneauto) {
      push(
        "law_recall_analysis",
        "ražotāja atsaukumi - neraksta; kampaņas ir tikai dīlera datos par šo auto (Nils 01.01.2027).",
        first(findRecallSentences(text, SYNTHESIS_LABELS.has(f.label) ? "synthesis" : "third_party")),
      );
    }
    if (SYNTHESIS_LABELS.has(f.label)) {
      push(
        "law_unproven_claim",
        "kategorisks apgalvojums bez fakta - «var būt sagaidāms», «iespējams» vai pieliec faktu (Nils 29.12).",
        first(findUnprovenCategoricalClaims(text)),
      );
    }
    if (KM_RANGE_LABELS.has(f.label)) {
      push(
        "law_km_range",
        "km diapazons kaites skaidrojumā - «šajā nobraukuma posmā var parādīties …» (Nils 17.12).",
        first(findKmRangeSentences(text)),
      );
    }
    // 16.12: «nav atrodams / nav fiksēts» par servisa vēsturi risku sadaļā. Klātienes darbības vārdus («iesakām pārbaudīt»)
    // pirms PDF NEkarogo - tos izgriež ģenerēšanas sargs, ar roku ierakstīts ieteikums risku laukā ir pieļauts (17.12 tests).
    if (f.label === ADMIN_SUMMARY_SECTION_RISK_HEADING) {
      const hit = findRiskSectionViolations(text).find((h) => h.id === "record_absence");
      if (hit) {
        push(
          "law_risk_only",
          "«nav atrodams / nav fiksēts» par servisa vēsturi risku sadaļā - dīlera datus min tikai, ja ieraksts ir (Nils 16.12).",
          hit.sentence.slice(0, 160),
        );
      }
    }
  }
  return flags;
}

/** Praktiski jauna auto likums - apskate un kopsavilkums (risku sadaļā mehānika ir tēma pēc būtības). */
const NEW_CAR_LABELS = new Set([ADMIN_SUMMARY_SECTION_INSPECTION_HEADING, ADMIN_SUMMARY_SECTION_SUMMARY_HEADING]);
/** Drukātie sludinājuma teksti B2B brīdinājumam. */
const LISTING_LABEL = SOURCE_BLOCK_LABELS.listing_analysis;

/**
 * 22.12 (Nila likumi kā formulas, 2. daļa): teksts pret pasūtījuma aprēķiniem. Tekstu NEmaina - tikai brīdina.
 */
export function checkOrderLawLint(
  fields: readonly ClientPrintedTextField[] | null | undefined,
  order: LawOrderContext,
): FactCheckFlag[] {
  const flags: FactCheckFlag[] = [];
  const push = (label: string, id: string, message: string, quote: string) =>
    flags.push(lintFlag(id, `Laukā „${label}”: ${message}`, label, quote.slice(0, 160)));
  const textOf = (label: string) => (fields ?? []).find((f) => f.label === label)?.text.trim() ?? "";

  for (const f of fields ?? []) {
    const text = (f.text ?? "").trim();
    if (!text || f.label === ADMIN_SOURCES_COMPARISON_LABEL) continue;
    if (order.photoTextEmpty) {
      const claim = findUnseenPhotoClaims(text)[0];
      if (claim) push(f.label, "law_unseen_photos", "teikums apgalvo, kas redzams fotogrāfijās, bet foto analīzes lauks ir tukšs - pārbaudi bildēs vai izņem (Nils 25.12).", claim);
    }
    if (order.oilOemUnknown && SYNTHESIS_LABELS.has(f.label)) {
      const hit = findOemOilIntervalClaims(text)[0];
      if (hit) {
        push(f.label, "law_oil_oem_unknown", "ražotāja eļļas intervāls šim auto nav pierādīts - to nepiemin un pret to nevērtē (Nils 01.01.2027).", hit);
      }
    }
    if (order.intermediary) {
      const ask = findSellerHistoryAsks(text)[0];
      if (ask) {
        push(
          f.label,
          "law_intermediary_ask",
          "auto nāk caur starpniekiem - pārdevējs veco vēsturi nav redzējis; raksti fizisku pārbaudi un pieejamos dokumentus (Nils 17.12).",
          ask,
        );
      }
    }
    const missingYear = findMissingYearFragment(text);
    if (missingYear) push(f.label, "law_missing_year", "teikumā pazudis gadskaitlis.", missingYear);
    const km = findOdometerCorrectionMismatches(text, order.odometer)[0];
    if (km) {
      push(f.label, "law_odometer_correction_km", `odometra korekcijas km nesakrīt - ${odometerCorrectionHint(order.odometer)} (Nils 03.12).`, km.sentence);
    }
    // 23.12 (Nils, BMW 530d / 540i): katrai ar roku labotajai kļūdai - pārbaude arī pirms PDF.
    const typoAsDrop = findEntryTypoCalledDrop(text, order.odometer)[0];
    if (typoAsDrop) push(f.label, "law_entry_typo_as_drop", "acīmredzama ievades kļūda (izlaists cipars) nosaukta par korekciju.", typoAsDrop);
    // 23.12 (Nils): kritums līdz 1 000 km nav korekcija un kopsavilkumā / riskos nav vietā.
    const small = order.odometer.smallOdometerDrops ?? [];
    const smallHit =
      findSmallDropCalledCorrection(text, small) ??
      (SYNTHESIS_LABELS.has(f.label) ? lawSentencesOf(text).find((s) => sentenceIsAboutSmallDrop(s, small)) : undefined);
    if (smallHit) {
      push(f.label, "law_small_odometer_drop", "nobraukuma kritums līdz 1 000 km nav korekcija - viens neitrāls teikums tikai nobraukuma laukā (Nils 23.12).", smallHit);
    }
    const smoke = order.csdd ? findSmokeDateMismatches(text, order.csdd)[0] : undefined;
    if (smoke) push(f.label, "law_smoke_date", `dūmainība ${smoke.value} ir ${smoke.actualDates.join(", ")} apskatē, ne ${smoke.date}.`, smoke.sentence);
    if (f.label === SOURCE_BLOCK_LABELS.carvertical && fixRepairEstimateWording(text, order.situation.damageAmounts ?? []) !== text) {
      push(f.label, "law_repair_not_compensation", "carVertical summa ir remonta izmaksu aplēse, ne zaudējumu atlīdzība.", "zaudējumu atlīdzība");
    }
    if (f.label === SOURCE_BLOCK_LABELS.auto_records && order.dealerLatest && fixLastDealerRecordWording(text, order.dealerLatest) !== text) {
      push(f.label, "law_last_dealer_record", `«pēdējais ieraksts» nav pēdējais - dīlera nobraukuma tabulā ir ${order.dealerLatest.any}.`, "pēdējais ieraksts");
    }
    const seen = new Set<string>();
    for (const c of findUncheckedNegativeClaims(text, order.evidence)) {
      if (seen.has(c.topic.id)) continue;
      seen.add(c.topic.id);
      push(f.label, `law_unchecked_${c.topic.id}`, `«nav» par tēmu «${c.topic.label}», bet avotu datos šādas pārbaudes nav.`, c.sentence);
    }
    const { practicallyNew, standstills = [], damageSeverity, damageAmounts = [] } = order.situation;
    if (practicallyNew && NEW_CAR_LABELS.has(f.label)) {
      const hit = findNewCarPowertrainFocus(text)[0];
      if (hit) push(f.label, "law_new_car_focus", "praktiski jauns auto - akcents krāsas mērījums un virsbūve, ne dzinējs / kārba / testa brauciens (Nils 08.12).", hit);
    }
    for (const s of standstills) {
      const guess = findStandstillReasonGuess(text, s);
      if (guess) push(f.label, "law_standstill_guess", "stāvēšanas iemesls datos nav redzams - iemeslu nepiedomā.", guess);
    }
    if (f.label === ADMIN_MILEAGE_HISTORY_COMMENT_LABEL) {
      const missing = standstills.find((s) => !textMentionsStandstill(text, s));
      if (missing) push(f.label, "law_standstill_missing", `nav pieminēts: «${standstillSentenceLv(missing)}»`, standstillSentenceLv(missing));
    }
    const severity = damageSeverity ? findDamageSeverityMismatches(text, damageSeverity)[0] : undefined;
    if (severity) push(f.label, "law_damage_severity", `bojājumu smagums nesakrīt ar datiem - pēc datiem: ${DAMAGE_SEVERITY_LV[severity.actual]}.`, severity.sentence);
    const mixup = findDamageAmountMixups(text, damageAmounts)[0];
    if (mixup) push(f.label, "law_damage_amount_kind", `${mixup.amount} € - ${mixup.reason}.`, mixup.sentence);
    if (f.label === SOURCE_BLOCK_LABELS.tirgus) {
      const km = findListingStartKmMismatches(text, order.tirgus)[0];
      if (km) push(f.label, "law_listing_start_km", `sludinājuma sākumā bija ${km.expected} km, ne ${km.found} km.`, km.sentence);
      const m = findMarketNumberMismatches(text, order.market, order.tirgus)[0];
      if (m) {
        const what = m.kind === "days" ? `dienas pārdošanā tekstā ${m.found}, aprēķināts ${m.expected}` : `cenas izmaiņa tekstā ${m.found} €, aprēķināts ${m.expected} €`;
        push(f.label, "law_market_numbers", `${what}.`, m.sentence);
      }
    }
  }

  if (order.printed.risks && order.printed.inspection) {
    const dup = findRiskInspectionDuplicates(textOf(ADMIN_SUMMARY_SECTION_INSPECTION_HEADING), textOf(ADMIN_SUMMARY_SECTION_RISK_HEADING))[0];
    if (dup) push(ADMIN_SUMMARY_SECTION_INSPECTION_HEADING, "law_risk_inspection_duplicate", "tas pats teikums jau ir laukā „Risku analīze”.", dup);
  }

  const risksText = textOf(ADMIN_SUMMARY_SECTION_RISK_HEADING);
  if (order.csdd && order.printed.risks && missesParticulateRisk(risksText, order.csdd)) {
    push(ADMIN_SUMMARY_SECTION_RISK_HEADING, "law_particulate_risk", "CSDD fiksēts cieto daļiņu pārsniegums, bet par daļiņu filtru nav ne vārda.", "daļiņu filtrs nav minēts");
  }
  if (order.csdd && order.printed.risks && missesDpfForeignInspectionDiagnostics(risksText, order.csdd)) {
    push(
      ADMIN_SUMMARY_SECTION_RISK_HEADING,
      "law_dpf_foreign_inspection",
      `dīzeļauto ar sodrēju filtru, pēdējā apskate ir ārvalstī izsniegta (Latvijā daļiņu mērījuma nav), bet risku tekstā nav DPF diagnostikas ar daļiņu skaita mērījumu pirms iegādes (${dpfForeignInspectionLaw(order.csdd).reason}).`,
      "DPF diagnostika nav minēta",
    );
  }
  const summaryText = order.printed.summary ? textOf(ADMIN_SUMMARY_SECTION_SUMMARY_HEADING) : "";
  if (summaryText) {
    const at = ADMIN_SUMMARY_SECTION_SUMMARY_HEADING;
    const orphan = findOrphanOdometerSentence(summaryText);
    if (orphan) push(at, "law_summary_orphan", "teikums par nobraukuma kritumu bez rādījumiem - nav skaidrs, par ko tas ir.", orphan);
    if (summaryMissesActualKm(summaryText, order.odometer)) {
      push(at, "law_summary_actual_km", `nav faktiskā nobraukuma - ${odometerCorrectionHint(order.odometer)}.`, "faktiskais nobraukums nav minēts");
    }
    if (order.clientKind !== "b2b" && riskParagraphUnfinished(summaryText)) {
      push(at, "law_summary_risk_unfinished", "risku rindkopa nosauc mezglu, bet nepasaka, kāpēc tas svarīgi.", summaryText.split(/\n\s*\n/).pop() ?? "");
    }
    // 29.12 (Nils, 27.12 likums): dīkstāves kopsavilkumā obligāti (privātpircējam), ne tikai nobraukuma laukā.
    const standstillMissing =
      order.clientKind !== "b2b" ? (order.situation.standstills ?? []).slice(0, SUMMARY_STANDSTILL_MAX).find((s) => !textMentionsStandstill(summaryText, s)) : undefined;
    if (standstillMissing) {
      push(at, "law_summary_standstill", `nav dīkstāves brīdinājuma: «${standstillSentenceLv(standstillMissing)}»`, standstillSentenceLv(standstillMissing));
    }
  }

  if (order.clientKind === "b2b") {
    const b2b = (label: string, text: string) => {
      if (text) push(label, "law_b2b_field", "B2B atskaitē risku, apskates un sludinājuma tekstu nedrukā - izslēdz lauku PDF.", text);
    };
    if (order.printed.risks) b2b(ADMIN_SUMMARY_SECTION_RISK_HEADING, textOf(ADMIN_SUMMARY_SECTION_RISK_HEADING));
    if (order.printed.inspection) b2b(ADMIN_SUMMARY_SECTION_INSPECTION_HEADING, textOf(ADMIN_SUMMARY_SECTION_INSPECTION_HEADING));
    if (order.printed.listing) b2b(LISTING_LABEL, order.listingText);
    // 29.12 (Nils): Business atskaitē klātienes sadaļas nav - klātienes teikumi citos laukos arī ne.
    for (const f of fields ?? []) {
      if (SYNTHESIS_LABELS.has(f.label) || f.label === ADMIN_SOURCES_COMPARISON_LABEL) continue;
      const hit = findInPersonAdvice(f.text ?? "")[0];
      if (hit) push(f.label, "law_b2b_in_person", "Business atskaitē klātienes nav - klātienes ieteikumu izņem.", hit);
    }
  } else if (order.printed.risks && order.printed.summary) {
    const summary = textOf(ADMIN_SUMMARY_SECTION_SUMMARY_HEADING);
    if (summary && summaryMissesRiskParagraph(summary, textOf(ADMIN_SUMMARY_SECTION_RISK_HEADING))) {
      push(
        ADMIN_SUMMARY_SECTION_SUMMARY_HEADING,
        "law_summary_no_risk",
        "privātpircējam nav rindkopas par svarīgāko tehnisko risku, kaut „Risku analīze” ir aizpildīta (Nils 17.12).",
        "tehniskais risks nav minēts",
      );
    }
  }
  return flags;
}

export function checkAiCommentLint(
  fields: readonly ClientPrintedTextField[] | null | undefined,
  ctx: AiLintContext,
): FactCheckFlag[] {
  const flags: FactCheckFlag[] = [];
  for (const f of fields ?? []) {
    const text = (f.text ?? "").trim();
    if (!text) continue;

    // Mērvienības un valūta - katrā klienta laukā.
    const unitIssues: string[] = [];
    if (MILES_RE.test(text)) unitIssues.push(`jūdzes („${firstMatchQuote(text, MILES_RE)}”) - pārrēķini km`);
    if (USD_RE.test(text)) unitIssues.push(`USD („${firstMatchQuote(text, USD_RE)}”) - norādi eiro`);
    if (EURO_PREFIX_RE.test(text)) unitIssues.push(`„€” pirms skaitļa („${firstMatchQuote(text, EURO_PREFIX_RE)}”) - raksti „8 390 €”`);
    if (unitIssues.length > 0) {
      flags.push(
        lintFlag("c11_units", `Laukā „${f.label}” mērvienības: ${unitIssues.join("; ")}.`, f.label, unitIssues[0]!),
      );
    }
    if (ctx.timing && (ctx.timing.engineCode || ctx.timing.timingDrive)) {
      const issue = checkTimingDriveText(text, ctx.timing.timingDrive, ctx.timing.engineCode).find((i) => i.level === "E");
      if (issue) flags.push(lintFlag("c12_timing_drive", `Laukā „${f.label}”: ${issue.message}`, f.label, issue.sentence.slice(0, 160)));
    }
    if (ENGLISH_STAMP_RE.test(text)) {
      const q = firstMatchQuote(text, ENGLISH_STAMP_RE);
      flags.push(lintFlag("c11_english_stamp", `Laukā „${f.label}” netulkots angļu teksts („${q}”).`, f.label, q));
    }

    if (f.label === ADMIN_SUMMARY_SECTION_SUMMARY_HEADING) {
      const issues: string[] = [];
      if (text.length > SUMMARY_REVIEW_MAX_CHARS) {
        issues.push(`${text.length} rakstzīmes - garāks par ~${LENGTH_RULES_V2_SUMMARY.lintMax} (mērķis ${LENGTH_RULES_V2_SUMMARY.targetMin}-${LENGTH_RULES_V2_SUMMARY.targetMax})`);
      }
      // 17.12 (Nils, Golf etalons): secinājums pirmais, bez virsrakstiem un beigu «Kopsavilkums: …».
      const shape = checkSummaryShape(text);
      if (shape.includes("headings")) issues.push("vecā forma ar virsrakstiem „Fakti / Rekomendācija” - secinājums pirmais, bez virsrakstiem");
      if (shape.includes("trailing_closing")) issues.push("beigās „Kopsavilkums: …” - secinājums ir pirmais teikums");
      if (issues.length > 0) {
        flags.push(lintFlag("c11_summary_structure", `Kopsavilkums: ${issues.join("; ")}.`, f.label, issues[0]!));
      }
      if (ctx.totalLossFound && !TOTAL_LOSS_MENTION_RE.test(text)) {
        flags.push(
          lintFlag(
            "c11_summary_missing_total_loss",
            "Avotos ir norakstīšana / pilnīgs zaudējums, bet kopsavilkumā tas nav minēts - galvenajam karogam jābūt kopsavilkumā.",
            f.label,
            "norakstīšana nav minēta",
          ),
        );
      }
    }

    if (f.label === ADMIN_SUMMARY_SECTION_RISK_HEADING) {
      const issues: string[] = [];
      if (text.length > LENGTH_RULES_V2_TECHNICAL_RISKS.regenMax) {
        issues.push(
          `${text.length} rakstzīmes (mērķis ${LENGTH_RULES_V2_TECHNICAL_RISKS.targetMin}-${LENGTH_RULES_V2_TECHNICAL_RISKS.targetMax})`,
        );
      }
      // 17.12 (5. kārta): NEprasa „Nākamajos 100 000 km” - tas ir km diapazons; karogs, ja tāds virsraksts ir.
      if (NEXT_100K_HEADING_RE.test(text)) issues.push("sadaļa „Nākamajos 100 000 km” - km diapazons, lieto „Šajā nobraukuma posmā”");
      if (issues.length > 0) {
        flags.push(lintFlag("c11_risks_structure", `Tehniskie riski: ${issues.join("; ")}.`, f.label, issues[0]!));
      }
    }
  }
  flags.push(...checkLawLint(fields));
  if (ctx.order) flags.push(...checkOrderLawLint(fields, ctx.order));
  return flags;
}
