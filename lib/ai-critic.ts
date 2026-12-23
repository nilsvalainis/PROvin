/**
 * LOĢIKAS PĀRBAUDĪTĀJS (critic, Nils 17.12 - 3. daļa) pēc FLASH MAX / ✨.
 *
 * 1) Deterministiskie sargi (bez AI, bez maksas) - Nila likumi, kurus var pārbaudīt ar kodu:
 *    - risku sadaļā «Stiprās puses / Plusi» (TIKAI RISKS, 16.12);
 *    - avotu nosaukumi (KBA, NHTSA, Safety Gate, EUCARIS, Car-Pass, RAPEX) klienta tekstā, kuru nav avotu datos;
 *    - «nav uzrādīta zādzība / norakstīšana / atsaukumi» bez šādas pārbaudes avotu datos;
 *    - «citos avotos nav iespējams / nav pieejams» - apgalvojums par citiem avotiem, ko neviens avots nesaka;
 *    - «pajautājiet / lūdziet pārdevējam» starpnieku ķēdē (17.12);
 *    - «izvests / eksportēts», ja avotos nav eksporta (09.12);
 *    - avotu skaits klienta tekstā («31 avots», 25.11);
 *    - «eļļas maiņa nav veikta / izlaista» ārpus eļļas lauka (26.11);
 *    - viens un tas pats skaitlis 3+ reizes vienā laukā; dublēti teikumi.
 * 2) Pēc izvēles (karogs `AI_CRITIC_ENABLED`, noklusējums izslēgts) viens lēts AI izsaukums (Gemini Flash) visam
 *    FLASH MAX rezultātam pret situācijas karti + kanona likumiem + faktu lapu. Atbilde - JSON ar konkrētiem
 *    teikumiem dzēšanai / labošanai (nevis viss teksts no jauna).
 *
 * Rezultāts ir tie paši ieteikumi, ko rāda FLASH MAX noslēguma pārbaude (pieņem / noraida operators) - teksts
 * automātiski netiek mainīts. Tīrs fails (AI izsaukums nāk caur `generate` parametru).
 */

import { splitIntoSentences } from "@/lib/lv-sentences";
import type { SituationMap } from "@/lib/ai-situation-map";
import { DAMAGE_SEVERITY_LV, findDamageAmountMixups, findDamageSeverityMismatches } from "@/lib/damage-severity";
import { findNewCarPowertrainFocus } from "@/lib/new-car-formula";
import { findRiskInspectionDuplicates } from "@/lib/risk-inspection-dedupe";
import { findStandstillReasonGuess, standstillSentenceLv } from "@/lib/service-standstill";
import { INTERMEDIARY_REPLACEMENT_SENTENCE, findSellerHistoryAsks, rewriteSellerAskSentence } from "@/lib/intermediary-import-guard";
import {
  AI_DEREGISTERED_NOT_EXPORT_RULES,
  AI_FACTS_THREE_SOURCES_RULES,
  AI_INTERMEDIARY_IMPORT_RULES,
  AI_NO_PURCHASE_VERDICT_RULES,
  AI_OIL_INTERVAL_DISCLAIMER_RULES,
  AI_RISK_SECTION_ONLY_RISK_RULES,
  AI_SITUATION_AWARENESS_RULES,
} from "@/lib/provin-style-canon";
import { UNTRUSTED_DATA_RULE, wrapUntrustedData } from "@/lib/ai-untrusted-data";
import { estimateAiUsd } from "@/lib/ai-usage";
import { checkTimingDriveText, type TimingDriveFact } from "@/lib/unit-facts/timing-drive";
import { findRiskKmRangePhrases, suggestKmRangeSentence } from "@/lib/risk-km-range-guard";
import { findingTouchesProtected } from "@/lib/code-protected-sentences";
import {
  EXPERT_WORD_RE,
  EXPORT_CLAIM_RE,
  findOilSkippedClaims,
  SOURCE_COUNT_RE,
  evidenceHasExport,
  findEurAmountSentences,
  rewriteExportClaimSentence,
} from "@/lib/law-text-guards";
import {
  findOdometerCorrectionMismatches,
  findOemOilIntervalClaims,
  findOilExceededClaims,
  findUncheckedNegativeClaims,
  odometerCorrectionHint,
  oilNotSkippedSaid,
  type OdometerLawFacts,
} from "@/lib/law-order-guards";
import { findPurchaseVerdictHits } from "@/lib/provin-banned-vocabulary";
import { OIL_NOT_SKIPPED_NOTE, oilNotSkippedNotePresent, oilTextClaimsExceeded } from "@/lib/oil-interval-dealer-notes";
import { USD_TO_EUR_RATE } from "@/lib/currency-eur-convert";
import {
  FLASH_MAX_REVIEW_MAX_FINDINGS,
  parseFlashMaxReviewResponse,
  type FlashMaxReviewField,
  type FlashMaxReviewFinding,
} from "@/lib/flash-max-final-review";

