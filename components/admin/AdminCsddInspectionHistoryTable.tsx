"use client";

import { AdminPdfFieldToggle, PDF_ROW_OFF_CLASS, usePdfRowOnFn } from "@/components/admin/AdminPdfFieldToggle";
import { PDF_FIELD_ROWS } from "@/lib/pdf-field-toggles-apply";
import {
  CSDD_FOREIGN_PERMIT_NO_LV_INSPECTION_TEXT,
  csddInspectionHasNoLatvianRating,
} from "@/lib/csdd-registry-signals";
import {
  CSDD_DEFECTS_NOT_LISTED_TEXT,
  CSDD_FOLLOW_UP_PASSED_TEXT,
  CSDD_LATER_RECORD_TEXT,
  CSDD_NO_DEFECTS_TEXT,
  csddFollowUpPrevCaption,
  csddInspectionDefectsMissing,
  formatParticleNumber,
  sortCsddInspectionRows,
  groupTechnicalInspectionsByYear,
  isoDateToLvDisplay,
  previousInspectionBlockToRow,
  resolveInspectionEmissions,
  type CsddInspectionDefectRow,
  type CsddInspectionDisplay,
  type CsddPreviousInspectionBlock,
  type CsddTechnicalInspectionRow,
} from "@/lib/csdd-extended-parse";

const mileCell = "px-1.5 py-0.5";

function ratingClass(rating: string): string {
  if (rating === "1") return "font-semibold text-emerald-700";
  if (rating === "2") return "font-semibold text-amber-700";
  if (rating === "3") return "font-semibold text-red-700";
  return "text-[var(--color-provin-muted)]";
}

function inspectionYearFromDate(date: string): number | null {
  const m = date.trim().match(/\d{2}\.\d{2}\.(\d{4})/);
  if (!m?.[1]) return null;
  const y = Number(m[1]);
  return Number.isFinite(y) ? y : null;
}

