/**
 * Dublikātu sargs starp «Risku analīze» un «Ieteikumi klātienes apskatei» (22.12.2026) - deterministisks, bez AI.
 *
 * Apskates laukā nav jāatkārto riska skaidrojums; tur ir darbība. Par dublikātu uzskata tikai gandrīz vienādu teikumu
 * (≥ 75 % kopīgu vārdu sakņu abos virzienos un vismaz 6 nozīmīgi vārdi). Teikumu ar klātienes darbību, ko riskā nav,
 * nekad neaiztiek - tas ir apskates saturs.
 *
 * Tīrs fails (klients + serveris).
 */
import { isCodeProtectedSentence } from "@/lib/code-protected-sentences";
import { dropSentences } from "@/lib/law-order-guards";
import { lawSentencesOf } from "@/lib/law-text-guards";
import { PAINT_GAUGE_STATIC_PARAGRAPH } from "@/lib/paint-gauge-static-block";

const MIN_WORDS = 6;
const SIMILARITY = 0.75;
const STEM = 5;
const ACTION_RE =
  /(?<!\p{L})(?:jāpārbaud|pārbaud|jāklaus|klausī|jāvērtē|novērtē|jāizmēr|izmērī|jāapskat|apskat|jānolas|nolasī|pārliecin|jāpārliecin|lūdz|jālūdz|pieprasī|jāpieprasa|pievērs|jāpievērš|ieteicam|iesakām)\p{L}*/giu;

function stems(sentence: string): Set<string> {
  return new Set(
    (sentence.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length >= 4 || /\d/.test(w)).map((w) => w.slice(0, STEM)),
  );
}

function actions(sentence: string): Set<string> {
  return new Set((sentence.match(ACTION_RE) ?? []).map((a) => a.toLowerCase().replace(/^jā/, "").slice(0, STEM)));
}

function isDuplicate(inspection: string, risk: string): boolean {
  // Vienāds mezgla virsraksts abās sadaļās nav dublikāts.
  if (!/[.!?]$/.test(inspection.trim())) return false;
  const a = stems(inspection);
  const b = stems(risk);
  if (a.size < MIN_WORDS || b.size < MIN_WORDS) return false;
  const riskActions = actions(risk);
  for (const x of actions(inspection)) if (!riskActions.has(x)) return false;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared += 1;
  return shared / Math.max(a.size, b.size) >= SIMILARITY;
}

/** Apskates teikumi, kas gandrīz burtiski jau ir risku sadaļā. */
export function findRiskInspectionDuplicates(inspection: string, risks: string): string[] {
  if (!inspection.trim() || !risks.trim()) return [];
  const riskSentences = lawSentencesOf(risks);
  return lawSentencesOf(inspection).filter(
    (s) => !isCodeProtectedSentence(s) && !PAINT_GAUGE_STATIC_PARAGRAPH.includes(s) && riskSentences.some((r) => isDuplicate(s, r)),
  );
}

/** Pēc AI: dublikāti no apskates ārā; ar roku rakstītos (`keep`) atstāj; ja nepaliktu nekas - teksts nemainās. */
export function dropRiskInspectionDuplicates(inspection: string, risks: string, keep = ""): string {
  const dup = new Set(findRiskInspectionDuplicates(inspection, risks).filter((s) => !keep.includes(s)));
  if (dup.size === 0) return inspection;
  const out = dropSentences(inspection, (s) => dup.has(s));
  return out.trim() ? out : inspection;
}