export type CriticContext = {
  /** Faktu lapa + situācijas karte + avotu dati (bez AI komentāriem) - avota nosaukums / fakts ir «datos», ja ir šeit. */
  evidenceText: string;
  /** Situācijas karte: auto ievests caur starpniekiem (pārdevējs vēsturi nav redzējis). */
  intermediary: boolean;
  /**
   * 17.12 (D): dzinēja kods + sadales piedziņas fakts (tabula / kartē saglabātā verifikācija). «ķēde» pret
   * «siksna» pretruna JEBKURĀ laukā (arī ar roku labotā) -> ieteikums operatoram «bija / būs».
   */
  engineCode?: string | null;
  timingDrive?: TimingDriveFact | null;
  /** 22.12: eļļas faktu lapā «Ražotāja intervāls: nav droši zināms». */
  oilOemUnknown?: boolean;
  /** 22.12: odometra korekcija un rādījumi no faktu lapas. */
  odometer?: OdometerLawFacts | null;
  /** 22.12 (3. daļa): SITUĀCIJAS KARTES formulas - jauns auto, stāvēšana, bojājumu smagums, summu veidi. */
  situation?: Pick<SituationMap, "practicallyNew" | "standstills" | "damageSeverity" | "damageAmounts"> | null;
};

/** Lauki, kuros eļļas intervāla piebilde ir likumīga (eļļas un dīlera servisa lauki). */
const OIL_FIELD_IDS = new Set(["dealer_oil", "dealer_service", "dealer_comments"]);
/** Sintēzes lauki: tajos nav remonta EUR summu (negadījumu laukā apdrošināšanas EUR drīkst). */
const SYNTHESIS_FIELD_IDS = new Set(["summary", "technical_risks", "inspection"]);

/** Koda secinājuma teikums («būtiski šķēršļi … netika konstatēti») nav verdikts (Nils 07.12). */
function isClosing(s: string): boolean {
  return /šķēršļi\s+(?:automašīnas\s+)?iegādei/iu.test(s);
}
/** Praktiski jauna auto likums - apskate un kopsavilkums (risku sadaļā mehānika ir tēma pēc būtības). */
const NEW_CAR_FIELD_IDS = new Set(["inspection", "summary"]);
const RISK_FIELD_IDS = new Set(["technical_risks"]);
/** 17.12 (Nils): lauki, kuros kaišu skaidrojumos nav tipiskā nobraukuma diapazonu. */
const KM_RANGE_FIELD_IDS = new Set(["technical_risks", "inspection"]);

/** Avotu / iestāžu nosaukumi, kurus AI mēdz piesaukt bez datiem (17.12 Golf). */
export const CRITIC_SOURCE_NAMES: ReadonlyArray<{ label: string; re: RegExp }> = [
  { label: "KBA", re: /(?<![\p{L}\p{N}])KBA(?![\p{L}\p{N}])/u },
  { label: "NHTSA", re: /(?<![\p{L}\p{N}])NHTSA(?![\p{L}\p{N}])/u },
  { label: "Safety Gate", re: /Safety\s*Gate/iu },
  { label: "RAPEX", re: /(?<![\p{L}\p{N}])RAPEX(?![\p{L}\p{N}])/u },
  { label: "EUCARIS", re: /(?<![\p{L}\p{N}])EUCARIS(?![\p{L}\p{N}])/iu },
  { label: "Car-Pass", re: /Car[\s-]?Pass/iu },
];

