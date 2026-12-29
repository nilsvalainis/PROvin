/**
 * Garuma un formulējumu v2 (Kopsavilkums + Tehniskie riski).
 * Aktīvs tikai ja LENGTH_RULES_V2=1. Neaiztiet citu aģentu tehnisko risku validatorus.
 */
import { withoutSummaryAlerts } from "@/lib/summary-alerts";
import { isLengthRulesV2Enabled } from "@/lib/feature-flags-v2";

export type LengthRuleIssue = { code: string; message: string };

export const LENGTH_RULES_V2_TECHNICAL_RISKS = {
  targetMin: 1200,
  targetMax: 2500,
  warnMin: 1000,
  regenMax: 3200,
  sectionsMin: 4,
  sectionsMax: 7,
} as const;

/**
 * 29.12 (Nils): audita kopsavilkums ~1 500-2 000 zīmes, bez cietas griešanas; secinājums pirmais.
 * (17.12 600-1 000 + 1 200 cietie griesti aizstāti - Nila paša teksts bija 1 950 zīmes.) B2B paliek 900 (summary-postprocess).
 */
export const LENGTH_RULES_V2_SUMMARY = {
  targetMin: 1500,
  targetMax: 2000,
  /** Pirms-PDF brīdinājums adminam (tikai brīdinājums, teksts netiek griezts). */
  lintMax: 2500,
  /** Pārģenerē tikai skaidri par garu (virs brīdinājuma sliekšņa). */
  regenMax: 2500,
} as const;

export const AI_LENGTH_WORDING_RULES_V2 = `GARUMS UN FORMULĒJUMI (LENGTH_RULES_V2)
GARUMS
- Tehniskie riski: 1 200-2 500 rakstzīmes, 4-7 sadaļas. Katra sadaļa: virsraksts + 2-3 teikumi. Ja kāds mezgls neattiecas uz šo km posmu, to neraksti.
- Kopsavilkums: ~1 500-2 000 rakstzīmes (bez mākslīgas īsināšanas, vienojošs stāsts), 4-6 rindkopas bez virsrakstiem; secinājuma teikums pirmais (sk. KOPSAVILKUMA FORMA).
- Cilvēki nelasa memuārus: katrs teikums dod jaunu faktu vai darbību.

SATURS (tehniskie riski)
1. Visas galvenās problēmas PAŠREIZĒJĀ nobraukumā: mezgli, kuru tipiskā km josla jau ir sasniegta vai pārsniegta un darbs datos nav fiksēts.
2. Šajā nobraukuma posmā: 2-3 tipiskākās šī dzinēja/kārbas problēmas, kas var parādīties tuvākajā laikā (no KB next_100k_focus). Viena sadaļa "Šajā nobraukuma posmā" - bez km skaitļiem un diapazoniem (Nils 17.12).
3. Ja darbs jau fiksēts servisā, to pasaki vienā teikumā, neliec kā risku.
4. Atsaukumus riskos NERAKSTI (Nils 29.12) - tikai klātienes ieteikumos viens koda teikums par pārbaudi pie oficiālā dīlera.

FORMULĒJUMI (konsultatīvi, mēs auto neesam redzējuši)
- Lieto: "iesakām", "ir vērts pārbaudīt", "pēc datiem", "šim dzinējam raksturīga", "var norādīt", "pirms darījuma ieteicams".
- Nelieto: "obligāti", "noteikti", "kritiski", "jāmaina", "netiek rekomendēts", "auto ir bojāts", "garantēti", "ļoti bīstams".
- Kopsavilkumā secinājumu nosaka kods (1. teikums); nekāds "iegāde netiek rekomendēta".
- Nekad nerakstīt kā PROVIN būtu auto redzējis, braucis vai diagnosticējis.`;

export const G4_IMPERATIVE_RE =
  /\b(obligāt[aāiīeēm]?|noteikti|kritisk[aāiīs]?|netiek rekomendēt[aāuūs]?|jāmaina)\b/gi;

export const NEXT_100K_HEADING_RE = /nākamajos\s+100\s*000\s*km/i;

const BEV_FUEL_RE =
  /\b(BEV|elektroauto|elektrisk(?:ā|ais)?\s+piedziņ|battery electric|tīri elektrisk)\b/i;
const ICE_FUEL_RE =
  /\b(dīzeļ|diesel|benzīn|petrol|gasoline|ICE|iekšdedzes|TDI|TFSI|TSI|dci|HDI)\b/i;

export function isIceVehicleFromPrompt(prompt: string | undefined | null): boolean {
  const p = prompt ?? "";
  if (BEV_FUEL_RE.test(p) && !ICE_FUEL_RE.test(p)) return false;
  return true;
}

