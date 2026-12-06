/**
 * Dīlera datu trūkums AI komentāros (Nils 02.12.2026):
 * «Ja nav informācija par apkopēm dīlera datu sadaļā, mēs nedrīkstam komentāros katrā rindkopā rakstīt,
 * ka dīlera datos šādi dati nav, jo mēs to nezinām un nevaram apgalvot. Problēma ir, ka mums nav šie dati,
 * nevis, ka viņu nav vispār.»
 *
 * Ja pasūtījumā nav neviena dīlera servisa ieraksta (OneAuto / Auto Records nav ielasīts vai tukšs),
 * klienta tekstā nedrīkst būt teikumu par dīlera datiem («Oficiālā dīlera datos ... nav fiksēts»).
 * Ieteikums «noskaidrot pie autorizētā pārstāvja pēc VIN» drīkst palikt.
 * Deterministisks pēcfiltrs (izņem) + lint (karodziņš adminam). Nav maksas modeļa.
 */
import { extractDealerFacts } from "@/lib/admin-ai-dealer-facts";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { splitIntoSentences } from "@/lib/lv-sentences";

/** Faktu lapas rinda, kad dīlera ierakstu nav (lasa arī `comment-contradiction-check`). */
export const DEALER_RECORDS_MISSING_SHEET_LINE =
  "Dīlera servisa ieraksti: nav pieejami (mums nav šo datu; dīlera datus nepiemini)";

/** Vai pasūtījumā nav neviena dīlera servisa ieraksta (tas pats nosacījums kā faktu lapā). */
export function dealerServiceRecordsMissing(
  blocks: Pick<WorkspaceSourceBlocks, "oneauto" | "auto_records"> | null | undefined,
): boolean {
  if (!blocks) return true;
  try {
    return extractDealerFacts({ oneauto: blocks.oneauto, autoRecords: blocks.auto_records }).rows.length === 0;
  } catch {
    return true;
  }
}

/**
 * Atsauce uz dīlera DATIEM / ierakstiem / vēsturi («dīlera datos», «oficiālā dīlera ierakstos»,
 * «dīlera servisa vēsturē», «dīlerī nav fiksēts», «dealer records»). «Pie dīlera» / «autorizētā pārstāvja»
 * bez datu vārda nav atsauce uz datiem (tas ir ieteikums, kur jautāt).
 */
const DEALER_DATA_REF_RE =
  /dīler\p{L}*\s+(?:\p{L}+\s+){0,2}?(?:dat|ierakst|vēstur|sistēm|uzskait|atskait)\p{L}*|(?:dat|ierakst|vēstur)\p{L}*\s+(?:no\s+)?(?:oficiāl\p{L}*\s+)?(?:autorizēt\p{L}*\s+)?dīler\p{L}*|(?:oficiālajā|autorizētajā)?\s*dīlerī\s+(?:\p{L}+\s+){0,3}?(?:nav|netika|nav\s+bijis)\b|\bdealer\s+(?:data|records?|history)\b/iu;

/** Teikuma daļa, kas ir ieteikums (drīkst palikt): noskaidrot / pārbaudīt / pieprasīt pie pārstāvja. */
const RECOMMENDATION_RE =
  /noskaidr\p{L}*|jāpārbauda|pārbaudīt|pieprasīt|jāpieprasa|jālūdz|lūgt|ieteicams|vēlams|iesakām/iu;

/** «…, tāpēc ieteicams noskaidrot …» -> paliek tikai ieteikums (ar lielo burtu). */
const CLAUSE_SPLIT_RE = /^([\s\S]*?)(?:,\s*(?:tāpēc|tādēļ|līdz\s+ar\s+to|tādējādi)\s+|;\s+)([\s\S]+)$/u;

const HEADING_ONLY_RE = /^\s*<strong>[^<]*<\/strong>(?:<br\s*\/?>)?\s*$/iu;

export type DealerAbsentHit = { sentence: string; replacement: string };

function capitalize(s: string): string {
  return s ? s.charAt(0).toLocaleUpperCase("lv-LV") + s.slice(1) : s;
}

/** Vai teikums runā par dīlera datiem (tikai tad, ja pasūtījumā dīlera ierakstu nav, tas ir aizliegts). */
export function sentenceMentionsDealerData(sentence: string): boolean {
  return DEALER_DATA_REF_RE.test(sentence);
}

/** Aizvietojums teikumam: ieteikuma daļa, ja tā ir atsevišķā teikuma daļā bez dīlera datiem; citādi tukšs. */
function dealerAbsentReplacement(sentence: string): string {
  // Rindkopas virsraksts («<strong>Bremzes</strong><br>») paliek, pat ja pirmais teikums ir jāizmet.
  const head = sentence.match(/^\s*<strong>[^<]*<\/strong>(?:<br\s*\/?>)?\s*/iu)?.[0] ?? "";
  const trailing = sentence.match(/\s*$/u)?.[0] ?? "";
  const body = sentence.slice(head.length).trimEnd();
  if (!body) return sentence;
  const m = body.match(CLAUSE_SPLIT_RE);
  const clause = m?.[2] ?? "";
  if (m && clause && RECOMMENDATION_RE.test(clause) && !sentenceMentionsDealerData(clause)) {
    return `${head}${capitalize(clause.trim())}${trailing}`;
  }
  return head;
}

/** Lint: teikumi ar dīlera datu atsauci (izsauc tikai, ja dīlera ierakstu nav). */
export function findDealerDataMentions(text: string): DealerAbsentHit[] {
  if (!text) return [];
  const out: DealerAbsentHit[] = [];
  for (const line of text.split("\n")) {
    for (const raw of splitIntoSentences(line)) {
      if (!raw.trim() || !sentenceMentionsDealerData(raw)) continue;
      out.push({ sentence: raw.trim(), replacement: dealerAbsentReplacement(raw).trim() });
    }
  }
  return out;
}

/**
 * Izmet teikumus par dīlera datiem, ja pasūtījumā dīlera ierakstu nav. Ja teikumā ir ieteikums
 * («…, tāpēc ieteicams noskaidrot pie autorizētā pārstāvja pēc VIN»), paliek ieteikuma daļa.
 * Virsrakstu bez satura izmet kopā ar rindkopu.
 */
export function stripDealerDataMentions(text: string): string {
  if (!text || !DEALER_DATA_REF_RE.test(text)) return text;
  return text
    .split(/\n\n+/)
    .map((para) => {
      const lines = para.split("\n");
      const kept = lines.map((line) =>
        splitIntoSentences(line)
          .map((s) => (sentenceMentionsDealerData(s) ? dealerAbsentReplacement(s) : s))
          .join("")
          .trim(),
      );
      if (lines.length > 1 && kept[0] && !kept.slice(1).some(Boolean)) return "";
      const joined = kept.filter(Boolean).join("\n");
      return HEADING_ONLY_RE.test(joined) ? "" : joined;
    })
    .filter(Boolean)
    .join("\n\n");
}
