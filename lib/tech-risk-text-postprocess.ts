/**
 * Tehnisko risku teksta deterministiskā pēcapstrāde (reālais tests 17.12.2026, main 1b6a50b5).
 *
 * Prompti to jau prasa, bet modelis neklausa, tāpēc kods pēc ģenerēšanas (v1 un v2 ceļā):
 * 1) izmet sadaļu «Stiprās puses» / «Plusi» ar visu saturu (visos 3 testos tā bija);
 * 2) izmet apdrošināšanas / zaudējumu / remonta summas (BMW: «ar aprēķinātajiem zaudējumiem 20 000-22 500 apmērā»);
 * 3) izmet sadaļas par koda kaitēm, ko otrs modelis NEapstiprināja (karogs operatoram paliek);
 * 4) sakārto sadaļas pēc koda tipisko kaišu prioritātes (N57: ķēde pirms klaņu gultņiem);
 * 5) Ražotāja atsaukumu nav (01.01.2027); gramatika «šim VIN kods …».
 *
 * Tīrs fails (bez servera importiem).
 */
import { stripRecallText } from "@/lib/recall-text-law";
import type {
  TechnicalRiskCodeKnownIssue,
} from "@/lib/admin-ai-technical-risk-map-types";
import { orderKnownIssuesByCodePriority } from "@/lib/unit-facts/known-issue-priority";

export type RiskSection = {
  /** Virsraksts (bez beigu kola) vai null - teksts pirms pirmā virsraksta. */
  heading: string | null;
  /** Rindkopas (oriģinālais teksts), pirmajā var būt virsraksta rinda. */
  blocks: string[];
  /** Ķermenis bez virsraksta rindas. */
  body: string;
};

const MAX_HEADING_CHARS = 90;

function isHeadingLine(line: string): boolean {
  const t = line.trim();
  return t.length > 0 && t.length <= MAX_HEADING_CHARS && !/[.!?]$/.test(t) && !/^[-•*]/.test(t);
}

