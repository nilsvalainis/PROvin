/**
 * Kopsavilkuma forma pēc Nila Golf etalona (17.12.2026).
 *
 * 1. rindkopa - secinājuma teikums (deterministisks, lib/report-closing-sentence.ts);
 * 2. - vēsture un nobraukums (robu aizpilda ar aprēķinu no NOBRAUKUMA TEMPI);
 * 3. - nākamais solis, tikai ja valstu tabulā ir (lib/report-next-step-by-country.ts);
 * 4. - bojājumi vienā svērtā teikumā;
 * 5. - svarīgākais tehniskais risks - TIKAI privātpircēja variantā (B2B bez tā).
 * Beigu «Kopsavilkums: …» nav. Bez virsrakstiem, bez avotu nosaukumiem. ~1 500-2 000 zīmes (29.12, bez cietiem griestiem).
 *
 * Tīrs fails: palīgi uzvednei + deterministiska formas pārbaude (testi, pirms-PDF lint).
 */

export type SummaryVariant = "B2B" | "PRIVĀTS";

export const SUMMARY_VARIANT_HEADER = "VARIANTS";
export const SUMMARY_TOP_RISK_HEADER = "SVARĪGĀKAIS TEHNISKAIS RISKS";
export const SUMMARY_TARGET_MIN_CHARS = 1500;
export const SUMMARY_TARGET_MAX_CHARS = 2000;
/** 29.12: «too_long» tikai virs šī (brīdinājums adminam), mērķis paliek 1 500-2 000. */
export const SUMMARY_WARN_MAX_CHARS = 2500;
const TOP_RISK_MAX_CHARS = 420;

export function summaryVariantFromClientKind(clientKind: "b2b" | "private"): SummaryVariant {
  return clientKind === "b2b" ? "B2B" : "PRIVĀTS";
}

export function formatSummaryVariantBlock(variant: SummaryVariant): string {
  return variant === "B2B"
    ? `${SUMMARY_VARIANT_HEADER}: B2B (auto tirgotājs) - 1.-4. rindkopa, līdz 900 zīmēm; rindkopas par tehnisko risku NAV; bez pirkuma ietvara („iegāde”, „pirkums”); 2. rindkopā OBLIGĀTI nobraukuma temps (ap N km gadā) pa valstīm no NOBRAUKUMA TEMPI.`
    : `${SUMMARY_VARIANT_HEADER}: PRIVĀTS (privātpircējs) - 1.-6. rindkopa, ~1 500-2 000 zīmes (vienojošs stāsts, nesaīsini mākslīgi); 5. rindkopa par svarīgāko tehnisko risku OBLIGĀTA, ja zemāk ir „${SUMMARY_TOP_RISK_HEADER}” - bez kategoriska „ir beidzies / jānomaina”, ja datos nav maiņas: „ja nav dokumentu par maiņu, nomaiņa ir ieteicama”.`;
}

function firstSentences(text: string, max: number): string {
  const sentences = text.match(/[^.!?]+[.!?]+(?=\s|$)/gu) ?? [text];
  let out = "";
  for (const s of sentences) {
    const next = `${out} ${s.trim()}`.trim();
    if (next.length > max && out) break;
    out = next;
    if (out.length >= max * 0.6) break;
  }
  return out.length > max ? `${out.slice(0, max - 1).trimEnd()}…` : out;
}

/**
 * 1. prioritātes risks no jau sagatavotās risku sadaļas (pirmā sadaļa: virsraksts + 1-2 teikumi).
 * Nekad neizdomā - ja risku sadaļa tukša, atgriež "".
 */