const STRENGTHS_HEADING_RE = /^\s*(?:stiprās\s+puses|plusi|pozitīvie\s+aspekti|pozitīvais|priekšrocības)\s*[:.]?\s*$/iu;
const STRENGTHS_INLINE_RE = /^\s*(?:stiprās\s+puses|plusi|priekšrocības)\s*:/iu;

const OTHER_SOURCES_CLAIM_RE =
  /(?:citos?\s+avot\p{L}*|citi\s+avoti|citur)[^.!?\n]{0,60}?(?:nav\s+iespējam\p{L}*|nav\s+pieejam\p{L}*|neuzrāda|nav\s+redzam\p{L}*|nav\s+atrodam\p{L}*)|(?:nav\s+iespējam\p{L}*|nevar)\s+(?:pārbaudīt|noskaidrot)[^.!?\n]{0,40}?citos?\s+avot/iu;

const SELLER_DOC_ASK_RE =
  /(?:lūdz|lūg|pieprasī|pajautā|jautā|vaicā)\p{L}*[^.!?\n]{0,60}?pārdevēj\p{L}*|pārdevēj\p{L}*[^.!?\n]{0,40}?(?:jālūdz|jāpieprasa|uzrād\p{L}*|iesniedz\p{L}*)/iu;
const SELLER_DOC_OBJECT_RE = /servisa\s+grāmatiņ|dokument|rēķin|apliecīb/iu;
const SELLER_DOC_SOFT_RE = /ja\s+(?:tād\p{L}*\s+)?(?:ir|tie\s+ir)|pieejam\p{L}*/iu;

function sentencesOf(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    for (const raw of splitIntoSentences(line)) {
      const s = raw.trim();
      if (s) out.push(s);
    }
  }
  return out;
}

function normSentence(s: string): string {
  return s.toLowerCase().replace(/[ \s]+/g, " ").replace(/[.!?]+$/, "").trim();
}

/** Skaitļi ≥ 4 cipari bez tūkstošu atstarpēm (km, summas), bez gadiem un datumiem. */
function bigNumbersOf(sentence: string): string[] {
  const noDates = sentence.replace(/(?<!\d)\d{1,2}\.\s?\d{1,2}\.\s?(?:19|20)\d{2}(?!\d)/g, " ");
  const joined = noDates.replace(/(\d)[\s .](?=\d{3}(?!\d))/g, "$1");
  return (joined.match(/\d{4,}/g) ?? []).filter((n) => !/^(?:19|20)\d{2}$/.test(n));
}

/** Virsraksts + tā rindas līdz tukšai rindai vai nākamajam virsrakstam (precīza apakšvirkne). */
function strengthsBlock(text: string, lines: string[], i: number): string {
  const block = [lines[i]!];
  for (let j = i + 1; j < lines.length; j++) {
    const l = lines[j]!;
    if (!l.trim()) break;
    // Nākamais virsraksts (īsa rinda bez punkta beigās) - riska rindkopa sākas tur.
    if (l.trim().length <= 60 && !/[.!?:]$/.test(l.trim()) && j > i + 1) break;
    block.push(l);
  }
  const s = block.join("\n");
  return text.includes(s) ? s : lines[i]!;
}

type DraftFinding = Omit<FlashMaxReviewFinding, "id">;

