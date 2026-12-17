/**
 * Risku sadaļu PAMATOJUMA likums (Nils 17.12.2026, 2. reālā testa kārta).
 *
 * Katrai riska sadaļai jābūt pamatojumam:
 *  (a) šī koda tipiskā kaite, ko otrs modelis APSTIPRINĀJA ar spēcīgu avotu (confidence high, ne tikai forums),
 *      vai pārbaudīts sadales piedziņas fakts (tabula);
 *  (b) konkrēts datu atradums šim auto - dīlera ieraksts par šo mezglu (`already_done_evidence` / dīlera mezgli).
 * Bojājumu un atsaukumu sadaļas ir datu sadaļas un paliek.
 *
 * Ģeneriskas sadaļas bez pamata kods izmet (2. kārta: Golf «Droseļvārsts un EGR sistēma» - CGGA MPI EGR nav,
 * kaite tikai no foruma; BMW «Panorāmas lūkas drenāža»; Vivaro «Divmasu spararats un sajūgs»). Teikumus par
 * vāji pamatotām kaitēm (Golf «hidraulisko bīdītāju klaudzēšana pēc ilgstošas stāvēšanas», medium) izmet arī no
 * citādi pamatotas sadaļas, un virsraksta daļu («… un vārstu mehānisms») - arī.
 *
 * Papildus: ja kartē riskam ir dīlera ieraksts, tekstā tas jāmin kā datu atradums (BMW 2. kārta: DF1).
 *
 * Tīrs fails.
 */
import type {
  TechnicalRiskCodeKnownIssue,
  TechnicalRiskMap,
  TechnicalRiskMapItem,
} from "@/lib/admin-ai-technical-risk-map-types";
import { detectDealerComponents, type DealerComponentId } from "@/lib/admin-ai-dealer-facts";
import {
  FIXED_TAIL_HEADING_RE,
  joinRiskSections,
  prefixes,
  splitRiskSections,
  wordPrefixSet,
  type RiskSection,
} from "@/lib/tech-risk-text-postprocess";

export type RiskGroundingContext = {
  codeKnownIssues?: readonly TechnicalRiskCodeKnownIssue[];
  risks?: readonly TechnicalRiskMapItem[];
  /** Pārbaudītas sadales piedziņas tips (tabula / apstiprināts kešs); sadaļa pamatota tikai, ja virsraksts tam atbilst. */
  timingDrive?: "belt" | "chain" | "gears" | null;
  /** Mezgli, kuru darbs ir dīlera datos. */
  dealerComponents?: ReadonlySet<DealerComponentId>;
};

const TIMING_HEADING_RE: Record<"belt" | "chain" | "gears", RegExp> = {
  belt: /zobsiksn|sadales\s+siksn/iu,
  chain: /ķēd/iu,
  gears: /zobrat/iu,
};

/**
 * Spēcīga koda kaite: apstiprināta, confidence high, vismaz viens avots nav forums.
 * Ja verifikācija nav notikusi nevienai kaitei (visas «unchecked») - nepārbaudītā high ar ne-foruma avotu arī der.
 */
export function isStrongKnownIssue(i: TechnicalRiskCodeKnownIssue, verifierRan: boolean): boolean {
  const okVerification = i.verification === "confirmed" || (!verifierRan && i.verification !== "rejected");
  return okVerification && i.confidence === "high" && (i.sources ?? []).some((s) => s.type !== "forum");
}

function overlaps(a: string, b: string): boolean {
  const set = wordPrefixSet(b);
  return prefixes(a).some((p) => set.has(p));
}

/** Virsraksta daļas: «Aizdedzes sistēma un vārstu mehānisms» -> [«Aizdedzes sistēma», «vārstu mehānisms»]. */
export function headingParts(heading: string): string[] {
  return heading
    .split(/\s+un\s+|,\s*|\s*\/\s*|\s+ar\s+|\s+-\s+/u)
    .map((p) => p.trim())
    .filter(Boolean);
}

function hasDealerEvidence(r: TechnicalRiskMapItem): boolean {
  return Boolean((r.already_done_evidence ?? "").trim());
}

function makeGroundedPart(ctx: RiskGroundingContext) {
  const issues = ctx.codeKnownIssues ?? [];
  const verifierRan = issues.some((i) => i.verification === "confirmed" || i.verification === "rejected");
  const strong = issues.filter((i) => isStrongKnownIssue(i, verifierRan));
  const evidenceRisks = (ctx.risks ?? []).filter(hasDealerEvidence);
  return (part: string): boolean => {
    if (strong.some((i) => overlaps(i.component_lv, part))) return true;
    if (ctx.timingDrive && TIMING_HEADING_RE[ctx.timingDrive].test(part)) return true;
    if (evidenceRisks.some((r) => overlaps(r.component, part))) return true;
    if (ctx.dealerComponents && detectDealerComponents(part).some((c) => ctx.dealerComponents!.has(c))) return true;
    return false;
  };
}

