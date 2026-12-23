/**
 * AI apmācības sargi (tīrs fails): ko drīkst glabāt zināšanu bāzē un dot AI.
 *
 * 1) Personas dati un cita auto dati - nekad (repo un zināšanu bāze ir par agregātiem, ne par klientiem).
 * 2) KODS UZVAR: ja par to jau ir likums vai pārbaudīts fakts kodā (sadales piedziņas tabula, unit-facts, Nila teksta
 *    likumi, eļļas intervāla aprēķins), iemācītais teikums netiek ne apstiprināts, ne dots AI. To pārbauda gan pie
 *    apstiprināšanas, gan katrā lietošanas reizē - ja likums kodā parādās vēlāk, vecais ieraksts pats zaudē spēku.
 */
import { claimsConflict, claimStemSet } from "@/lib/training-claim-similarity";
import { compactEngineCode } from "@/lib/admin-audit-learning-keys";
import { findOemOilIntervalClaims } from "@/lib/law-order-guards";
import { EXPERT_WORD_RE, findEurAmountSentences, findOilSkippedClaims, SOURCE_COUNT_RE } from "@/lib/law-text-guards";
import { findPurchaseVerdictHits } from "@/lib/provin-banned-vocabulary";
import { findRiskKmRangePhrases } from "@/lib/risk-km-range-guard";
import { checkAiCommentFacts, factAppliesToVehicle } from "@/lib/unit-facts/check";
import { UNIT_FACTS } from "@/lib/unit-facts/facts";
import {
  checkTimingDriveText,
  lookupTimingDrive,
  sentenceMentionsTimingBelt,
  sentenceMentionsTimingChain,
} from "@/lib/unit-facts/timing-drive";

export const TRAINING_CLAIM_MAX = 320;

// ------------------------------------------------------------------------------------------- Personas dati

const PRIVATE_PATTERNS: ReadonlyArray<{ what: string; re: RegExp }> = [
  { what: "VIN", re: /(?<![A-Z0-9])[A-HJ-NPR-Z0-9]{17}(?![A-Z0-9])/iu },
  { what: "e-pasts", re: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/iu },
  { what: "saite", re: /https?:\/\/|www\./iu },
  { what: "pasūtījuma numurs", re: /(?<![\p{L}\p{N}])(?:cs|manual_order|pi|in)_[a-z0-9_]{6,}/iu },
  { what: "personas kods", re: /(?<!\d)\d{6}-\d{5}(?!\d)/u },
  { what: "tālrunis", re: /\+\d[\d\s()-]{6,}\d|(?<!\d)2\d(?:[\s-]?\d){6}(?!\d)/u },
  { what: "garš numurs", re: /(?<!\d)\d{7,}(?!\d)/u },
  { what: "numurzīme", re: /(?<![\p{L}\p{N}])[A-Z]{2,3}(?:-\d{1,4}|\s?\d{4})(?![\p{L}\p{N}])/u },
];

/** Vārda / uzvārda celmi (locījumi: «Bērziņš» -> «Bērziņ»), numurzīme un citi pasūtījuma identifikatori. */
export function trainingIdentifiers(values: ReadonlyArray<string | null | undefined>): string[] {
  const out = new Set<string>();
  for (const v of values) {
    const raw = (v ?? "").trim();
    if (!raw) continue;
    const compact = raw.replace(/[\s-]/g, "").toLowerCase();
    if (/\d/.test(compact)) {
      if (compact.length >= 4) out.add(compact);
      continue;
    }
    for (const word of raw.split(/[^\p{L}]+/u)) {
      if (word.length >= 4) out.add(word.toLowerCase().slice(0, Math.max(4, word.length - 2)));
    }
  }
  return [...out];
}

/** Kas teikumā ir privāts («VIN», «tālrunis», «klienta dati»…) vai `null`. */
export function trainingPrivacyIssue(text: string, identifiers: readonly string[] = []): string | null {
  for (const p of PRIVATE_PATTERNS) if (p.re.test(text)) return p.what;
  const lower = text.toLowerCase();
  const compact = lower.replace(/[\s-]/g, "");
  const words = lower.split(/[^\p{L}]+/u);
  for (const id of identifiers) {
    if (/\d/.test(id) ? compact.includes(id) : words.some((w) => w.startsWith(id))) return "klienta dati";
  }
  return null;
}

