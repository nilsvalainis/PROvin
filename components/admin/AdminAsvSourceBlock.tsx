"use client";

import { AdminAutoGrowTextarea } from "@/components/admin/AdminAutoGrowTextarea";
import { AdminMileageRangeBar } from "@/components/admin/AdminMileageRangeBar";
import { useState } from "react";
import { useAdminStableRowKeys } from "@/hooks/useAdminStableRowKeys";
import { AdminAiContextRawField } from "@/components/admin/AdminAiContextRawField";
import { AdminAiPolishTextareaShell } from "@/components/admin/AdminAiPolishTextareaShell";
import { AdminClearOdometerButton } from "@/components/admin/AdminClearOdometerButton";
import { AdminFieldResetButton } from "@/components/admin/AdminFieldResetButton";
import { AdminCollapsibleShell } from "@/components/admin/AdminCollapsibleShell";
import { AdminListingAnalysisPhotos } from "@/components/admin/AdminListingAnalysisPhotos";
import { AdminAsvIngestBar } from "@/components/admin/AdminAsvIngestBar";
import { AdminHistoryVendorPdfUpload } from "@/components/admin/AdminHistoryVendorPdfUpload";
import { AdminJojIngestBar } from "@/components/admin/AdminJojIngestBar";
import { AdminSourceBlockHeaderTools } from "@/components/admin/AdminClearSourceBlockButton";
import { AdminPdfIncludeToggle } from "@/components/admin/AdminPdfIncludeToggle";
import { AdminPdfFieldToggle, PDF_ROW_OFF_CLASS, usePdfRowOnFn } from "@/components/admin/AdminPdfFieldToggle";
import { pdfRowsPrefix } from "@/lib/pdf-field-toggles-apply";

import { AdminProvinLucide } from "@/components/admin/AdminProvinLucide";
import { AdminSourceBlockHeader } from "@/components/admin/AdminSourceBlockHeader";
import {
  AdminSourceCommentField,
  type AdminAiSourceCommentSlot,
} from "@/components/admin/AdminSourceCommentField";
import { AdminSourceCommentTemplates } from "@/components/admin/AdminSourceCommentTemplates";
import type { CopilotSourceKey } from "@/lib/admin-copilot-types";
import type { TrafficFillLevel } from "@/lib/admin-block-traffic-status";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import {
  ASV_AUTODNA_USA_PDF_LABELS,
  ASV_AUTODNA_USA_PDF_TARGET,
  excludeAsvFromCopilotPatch,
} from "@/lib/asv-autodna-usa-pdf";
import { SUBHEADING_LUCIDE } from "@/lib/admin-lucide-registry";
import { dropOrResetRow } from "@/lib/admin-drop-or-reset-row";
import { ASV_DEFAULT_PRODUCT_IDS, type AsvProductId } from "@/lib/asv-catalog";
import { ASV_MAX_PHOTOS, emptyAsvPhotoGroup } from "@/lib/asv-photo-types";
import {
  ASV_ADMIN_LABEL,
  ASV_SUBTITLES,
  emptyAsvBlock,
  emptyAsvCheckRow,
  emptyAsvDamageRow,
  emptyAsvMileageRow,
  emptyAsvRecordRow,
  emptyAsvSaleRow,
  emptyAsvTitleRow,
  type AsvBlockState,
  type AsvCheckRow,
  type AsvDamageRow,
  type AsvRecordRow,
  type AsvSaleRow,
  type AsvTitleRow,
} from "@/lib/asv-report";
import { displayUsdAsEur } from "@/lib/currency-eur-convert";
import { autoRecordsRowHasData } from "@/lib/auto-records-paste-parse";
import { ADMIN_SOURCE_DATA_TABLE_CLASS } from "@/lib/admin-source-data-table";
import { appendAsvPhotoGroups } from "@/lib/joj-asv-merge";

const ARIA = "ASV vēsture";

const inp =
  "min-w-0 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/25";

const cell = "px-1.5 py-0.5";
const subhead =
  "mb-1.5 mt-3 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wide text-slate-500";
const tableWrap = "overflow-x-auto rounded-lg border border-slate-200/90";
const headRow =
  "border-b border-slate-200 bg-slate-50/90 text-left text-[10px] font-medium text-[var(--color-provin-muted)]";
const addBtn =
  "mt-1.5 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:bg-slate-50";