function DefectTable({ defects, listMissing }: { defects: CsddInspectionDefectRow[]; listMissing?: boolean }) {
  const novCell =
    "w-[2.25rem] min-w-[2.25rem] max-w-[2.75rem] shrink-0 whitespace-nowrap py-0.5 pl-0 pr-3 text-left tabular-nums";
  const descCell = `${mileCell} pl-1 text-left`;
  return (
    <table className="w-full table-fixed border-collapse text-[11px]">
      <colgroup>
        <col className="w-[2.25rem]" />
        <col />
      </colgroup>
      <thead>
        <tr className="border-b border-slate-200 text-left text-[10px] font-medium text-[var(--color-provin-muted)]">
          <th className={novCell}>Nov.</th>
          <th className={descCell}>Trūkumi vai bojājumi</th>
        </tr>
      </thead>
      <tbody>
        {defects.length > 0 ? (
          defects.map((d, i) => (
            <tr key={`${d.code}-${i}`} className="border-b border-slate-100 last:border-b-0">
              <td className={`${novCell} align-top ${ratingClass(d.rating)}`}>
                {d.rating || "-"}
              </td>
              <td className={`${descCell} align-top leading-snug text-[var(--color-apple-text)]`}>
                {d.description || "-"}
              </td>
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan={2} className={`${mileCell} text-[var(--color-provin-muted)]`}>
              {listMissing ? CSDD_DEFECTS_NOT_LISTED_TEXT : CSDD_NO_DEFECTS_TEXT}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

export function CsddInspectionBlock({
  row,
  historic,
  odometer,
  nextInspectionDateText,
}: {
  row: CsddTechnicalInspectionRow;
  historic?: boolean;
  odometer?: string;
  nextInspectionDateText?: string;
}) {
  const metaParts = [row.date, row.inspectionType];
  if (odometer?.trim()) metaParts.push(`${odometer.trim()} km`);
  if (csddInspectionHasNoLatvianRating(row)) metaParts.push(CSDD_FOREIGN_PERMIT_NO_LV_INSPECTION_TEXT);
  else if (row.ratingLabel) metaParts.push(`Novērtējums ${row.ratingLabel}`);
  const meta = metaParts.filter(Boolean).join(" · ");
  const emissions = resolveInspectionEmissions(row);

  return (
    <div className={historic ? "opacity-90" : ""}>
      <p className="border-b border-slate-100 px-1.5 py-1 text-[10px] font-medium leading-snug text-[var(--color-apple-text)]">
        {meta}
      </p>
      {nextInspectionDateText?.trim() ? (
        <p className="px-1.5 py-0.5 text-[10px] text-[var(--color-provin-muted)]">
          <span className="text-[var(--color-apple-text)]">Nākamās apskates datums:</span>{" "}
          {nextInspectionDateText.trim()}
        </p>
      ) : null}
      {emissions.smokeCoefficient ? (
        <p className="px-1.5 py-0.5 text-[10px] text-[var(--color-provin-muted)]">
          <span className="text-[var(--color-apple-text)]">Dūmainības koeficients (m⁻¹):</span>{" "}
          {emissions.smokeCoefficient}
        </p>
      ) : null}
      {emissions.particleNumber ? (
        <p className="px-1.5 py-0.5 text-[10px] text-[var(--color-provin-muted)]">
          <span className="text-[var(--color-apple-text)]">Atgāzu cietās daļiņas (cm⁻³):</span>{" "}
          {formatParticleNumber(emissions.particleNumber)}
        </p>
      ) : null}
      <DefectTable defects={row.defects ?? []} listMissing={csddInspectionDefectsMissing(row)} />
    </div>
  );
}

type Props = {
  rows: CsddTechnicalInspectionRow[];
};

export function AdminCsddInspectionHistoryTable({ rows }: Props) {
  const rowPdfOn = usePdfRowOnFn();
  const data = sortCsddInspectionRows(rows.filter((r) => r.date.trim()));
  if (data.length === 0) return null;

  const byYear = groupTechnicalInspectionsByYear(data);
  const years = [...byYear.keys()].sort((a, b) => b - a);
  const newestDate = data[0]?.date ?? "";

  return (
    <div className="space-y-3">
      {years.map((year) => (
        <div key={year}>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-600">{year}</p>
          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white px-2 py-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            {(byYear.get(year) ?? []).map((row, i, arr) => (
              <div
                key={row.date + row.inspectionType}
                className={`relative ${i < arr.length - 1 ? "mb-2 border-b border-slate-100 pb-2" : ""}${
                  rowPdfOn(PDF_FIELD_ROWS.csddTa, row) ? "" : ` ${PDF_ROW_OFF_CLASS}`
                }`}
              >
                <span className="absolute right-0 top-1">
                  <AdminPdfFieldToggle rowPrefix={PDF_FIELD_ROWS.csddTa} row={row} label={`Tehniskā apskate ${row.date}`} />
                </span>
                <CsddInspectionBlock row={row} historic={row.date !== newestDate} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

type PreviousProps = {
  block: CsddPreviousInspectionBlock;
  prevInspectionDateIso: string;
  /** Atkārtotā pārbaude / vēlāks ieraksts (sk. resolveCsddInspectionDisplay). */
  display?: Pick<CsddInspectionDisplay, "followUp" | "laterRecord" | "hidePrevNextDate">;
};

function formatKm(raw: string): string {
  const t = raw.trim();
  return /^\d+$/.test(t) ? t.replace(/\B(?=(\d{3})+(?!\d))/g, " ") : t;
}

const frameCls =
  "overflow-x-auto rounded-md border border-slate-200 bg-white px-2 py-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]";

export function AdminCsddPreviousInspectionBlock({ block, prevInspectionDateIso, display }: PreviousProps) {
  const dateDisplay =
    block.inspectionDateText.trim() ||
    (prevInspectionDateIso.trim() ? isoDateToLvDisplay(prevInspectionDateIso) : "");
  const row = previousInspectionBlockToRow(block, dateDisplay);
  const followUp = display?.followUp ?? null;
  const laterRecord = display?.laterRecord ?? null;
  const year = inspectionYearFromDate(followUp?.row.date ?? dateDisplay);

  return (
    <div>
      {year != null ? (
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-600">{year}</p>
      ) : null}
      {followUp ? (
        <div className={`${frameCls} mb-2`} data-csdd-follow-up="1">
          {followUp.passed ? (
            <p className="px-1.5 pt-0.5">
              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-apple-text)]">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden />
                {CSDD_FOLLOW_UP_PASSED_TEXT}
              </span>
            </p>
          ) : null}
          <CsddInspectionBlock
            row={followUp.row}
            odometer={followUp.odometer}
            nextInspectionDateText={followUp.nextInspectionDateText}
          />
        </div>
      ) : null}
      <div className={frameCls}>
        {followUp ? (
          <p className="px-1.5 pb-0.5 text-[10px] font-medium text-[var(--color-provin-muted)]">
            {csddFollowUpPrevCaption(followUp)}
          </p>
        ) : null}
        <CsddInspectionBlock
          row={row}
          historic={Boolean(followUp)}
          odometer={block.odometer}
          nextInspectionDateText={display?.hidePrevNextDate ? "" : block.nextInspectionDateText}
        />
        {laterRecord ? (
          <p className="mt-1 border-t border-slate-100 px-1.5 pt-1 text-[10px] text-[var(--color-provin-muted)]">
            <span className="text-[var(--color-apple-text)]">
              {laterRecord.date} · {formatKm(laterRecord.odometer)} km
            </span>{" "}
            {CSDD_LATER_RECORD_TEXT}
          </p>
        ) : null}
      </div>
    </div>
  );
}
