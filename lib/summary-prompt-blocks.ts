/**
 * Kopsavilkuma deterministiskie uzvednes bloki (Nils 17.12.2026, Golf etalons): VARIANTS, SECINĀJUMA TEIKUMS,
 * NĀKAMAIS SOLIS, SVARĪGĀKAIS TEHNISKAIS RISKS. Modelis tos neizlemj un nerēķina.
 * Bez servera importiem (testējams bez AI SDK).
 */
import type { SituationMap } from "@/lib/ai-situation-map";
import type { CanonicalFacts } from "@/lib/canonical-facts-sheet";
import { countryLabelToIso2 } from "@/lib/country-names-lv";
import { longestMileageGapMonths } from "@/lib/mileage-rate-segments";
import {
  formatReportNextStepBlock,
  resolveReportNextStep,
  type ReportNextStep,
} from "@/lib/report-next-step-by-country";
import {
  formatSummaryTopRiskBlock,
  formatSummaryVariantBlock,
  topTechnicalRiskForSummary,
  type SummaryVariant,
} from "@/lib/summary-shape";

/**
 * 17.12 (Golf etalons): NĀKAMAIS SOLIS no valstu tabulas - kritums pie ievešanas (BMW) vai garākā roba valsts
 * (vai pēdējā ārvalsts) + LV statuss. Tikai viens solis.
 */
export function resolveSummaryNextStep(
  facts: Pick<CanonicalFacts, "mileageRates">,
  situation: Pick<SituationMap, "importedFromLv" | "countryChain" | "lvStatus">,
): ReportNextStep {
  const rates = facts.mileageRates;
  const gapSeg = rates?.segments
    .filter((s) => s.longGap)
    .sort((a, b) => b.years - a.years)[0];
  const gapIso = gapSeg?.country ? countryLabelToIso2(gapSeg.country) : null;
  const lastForeign =
    (situation.importedFromLv ? countryLabelToIso2(situation.importedFromLv) : null) ||
    [...situation.countryChain].reverse().find((c) => c.iso !== "LV")?.iso ||
    null;
  const readingCountryIsos = new Set(
    (rates?.segments ?? [])
      .filter((s) => !s.longGap && s.country)
      .map((s) => countryLabelToIso2(s.country) ?? "")
      .filter(Boolean),
  );
  const drop = rates?.crossCountryDrops?.[0];
  return resolveReportNextStep({
    dropCountryIso: drop ? countryLabelToIso2(drop.fromCountry) : null,
    gapCountryIso: gapIso,
    lastForeignIso: lastForeign,
    longestGapMonths: rates ? longestMileageGapMonths(rates) : 0,
    lvStatus: situation.lvStatus,
    readingCountryIsos,
  });
}

export function summaryNextStepBlock(
  facts: Pick<CanonicalFacts, "mileageRates">,
  situation: Pick<SituationMap, "importedFromLv" | "countryChain" | "lvStatus">,
): string {
  return formatReportNextStepBlock(resolveSummaryNextStep(facts, situation));
}

/** 17.12: deterministiskie kopsavilkuma bloki (modelis tos neizlemj un nerēķina). */
export function summaryShapePromptBlocks(opts: {
  variant: SummaryVariant;
  closingBlock: string;
  nextStepBlock: string;
  technicalRisksPlain: string;
  /** 17.12: «SADALES PIEDZIŅA» no tabulas (`timingDrivePromptBlock`) - riska rindkopa nedrīkst runāt pretī. */
  timingDriveBlock?: string;
}): string {
  return [
    formatSummaryVariantBlock(opts.variant),
    opts.closingBlock,
    "NOBRAUKUMA TEMPI: skat. faktu lapā (aprēķināti kodā) - 2. rindkopā robu aizpildi ar tiem.",
    opts.nextStepBlock,
    formatSummaryTopRiskBlock(opts.variant, topTechnicalRiskForSummary(opts.technicalRisksPlain)),
    opts.timingDriveBlock ?? "",
  ]
    .filter((b) => b.trim())
    .join("\n\n");
}
