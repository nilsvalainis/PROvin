"use client";

/**
 * «Sludinājuma analīze» - pārdevēja iesniegtie dokumenti (servisa grāmatiņas foto, rēķini). 31.12 (Nils): oficiāli
 * nepierādīti dati, PDF pelēki un tikai salīdzināšanai.
 */

import { FileText } from "lucide-react";
import { AdminAiPolishRichCommentShell } from "@/components/admin/AdminAiPolishRichCommentShell";
import { AdminRichCommentReadonly } from "@/components/admin/AdminInternalRichCommentEditor";
import { ListingAnalysisSubsectionHeading } from "@/components/admin/AdminListingAnalysisSectionChrome";
import { AdminPdfFieldToggle } from "@/components/admin/AdminPdfFieldToggle";
import {
  emptySellerRecordRow,
  LISTING_ANALYSIS_SUBSECTIONS,
  sellerRecordRowHasData,
  type SellerRecordRow,
} from "@/lib/admin-source-blocks";

const inp =
  "h-11 w-full min-w-0 rounded-md border border-[var(--admin-field-border)] bg-[var(--admin-field-bg)] px-2 text-[13px] text-[var(--admin-field-text)] focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/30 md:h-8 md:text-[11px]";
const FIELDS: { key: keyof SellerRecordRow; label: string; placeholder: string }[] = [
  { key: "date", label: "Datums", placeholder: "DD.MM.GGGG" },
  { key: "odometer", label: "Nobraukums, km", placeholder: "km" },
  { key: "country", label: "Valsts", placeholder: "Valsts" },
  { key: "works", label: "Darbi", placeholder: "Darbi" },
];

export function AdminSellerRecordsField({
  records,
  note,
  onChange,
  readOnly,
  disabled,
  compact,
}: {
  records: SellerRecordRow[];
  note: string;
  onChange: (patch: { sellerRecords?: SellerRecordRow[]; sellerRecordsNote?: string }) => void;
  readOnly?: boolean;
  disabled?: boolean;
  compact?: boolean;
}) {
  const title = LISTING_ANALYSIS_SUBSECTIONS.sellerRecords;
  const filled = records.filter(sellerRecordRowHasData);
  const setRow = (i: number, patch: Partial<SellerRecordRow>) =>
    onChange({ sellerRecords: records.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  return (
    <ListingAnalysisSubsectionHeading
      icon={FileText}
      title={title}
      titleExtra={<AdminPdfFieldToggle k="listing_analysis:sellerRecords" label={title} />}
      compact={compact}
    >
      {readOnly ? (
        <ul className="space-y-1 text-[11px] text-[var(--color-provin-muted)]">
          {filled.length === 0 ? <li>-</li> : null}
          {filled.map((r, i) => (
            <li key={i}>{[r.date, r.odometer && `${r.odometer} km`, r.country, r.works].filter(Boolean).join(" · ")}</li>
          ))}
        </ul>
      ) : (
        <>
          {records.map((r, i) => (
            <div key={i} className="mb-2 grid grid-cols-2 gap-1.5 md:grid-cols-[110px_110px_110px_1fr_auto]">
              {FIELDS.map((f) => (
                <input
                  key={f.key}
                  type="text"
                  className={`${inp} ${f.key === "works" ? "col-span-2 md:col-span-1" : ""}`}
                  value={r[f.key]}
                  placeholder={f.placeholder}
                  disabled={disabled}
                  onChange={(e) => setRow(i, { [f.key]: e.target.value })}
                  aria-label={`${title} - ${f.label} ${i + 1}`}
                />
              ))}
              <button
                type="button"
                className="h-11 rounded-md border border-slate-200 bg-white px-3 text-[12px] text-slate-700 hover:bg-slate-50 md:h-8 md:text-[11px]"
                disabled={disabled}
                onClick={() => onChange({ sellerRecords: records.filter((_, j) => j !== i) })}
                aria-label={`Dzēst ierakstu ${i + 1}`}
              >
                Dzēst
              </button>
            </div>
          ))}
          <button
            type="button"
            className="mb-2 h-11 rounded-md border border-slate-200 bg-white px-3 text-[12px] text-slate-700 hover:bg-slate-50 md:h-8 md:text-[11px]"
            disabled={disabled}
            onClick={() => onChange({ sellerRecords: [...records, emptySellerRecordRow()] })}
          >
            Pievienot ierakstu
          </button>
        </>
      )}
      {readOnly ? (
        <AdminRichCommentReadonly html={note} />
      ) : (
        <AdminAiPolishRichCommentShell
          value={note}
          onChange={(next) => onChange({ sellerRecordsNote: next })}
          disabled={disabled}
          compact={compact}
          aria-label={`${title} - komentārs`}
        />
      )}
    </ListingAnalysisSubsectionHeading>
  );
}