/** Deterministiskie sargi vienam laukam. */
export function criticFieldFindings(field: FlashMaxReviewField, ctx: CriticContext): DraftFinding[] {
  const out: DraftFinding[] = [];
  const text = field.text;
  const evidence = ctx.evidenceText;
  const taken = new Set<string>();
  const add = (f: DraftFinding) => {
    if (!f.find || taken.has(f.find) || !text.includes(f.find)) return;
    // 17.12: koda ieliktie kanoniskie teikumi (nākamais solis ar Car-Pass u.c.) nav labojami.
    if (findingTouchesProtected(f.find, text)) return;
    taken.add(f.find);
    out.push(f);
  };

  if (RISK_FIELD_IDS.has(field.id)) {
    const lines = text.split("\n");
    lines.forEach((line, i) => {
      if (STRENGTHS_HEADING_RE.test(line)) {
        add({
          fieldId: field.id,
          kind: "likums",
          reason: "Risku sadaļā tikai riski - «Stiprās puses / Plusi» šeit neraksta (Nils 16.12).",
          find: strengthsBlock(text, lines, i),
          replace: "",
        });
      } else if (STRENGTHS_INLINE_RE.test(line)) {
        add({ fieldId: field.id, kind: "likums", reason: "Risku sadaļā tikai riski - «Stiprās puses / Plusi» šeit neraksta (Nils 16.12).", find: line, replace: "" });
      }
    });
  }

  if (KM_RANGE_FIELD_IDS.has(field.id)) {
    const hits = findRiskKmRangePhrases(text, evidence);
    for (const h of hits) {
      add({
        fieldId: field.id,
        kind: "likums",
        reason:
          "Kaites skaidrojumā bez konkrēta nobraukuma diapazona - «šajā nobraukuma posmā var parādīties …» (Nils 17.12).",
        find: h.sentence,
        replace: suggestKmRangeSentence(h, hits.filter((x) => x.sentence === h.sentence)),
      });
    }
  }

  if (ctx.engineCode || ctx.timingDrive) {
    for (const issue of checkTimingDriveText(text, ctx.timingDrive ?? null, ctx.engineCode)) {
      if (issue.level !== "E") continue;
      add({ fieldId: field.id, kind: "fakts", reason: issue.message, find: issue.sentence, replace: "" });
    }
  }

  const sentences = sentencesOf(text);
  const exportInEvidence = evidenceHasExport(evidence);
  if (SYNTHESIS_FIELD_IDS.has(field.id)) {
    for (const s of findEurAmountSentences(text)) {
      add({
        fieldId: field.id,
        kind: "likums",
        reason: "Remonta / detaļu EUR summas kopsavilkumā, riskos un apskatē neraksta (4.2).",
        find: s,
        replace: "",
      });
    }
  }
  if (OIL_FIELD_IDS.has(field.id) && oilTextClaimsExceeded(text) && !oilNotSkippedNotePresent(text)) {
    const s0 = sentences.find((x) => oilTextClaimsExceeded(x)) ?? "";
    add({
      fieldId: field.id,
      kind: "likums",
      reason: "Pārsniegts eļļas intervāls bez piebildes «Tas nenozīmē, ka eļļas maiņa nav veikta …» (Nils 26.11).",
      find: s0,
      replace: `${s0} ${OIL_NOT_SKIPPED_NOTE.lv}`,
    });
  }
  // 22.12 (2. daļa): likumi, kam vajag pasūtījuma aprēķinus (tie paši, ko AI saņēma pirms rakstīšanas).
  if (!OIL_FIELD_IDS.has(field.id)) {
    if (ctx.oilOemUnknown) {
      for (const s of findOemOilIntervalClaims(text)) {
        add({
          fieldId: field.id,
          kind: "nepamatots",
          reason: "Ražotāja eļļas intervāls šim auto «nav droši zināms» - skaitli un pārsniegumu neraksta (Nils 06.12).",
          find: s,
          replace: "",
        });
      }
    }
    if (!oilNotSkippedSaid(text)) {
      const last = findOilExceededClaims(text).pop();
      if (last) {
        add({
          fieldId: field.id,
          kind: "likums",
          reason: "Pārsniegts eļļas intervāls bez piebildes «Tas nenozīmē, ka eļļas maiņa nav veikta …» (Nils 26.11).",
          find: last,
          replace: `${last} ${OIL_NOT_SKIPPED_NOTE.lv}`,
        });
      }
    }
  }
  // `replace` = `find`: tikai brīdinājums (`isWarningOnlyFinding`) - teikumā ir arī pareizi fakti, dzēst tos nedrīkst ieteikt.
  if (ctx.odometer) {
    for (const m of findOdometerCorrectionMismatches(text, ctx.odometer)) {
      add({
        fieldId: field.id,
        kind: "fakts",
        reason: `Odometra korekcijas km (${m.km}) nesakrīt - ${odometerCorrectionHint(ctx.odometer)}.`,
        find: m.sentence,
        replace: m.sentence,
      });
    }
  }
  const sit = ctx.situation;
  if (sit?.practicallyNew && NEW_CAR_FIELD_IDS.has(field.id)) {
    for (const s of findNewCarPowertrainFocus(text)) {
      add({ fieldId: field.id, kind: "situacija", reason: "Praktiski jauns auto - akcents krāsas mērījums un virsbūve, ne mehānika (Nils 08.12).", find: s, replace: "" });
    }
  }
  for (const st of sit?.standstills ?? []) {
    const guess = findStandstillReasonGuess(text, st);
    if (guess) add({ fieldId: field.id, kind: "nepamatots", reason: "Stāvēšanas iemesls datos nav redzams.", find: guess, replace: standstillSentenceLv(st) });
  }
  if (sit?.damageSeverity) {
    for (const m of findDamageSeverityMismatches(text, sit.damageSeverity)) {
      add({ fieldId: field.id, kind: "fakts", reason: `Bojājumu smagums pēc datiem: ${DAMAGE_SEVERITY_LV[m.actual]}.`, find: m.sentence, replace: m.sentence });
    }
  }
  for (const m of findDamageAmountMixups(text, sit?.damageAmounts ?? [])) {
    add({ fieldId: field.id, kind: "fakts", reason: `${m.amount} € - ${m.reason}.`, find: m.sentence, replace: m.sentence });
  }
  const seen = new Map<string, number>();
  const numberCount = new Map<string, number>();
  for (const s of sentences) {
    for (const src of CRITIC_SOURCE_NAMES) {
      if (src.re.test(s) && !src.re.test(evidence)) {
        add({
          fieldId: field.id,
          kind: "nepamatots",
          reason: `«${src.label}» nav šī pasūtījuma avotu datos - avota / iestādes nosaukumu klienta tekstā neraksta.`,
          find: s,
          replace: "",
        });
        break;
      }
    }
    for (const { topic } of findUncheckedNegativeClaims(s, evidence)) {
      add({
        fieldId: field.id,
        kind: "nepamatots",
        reason: `Avotu datos nav «${topic.label}» pārbaudes - nevar rakstīt, ka tā nav uzrādīta.`,
        find: s,
        replace: "",
      });
    }
    if (OTHER_SOURCES_CLAIM_RE.test(s)) {
      add({
        fieldId: field.id,
        kind: "nepamatots",
        reason: "Apgalvojums par citiem avotiem («citos avotos nav iespējams / pieejams») nav datos - avota komentārs raksta tikai par šo avotu.",
        find: s,
        replace: "",
      });
    }
    if (ctx.intermediary && SELLER_DOC_ASK_RE.test(s) && SELLER_DOC_OBJECT_RE.test(s) && !SELLER_DOC_SOFT_RE.test(s)) {
      add({
        fieldId: field.id,
        kind: "situacija",
        reason: "Auto nāk caur starpniekiem - pārdevējam var nebūt šo dokumentu; dokumentus lūgt tikai «ja tādi ir».",
        find: s,
        replace: text.includes(INTERMEDIARY_REPLACEMENT_SENTENCE) ? "" : INTERMEDIARY_REPLACEMENT_SENTENCE,
      });
    }
    if (EXPORT_CLAIM_RE.test(s) && !exportInEvidence) {
      add({
        fieldId: field.id,
        kind: "fakts",
        reason: "Avotos nav eksporta ieraksta - «noņemts no uzskaites» nav «izvests» (Nils 09.12).",
        find: s,
        replace: rewriteExportClaimSentence(s),
      });
    }
    if (EXPERT_WORD_RE.test(s)) {
      add({ fieldId: field.id, kind: "likums", reason: "Vārdu «eksperts» klienta tekstā nelieto.", find: s, replace: "" });
    }
    if (!isClosing(s) && findPurchaseVerdictHits(s).length > 0) {
      add({
        fieldId: field.id,
        kind: "verdikts",
        reason: "Pirkuma verdikts - PROVIN dod ieteikumus, lēmumu pieņem klients (Nils 25.11).",
        find: s,
        replace: "",
      });
    }
    if (SOURCE_COUNT_RE.test(s)) {
      add({
        fieldId: field.id,
        kind: "verdikts",
        reason: "Avotu skaitu klienta tekstā neraksta (Nils 25.11).",
        find: s,
        replace: "",
      });
    }
    if (!OIL_FIELD_IDS.has(field.id) && findOilSkippedClaims(s).length > 0) {
      add({
        fieldId: field.id,
        kind: "likums",
        reason: "Pārsniegts intervāls vai trūkstošs dīlera ieraksts nenozīmē, ka eļļas maiņa nav veikta (Nils 26.11).",
        find: s,
        replace: "",
      });
    }
    // Dublēti teikumi vienā laukā: dzēšot vienu kopiju, otra paliek (applyFlashMaxReviewFinding ņem pirmo).
    const key = normSentence(s);
    if (key.length >= 25) {
      const n = (seen.get(key) ?? 0) + 1;
      seen.set(key, n);
      if (n === 2) add({ fieldId: field.id, kind: "atkartojums", reason: "Teikums laukā atkārtojas.", find: s, replace: "" });
    }
    for (const num of new Set(bigNumbersOf(s))) {
      const n = (numberCount.get(num) ?? 0) + 1;
      numberCount.set(num, n);
      if (n === 3) {
        add({
          fieldId: field.id,
          kind: "atkartojums",
          reason: `Skaitlis «${Number(num).toLocaleString("lv-LV").replace(/ /g, " ")}» laukā atkārtojas 3+ reizes - pietiek ar vienu vietu.`,
          find: s,
          replace: "",
        });
      }
    }
  }
  if (!ctx.intermediary) return out;
  for (const ask of findSellerHistoryAsks(text)) {
    add({
      fieldId: field.id,
      kind: "situacija",
      reason: "Auto nāk caur starpniekiem - pārdevējs iepriekšējo vēsturi nav redzējis; jautāt viņam nav jēgas (Nils 17.12).",
      find: ask,
      // Fakts teikumā paliek; ja lūgumu nevar izņemt bez fakta - tikai brīdinājums.
      replace: rewriteSellerAskSentence(ask, !text.includes(INTERMEDIARY_REPLACEMENT_SENTENCE)) ?? ask,
    });
  }
  return out;
}