export function topTechnicalRiskForSummary(riskPlain: string | null | undefined): string {
  const blocks = (riskPlain ?? "")
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  for (const b of blocks) {
    const lines = b.split("\n").map((l) => l.replace(/^#+\s*|\*\*/g, "").trim()).filter(Boolean);
    if (lines.length === 0) continue;
    // Virsraksts savā rindā (īss, bez beigu punkta) + teksts.
    const hasHeading = lines.length > 1 && lines[0]!.length <= 90 && !/[.!?]$/.test(lines[0]!);
    const heading = hasHeading ? lines[0]!.replace(/[:\s]+$/, "") : "";
    const body = (hasHeading ? lines.slice(1) : lines).join(" ").replace(/\s+/g, " ").trim();
    if (!body || body.length < 30) continue;
    const s = firstSentences(body, TOP_RISK_MAX_CHARS - heading.length - 2);
    return heading ? `${heading}: ${s}` : s;
  }
  return "";
}

export function formatSummaryTopRiskBlock(variant: SummaryVariant, topRisk: string): string {
  if (variant === "B2B") return "";
  if (!topRisk.trim()) {
    return `${SUMMARY_TOP_RISK_HEADER}: risku sadaļa nav aizpildīta - 5. rindkopu NERAKSTI un risku neizdomā.`;
  }
  return `${SUMMARY_TOP_RISK_HEADER} (no risku sadaļas 1. vietas; pārraksti savos vārdos 1-2 teikumos šim auto, kalibrētu pret km un vecumu, bez mezglu saraksta):\n${topRisk.trim()}`;
}

const HEADING_LINE_RE = /^\s*(?:Fakti|Rekomendācija|Mūsu ieteikums)\s*:?\s*$/im;
const TRAILING_CLOSING_RE = /(?:^|\n)\s*Kopsavilkums\s*:/i;
const SOURCE_NAME_RE = /\b(?:AutoDNA|carVertical|CARFAX|OneAuto|TheCarApi|Autobid|Openlane|AUTO1)\b|dīler\p{L}*\s+dat/iu;
const INTERMEDIARY_ROLE_RE = /pārdevējs\s+ir\s+starpniek|tirgotājs\s+(?:vēsturi\s+)?nezina|neatkarīgā\s+servisā/iu;
const GENERIC_INSPECTION_RE = /pacēlāj|krāsas\s+(?:biezuma\s+)?mērītāj|testa\s+brauciena?|diagnostik/iu;
const TECH_RISK_PARAGRAPH_RE =
  /(?:dzinēj|kārb|zobsiksn|sadales\s+(?:ķēd|siksn)|turbīn|turbokompresor|DPF|sajūg|hidrotransformator|iesmidzināt|inžektor|EGR|ūdens\s+sūkn)\p{L}*[\s\S]*?(?:risk|kait|tipisk|nolietoj|raksturīg)/iu;

export type SummaryShapeIssue =
  | "opening_not_first"
  | "trailing_closing"
  | "headings"
  | "source_names"
  | "seller_role"
  | "generic_inspection_advice"
  | "b2b_has_risk_paragraph"
  | "private_missing_risk_paragraph"
  | "too_long";

export function summaryParagraphs(text: string): string[] {
  return (text ?? "")
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Deterministiska formas pārbaude (Golf etalons). Nepārbauda burtisku sakritību - tikai struktūru un aizliegumus.
 */
export function checkSummaryShape(
  text: string,
  opts: { opening?: string; variant?: SummaryVariant; expectRiskParagraph?: boolean; maxChars?: number } = {},
): SummaryShapeIssue[] {
  const issues: SummaryShapeIssue[] = [];
  const t = (text ?? "").trim();
  const paras = summaryParagraphs(t);
  if (opts.opening && paras[0]?.trim() !== opts.opening.trim()) issues.push("opening_not_first");
  if (TRAILING_CLOSING_RE.test(t)) issues.push("trailing_closing");
  if (HEADING_LINE_RE.test(t)) issues.push("headings");
  if (SOURCE_NAME_RE.test(t)) issues.push("source_names");
  if (INTERMEDIARY_ROLE_RE.test(t)) issues.push("seller_role");
  if (GENERIC_INSPECTION_RE.test(t)) issues.push("generic_inspection_advice");
  const riskParas = paras.slice(1).filter((p) => TECH_RISK_PARAGRAPH_RE.test(p));
  if (opts.variant === "B2B" && riskParas.length > 0) issues.push("b2b_has_risk_paragraph");
  if (opts.variant === "PRIVĀTS" && opts.expectRiskParagraph && riskParas.length === 0) {
    issues.push("private_missing_risk_paragraph");
  }
  if (t.length > (opts.maxChars ?? SUMMARY_WARN_MAX_CHARS)) issues.push("too_long");
  return issues;
}