/** Teksts -> sadaļas (virsraksts savā rindā, tad teksts; vai virsraksts atsevišķā rindkopā). */
export function splitRiskSections(text: string): RiskSection[] {
  const blocks = (text ?? "")
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  const out: RiskSection[] = [];
  for (const b of blocks) {
    const lines = b.split("\n");
    const first = lines[0]!.replace(/^#+\s*|\*\*/g, "").trim();
    if (isHeadingLine(first)) {
      out.push({ heading: first.replace(/[:\s]+$/, ""), blocks: [b], body: lines.slice(1).join("\n").trim() });
    } else if (out.length > 0) {
      const cur = out[out.length - 1]!;
      cur.blocks.push(b);
      cur.body = [cur.body, b].filter(Boolean).join("\n\n");
    } else {
      out.push({ heading: null, blocks: [b], body: b });
    }
  }
  return out;
}

export function joinRiskSections(sections: readonly RiskSection[]): string {
  return sections.flatMap((s) => s.blocks).join("\n\n").trim();
}

// -------------------------------------------------------------------------------------------
// 1) Stiprās puses
// -------------------------------------------------------------------------------------------

const STRENGTHS_HEADING_RE =
  /^(?:stiprās\s+(?:puses|vietas)|plusi|priekšrocības|pozitīv\p{L}*(?:\s+\p{L}+)?|labās\s+puses)$/iu;
const STRENGTHS_INLINE_RE = /^\s*(?:Stiprās\s+(?:puses|vietas)|Plusi|Priekšrocības)\s*:/iu;

/** 17.12: sadaļa «Stiprās puses» / «Plusi» ar visu saturu ārā (arī rindkopa «Stiprās puses: …»). */
export function stripStrengthsSections(text: string): string {
  const sections = splitRiskSections(text);
  const kept = sections
    .filter((s) => !(s.heading && STRENGTHS_HEADING_RE.test(s.heading)))
    .map((s) => ({ ...s, blocks: s.blocks.filter((b) => !STRENGTHS_INLINE_RE.test(b)) }))
    .filter((s) => s.blocks.length > 0);
  return joinRiskSections(kept);
}

// -------------------------------------------------------------------------------------------
// 2) Apdrošināšanas / zaudējumu summas
// -------------------------------------------------------------------------------------------

/** Gadskaitlis datumā («2017. gada», «2017.-2019. gadā», «2016. un 2017. gadā») nav summa - agrāk palika «ieraksti. gada decembrī». */
const DATE_YEAR = String.raw`(?:19|20)\d{2}(?=\s*\.(?:\s*\p{Ll}|\s*[-–])|\s*(?:[-–]|un|līdz)\s*(?:19|20)\d{2}\s*\.\s*\p{Ll}|\s+gad)`;
const NUM = String.raw`(?!${DATE_YEAR})\d{1,3}(?:[   ]\d{3})+|(?!${DATE_YEAR})\d{3,}`;
const RANGE = String.raw`(?:${NUM})(?:,\d+)?(?:\s*(?:-|–|—|līdz)\s*(?:${NUM})(?:,\d+)?)?`;
const CUR = String.raw`(?:\s*(?:EUR|€|eiro|euro))?`;
/** «ar aprēķinātajiem zaudējumiem 20 000-22 500 apmērā», «zaudējumu summa līdz 2 000 €». */
const MONEY_KW = String.raw`(?:zaudējum|atlīdzīb|apdrošināšan|remonta\s+(?:izmaks|tām|summ)|izmaks|summ|tām)\p{L}*`;
const MONEY_PHRASE_RE = new RegExp(
  String.raw`,?\s*(?:ar\s+)?(?:(?:aprēķināt|aplēst|kopēj|novērtēt|fiksēt)\p{L}*\s+)?(?:${MONEY_KW}\s+){1,2}(?:(?:ir|bija|sasniedza)\s+)?(?:līdz\s+|ap\s+|aptuveni\s+|no\s+)?${RANGE}${CUR}(?:\s+apmērā)?`,
  "giu",
);
/** «… 20 000-22 500 apmērā» bez atslēgvārda. */
const AMOUNT_APMERA_RE = new RegExp(String.raw`,?\s*(?:par\s+|līdz\s+|ap\s+)?${RANGE}${CUR}\s+apmērā`, "giu");
const AMOUNT_CURRENCY_RE = new RegExp(String.raw`,?\s*(?:par\s+|līdz\s+|ap\s+|aptuveni\s+)?${RANGE}\s*(?:EUR|€|eiro|euro)\b`, "giu");

function tidy(s: string): string {
  return s
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/,\s*,/g, ",")
    .replace(/,\s*\./g, ".")
    .replace(/\(\s*\)/g, "")
    .replace(/^[ \t]+|[ \t]+$/gm, "");
}

/**
 * 17.12 (likums: remontu / apdrošināšanas EUR summas atskaitēs neraksta): summas ar vai bez valūtas
 * zaudējumu / atlīdzības / remonta kontekstā ārā; teikums paliek.
 */
export function stripDamageMoneyAmounts(text: string): string {
  if (!text) return text;
  return tidy(text.replace(MONEY_PHRASE_RE, "").replace(AMOUNT_APMERA_RE, "").replace(AMOUNT_CURRENCY_RE, ""));
}

/**
 * Sargs: «… ieraksti. gada decembrī …» - teikums sākas ar «gada / gadā», un pirms punkta nav skaitļa.
 * Atgriež bojāto vietu (līdz teikuma beigām) vai null.
 */
export function findMissingYearFragment(text: string): string | null {
  return /(?:^|\n|(?<!\d\s?)[.!?]\s+)(gad(?:a|ā|am|os|iem)(?!\p{L})[^.!?\n]{0,80})/u.exec(text ?? "")?.[1]?.trim() ?? null;
}

// -------------------------------------------------------------------------------------------
// 3) Neapstiprinātās koda kaites, 4) secība
// -------------------------------------------------------------------------------------------

/** Vārdi, kas paši par sevi neko neidentificē. */
const GENERIC_WORDS = new Set([
  "mezgl", "sistē", "korpu", "defek", "nodil", "bojāj", "kaite", "kaiti", "riska", "risks", "dzinē", "motor",
  "eļļas", "šķidr", "noplū", "tipis", "pāragr", "priek", "aizmu", "detaļ", "elemen", "darbī",
]);

