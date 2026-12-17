/**
 * Koda tipisko kaišu PRIORITĀTE (Nils 17.12.2026, reālais tests): risku teksta 1. sadaļa ir šī koda
 * svarīgākā kaite, nevis tā, ko karte nejauši uzrakstīja pirmo.
 *
 * BMW N57 testā karte lika «klaņu gultņu ieliktņi» pirms «sadales ķēde (aizmugurē)». N47/N57 dzinēju
 * raksturīgākā un dārgākā kaite ir sadales ķēde dzinēja aizmugurē (nomaiņai jāizņem dzinējs vai kārba) -
 * pārbaudīts fakts `bmw_n57_b47_chain_rear` (facts.ts, 3 avoti) un timing-drive.ts tabula.
 * Kloķvārpstas skriemelis (vibrāciju slāpētājs) ir otrais, JA karte to nosauc (faktu bāzē tas ir `draft`:
 * 17.12 atrasts BMW TSB tikai B4x/B5x dzinējiem un N57 foruma ziņojumi - 2 neatkarīgu N57 avotu nav).
 *
 * Tabula nosaka tikai SECĪBU starp kartes kaitēm - tā nepievieno kaites, kuru kartē nav.
 * Tīrs fails.
 */
import type { TechnicalRiskCodeKnownIssue } from "@/lib/admin-ai-technical-risk-map-types";

export type KnownIssuePriorityEntry = {
  /** Kods (normalizēts, bez atstarpēm) sākas ar kādu no šiem. */
  codePrefixes: string[];
  family: string;
  /** Secība: pirmais atbilstošais regex nosaka rangu (pret component_lv + issue). */
  order: Array<{ label: string; re: RegExp }>;
  /** Pamatojums (faktu id vai avots). */
  basis: string;
};

export const KNOWN_ISSUE_PRIORITY_TABLE: readonly KnownIssuePriorityEntry[] = [
  {
    codePrefixes: ["N57", "N47"],
    family: "BMW N47 / N57",
    order: [
      { label: "sadales ķēde (dzinēja aizmugurē)", re: /sadales\s+ķēd|\bķēd(?:e|es|i)\b|timing\s+chain/iu },
      { label: "kloķvārpstas skriemelis / vibrāciju slāpētājs", re: /skriemel|vibrāciju\s+slāpētāj|slāpētāj|damper|pulley/iu },
    ],
    basis: "facts.ts bmw_n57_b47_chain_rear (verified, 3 avoti); timing-drive.ts N57/B47 ķēde aizmugurē",
  },
];

function normCode(code: string | null | undefined): string {
  return (code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function knownIssuePriorityForCode(code: string | null | undefined): KnownIssuePriorityEntry | null {
  const c = normCode(code);
  if (!c) return null;
  return KNOWN_ISSUE_PRIORITY_TABLE.find((e) => e.codePrefixes.some((p) => c.startsWith(p))) ?? null;
}

/**
 * Kaites tabulas secībā (stabila): tabulā atbilstošās (pēc component_lv) pirmās, pārējās kartes secībā.
 * Kods - dzinēja kods no identifikācijas vai pirmās kaites `code`.
 */
export function orderKnownIssuesByCodePriority(
  issues: readonly TechnicalRiskCodeKnownIssue[],
  engineCode?: string | null,
): TechnicalRiskCodeKnownIssue[] {
  const entry = knownIssuePriorityForCode(engineCode) ?? knownIssuePriorityForCode(issues[0]?.code);
  if (!entry) return [...issues];
  const rankOf = (i: TechnicalRiskCodeKnownIssue): number => {
    const idx = entry.order.findIndex((o) => o.re.test(i.component_lv));
    return idx === -1 ? entry.order.length : idx;
  };
  return issues
    .map((issue, idx) => ({ issue, idx, rank: rankOf(issue) }))
    .sort((a, b) => a.rank - b.rank || a.idx - b.idx)
    .map((x) => x.issue);
}
