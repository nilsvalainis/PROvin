"use client";

import { useMemo } from "react";
import { useDealerCoverageCounts } from "@/components/admin/AdminDealerForecastRow";
import type { DealerFactsAutoRecords } from "@/lib/admin-ai-dealer-facts";
import { autoRecordsBlockHasContent, type AutoRecordsBlockState } from "@/lib/admin-source-blocks";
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
  resolveDealerForecastMake,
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
  const make = useMemo(
    () => resolveDealerForecastMake(dealerForecastInputFromBlocks(args.blocks ?? null, args.vin)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, args.vin],
  );
  const risk = useMemo(
    () => ({
      ...dealerDataRisk({ csdd, autoRecords: args.autoRecords ?? null, make }),
      noData: Boolean(args.autoRecords && !autoRecordsBlockHasContent(args.autoRecords as AutoRecordsBlockState)),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, args.autoRecords, make],
  );
  const coverage = useMemo(
    () => dealerCoverageBadge(forecastDealerCoverage(dealerForecastInputFromBlocks(args.blocks ?? null, args.vin), dyn)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, args.vin, dyn],
  );
  return { risk, coverage };
}

// 24.12 (Nils): bez krāsaina teksta - līmenis jau ir vārdos («Pārklājums: vidējs - Toyota»).
const COVERAGE_TONE: Record<DealerForecastLevel, string> = {
  augsta: "border-slate-200 bg-slate-50 text-slate-700",
  "vidēja": "border-slate-200 bg-slate-50 text-slate-700",
  zema: "border-slate-300 bg-slate-50 text-slate-800",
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

const NOTICE_TONE: Record<"red" | "amber", string> = {
  red: "border-slate-300 bg-slate-50 text-[var(--color-apple-text,#1d1d1f)]",
  amber: "border-slate-200 bg-slate-50 text-[var(--color-apple-text,#1d1d1f)]",
};

/**
 * Dīlera datu brīdinājumi (Nils 02.12): sarkans - marka nav pieejama (Volvo), tikai kampaņu ieraksti,
 * ≤1 ieraksts; dzeltens - maz / reti ieraksti, auto jauns no Latvijas (informatīvi). Rāda pasūtījumā
 * (pirms ielases un sūtīšanas) un sūtīšanas logā.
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
  const notices = risk?.notices ?? [];
  if (!notices.length && !coverage) return null;
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      {coverage ? (
        <div>
          <AdminDealerCoverageChip coverage={coverage} />
        </div>
      ) : null}
      {notices.map((n) => (
        <p
          key={n.kind}
          role="alert"
          data-dealer-risk={n.kind}
          className={`rounded-md border px-2 py-1.5 text-[11px] font-medium leading-snug max-md:text-[13px] ${NOTICE_TONE[n.tone]}`}
        >
          {n.text}
        </p>
      ))}
    </div>
  );
}