/** ✨ viena lauka darbs -> critic lauka id (tie paši id, ko FLASH MAX: `technical_risks`, `dealer_oil`, `csdd`…). */
export function criticFieldIdForAiField(field: string, blockKey?: string, targetField?: string): string {
  if (field !== "source_comment") return field;
  if (blockKey === "auto_records") {
    if (targetField === "oilChangeIntervalNotes") return "dealer_oil";
    if (targetField === "serviceHistoryNotes") return "dealer_service";
    return "dealer_comments";
  }
  return blockKey || "source";
}

/** Īsas piezīmes ✨ darba rezultātam (viens lauks; teksts netiek mainīts). */
export function criticNotesForField(text: string, fieldId: string, ctx: CriticContext): string[] {
  return criticFieldFindings({ id: fieldId, label: fieldId, text }, ctx).map((f) => `${f.reason} «${f.find.slice(0, 120)}»`);
}

/** Deterministiskie sargi visiem laukiem (ieteikumu id `<lauks>#c<n>` - nesajaucas ar Opus `#<n>`). */
export function runDeterministicCritic(fields: readonly FlashMaxReviewField[], ctx: CriticContext): FlashMaxReviewFinding[] {
  const out: FlashMaxReviewFinding[] = [];
  for (const f of fields) {
    criticFieldFindings(f, ctx).forEach((d, i) => out.push({ ...d, id: `${f.id}#c${i}` }));
  }
  // 22.12: gandrīz vienāds teikums riskos un apskatē - ieteikums dzēst apskatē.
  const inspection = fields.find((f) => f.id === "inspection");
  const risks = fields.find((f) => f.id === "technical_risks");
  if (inspection && risks) {
    findRiskInspectionDuplicates(inspection.text, risks.text).forEach((s, i) => {
      if (!inspection.text.includes(s) || out.some((o) => o.fieldId === inspection.id && o.find === s)) return;
      out.push({ id: `inspection#d${i}`, fieldId: inspection.id, kind: "atkartojums", reason: "Tas pats teikums jau ir risku sadaļā - apskatē tikai darbība.", find: s, replace: "" });
    });
  }
  return out;
}

