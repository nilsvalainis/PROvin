"use client";

import { useMemo } from "react";
import { useDealerCoverageCounts } from "@/components/admin/AdminDealerForecastRow";
import type { DealerFactsAutoRecords } from "@/lib/admin-ai-dealer-facts";
import {
  dealerCoverageBadge,
  dealerDataRisk,
  type DealerCoverageBadge,
  type DealerDataRisk,
  type DealerRiskCsddLike,
} from "@/lib/dealer-data-risk";
import {
  dealerForecastInputFromBlocks,
  forecastDealerCoverage,
  type DealerForecastBlocksLike,
  type DealerForecastLevel,
} from "@/lib/dealer-coverage-forecast";

type RiskBlocksLike = { csdd?: (DealerRiskCsddLike & NonNullable<NonNullable<DealerForecastBlocksLike>["csdd"]>) | null } | null | undefined;

/**
 * Pasūtījuma risks + pārklājuma žetons vienā vietā (dators un telefons). Pārrēķina tikai, kad mainās
 * CSDD datumi / marka vai dīlera ieraksti.
 */
export function useDealerSendRisk(args: {
  blocks: RiskBlocksLike;
  autoRecords: DealerFactsAutoRecords | null | undefined;
  vin: string;
}): { risk: DealerDataRisk; coverage: DealerCoverageBadge | null } {
  const dyn = useDealerCoverageCounts();
  const csdd = args.blocks?.csdd ?? null;
  const key = JSON.stringify([
    csdd?.firstRegistration,
    csdd?.firstRegistrationLatvia,
    csdd?.previousRegistrationCountry,
    csdd?.modelYear,
    csdd?.makeModel,
    csdd?.registry?.data?.year,
    csdd?.registry?.data?.firstRegistrationIso,
    csdd?.registry?.data?.make,
  ]);
  const risk = useMemo(
    () => dealerDataRisk({ csdd, autoRecords: args.autoRecords ?? null }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, args.autoRecords],
  );
  const coverage = useMemo(
    () => dealerCoverageBadge(forecastDealerCoverage(dealerForecastInputFromBlocks(args.blocks ?? null, args.vin), dyn)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, args.vin, dyn],
  );
  return { risk, coverage };
}

const COVERAGE_TONE: Record<DealerForecastLevel, string> = {
  augsta: "border-emerald-200 bg-emerald-50 text-emerald-800",
  "vidēja": "border-amber-200 bg-amber-50 text-amber-800",
  zema: "border-red-200 bg-red-50 text-red-700",
  "nav zināms": "border-slate-200 bg-slate-50 text-slate-600",
};

/** Mazs pārklājuma žetons («Pārklājums: zems - Audi 2013-2016»), izpēte 27.11. */
export function AdminDealerCoverageChip({ coverage, className = "" }: { coverage: DealerCoverageBadge | null | undefined; className?: string }) {
  if (!coverage) return null;
  return (
    <span
      data-dealer-coverage={coverage.level}
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10.5px] font-medium max-md:text-[12px] ${COVERAGE_TONE[coverage.level]} ${className}`}
    >
      {coverage.text}
    </span>
  );
}

/**
 * Dīlera datu reputācijas brīdinājums (Nils 02.12): sarkans - jauns iegādāts Latvijā / ≤1 ieraksts,
 * dzeltens - maz vai reti ieraksti. Rāda pasūtījumā (pirms ielases un sūtīšanas) un sūtīšanas logā.
 */
export function AdminDealerRiskNotice({
  risk,
  coverage,
  className = "",
}: {
  risk: DealerDataRisk | null | undefined;
  coverage?: DealerCoverageBadge | null;
  className?: string;
}) {
  const showRisk = Boolean(risk?.message);
  if (!showRisk && !coverage) return null;
  const tone =
    risk?.tone === "red"
      ? "border-red-200 bg-red-50 text-red-700"
      : "border-amber-200 bg-amber-50 text-amber-800";
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {coverage ? (
        <div>
          <AdminDealerCoverageChip coverage={coverage} />
        </div>
      ) : null}
      {showRisk ? (
        <p
          role="alert"
          data-dealer-risk={risk?.newInLatvia ? "new_in_latvia" : "few_records"}
          className={`rounded-md border px-2 py-1.5 text-[11px] font-medium leading-snug max-md:text-[13px] ${tone}`}
        >
          {risk?.message}
        </p>
      ) : null}
    </div>
  );
}
