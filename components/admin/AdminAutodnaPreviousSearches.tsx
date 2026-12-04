"use client";

import { AdminPdfFieldToggle, PDF_ROW_OFF_CLASS, usePdfRowOnFn } from "@/components/admin/AdminPdfFieldToggle";
import type { AutodnaPreviousSearch } from "@/lib/autodna-previous-searches";
import { pdfRowsPrefix } from "@/lib/pdf-field-toggles-apply";

/** AutoDNA «Iepriekšējie meklējumi» - tikai lasāms saraksts (no PDF); tas pats klienta PDF kartītē. */
export function AdminAutodnaPreviousSearches({
  rows,
  readOnly,
  onRemove,
  pdfBlock = "autodna",
}: {
  rows: AutodnaPreviousSearch[] | undefined;
  readOnly?: boolean;
  onRemove: () => void;
  /** PDF ķekšu bloks (`autodna:previousSearches`, rindas `autodna:prevSearch#…`). */
  pdfBlock?: string;
}) {
  const rowPdfOn = usePdfRowOnFn();
  if (!rows?.length) return null;
  const rowPrefix = pdfRowsPrefix(pdfBlock, "prevSearch");
  return (
    <div className="mt-3 w-full min-w-0">
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wide text-[var(--color-provin-muted)]">
          Iepriekšējie meklējumi
          <AdminPdfFieldToggle k={`${pdfBlock}:previousSearches`} label="Iepriekšējie meklējumi" />
        </p>
        {!readOnly ? (
          <button
            type="button"
            onClick={onRemove}
            className="text-[10px] font-medium text-[var(--color-provin-muted)] underline underline-offset-2 hover:text-red-700"
          >
            Noņemt
          </button>
        ) : null}
      </div>
      <div className="border-t border-slate-200">
        {rows.map((r, i) => (
          <div
            key={`${r.dateTime}-${i}`}
            className={`grid grid-cols-2 items-center gap-x-3 gap-y-1 border-b border-slate-200 py-2 text-[11px] sm:grid-cols-[1.1fr_1.1fr_0.9fr_1fr_96px_auto]${
              rowPdfOn(rowPrefix, r) ? "" : ` ${PDF_ROW_OFF_CLASS}`
            }`}
          >
            {(
              [
                ["Datums un laiks", r.dateTime],
                ["Pakalpojuma veids", r.service],
                ["IP", r.ip],
                ["Atrašanās vieta", r.location],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="min-w-0">
                <div className="text-[9.5px] text-[var(--color-provin-muted)]">{k}</div>
                <div className="truncate font-medium tabular-nums text-[#1d1d1f]">{v || "-"}</div>
              </div>
            ))}
            {r.map ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.map} alt="" className="h-8 w-24 rounded-md border border-slate-200 object-cover" />
            ) : (
              <span />
            )}
            <AdminPdfFieldToggle rowPrefix={rowPrefix} row={r} label={`Iepriekšējais meklējums ${i + 1}`} />
          </div>
        ))}
      </div>
    </div>
  );
}