export function prefixes(phrase: string): string[] {
  return [
    ...new Set(
      phrase
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length >= 5)
        .map((w) => w.slice(0, 5))
        .filter((p) => !GENERIC_WORDS.has(p)),
    ),
  ];
}

export function wordPrefixSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 5)
      .map((w) => w.slice(0, 5)),
  );
}

export function headingMatchesIssue(heading: string, issue: TechnicalRiskCodeKnownIssue): boolean {
  const h = wordPrefixSet(heading);
  return prefixes(issue.component_lv).some((p) => h.has(p));
}

function bodyMatchesIssue(body: string, issue: TechnicalRiskCodeKnownIssue): boolean {
  const b = wordPrefixSet(body);
  const hits = prefixes(issue.component_lv).filter((p) => b.has(p));
  return hits.length >= 2;
}

export const FIXED_TAIL_HEADING_RE = /^bojājumu\s+tehniskās\s+sekas/iu;

/**
 * 17.12: sadaļas par kaitēm, ko otrs modelis NEapstiprināja (verification = rejected), ārā - arī ja virsraksts
 * cits (Golf: «Manuālā pārnesumkārba» = noraidītais «vārpstas gultnis»). Sadaļa, kuras virsraksts atbilst
 * apstiprinātai / nepārbaudītai kaitei, paliek. Karogs operatoram paliek (techRiskV2Flags).
 */
export function stripRejectedKnownIssueSections(
  text: string,
  issues: readonly TechnicalRiskCodeKnownIssue[] | undefined,
  /** 29.12: obligātā kontrolsaraksta sadaļa (piem. divmasu spararats manuālajai kārbai) paliek arī tad, ja otrs modelis to noraidīja kā KODA problēmu. */
  protectHeading?: (heading: string) => boolean,
): string {
  const rejected = (issues ?? []).filter((i) => i.verification === "rejected");
  if (rejected.length === 0) return text;
  const usable = (issues ?? []).filter((i) => i.verification !== "rejected");
  const sections = splitRiskSections(text);
  const kept = sections.filter((s) => {
    if (!s.heading || FIXED_TAIL_HEADING_RE.test(s.heading)) return true;
    if (protectHeading?.(s.heading)) return true;
    if (usable.some((u) => headingMatchesIssue(s.heading!, u))) return true;
    return !rejected.some((r) => headingMatchesIssue(s.heading!, r) || bodyMatchesIssue(s.body, r));
  });
  if (kept.length === 0) return text;
  return joinRiskSections(kept);
}

/**
 * 17.12: pirmā sadaļa = augstākās prioritātes apstiprinātā koda kaite. Kaišu secība - kods prioritāšu tabulā
 * (lib/unit-facts/known-issue-priority.ts, piem. N57: ķēde aizmugurē pirms klaņu gultņiem), citādi kartes secība.
 * Sadaļas, kas atbilst kaitēm, iet pirmās šajā secībā; pārējās paliek savā secībā aiz tām.
 */
export function orderSectionsByKnownIssues(
  text: string,
  issues: readonly TechnicalRiskCodeKnownIssue[] | undefined,
  engineCode?: string | null,
): string {
  const usable = orderKnownIssuesByCodePriority(
    (issues ?? []).filter((i) => i.verification !== "rejected"),
    engineCode,
  );
  if (usable.length === 0) return text;
  const sections = splitRiskSections(text);
  const rank = new Map<RiskSection, number>();
  const taken = new Set<RiskSection>();
  usable.forEach((issue, idx) => {
    const s = sections.find(
      (x) => x.heading && !taken.has(x) && !FIXED_TAIL_HEADING_RE.test(x.heading) && headingMatchesIssue(x.heading, issue),
    );
    if (s) {
      taken.add(s);
      rank.set(s, idx);
    }
  });
  if (rank.size === 0) return text;
  const lead = sections.filter((s) => s.heading === null);
  const ranked = sections.filter((s) => rank.has(s)).sort((a, b) => rank.get(a)! - rank.get(b)!);
  const rest = sections.filter((s) => s.heading !== null && !rank.has(s));
  const ordered = [...lead, ...ranked, ...rest];
  return joinRiskSections(ordered);
}