function sentencesOf(p: string): string[] {
  return p
    .split(/(?<=[.!?…])\s+(?=[\p{Lu}„"«(])/u)
    .map((x) => x.trim())
    .filter(Boolean);
}

/**
 * Izmet sadaļas bez pamata; no pamatotām sadaļām izmet teikumus un virsraksta daļas par vāji pamatotām koda kaitēm.
 * Bez kartes (v1) vai ja neviena sadaļa nav pamatota (datu nav) - teksts netiek mainīts.
 */
export function stripUngroundedRiskSections(text: string, ctx: RiskGroundingContext): string {
  if (!text?.trim()) return text;
  const issues = ctx.codeKnownIssues ?? [];
  if (issues.length === 0 && (ctx.risks ?? []).length === 0) return text;
  const grounded = makeGroundedPart(ctx);
  const verifierRan = issues.some((i) => i.verification === "confirmed" || i.verification === "rejected");
  const weak = issues.filter((i) => !isStrongKnownIssue(i, verifierRan));
  const strongIssues = issues.filter((i) => isStrongKnownIssue(i, verifierRan));

  const sections = splitRiskSections(text);
  const out: RiskSection[] = [];
  let groundedCount = 0;
  for (const s of sections) {
    if (!s.heading || FIXED_TAIL_HEADING_RE.test(s.heading)) {
      out.push(s);
      continue;
    }
    const parts = headingParts(s.heading);
    if (!parts.some(grounded)) continue;
    groundedCount++;
    // Virsraksta daļa par vāju kaiti, kas pati nav pamatota -> ārā.
    const keptParts = parts.filter((p) => grounded(p) || !weak.some((w) => overlaps(w.component_lv, p)));
    const heading = keptParts.length === parts.length ? s.heading : rebuildHeading(keptParts);
    // Teikumi par vāju kaiti (bez spēcīgas kaites vārdiem) -> ārā.
    const body = s.body
      .split(/\n\s*\n/)
      .map((para) =>
        sentencesOf(para.replace(/\n+/g, " "))
          .filter((x) => !(weak.some((w) => bodyHits(w.component_lv, x) >= 2) && !strongIssues.some((st) => overlaps(st.component_lv, x))))
          .join(" "),
      )
      .filter(Boolean)
      .join("\n\n");
    if (!body.trim()) continue;
    out.push({ heading, body, blocks: [`${heading}\n${body}`] });
  }
  if (groundedCount === 0) return text;
  return joinRiskSections(out);
}

function bodyHits(component: string, sentence: string): number {
  const set = wordPrefixSet(sentence);
  return prefixes(component).filter((p) => set.has(p)).length;
}

function rebuildHeading(parts: string[]): string {
  const [first, ...rest] = parts;
  const h = rest.length ? `${first} un ${rest.join(" un ")}` : (first ?? "");
  return h.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
}

// ---------------------------------------------------------------------------------------------
// Dīlera ieraksts kā datu atradums
// ---------------------------------------------------------------------------------------------

/** «D29 26.01.2018, 128 666 km: …» -> { date, km }. */
export function parseDealerEvidence(ev: string): { date: string; km: string } | null {
  const date = ev.match(/\b(\d{1,2}\.\d{1,2}\.(?:19|20)\d{2})\b/)?.[1];
  if (!date) return null;
  const km = ev.match(/(\d{1,3}(?:[  ]\d{3})+|\d{4,7})\s*km/)?.[1]?.replace(/ /g, " ") ?? "";
  return { date, km };
}

/**
 * 17.12 (2. kārta, BMW DF1): ja kartes riskam ir dīlera ieraksts, bet atbilstošajā sadaļā tas nav minēts -
 * kods pieliek datu atraduma teikumu (bez iekšējā D-ID un bez oriģinālvalodas).
 */
export function ensureDealerEvidenceMentioned(text: string, map: Pick<TechnicalRiskMap, "risks"> | null | undefined): string {
  const risks = (map?.risks ?? []).filter(hasDealerEvidence);
  if (!text?.trim() || risks.length === 0) return text;
  const sections = splitRiskSections(text);
  let changed = false;
  for (const r of risks) {
    const ev = parseDealerEvidence(r.already_done_evidence ?? "");
    if (!ev) continue;
    const s = sections.find((x) => x.heading && !FIXED_TAIL_HEADING_RE.test(x.heading) && overlaps(r.component, x.heading));
    if (!s) continue;
    const kmDigits = ev.km.replace(/\D/g, "");
    const bodyDigits = s.body.replace(/[\s ]/g, "");
    if (bodyDigits.includes(ev.date) || (kmDigits && bodyDigits.includes(kmDigits)) || /dīlera\s+dat/iu.test(s.body)) continue;
    const sentence = `Pēc dīlera datiem ${ev.date}${ev.km ? ` ar nobraukumu ${ev.km} km` : ""} pie šī mezgla jau veikts darbs.`;
    s.body = `${s.body.trim()} ${sentence}`.trim();
    s.blocks = [`${s.heading}\n${s.body}`];
    changed = true;
  }
  return changed ? joinRiskSections(sections) : text;
}

/** Dīlera datos fiksēto mezglu kopa (pamatojumam). */
export function dealerComponentSet(rows: ReadonlyArray<{ components: readonly DealerComponentId[] }>): Set<DealerComponentId> {
  return new Set(rows.flatMap((r) => r.components));
}
