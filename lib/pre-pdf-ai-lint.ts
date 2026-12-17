/**
 * C11 - AI komentāru likumi pirms PDF (PRO audits 06.11, 19 atskaišu katalogs).
 * Opus pieslīpēšana pēc ģenerēšanas neievēro garuma/struktūras noteikumus, tāpēc
 * pārbaude ir deterministiska un notiek uz gala teksta, ko redzēs klients.
 * Katram laukam ne vairāk kā viens karodziņš par struktūru (bez trokšņa).
 */
import { ADMIN_SUMMARY_SECTION_RISK_HEADING, ADMIN_SUMMARY_SECTION_SUMMARY_HEADING } from "@/lib/admin-workspace-field-labels";
import { LENGTH_RULES_V2_SUMMARY, LENGTH_RULES_V2_TECHNICAL_RISKS, NEXT_100K_HEADING_RE } from "@/lib/ai-length-rules-v2";
import type { ClientPrintedTextField } from "@/lib/pre-pdf-internal-note-check";
import { checkSummaryShape } from "@/lib/summary-shape";
import type { FactCheckFlag } from "@/lib/unit-facts/types";
import { checkTimingDriveText, type TimingDriveFact } from "@/lib/unit-facts/timing-drive";

export type AiLintContext = {
  /** Avotu datos ir pilnīgs zaudējums / norakstīšana (strukturēts trāpījums). */
  totalLossFound: boolean;
  /** Elektroauto (vēsturisks lauks; 17.12 „Nākamajos 100 000 km” vairs neprasa nevienam). */
  isBev?: boolean;
  /** 17.12 (D): dzinēja kods + sadales piedziņas fakts - «ķēde» pret «siksna» arī ar roku labotos laukos. */
  timing?: { engineCode: string; timingDrive: TimingDriveFact | null } | null;
};

const ENGLISH_STAMP_RE = /\b(?:inspected|approved|checked|verified)\s+by\s+iriss\b/i;
const MILES_RE = /\d[\d\s.,]*\s?(?:mi|miles?|jūdz\p{L}*)(?![\p{L}\p{N}])/iu;
const USD_RE = /(?:\$\s?\d|\d[\d\s.,]*\s?(?:USD|\$))/u;
const EURO_PREFIX_RE = /€\s?\d/u;
const TOTAL_LOSS_MENTION_RE =
  /noraksti?t\p{L}*|norakstīšan\p{L}*|pilnīg\p{L}*\s+zaudējum\p{L}*|total\s+loss|bojāej\p{L}*|ekonomiski\s+(?:neizdevīg|iznīcin)\p{L}*/iu;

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
      if (text.length > LENGTH_RULES_V2_SUMMARY.lintMax) {
        issues.push(`${text.length} rakstzīmes (limits ${LENGTH_RULES_V2_SUMMARY.lintMax})`);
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
  return flags;
}