// ------------------------------------------------------------------------------------------- Kods uzvar

export type TrainingVehicle = {
  /** Dzinēja kods vai agregāta nosaukums. */
  aggregate: string;
  /** Marka, modelis, dzinējs, kārba - ja zināms (faktu bāzes piemērošanai). */
  vehicleText?: string;
  year?: number | null;
};

function vehicleTextOf(v: TrainingVehicle): string {
  return `${v.aggregate}\n${v.vehicleText ?? ""}`;
}

function timingFactOf(v: TrainingVehicle) {
  return lookupTimingDrive(v.aggregate.replace(/^ENGINE\|/iu, ""));
}

/** Teikums runā pretī kodam vai Nila likumam - iemesls cilvēkam; `null` - drīkst. */
export function trainingCodeConflict(claim: string, v: TrainingVehicle): string | null {
  const timing = timingFactOf(v);
  if (timing) {
    const hit = checkTimingDriveText(claim, timing, timing.code).find((i) => i.level === "E");
    if (hit) return hit.message;
  }
  const fact = checkAiCommentFacts({ text: claim, contextText: vehicleTextOf(v), year: v.year ?? undefined }).flags.find(
    (f) => f.level === "E" && f.kind === "contradiction",
  );
  if (fact) return fact.message;
  if (findEurAmountSentences(claim).length > 0 || /€|(?<!\p{L})(?:EUR|eiro)(?!\p{L})/iu.test(claim)) return "EUR summas AI nemāca.";
  if (EXPERT_WORD_RE.test(claim)) return "Vārdu «eksperts» nelieto.";
  if (findPurchaseVerdictHits(claim).length > 0) return "Tas ir pirkuma verdikts - lēmumu pieņem klients.";
  if (SOURCE_COUNT_RE.test(claim)) return "Avotu skaitu neraksta.";
  if (findOilSkippedClaims(claim).length > 0) return "«Eļļas maiņa nav veikta» neraksta.";
  if (findOemOilIntervalClaims(claim).length > 0) return "Eļļas intervālu aprēķina kods.";
  if (findRiskKmRangePhrases(claim).length > 0) return "Kaites aprakstā nav km robežu - raksti «šajā nobraukuma posmā».";
  return null;
}

/** To pašu jau saka kods (tabula vai pārbaudīts fakts) - mācīt nav ko, un to nedrīkst arī aizliegt. */
export function trainingRestatesCode(claim: string, v: TrainingVehicle): boolean {
  const timing = timingFactOf(v);
  if (timing?.drive && (sentenceMentionsTimingChain(claim, timing.code) || sentenceMentionsTimingBelt(claim))) return true;
  const text = vehicleTextOf(v);
  const mine = claimStemSet(claim);
  if (mine.size < 3) return false;
  return UNIT_FACTS.some((f) => {
    if (f.status !== "verified" || !factAppliesToVehicle(f, text, v.year ?? null)) return false;
    const theirs = claimStemSet(f.statementLv);
    let same = 0;
    for (const t of mine) if (theirs.has(t)) same += 1;
    return same / mine.size >= 0.6 && !claimsConflict(claim, f.statementLv);
  });
}

// ------------------------------------------------------------------------------------------- Agregāti

/**
 * Vai zināšana par `item` attiecas uz auto ar atslēgām `keys` (dzinēja kods, ģimene, modeļa atslēga).
 * Ģimene -> variants («N57» der «N57D30»), bet ne otrādi un ne nejauša apakšvirkne («D5244T1» neder «D5244T11»).
 */
export function trainingAggregateMatches(item: string, keys: readonly string[]): boolean {
  const norm = (s: string) => s.replace(/^ENGINE\|/iu, "").trim().toUpperCase();
  const a = norm(item);
  if (!a) return false;
  return keys.some((k) => {
    const b = norm(k);
    if (a === b) return true;
    if (a.includes("|") || b.includes("|")) return false;
    const ca = compactEngineCode(a);
    const cb = compactEngineCode(b);
    if (ca === cb) return ca.length > 0;
    return ca.length >= 3 && cb.startsWith(ca) && !(/\d$/.test(ca) && /^\d/.test(cb.slice(ca.length)));
  });
}