type Props = {
  value: AsvBlockState;
  readOnly: boolean;
  disabled?: boolean;
  onChange: (next: AsvBlockState) => void;
  trafficFillLevel?: TrafficFillLevel;
  sessionId: string;
  pdfInclude: boolean;
  onPdfIncludeChange: (next: boolean) => void;
  aiComment?: AdminAiSourceCommentSlot;
  photosPersistenceEnabled?: boolean;
  onPhotoGroupsStructuralCommit?: (next: AsvBlockState["photoGroups"]) => void | Promise<void>;
  onGenerateAsvPdf?: () => void;
  orderVin?: string;
  listingUrl?: string;
  getSourceBlocks?: () => WorkspaceSourceBlocks;
  applyPatchedBlocks?: (
    patched: Partial<WorkspaceSourceBlocks>,
    changedKeys: CopilotSourceKey[],
  ) => void;
};

export function AdminAsvSourceBlock({
  value,
  readOnly,
  disabled,
  onChange,
  trafficFillLevel,
  sessionId,
  pdfInclude,
  onPdfIncludeChange,
  aiComment,
  photosPersistenceEnabled = false,
  onPhotoGroupsStructuralCommit,
  onGenerateAsvPdf,
  orderVin = "",
  listingUrl = "",
  getSourceBlocks,
  applyPatchedBlocks,
}: Props) {
  const editable = !readOnly && !disabled;
  const [selectedProducts, setSelectedProducts] = useState<AsvProductId[]>([...ASV_DEFAULT_PRODUCT_IDS]);
  const [autodnaUsaPdfOpen, setAutodnaUsaPdfOpen] = useState(false);

  function rowsOf<T>(rows: T[] | undefined, fallback: () => T): T[] {
    return rows && rows.length > 0 ? rows : [fallback()];
  }

  const setRows = <K extends keyof AsvBlockState>(key: K, rows: AsvBlockState[K]) => {
    onChange({ ...value, [key]: rows });
  };

  const mileageRows = rowsOf(value.mileage, emptyAsvMileageRow);
  const rowPdfOn = usePdfRowOnFn();
  const checkRows = rowsOf(value.checks, emptyAsvCheckRow);
  const damageRows = rowsOf(value.damages, emptyAsvDamageRow);
  const brandRows = rowsOf(value.brands, emptyAsvRecordRow);
  const titleRows = rowsOf(value.titles, emptyAsvTitleRow);
  const saleRows = rowsOf(value.sales, emptyAsvSaleRow);
  const lienRows = rowsOf(value.liens, emptyAsvRecordRow);
  const theftRows = rowsOf(value.thefts, emptyAsvRecordRow);
  const checkKeys = useAdminStableRowKeys(checkRows.length);
  const mileageKeys = useAdminStableRowKeys(mileageRows.length);
  const damageKeys = useAdminStableRowKeys(damageRows.length);
  const brandKeys = useAdminStableRowKeys(brandRows.length);
  const lienKeys = useAdminStableRowKeys(lienRows.length);
  const theftKeys = useAdminStableRowKeys(theftRows.length);
  const titleKeys = useAdminStableRowKeys(titleRows.length);
  const saleKeys = useAdminStableRowKeys(saleRows.length);
  const asvRecordRowKeys = { brands: brandKeys, liens: lienKeys, thefts: theftKeys } as const;

  const patchRow = <T,>(rows: T[], index: number, patch: Partial<T>): T[] => {
    const next = [...rows];
    next[index] = { ...next[index]!, ...patch };
    return next;
  };

  const textCell = (
    index: number,
    fieldLabel: string,
    value_: string,
    onNext: (next: string) => void,
    opts?: { multiline?: boolean; normalizeOnBlur?: (raw: string) => string },
  ) => (
    <td className={`${cell} align-top`}>
      {readOnly ? (
        <span className="block whitespace-pre-wrap text-[var(--color-provin-muted)]">
          {(opts?.normalizeOnBlur ? opts.normalizeOnBlur(value_) : value_).trim() || "-"}
        </span>
      ) : opts?.multiline ? (
        <AdminAutoGrowTextarea
          className={inp}
          rows={1}
          value={value_}
          disabled={disabled}
          onChange={(e) => onNext(e.target.value)}
          aria-label={`${ARIA} - ${fieldLabel} ${index + 1}`}
        />
      ) : (
        <input
          type="text"
          className={inp}
          value={value_}
          disabled={disabled}
          onChange={(e) => onNext(e.target.value)}
          onBlur={(e) => {
            // Pārrēķins pēc ievades, ne katrā taustiņā: „$1” citādi kļūst par „1 €” un sabojā summu.
            if (!opts?.normalizeOnBlur) return;
            const normalized = opts.normalizeOnBlur(e.target.value);
            if (normalized !== e.target.value) onNext(normalized);
          }}
          aria-label={`${ARIA} - ${fieldLabel} ${index + 1}`}
        />
      )}
    </td>
  );

  const odometerCount = mileageRows.filter(autoRecordsRowHasData).length;

  return (
    <AdminCollapsibleShell
      sessionId={sessionId}
      blockId="asv"
      header={
        <AdminSourceBlockHeader
          blockKey="asv"
          trafficFillLevel={trafficFillLevel}
          className="mb-0 shrink-0"
        />
      }
      headerActions={
        <AdminSourceBlockHeaderTools
          sourceLabel={ASV_ADMIN_LABEL}
          readOnly={readOnly}
          disabled={disabled}
          onClear={() => onChange(emptyAsvBlock())}
        >
          {onGenerateAsvPdf ? (
            <button
              type="button"
              className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-50"
              onClick={onGenerateAsvPdf}
            >
              PDF: tikai ASV
            </button>
          ) : null}
          <AdminPdfIncludeToggle checked={pdfInclude} onChange={onPdfIncludeChange} />
        </AdminSourceBlockHeaderTools>
      }
    >
      <div className={`flex h-full min-h-0 flex-col overflow-hidden ${trafficFillLevel ? "p-0" : "p-2"}`}>
        <div className={`min-h-0 flex-1 overflow-y-auto ${trafficFillLevel ? "px-2 pt-2" : ""}`}>
          <AdminAsvIngestBar
            orderVin={orderVin}
            sessionId={sessionId}
            editable={editable}
            block={value}
            lastFetchedVin={value.lastFetchedVin}
            lastReportId={value.reportId}
            hasMappedData={odometerCount > 0 || (value.checks ?? []).length > 0}
            selectedProducts={selectedProducts}
            onSelectedProductsChange={setSelectedProducts}
            onFetched={(next) =>
              onChange({
                ...next,
                comments: value.comments,
              })
            }
          />

          <AdminJojIngestBar
            orderVin={orderVin}
            listingUrl={listingUrl}
            sessionId={sessionId}
            editable={editable}
            value={value}
            onChange={onChange}
          />

          {editable && getSourceBlocks && applyPatchedBlocks ? (
            <div className="mb-2 rounded-md border border-slate-200/80 bg-slate-50/50">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-2 px-2 py-1 text-left"
                aria-expanded={autodnaUsaPdfOpen}
                onClick={() => setAutodnaUsaPdfOpen((open) => !open)}
              >
                <span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                  {ASV_AUTODNA_USA_PDF_LABELS.section}
                </span>
                <span className="text-[10px] text-slate-400">
                  {autodnaUsaPdfOpen
                    ? ASV_AUTODNA_USA_PDF_LABELS.collapse
                    : ASV_AUTODNA_USA_PDF_LABELS.open}
                </span>
              </button>
              {autodnaUsaPdfOpen ? (
                <div className="px-2 pb-2">
                  <AdminHistoryVendorPdfUpload
                    target={ASV_AUTODNA_USA_PDF_TARGET}
                    sessionId={sessionId}
                    disabled={disabled}
                    readOnly={readOnly}
                    getSourceBlocks={getSourceBlocks}
                    applyPatchedBlocks={(patched, changedKeys) => {
                      const next = excludeAsvFromCopilotPatch(
                        patched as Record<string, unknown>,
                        changedKeys,
                      );
                      applyPatchedBlocks(
                        next.patched as Partial<WorkspaceSourceBlocks>,
                        next.changedKeys as CopilotSourceKey[],
                      );
                    }}
                    title={ASV_AUTODNA_USA_PDF_LABELS.title}
                    hint={ASV_AUTODNA_USA_PDF_LABELS.hint}
                    applyLabel={ASV_AUTODNA_USA_PDF_LABELS.apply}
                    compact
                    deferApply
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                ["reportDate", "Atskaites datums"],
                ["attentionMarks", "Atzīmes"],
                ["ownersCount", "Īpašnieki"],
                ["productUsed", "Produkts"],
                ["lastCostUsd", "Pēdējā ielāde"],
                ["reportId", "Atskaites ID"],
              ] as const
            ).map(([field, label]) => (
              <label key={field} className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[9px] font-medium uppercase tracking-wide text-[var(--color-provin-muted)]">
                  {label}
                </span>
                <input
                  type="text"
                  className={inp}
                  value={value[field]}
                  disabled={!editable}
                  onChange={(e) => onChange({ ...value, [field]: e.target.value })}
                />
              </label>
            ))}
          </div>

          <p className={subhead}>
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.incidents} />
            {ASV_SUBTITLES.checks}
          </p>
          <div className={tableWrap}>
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[360px]`}>
              <thead>
                <tr className={headRow}>
                  <th className={cell}>Reģistrs</th>
                  <th className={cell}>Statuss</th>
                  {!readOnly ? <th className={`${cell} w-[28px]`} aria-label="Noņemt" /> : null}
                <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
              </thead>
              <tbody>
                {checkRows.map((row, i) => (
                  <tr key={checkKeys.keyAt(i)} className={`border-b border-slate-100 last:border-b-0${rowPdfOn(pdfRowsPrefix("asv", "checks"), row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}>
                    {textCell(i, "reģistrs", row.label, (next) =>
                      setRows("checks", patchRow<AsvCheckRow>(checkRows, i, { label: next })),
                    )}
                    {textCell(i, "statuss", row.status, (next) =>
                      setRows("checks", patchRow<AsvCheckRow>(checkRows, i, { status: next })),
                    )}
                    {!readOnly && editable ? (
                      <td className={`${cell} align-top`}>
                        <AdminFieldResetButton
                          onClick={() =>
                            (() => {
                              checkKeys.beforeRemove(i);
                              setRows("checks", dropOrResetRow(checkRows, i, emptyAsvCheckRow));
                            })()
                          }
                        />
                      </td>
                    ) : null}
                  <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={pdfRowsPrefix("asv", "checks")} row={row} label={`ASV rinda ${i + 1}`} />
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editable ? (
            <button type="button" className={addBtn} onClick={() => setRows("checks", [...checkRows, emptyAsvCheckRow()])}>
              + Rinda
            </button>
          ) : null}

          <p className={subhead}>
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.mileage} />
            Odometrs (km)
            <AdminClearOdometerButton
              sourceLabel={ASV_ADMIN_LABEL}
              count={odometerCount}
              disabled={!editable}
              onClear={() => onChange({ ...value, mileage: [emptyAsvMileageRow()] })}
            />
          </p>
          <AdminMileageRangeBar rows={mileageRows} />
          <div className={tableWrap}>
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[360px]`}>
              <thead>
                <tr className={headRow}>
                  <th className={`${cell}`}>Datums</th>
                  <th className={`${cell} w-[90px]`}>km</th>
                  <th className={cell}>Valsts / štats</th>
                  {!readOnly ? <th className={`${cell} w-[28px]`} aria-label="Noņemt" /> : null}
                <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
              </thead>
              <tbody>
                {mileageRows.map((row, i) => (
                  <tr key={mileageKeys.keyAt(i)} className={`border-b border-slate-100 last:border-b-0${rowPdfOn(pdfRowsPrefix("asv", "mileage"), row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}>
                    {textCell(i, "odometra datums", row.date, (next) =>
                      setRows("mileage", patchRow(mileageRows, i, { date: next })),
                    )}
                    {textCell(i, "odometrs", row.odometer, (next) =>
                      setRows("mileage", patchRow(mileageRows, i, { odometer: next })),
                    )}
                    {textCell(i, "valsts", row.country, (next) =>
                      setRows("mileage", patchRow(mileageRows, i, { country: next })),
                    )}
                    {!readOnly && editable ? (
                      <td className={`${cell} align-top`}>
                        <AdminFieldResetButton
                          onClick={() =>
                            (() => {
                              mileageKeys.beforeRemove(i);
                              setRows("mileage", dropOrResetRow(mileageRows, i, emptyAsvMileageRow));
                            })()
                          }
                        />
                      </td>
                    ) : null}
                  <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={pdfRowsPrefix("asv", "mileage")} row={row} label={`ASV rinda ${i + 1}`} />
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editable ? (
            <button
              type="button"
              className={addBtn}
              onClick={() => setRows("mileage", [...mileageRows, emptyAsvMileageRow()])}
            >
              + Rinda
            </button>
          ) : null}

          <p className={subhead}>
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.incidents} />
            {ASV_SUBTITLES.damages}
          </p>
          <div className={tableWrap}>
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[420px]`}>
              <thead>
                <tr className={headRow}>
                  <th className={`${cell}`}>Datums</th>
                  <th className={cell}>Apraksts</th>
                  <th className={`${cell} w-[80px]`}>Summa</th>
                  <th className={`${cell} w-[110px]`}>Vieta</th>
                  {!readOnly ? <th className={`${cell} w-[28px]`} aria-label="Noņemt" /> : null}
                <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
              </thead>
              <tbody>
                {damageRows.map((row, i) => (
                  <tr key={damageKeys.keyAt(i)} className={`border-b border-slate-100 last:border-b-0${rowPdfOn(pdfRowsPrefix("asv", "damages"), row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}>
                    {textCell(i, "bojājuma datums", row.date, (next) =>
                      setRows("damages", patchRow<AsvDamageRow>(damageRows, i, { date: next })),
                    )}
                    {textCell(i, "bojājums", row.description, (next) =>
                      setRows("damages", patchRow<AsvDamageRow>(damageRows, i, { description: next })),
                      { multiline: true },
                    )}
                    {textCell(
                      i,
                      "summa",
                      row.amount,
                      (next) => setRows("damages", patchRow<AsvDamageRow>(damageRows, i, { amount: next })),
                      { normalizeOnBlur: displayUsdAsEur },
                    )}
                    {textCell(i, "vieta", row.region, (next) =>
                      setRows("damages", patchRow<AsvDamageRow>(damageRows, i, { region: next })),
                    )}
                    {!readOnly && editable ? (
                      <td className={`${cell} align-top`}>
                        <AdminFieldResetButton
                          onClick={() =>
                            (() => {
                              damageKeys.beforeRemove(i);
                              setRows("damages", dropOrResetRow(damageRows, i, emptyAsvDamageRow));
                            })()
                          }
                        />
                      </td>
                    ) : null}
                  <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={pdfRowsPrefix("asv", "damages")} row={row} label={`ASV rinda ${i + 1}`} />
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editable ? (
            <button
              type="button"
              className={addBtn}
              onClick={() => setRows("damages", [...damageRows, emptyAsvDamageRow()])}
            >
              + Rinda
            </button>
          ) : null}

          {(
            [
              ["brands", ASV_SUBTITLES.brands, brandRows, emptyAsvRecordRow] as const,
              ["liens", ASV_SUBTITLES.liens, lienRows, emptyAsvRecordRow] as const,
              ["thefts", ASV_SUBTITLES.thefts, theftRows, emptyAsvRecordRow] as const,
            ] as const
          ).map(([key, title, rows, empty]) => (
            <div key={key}>
              <p className={subhead}>
                <AdminProvinLucide icon={SUBHEADING_LUCIDE.incidents} />
                {title}
              </p>
              <div className={tableWrap}>
                <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[380px]`}>
                  <thead>
                    <tr className={headRow}>
                      <th className={`${cell}`}>Datums</th>
                      <th className={`${cell} w-[160px]`}>Ieraksts</th>
                      <th className={cell}>Detaļas</th>
                      {!readOnly ? <th className={`${cell} w-[28px]`} aria-label="Noņemt" /> : null}
                    <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, i) => (
                      <tr key={asvRecordRowKeys[key].keyAt(i)} className={`border-b border-slate-100 last:border-b-0${rowPdfOn(pdfRowsPrefix("asv", key), row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}>
                        {textCell(i, `${key} datums`, row.date, (next) =>
                          setRows(key, patchRow<AsvRecordRow>(rows, i, { date: next })),
                        )}
                        {textCell(i, `${key} nosaukums`, row.label, (next) =>
                          setRows(key, patchRow<AsvRecordRow>(rows, i, { label: next })),
                        )}
                        {textCell(i, `${key} detaļas`, row.detail, (next) =>
                          setRows(key, patchRow<AsvRecordRow>(rows, i, { detail: next })),
                          { multiline: true },
                        )}
                        {!readOnly && editable ? (
                          <td className={`${cell} align-top`}>
                            <AdminFieldResetButton
                              onClick={() => {
                                asvRecordRowKeys[key].beforeRemove(i);
                                setRows(key, dropOrResetRow(rows, i, empty));
                              }}
                            />
                          </td>
                        ) : null}
                      <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={pdfRowsPrefix("asv", key)} row={row} label={`ASV rinda ${i + 1}`} />
</td>
                  </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {editable ? (
                <button type="button" className={addBtn} onClick={() => setRows(key, [...rows, empty()])}>
                  + Rinda
                </button>
              ) : null}
            </div>
          ))}

          <p className={subhead}>
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.mileage} />
            {ASV_SUBTITLES.titles}
          </p>
          <div className={tableWrap}>
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[420px]`}>
              <thead>
                <tr className={headRow}>
                  <th className={`${cell}`}>Datums</th>
                  <th className={`${cell} w-[90px]`}>Štats</th>
                  <th className={`${cell} w-[80px]`}>km</th>
                  <th className={cell}>Piezīme</th>
                  {!readOnly ? <th className={`${cell} w-[28px]`} aria-label="Noņemt" /> : null}
                <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
              </thead>
              <tbody>
                {titleRows.map((row, i) => (
                  <tr key={titleKeys.keyAt(i)} className={`border-b border-slate-100 last:border-b-0${rowPdfOn(pdfRowsPrefix("asv", "titles"), row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}>
                    {textCell(i, "title datums", row.date, (next) =>
                      setRows("titles", patchRow<AsvTitleRow>(titleRows, i, { date: next })),
                    )}
                    {textCell(i, "title reģions", row.region, (next) =>
                      setRows("titles", patchRow<AsvTitleRow>(titleRows, i, { region: next })),
                    )}
                    {textCell(i, "title odometrs", row.odometer, (next) =>
                      setRows("titles", patchRow<AsvTitleRow>(titleRows, i, { odometer: next })),
                    )}
                    {textCell(i, "title piezīme", row.note, (next) =>
                      setRows("titles", patchRow<AsvTitleRow>(titleRows, i, { note: next })),
                    )}
                    {!readOnly && editable ? (
                      <td className={`${cell} align-top`}>
                        <AdminFieldResetButton
                          onClick={() => {
                            titleKeys.beforeRemove(i);
                            setRows("titles", dropOrResetRow(titleRows, i, emptyAsvTitleRow));
                          }}
                        />
                      </td>
                    ) : null}
                  <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={pdfRowsPrefix("asv", "titles")} row={row} label={`ASV rinda ${i + 1}`} />
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editable ? (
            <button type="button" className={addBtn} onClick={() => setRows("titles", [...titleRows, emptyAsvTitleRow()])}>
              + Rinda
            </button>
          ) : null}

          <p className={subhead}>
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.listingHistory} />
            {ASV_SUBTITLES.sales}
          </p>
          <div className={tableWrap}>
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[480px]`}>
              <thead>
                <tr className={headRow}>
                  <th className={`${cell}`}>Datums</th>
                  <th className={cell}>Vieta</th>
                  <th className={`${cell} w-[80px]`}>km</th>
                  <th className={`${cell} w-[80px]`}>Cena</th>
                  <th className={`${cell} w-[90px]`}>Statuss</th>
                  {!readOnly ? <th className={`${cell} w-[28px]`} aria-label="Noņemt" /> : null}
                <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
              </thead>
              <tbody>
                {saleRows.map((row, i) => (
                  <tr key={saleKeys.keyAt(i)} className={`border-b border-slate-100 last:border-b-0${rowPdfOn(pdfRowsPrefix("asv", "sales"), row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}>
                    {textCell(i, "izsoles datums", row.date, (next) =>
                      setRows("sales", patchRow<AsvSaleRow>(saleRows, i, { date: next })),
                    )}
                    {textCell(i, "izsoles vieta", row.venue, (next) =>
                      setRows("sales", patchRow<AsvSaleRow>(saleRows, i, { venue: next })),
                    )}
                    {textCell(i, "izsoles odometrs", row.odometer, (next) =>
                      setRows("sales", patchRow<AsvSaleRow>(saleRows, i, { odometer: next })),
                    )}
                    {textCell(
                      i,
                      "izsoles cena",
                      row.price,
                      (next) => setRows("sales", patchRow<AsvSaleRow>(saleRows, i, { price: next })),
                      { normalizeOnBlur: displayUsdAsEur },
                    )}
                    {textCell(i, "izsoles statuss", row.status, (next) =>
                      setRows("sales", patchRow<AsvSaleRow>(saleRows, i, { status: next })),
                    )}
                    {!readOnly && editable ? (
                      <td className={`${cell} align-top`}>
                        <AdminFieldResetButton
                          onClick={() => {
                            saleKeys.beforeRemove(i);
                            setRows("sales", dropOrResetRow(saleRows, i, emptyAsvSaleRow));
                          }}
                        />
                      </td>
                    ) : null}
                  <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={pdfRowsPrefix("asv", "sales")} row={row} label={`ASV rinda ${i + 1}`} />
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editable ? (
            <button type="button" className={addBtn} onClick={() => setRows("sales", [...saleRows, emptyAsvSaleRow()])}>
              + Rinda
            </button>
          ) : null}

          <p className="mb-0.5 mt-3 block text-[10px] font-medium text-[var(--color-provin-muted)]">
            Neapstrādātie dati (tikai admin)
          </p>
          {readOnly ? (
            <div className="mb-2 min-h-[48px] whitespace-pre-wrap rounded-lg border border-slate-200/90 bg-slate-100 px-2 py-1.5 text-[11px] text-[var(--color-provin-muted)]">
              {value.rawUnprocessedData.trim() || "-"}
            </div>
          ) : (
            <AdminAiPolishTextareaShell
              value={value.rawUnprocessedData}
              onPolished={(next) => onChange({ ...value, rawUnprocessedData: next })}
              disabled={disabled}
            >
              <textarea
                className={`${inp} mb-2 min-h-[72px] resize-y bg-slate-100`}
                rows={3}
                value={value.rawUnprocessedData}
                disabled={disabled}
                placeholder="Ielīmē atskaites tekstu, ja PDF nav pieejams..."
                onChange={(e) => onChange({ ...value, rawUnprocessedData: e.target.value })}
                aria-label={`${ARIA} - neapstrādātie dati`}
              />
            </AdminAiPolishTextareaShell>
          )}
        </div>

        <div className={`mt-auto w-full min-w-0 shrink-0 pt-2 ${trafficFillLevel ? "px-2 pb-2" : ""}`}>
          {sessionId && onPhotoGroupsStructuralCommit ? (
            <AdminListingAnalysisPhotos
              sessionId={sessionId}
              photoGroups={value.photoGroups ?? []}
              disabled={readOnly || !!disabled || !photosPersistenceEnabled}
              onPhotoGroupsStructuralCommit={(next) => onPhotoGroupsStructuralCommit(next)}
              apiBasePath="/api/admin/asv-photo"
              maxPhotos={ASV_MAX_PHOTOS}
              emptyGroup={emptyAsvPhotoGroup}
              sectionTitle="Bojājumu / izsoļu fotogrāfijas (PDF)"
              hidePhotoWatermarks={value.hidePhotoWatermarks === true}
              onHidePhotoWatermarksChange={(next) =>
                onChange({ ...value, hidePhotoWatermarks: next })
              }
            />
          ) : null}
          {!readOnly && !disabled ? (
            <AdminSourceCommentTemplates
              value={value.comments}
              onChange={(next) => onChange({ ...value, comments: next })}
            />
          ) : null}
          <AdminSourceCommentField
            value={value.comments}
            onChange={(next) => onChange({ ...value, comments: next })}
            readOnly={readOnly}
            disabled={disabled}
            compact
            ai={aiComment}
            readonlyClassName="min-h-[36px] rounded-lg border border-slate-200/90 bg-white px-2 py-1.5 text-[11px] text-[var(--color-provin-muted)]"
            aria-label={`${ASV_ADMIN_LABEL} - komentāri`}
          />
          <AdminAiContextRawField
            value={value.aiContextRaw}
            onChange={(next) => onChange({ ...value, aiContextRaw: next })}
            readOnly={readOnly}
            disabled={disabled}
            ariaLabel={`${ARIA} - AI papildu konteksts`}
          />
        </div>
      </div>
    </AdminCollapsibleShell>
  );
}
