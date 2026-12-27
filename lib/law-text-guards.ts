/**
 * Nila satura likumi kā formulas kodā (Nils 18.12.2026: «kur spējam, rakstam formulas kodā»).
 *
 * Viena vieta deterministiskiem detektoriem, ko lieto:
 * - FLASH MAX / ✨ critic pēc AI (lib/ai-critic.ts) - ieteikumi «bija / būs»;
 * - ekspertlauku pēcfiltrs pēc AI (lib/ai-expert-field-guards.ts) - automātisks labojums;
 * - pārbaude pirms PDF (lib/pre-pdf-ai-lint.ts) - brīdinājums arī ar roku labotos laukos (tos nepārraksta).
 *
 * Tīrs fails (klients + serveris).
 */
import { CSDD_REMOVED_NOT_EXPORT_FACT_LV } from "@/lib/csdd-registry-signals";
import { splitIntoSentences } from "@/lib/lv-sentences";

export function lawSentencesOf(text: string): string[] {
  const out: string[] = [];
  for (const line of (text ?? "").split("\n")) {
    for (const raw of splitIntoSentences(line)) {
      const s = raw.trim();
      if (s) out.push(s);
    }
  }
  return out;
}

// -------------------------------------------------------------------------------------------
// 09.12 - «noņemts no uzskaites» nav «izvests»
// -------------------------------------------------------------------------------------------

export const EXPORT_CLAIM_RE = /(?<!\p{L})(?:izvest[sa]?|eksportēt[sa]?)(?!\p{L})(?:\s+no\s+Latvijas)?/iu;
const EXPORT_EVIDENCE_RE = /eksport|export|izvest|utført|utförd/iu;

/**
 * Vai avotu datos ir eksporta / izvešanas ieraksts. Faktu lapas instrukcija «… nerakstīt «izvests» / «eksports» …»
 * (CSDD_REMOVED_NOT_EXPORT_FACT_LV) pati satur šos vārdus - to izņem, citādi pārbaude izslēdzas tieši noņemtiem auto
 * (18.12 audits: critic eksporta sargs nekad nenostrādāja, kad faktu lapā bija «noņemts no uzskaites»).
 */
export function evidenceHasExport(evidence: string | null | undefined): boolean {
  const t = (evidence ?? "").split(CSDD_REMOVED_NOT_EXPORT_FACT_LV).join(" ");
  return EXPORT_EVIDENCE_RE.test(t);
}

/** Teikumi ar «izvests / eksportēts», ja avotos eksporta nav. */
export function findExportClaimsWithoutEvidence(text: string, evidence: string | null | undefined): string[] {
  if (!text || evidenceHasExport(evidence)) return [];
  return lawSentencesOf(text).filter((s) => EXPORT_CLAIM_RE.test(s));
}

/** «izvests (no Latvijas)» -> «noņemts no uzskaites» (dzimte saglabāta). */
export function rewriteExportClaimSentence(s: string): string {
  return s
    .replace(/(?<!\p{L})izvesta(?:\s+no\s+Latvijas)?(?!\p{L})/giu, "noņemta no uzskaites")
    .replace(/(?<!\p{L})(?:izvests|eksportēts)(?:\s+no\s+Latvijas)?(?!\p{L})/giu, "noņemts no uzskaites")
    .replace(/(?<!\p{L})eksportēta(?:\s+no\s+Latvijas)?(?!\p{L})/giu, "noņemta no uzskaites");
}

/** Automātisks labojums pēc AI: tikai tad, ja zināms avotu teksts un tajā eksporta nav. */
export function rewriteExportClaimsWithoutEvidence(text: string, evidence: string | null | undefined): string {
  if (!text || evidence == null) return text;
  let out = text;
  for (const s of findExportClaimsWithoutEvidence(text, evidence)) out = out.split(s).join(rewriteExportClaimSentence(s));
  return out;
}