/** Apvieno ieteikumus: tas pats lauks + tas pats fragments tikai vienreiz (pirmais uzvar - sargi ir pirmie). */
export function mergeCriticFindings(...lists: ReadonlyArray<readonly FlashMaxReviewFinding[]>): FlashMaxReviewFinding[] {
  const out: FlashMaxReviewFinding[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const f of list) {
      const key = `${f.fieldId}\u0000${f.find}`;
      if (f.find && seen.has(key)) continue;
      // Fragments, kas ietilpst jau pieņemtā dzēšamā fragmentā (vai otrādi) - nedublē.
      if (f.find && out.some((o) => o.fieldId === f.fieldId && o.find && (o.find.includes(f.find) || f.find.includes(o.find)))) continue;
      seen.add(key);
      out.push(f);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// AI critic (pēc izvēles, aiz karoga)
// ---------------------------------------------------------------------------------------------

/** Karogs: `AI_CRITIC_ENABLED=1|true|yes|on`. Noklusējums - izslēgts (nekādu papildu izmaksu). */
export function isAiCriticEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return ["1", "true", "yes", "on"].includes((env.AI_CRITIC_ENABLED ?? "").trim().toLowerCase());
}

/** Lētais modelis - Smart (Gemini 3.8 Flash) no esošā ai-admin-model-tier; jauns maksas serviss nav vajadzīgs. */
export const AI_CRITIC_MODEL_TIER = "gemini-flash" as const;
export const AI_CRITIC_MODEL_ID = "gemini-3.8-flash";

export const AI_CRITIC_SYSTEM = `You are a LOGIC CRITIC for a PROVIN.LV used-car history report (Latvian). Several AI agents wrote separate fields. You do NOT rewrite fields. You return only concrete sentences to DELETE or minimally FIX.

CHECK EVERY FIELD AGAINST: (1) the SITUATION MAP (who the seller is, intermediaries, age / warranty, data gaps), (2) the CANONICAL FACTS and SOURCE DATA, (3) the LAWS below.
Report only:
- "nepamatots": a fact, part name, damaged part, recall, source / authority name (KBA, NHTSA, Safety Gate, EUCARIS, Car-Pass) or a claim about other sources («citos avotos nav iespējams») that is not in the facts / source data.
- "situacija": a recommendation the addressee cannot carry out in this situation (asking an intermediary seller about history, asking documents that cannot exist, wear checks on a practically new car).
- "likums": a broken law from the list (strengths in the risk section, oil change "not done", export without export record, purchase verdict, source count).
- "atkartojums": the same number / sentence repeated within a field without a reason.

LAWS:
${AI_RISK_SECTION_ONLY_RISK_RULES}

${AI_INTERMEDIARY_IMPORT_RULES}

${AI_SITUATION_AWARENESS_RULES}

${AI_NO_PURCHASE_VERDICT_RULES}

${AI_DEREGISTERED_NOT_EXPORT_RULES}

${AI_OIL_INTERVAL_DISCLAIMER_RULES}

${AI_FACTS_THREE_SOURCES_RULES}

RULES:
- "find" must be an EXACT substring of that field (one sentence or a heading block). "replace" is "" to delete, or a minimal fix built ONLY from facts already in the data. Never add new facts, countries, numbers.
- Recommendations to check something in person are fine unless the situation makes them impossible.
- Latvian only in "reason" and "replace", one short sentence for "reason". Only the short dash "-". No "eksperts".
- At most ${FLASH_MAX_REVIEW_MAX_FINDINGS} findings, most important first. Nothing wrong -> empty list.
- ${UNTRUSTED_DATA_RULE}

OUTPUT only JSON: {"findings":[{"field":"<field id>","kind":"nepamatots|situacija|likums|atkartojums|fakts","reason":"...","find":"...","replace":"..."}]}`;

export function buildAiCriticUserPrompt(fields: readonly FlashMaxReviewField[], factsSheet: string, sourceEvidence = ""): string {
  const blocks = fields.map(
    (f) => `<field id="${f.id}" label="${f.label.replace(/"/g, "'")}">\n${f.text.replace(/<\s*\/\s*field\s*>/gi, "</ field>")}\n</field>`,
  );
  const evidence = sourceEvidence.trim() ? `\n\nSOURCE DATA:\n${wrapUntrustedData("source-data", sourceEvidence)}` : "";
  return `SITUATION MAP + CANONICAL FACTS:\n${wrapUntrustedData("canonical-facts", factsSheet) || "(tukšs)"}${evidence}\n\nFIELDS (${fields.length}):\n${blocks.join("\n\n")}\n\nReturn the JSON object now.`;
}

/** Izejas griesti (domāšana + JSON). */
export const AI_CRITIC_MAX_TOKENS = 6000;
/** Kritiķa noilde: pēc tās FLASH MAX beidzas bez kritiķa. */
export const AI_CRITIC_TIMEOUT_MS = 60_000;
/** Visas ievades griesti (lauki ≤48k + avoti ≤56k + faktu lapa) - lielāku pasūtījumu kritiķis izlaiž. */
export const AI_CRITIC_MAX_INPUT_CHARS = 160_000;

export type AiCriticGenerate = (opts: { systemInstruction: string; userPrompt: string; maxTokens: number }) => Promise<string>;

export type AiCriticLimits = {
  timeoutMs?: number;
  /** Rezervē šī izsaukuma augšējo cenu; `false` - mēneša griesti sasniegti (AI neizsauc). */
  reserveUsd?: (usd: number) => Promise<boolean>;
};

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<T>((_, no) => (timer = setTimeout(() => no(new Error("ai_critic_timeout")), ms)))]).finally(() =>
    clearTimeout(timer),
  );
}