export function countExpertSections(text: string): number {
  const blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter((b) => b.length > 20);
  if (blocks.length >= 2) return blocks.length;
  const headingLines = text.split("\n").filter((line) => {
    const t = line.trim();
    return t.length > 0 && t.length <= 80 && !/[.!?…]$/.test(t) && /[A-Za-zĀČĒĢĪĶĻŅŠŪŽāčēģīķļņšūž]/.test(t);
  });
  return Math.max(blocks.length, headingLines.length);
}

export function hasFaktiUnIeteikums(text: string): boolean {
  return /fakti/i.test(text) && /mūsu ieteikums/i.test(text);
}

export function evaluateLengthRulesV2(
  text: string,
  field: string,
  opts?: { sourcePrompt?: string | null },
): LengthRuleIssue[] {
  if (!isLengthRulesV2Enabled()) return [];
  const t = (text ?? "").trim();
  if (!t) return [];
  const issues: LengthRuleIssue[] = [];

  if (field === "technical_risks") {
    if (t.length > LENGTH_RULES_V2_TECHNICAL_RISKS.regenMax) {
      issues.push({
        code: "g1_tr_length_regen",
        message: `G1: tehniskie riski ir ${t.length} rakstzīmes (> ${LENGTH_RULES_V2_TECHNICAL_RISKS.regenMax}). Uzraksti īsāk, 1200-2500 rakstzīmes, 4-7 sadaļas.`,
      });
    } else if (
      t.length > LENGTH_RULES_V2_TECHNICAL_RISKS.targetMax ||
      t.length < LENGTH_RULES_V2_TECHNICAL_RISKS.warnMin
    ) {
      issues.push({
        code: "g1_tr_length_warn",
        message: `G1: tehniskie riski ir ${t.length} rakstzīmes (mērķis 1200-2500).`,
      });
    }
    // 17.12 (5. kārta): «Nākamajos 100 000 km» pretrunā ar likumu «šajā nobraukuma posmā» / bez km diapazoniem -
    // vairs NEprasa; ja modelis to uzraksta - pārraksta (risk-km-range-guard), G3 tikai karogs.
    if (NEXT_100K_HEADING_RE.test(t)) {
      issues.push({
        code: "g3_km_range_heading",
        message: "G3: sadaļa „Nākamajos 100 000 km” ir km diapazons - lieto „Šajā nobraukuma posmā”.",
      });
    }
  }

  if (field === "summary") {
    // 27.12: koda ieliktā brīdinājumu rindkopa garuma griestos neskaitās.
    if (withoutSummaryAlerts(t).length > LENGTH_RULES_V2_SUMMARY.regenMax) {
      issues.push({
        code: "g2_summary_length_regen",
        message: `G2: kopsavilkums ir ${t.length} rakstzīmes (> ${LENGTH_RULES_V2_SUMMARY.regenMax}). Mērķis ~1 500-2 000: secinājums pirmais, bez virsrakstiem, katrs skaitlis vienreiz.`,
      });
    }
  }

  G4_IMPERATIVE_RE.lastIndex = 0;
  const g4 = t.match(G4_IMPERATIVE_RE);
  if (g4 && g4.length > 0 && (field === "technical_risks" || field === "summary" || field === "inspection")) {
    const uniq = [...new Set(g4.map((w) => w.toLowerCase()))].slice(0, 4);
    issues.push({
      code: "g4_imperative_wording",
      message: `G4: aizstāj „${uniq.join(", ")}” ar konsultatīvu formu (iesakām, ir vērts pārbaudīt, pēc datiem).`,
    });
  }

  return issues;
}

export function appendLengthRulesV2ToSystem(
  systemInstruction: string,
  field: string | undefined,
): string {
  if (!isLengthRulesV2Enabled()) return systemInstruction;
  if (field !== "technical_risks" && field !== "summary") return systemInstruction;
  if (systemInstruction.includes("LENGTH_RULES_V2")) return systemInstruction;
  return `${systemInstruction}\n\n${AI_LENGTH_WORDING_RULES_V2}`;
}

export const LENGTH_RULES_V2_RETRY_CODES = new Set([
  "g1_tr_length_regen",
  "g2_summary_length_regen",
  "g4_imperative_wording",
]);

export const LENGTH_RULES_V2_CHEAP_RETRY_CODES = new Set([
  "g1_tr_length_regen",
  "g2_summary_length_regen",
  "g4_imperative_wording",
]);

/** 17.12 (5. kārta): G3 «Nākamajos 100 000 km» prasība noņemta - kritisku pārģenerēšanas kodu nav. */
export const LENGTH_RULES_V2_CRITICAL_RETRY_CODES = new Set<string>([]);