// -------------------------------------------------------------------------------------------
// 25.11 - avotu skaits klienta tekstā
// -------------------------------------------------------------------------------------------

export const SOURCE_COUNT_RE = /(?<![\p{L}\p{N}])~?\s?\d{2,3}\s+(?:dažād\p{L}*\s+)?(?:avot\p{L}*|datu\s+avot\p{L}*)/iu;

export function findSourceCountClaims(text: string): string[] {
  return lawSentencesOf(text).filter((s) => SOURCE_COUNT_RE.test(s));
}

// -------------------------------------------------------------------------------------------
// 26.11 - «eļļas maiņa nav veikta» ārpus eļļas lauka
// -------------------------------------------------------------------------------------------

export const OIL_SKIPPED_RE =
  /eļļ\p{L}*\s+maiņ\p{L}*[^!?\n]{0,40}?(?:nav\s+veikt\p{L}*|izlaist\p{L}*|nav\s+mainīt\p{L}*|nav\s+notikus\p{L}*)|eļļ\p{L}*[^.!?\n]{0,20}?nav\s+mainīt\p{L}*/iu;
/** Kanoniskā piebilde «Tas nenozīmē, ka eļļas maiņa nav veikta …» nav apgalvojums par izlaistu maiņu. */
const OIL_NOT_SKIPPED_NEGATION_RE = /nenozīmē,?\s+ka\s+(?:eļļas\s+)?maiņa\s+nav\s+veikta/iu;

export function findOilSkippedClaims(text: string): string[] {
  return lawSentencesOf(text).filter((s) => OIL_SKIPPED_RE.test(s) && !OIL_NOT_SKIPPED_NEGATION_RE.test(s));
}

// -------------------------------------------------------------------------------------------
// CLAUDE.md 2. nod. - vārds «eksperts» klienta tekstā
// -------------------------------------------------------------------------------------------

export const EXPERT_WORD_RE = /(?<!\p{L})ekspert\p{L}*/iu;

export function findExpertWordSentences(text: string): string[] {
  return lawSentencesOf(text).filter((s) => EXPERT_WORD_RE.test(s));
}

// -------------------------------------------------------------------------------------------
// 4.2 - remonta / detaļu EUR summas sintēzes laukos (kopsavilkums, riski, apskate)
// -------------------------------------------------------------------------------------------

const EUR_AMOUNT_RE = /\d[\d\s  .,]*\s?(?:€|EUR(?![\p{L}])|eiro(?![\p{L}]))|€\s?\d/iu;

/** 27.12 (Multivan): auto pārdošanas cena nav remonta summa. */
const LISTING_PRICE_RE = /(?<!\p{L})cen(?:a|as|u|ā)(?!\p{L})|sludināj|pārdošan/iu;
const REPAIR_COST_RE = /remont|detaļ|salabo|nomaiņ|izmaks|atlīdzīb|zaudējum|tām(?:e|es|ē)(?!\p{L})/iu;

export function findEurAmountSentences(text: string): string[] {
  return lawSentencesOf(text).filter((s) => EUR_AMOUNT_RE.test(s) && !(LISTING_PRICE_RE.test(s) && !REPAIR_COST_RE.test(s)));
}

// -------------------------------------------------------------------------------------------
// 17.12 - km diapazoni kaišu skaidrojumos (tikai diapazoni - sliekšņi var būt dīlera ieraksta km)
// -------------------------------------------------------------------------------------------

const KM_N = String.raw`(?:\d{1,3}(?:[   ]\d{3})+|\d{4,}|\d{1,3}(?:[.,]\d)?\s*tūkst\.?)`;
const KM_RANGE_ONLY_RE = new RegExp(String.raw`${KM_N}\s*(?:-|–|—|līdz)\s*${KM_N}\s*km(?![\p{L}])`, "iu");

export function findKmRangeSentences(text: string): string[] {
  return lawSentencesOf(text).filter((s) => KM_RANGE_ONLY_RE.test(s));
}