/** Viens AI critic izsaukums; kļūda / nederīgs JSON -> tukšs saraksts (deterministiskie sargi paliek). */
export async function runAiCritic(
  input: { fields: readonly FlashMaxReviewField[]; factsSheet: string; sourceEvidence?: string },
  generate: AiCriticGenerate,
  limits: AiCriticLimits = {},
): Promise<{ ok: true; findings: FlashMaxReviewFinding[] } | { ok: false; error: string }> {
  if (input.fields.length === 0) return { ok: true, findings: [] };
  try {
    const userPrompt = buildAiCriticUserPrompt(input.fields, input.factsSheet, input.sourceEvidence);
    if (userPrompt.length > AI_CRITIC_MAX_INPUT_CHARS) return { ok: false, error: "ai_critic_input_too_large" };
    if (limits.reserveUsd) {
      const { usd } = estimateAiCriticCost({ inputChars: userPrompt.length, outputTokens: AI_CRITIC_MAX_TOKENS });
      if (!(await limits.reserveUsd(usd))) return { ok: false, error: "ai_critic_monthly_cap" };
    }
    const raw = await withTimeout(
      generate({ systemInstruction: AI_CRITIC_SYSTEM, userPrompt, maxTokens: AI_CRITIC_MAX_TOKENS }),
      limits.timeoutMs ?? AI_CRITIC_TIMEOUT_MS,
    );
    const evidenceText = [input.factsSheet, input.sourceEvidence ?? ""].join("\n");
    const findings = parseFlashMaxReviewResponse(raw, [...input.fields], { evidenceText }).map((f, i) => ({
      ...f,
      id: `${f.fieldId}#a${i}`,
    }));
    return { ok: true, findings };
  } catch (e) {
    return { ok: false, error: (e instanceof Error ? e.message : String(e)).slice(0, 200) };
  }
}

// ---------------------------------------------------------------------------------------------
// Izmaksas (PR aprakstam un žurnālam)
// ---------------------------------------------------------------------------------------------

/** Latviešu teksts + JSON: ~3 rakstzīmes uz tokenu (piesardzīgi - vairāk tokenu nekā angliski). */
export const AI_CRITIC_CHARS_PER_TOKEN = 3;

/** Aptuvenā AI critic cena vienam FLASH MAX (USD un EUR) pēc lib/ai-usage.ts cenu tabulas. */
export function estimateAiCriticCost(opts: { inputChars: number; outputTokens?: number }): { usd: number; eur: number; inputTokens: number } {
  const inputTokens = Math.ceil((opts.inputChars + AI_CRITIC_SYSTEM.length) / AI_CRITIC_CHARS_PER_TOKEN);
  const usd = estimateAiUsd({ model: AI_CRITIC_MODEL_ID, inputTokens, outputTokens: opts.outputTokens ?? 1500 });
  return { usd, eur: Math.round(usd * USD_TO_EUR_RATE * 10_000) / 10_000, inputTokens };
}