// -------------------------------------------------------------------------------------------
// 5) Gramatika (ražotāja atsaukumus izmet `lib/recall-text-law.ts`)
// -------------------------------------------------------------------------------------------

/** «šim VIN kods …» -> «šim VIN …»; «pēc VIN kods» -> «pēc VIN». */
export function fixVinGrammar(text: string): string {
  return text.replace(/(?<!\p{L})(šim|šā|šo|pēc|ar)\s+VIN\s+kods(?!\p{L})/giu, "$1 VIN");
}

/** Teikumi: beigu zīme + atstarpe + lielais burts («25.06.2020» nesadala). */
function splitSentences(p: string): string[] {
  return p
    .split(/(?<=[.!?…])\s+(?=[\p{Lu}„"«(])/u)
    .map((x) => x.trim())
    .filter(Boolean);
}

// -------------------------------------------------------------------------------------------
// 31.12 (Nils, Audi A3): labs cieto daļiņu mērījums - sadaļa beidzas ar to
// -------------------------------------------------------------------------------------------

const PARTICLE_MEASUREMENT_RE = /cieto\s+daļiņu\s+(?:mērījum|rādījum|daudzum|skait)\p{L}*[^.]*?(\d{1,3}(?:[ \u00a0]\d{3})+|\d{2,7})\s*(?:uz\s+cm|cm|daļiņ|\/\s*cm)/iu;
const PARTICLE_AFTER_GOOD_RE = /nepārsniedz\s+100[ \u00a0]?000|(?:tīrīt|mainīt|nomainīt|tīrīšan\p{L}*|nomaiņ\p{L}*)/iu;
/** Labā stāvoklī esoša filtra robeža (tā pati, kas DPF likumā 29.12). */
const PARTICLE_GOOD_MAX = 100_000;

/**
 * Ja rindkopā ir Latvijas mērījums ≤ 100 000, pēc tā vairs neraksta vispārīgo normu un «filtru var nākties tīrīt vai
 * mainīt» - tas ir pretrunā labajam mērījumam. Bez mērījuma vai ar sliktu mērījumu teksts paliek.
 */
export function trimDpfAfterGoodMeasurement(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const m = PARTICLE_MEASUREMENT_RE.exec(line);
      if (!m || Number(m[1]!.replace(/\D/g, "")) > PARTICLE_GOOD_MAX) return line;
      const sentences = splitSentences(line);
      const at = sentences.findIndex((x) => PARTICLE_MEASUREMENT_RE.test(x));
      if (at < 0) return line;
      return sentences.filter((x, i) => i <= at || !PARTICLE_AFTER_GOOD_RE.test(x)).join(" ");
    })
    .join("\n");
}

// -------------------------------------------------------------------------------------------
// Kopā
// -------------------------------------------------------------------------------------------

export type RiskTextPostprocessContext = {
  codeKnownIssues?: readonly TechnicalRiskCodeKnownIssue[];
  engineCode?: string | null;
  /** Operatora teksts - tā teikumus par atsaukumiem neaiztiek. */
  keep?: string;
  /** 29.12: obligātās kontrolsaraksta sadaļas, ko noraidītas koda problēmas sargs neizmet. */
  protectHeading?: (heading: string) => boolean;
};

/** Visi 17.12 deterministiskie labojumi vienā (v1: bez kartes - tikai 1, 2, gramatika). Idempotents. */
export function postprocessTechnicalRiskText(text: string, ctx: RiskTextPostprocessContext = {}): string {
  if (!text?.trim()) return text;
  let t = stripStrengthsSections(text);
  t = stripDamageMoneyAmounts(t);
  t = stripRejectedKnownIssueSections(t, ctx.codeKnownIssues, ctx.protectHeading);
  t = orderSectionsByKnownIssues(t, ctx.codeKnownIssues, ctx.engineCode);
  t = fixVinGrammar(t);
  // 01.01.2027 (Nils): ražotāja atsaukumi riskos nav nekad.
  t = stripRecallText(t, "synthesis", ctx.keep);
  t = trimDpfAfterGoodMeasurement(t);
  return t.trim() ? t : stripRecallText(text, "synthesis", ctx.keep);
}
