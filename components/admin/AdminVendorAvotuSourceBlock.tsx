"use client";

import { AdminMileageRangeBar } from "@/components/admin/AdminMileageRangeBar";
import { Fragment } from "react";
import { LossAmountFieldChrome } from "@/components/admin/LossAmountFieldChrome";
import { CountryFlagWithCode } from "@/components/admin/CountryFlagWithCode";
import {
  AdminSourceCommentField,
  type AdminAiSourceCommentSlot,
} from "@/components/admin/AdminSourceCommentField";
import { AdminSourceCommentTemplates } from "@/components/admin/AdminSourceCommentTemplates";
import { AdminAiContextRawField } from "@/components/admin/AdminAiContextRawField";
import { AdminCountryCombobox } from "@/components/admin/AdminCountryCombobox";
import { AdminIncidentFieldFillOption } from "@/components/admin/AdminIncidentFieldFillOption";
import { AdminSourceBlockHeader } from "@/components/admin/AdminSourceBlockHeader";
import { AdminSourceBlockPhotos } from "@/components/admin/AdminSourceBlockPhotos";
import type { SourceBlockPhotoGroup } from "@/lib/source-block-photo-types";
import { AdminProvinLucide } from "@/components/admin/AdminProvinLucide";
import type { LtabIncidentRow, VendorAvotuBlockState } from "@/lib/admin-source-blocks";
import {
  CSDD_MILEAGE_UNIFIED_TITLE,
  NEGADIJUMU_VESTURE_TITLE,
  PROVIN_MILEAGE_TABLE_DOM_KIND,
  PROVIN_MILEAGE_TABLE_FIELD,
  PROVIN_VENDOR_FIELD,
  emptyAutoRecordsServiceRow,
  emptyLtabRow,
  ltabRowHasData,
  sourcePdfChecklistHasAny,
  coerceVendorAvotuBlock,
  emptyVendorAvotuBlock,
  SOURCE_BLOCK_LABELS,
} from "@/lib/admin-source-blocks";
import { AdminSourcePdfChecklist } from "@/components/admin/AdminSourcePdfChecklist";
import { AdminAutodnaPreviousSearches } from "@/components/admin/AdminAutodnaPreviousSearches";
import type { AutoRecordsServiceRow } from "@/lib/auto-records-paste-parse";
import { normalizeLossAmountEurDisplay } from "@/lib/loss-amount-format";
import {
  ADMIN_INCIDENT_DATA_UNAVAILABLE,
  isIncidentDataUnavailableText,
} from "@/lib/admin-incident-field-presets";
import {
  autoRecordsRowHasData,
  formatAutoRecordsDateForOutput,
  normalizeAutoRecordsOdometer,
  sortAutoRecordsDescending,
} from "@/lib/auto-records-paste-parse";
import {
  emptyCarVerticalTimelineRow,
  carVerticalTimelineRowHasData,
  type CarVerticalTimelineRow,
  vendorTimelineAutoPdfRowKey,
} from "@/lib/carvertical-pdf-parse";
import { matchCarVerticalDamageDetail } from "@/lib/carvertical-damage-match";
import type { CopilotSourceKey } from "@/lib/admin-copilot-types";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { SUBHEADING_LUCIDE } from "@/lib/admin-lucide-registry";
import type { TrafficFillLevel } from "@/lib/admin-block-traffic-status";
import { AdminSourceBlockHeaderTools } from "@/components/admin/AdminClearSourceBlockButton";
import { AdminPdfIncludeToggle } from "@/components/admin/AdminPdfIncludeToggle";
import { AdminPdfFieldToggle, PDF_ROW_OFF_CLASS, usePdfRowOnFn } from "@/components/admin/AdminPdfFieldToggle";
import { citiSectionPdfBlock, pdfRowsPrefix } from "@/lib/pdf-field-toggles-apply";
import { AdminCollapsibleShell } from "@/components/admin/AdminCollapsibleShell";
import { AdminHistoryVendorPdfUpload } from "@/components/admin/AdminHistoryVendorPdfUpload";
import { AdminClearOdometerButton } from "@/components/admin/AdminClearOdometerButton";
import { AdminFieldResetButton } from "@/components/admin/AdminFieldResetButton";
import {
  clearVendorOdometerReadings,
  countVendorOdometerReadings,
} from "@/lib/admin-clear-odometer-readings";
import { dropOrResetRow } from "@/lib/admin-drop-or-reset-row";
import { ADMIN_SOURCE_DATA_TABLE_CLASS } from "@/lib/admin-source-data-table";
import { AdminCarVerticalPurchaseButton } from "@/components/admin/AdminCarVerticalPurchaseButton";
import { AdminAutodnaAutoPanel } from "@/components/admin/AdminAutodnaAutoPanel";
import { AdminCarVerticalAutoPanel } from "@/components/admin/AdminCarVerticalAutoPanel";

const inp =
  "min-w-0 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/25";

type BlockKey = "autodna" | "carvertical" | "citi_avoti";

function vendorOdometerSourceLabel(
  blockKey: BlockKey,
  block: VendorAvotuBlockState,
  sectionIndex?: number,
): string {
  if (blockKey === "citi_avoti") {
    const custom = "label" in block && typeof (block as { label?: string }).label === "string"
      ? (block as { label?: string }).label!.trim()
      : "";
    if (custom) return custom;
    if (sectionIndex != null) return `Avots ${sectionIndex + 1}`;
  }
  return SOURCE_BLOCK_LABELS[blockKey];
}

const mileCell = "px-1.5 py-0.5";

type Props = {
  blockKey: BlockKey;
  value: VendorAvotuBlockState;
  readOnly: boolean;
  disabled?: boolean;
  onChange: (next: VendorAvotuBlockState) => void;
  trafficFillLevel?: TrafficFillLevel;
  sessionId: string;
  pdfInclude?: boolean;
  onPdfIncludeChange?: (next: boolean) => void;
  aiComment?: AdminAiSourceCommentSlot;
  /** Iegults citā blokā (piem. Citi avoti papildu sekcija) — bez kolapsa un PDF toggle. */
  embedded?: boolean;
  /** Unikāli ID iegultām sekcijām. */
  sectionIndex?: number;
  /** Copilot PDF augšupielādei — visi avotu bloki + patch atpakaļ darbvirsmā. */
  getSourceBlocks?: () => WorkspaceSourceBlocks;
  applyPatchedBlocks?: (
    patched: Partial<WorkspaceSourceBlocks>,
    changedKeys: CopilotSourceKey[],
  ) => void;
  photosPersistenceEnabled?: boolean;
  onPhotoGroupsStructuralCommit?: (next: SourceBlockPhotoGroup[]) => void;
  /** Tikai AutoDNA: priekšpārbaudes skaiti «Signāliem» (Nils 01.12). */
  onAutodnaPrecheck?: (precheck: { photos: number | null; history: number | null } | null, vin: string) => void;
  /**
   * 18.12: laikposma rindas (atslēgas {@link vendorTimelineAutoPdfRowKey}), ko PDF rāda pēc noklusējuma - bojājumu
   * ieraksti un nobraukuma krituma rādījumi. Ķeksis tām redzams ieslēgts, kamēr operators to nav mainījis.
   */
  autoPdfTimelineKeys?: ReadonlySet<string>;
};

export function AdminVendorAvotuSourceBlock({
  blockKey,
  value,
  readOnly,
  disabled,
  onChange,
  trafficFillLevel,
  sessionId,
  pdfInclude = true,
  onPdfIncludeChange,
  aiComment,
  embedded = false,
  sectionIndex,
  getSourceBlocks,
  applyPatchedBlocks,
  photosPersistenceEnabled = false,
  onPhotoGroupsStructuralCommit,
  onAutodnaPrecheck,
  autoPdfTimelineKeys,
}: Props) {
  const block = coerceVendorAvotuBlock(value);
  const serviceHistory = block.serviceHistory ?? [];
  const incidents = block.incidents ?? [];
  const rowPdfOn = usePdfRowOnFn();
  /** PDF slēdžu bloka nosaukums: Citi avoti sekcijām `citi_avoti.<n>`. */
  const pdfBlock =
    blockKey === "citi_avoti" ? citiSectionPdfBlock(value as { pdfId?: string }, sectionIndex ?? 0) : blockKey;
  const incidentsHaveData = incidents.some(ltabRowHasData);

  const displayRows =
    serviceHistory.length > 0
      ? sortAutoRecordsDescending([...serviceHistory])
      : [emptyAutoRecordsServiceRow()];

  const setMileageRow = (index: number, patch: Partial<AutoRecordsServiceRow>) => {
    const rows = serviceHistory.length > 0 ? [...serviceHistory] : [emptyAutoRecordsServiceRow()];
    rows[index] = { ...rows[index]!, ...patch };
    const next = sortAutoRecordsDescending(rows);
    const data = next.filter(autoRecordsRowHasData);
    onChange({ ...block, serviceHistory: data.length > 0 ? next : [emptyAutoRecordsServiceRow()] });
  };

  const addMileageRow = () => {
    onChange({
      ...block,
      serviceHistory: sortAutoRecordsDescending([...serviceHistory, emptyAutoRecordsServiceRow()]),
    });
  };

  const removeMileageRow = (index: number) => {
    const next = dropOrResetRow(serviceHistory, index, emptyAutoRecordsServiceRow);
    const data = next.filter(autoRecordsRowHasData);
    onChange({ ...block, serviceHistory: data.length > 0 ? next : [emptyAutoRecordsServiceRow()] });
  };

  const setIncidentRow = (index: number, patch: Partial<LtabIncidentRow>) => {
    const rows = incidents.map((r, i) => (i === index ? { ...r, ...patch } : r));
    onChange({ ...block, incidents: rows });
  };

  const addIncidentRow = () => {
    onChange({ ...block, incidents: [...incidents, emptyLtabRow()] });
  };

  const removeIncidentRow = (index: number) => {
    onChange({ ...block, incidents: dropOrResetRow(incidents, index, emptyLtabRow) });
  };

  const timelineRows =
    (block.vehicleHistoryTimeline ?? []).length > 0
      ? block.vehicleHistoryTimeline!
      : [emptyCarVerticalTimelineRow()];
  const timelineHasData = timelineRows.some(carVerticalTimelineRowHasData);

  const commitTimeline = (rows: CarVerticalTimelineRow[]) => {
    const data = rows.filter(carVerticalTimelineRowHasData);
    onChange({
      ...block,
      vehicleHistoryTimeline: data.length > 0 ? rows : [emptyCarVerticalTimelineRow()],
    });
  };

  const setTimelineRow = (index: number, patch: Partial<CarVerticalTimelineRow>) => {
    const rows = timelineRows.map((r, i) => (i === index ? { ...r, ...patch } : r));
    commitTimeline(rows);
  };

  const addTimelineRow = () => {
    commitTimeline([...timelineRows, emptyCarVerticalTimelineRow()]);
  };

  const removeTimelineRow = (index: number) => {
    commitTimeline(dropOrResetRow(timelineRows, index, emptyCarVerticalTimelineRow));
  };

  const idBase = sectionIndex != null ? `${blockKey}-s${sectionIndex}` : blockKey;

  const inner = (
    <div className={`flex min-h-0 flex-col overflow-hidden ${embedded ? "" : trafficFillLevel ? "p-0" : "p-2"}`}>
      <div className={`min-h-0 flex-1 overflow-y-auto ${embedded ? "" : trafficFillLevel ? "px-2 pt-2" : ""}`}>
        <p className="mb-1.5 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wide text-slate-500">
          <AdminProvinLucide icon={SUBHEADING_LUCIDE.mileage} />
          {CSDD_MILEAGE_UNIFIED_TITLE}
        </p>
        <AdminMileageRangeBar rows={displayRows} />
        {blockKey === "carvertical" && getSourceBlocks && applyPatchedBlocks ? (
          <AdminCarVerticalAutoPanel
            sessionId={sessionId}
            block={block}
            disabled={disabled}
            readOnly={readOnly}
            getSourceBlocks={getSourceBlocks}
            applyPatchedBlocks={applyPatchedBlocks}
          />
        ) : null}
        {blockKey === "carvertical" ? (
          <AdminCarVerticalPurchaseButton disabled={disabled} readOnly={readOnly} />
        ) : null}
        {blockKey === "autodna" && getSourceBlocks && applyPatchedBlocks ? (
          <AdminAutodnaAutoPanel
            sessionId={sessionId}
            block={block}
            disabled={disabled}
            readOnly={readOnly}
            getSourceBlocks={getSourceBlocks}
            applyPatchedBlocks={applyPatchedBlocks}
            onPrecheck={onAutodnaPrecheck}
          />
        ) : null}
        {blockKey === "carvertical" || blockKey === "autodna" ? (
          getSourceBlocks && applyPatchedBlocks ? (
            <AdminHistoryVendorPdfUpload
              target={blockKey}
              sessionId={sessionId}
              disabled={disabled}
              readOnly={readOnly}
              getSourceBlocks={getSourceBlocks}
              applyPatchedBlocks={applyPatchedBlocks}
            />
          ) : null
        ) : null}
        <div
          className="w-full min-w-0 overflow-x-auto rounded-lg border border-slate-200/90"
          data-provin-mileage-table={PROVIN_MILEAGE_TABLE_DOM_KIND}
          data-provin-block={blockKey}
        >
          <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[280px]`}>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-left text-[10px] font-medium text-[var(--color-provin-muted)]">
                <th className={mileCell} data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.datums}>
                  Datums
                </th>
                <th className={mileCell} data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.odometrsKm}>
                  Odometrs (km)
                </th>
                <th className={mileCell} data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.valsts}>
                  Valsts
                </th>
                {!readOnly ? <th className={`w-9 ${mileCell}`} aria-hidden /> : null}
                <th className={`w-8 ${mileCell}`}>PDF</th>
              </tr>
            </thead>
            <tbody>
              {displayRows.map((row, i) => (
                <tr
                  key={i}
                  className={`border-b border-slate-100 last:border-b-0${rowPdfOn(pdfRowsPrefix(pdfBlock, "mileage"), row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}
                >
                  <td className={`${mileCell} align-top`}>
                    {readOnly ? (
                      <span
                        className="text-[var(--color-provin-muted)]"
                        data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.datums}
                        data-provin-block={blockKey}
                        data-row-index={i}
                      >
                        {formatAutoRecordsDateForOutput(row.date).trim() || "-"}
                      </span>
                    ) : (
                      <input
                        type="text"
                        className={inp}
                        value={row.date}
                        disabled={disabled}
                        id={`${idBase}-${PROVIN_VENDOR_FIELD.nobraukumaDatums}-${i}`}
                        name={`${PROVIN_VENDOR_FIELD.nobraukumaDatums}[${i}]`}
                        data-provin-field={PROVIN_VENDOR_FIELD.nobraukumaDatums}
                        data-provin-block={blockKey}
                        data-row-index={i}
                        onChange={(e) => setMileageRow(i, { date: e.target.value })}
                        aria-label={`${blockKey} ${PROVIN_VENDOR_FIELD.nobraukumaDatums} ${i + 1}`}
                      />
                    )}
                  </td>
                  <td className={`${mileCell} align-top`}>
                    {readOnly ? (
                      <span
                        className="text-[var(--color-provin-muted)]"
                        data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.odometrsKm}
                        data-provin-block={blockKey}
                        data-row-index={i}
                      >
                        {row.odometer.trim() || "-"}
                      </span>
                    ) : (
                      <input
                        type="text"
                        inputMode="numeric"
                        className={inp}
                        value={row.odometer}
                        disabled={disabled}
                        id={`${idBase}-${PROVIN_VENDOR_FIELD.nobraukumaOdometrs}-${i}`}
                        name={`${PROVIN_VENDOR_FIELD.nobraukumaOdometrs}[${i}]`}
                        data-provin-field={PROVIN_VENDOR_FIELD.nobraukumaOdometrs}
                        data-provin-block={blockKey}
                        data-row-index={i}
                        onChange={(e) =>
                          setMileageRow(i, { odometer: normalizeAutoRecordsOdometer(e.target.value) })
                        }
                        aria-label={`${blockKey} ${PROVIN_VENDOR_FIELD.nobraukumaOdometrs} ${i + 1}`}
                      />
                    )}
                  </td>
                  <td className={`${mileCell} align-top`}>
                    {readOnly ? (
                      <CountryFlagWithCode
                        countryLabel={row.country.trim() || "-"}
                        data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.valsts}
                        data-provin-block={blockKey}
                        data-row-index={i}
                      />
                    ) : (
                      <AdminCountryCombobox
                        className={inp}
                        value={row.country}
                        disabled={disabled}
                        id={`${idBase}-${PROVIN_VENDOR_FIELD.nobraukumaValsts}-${i}`}
                        name={`${PROVIN_VENDOR_FIELD.nobraukumaValsts}[${i}]`}
                        data-provin-field={PROVIN_VENDOR_FIELD.nobraukumaValsts}
                        data-provin-block={blockKey}
                        data-row-index={i}
                        onChange={(next) => setMileageRow(i, { country: next })}
                        aria-label={`${blockKey} ${PROVIN_VENDOR_FIELD.nobraukumaValsts} ${i + 1}`}
                      />
                    )}
                  </td>
                  {!readOnly ? (
                    <td className={`${mileCell} align-top`}>
                      <AdminFieldResetButton
                        disabled={disabled}
                        title="Nodzēst odometra rindu"
                        aria-label={`${blockKey} nodzēst odometra rindu ${i + 1}`}
                        onClick={() => removeMileageRow(i)}
                      />
                    </td>
                  ) : null}
                  <td className={`${mileCell} align-middle`}>
                    <AdminPdfFieldToggle rowPrefix={pdfRowsPrefix(pdfBlock, "mileage")} row={row} label={`${blockKey} odometra rinda ${i + 1}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!readOnly && !disabled ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:bg-slate-50"
              onClick={addMileageRow}
            >
              + Rinda
            </button>
            <AdminClearOdometerButton
              sourceLabel={vendorOdometerSourceLabel(blockKey, block, sectionIndex)}
              count={countVendorOdometerReadings(block)}
              onClear={() => onChange(clearVendorOdometerReadings(block))}
            />
          </div>
        ) : null}

        {!readOnly || timelineHasData ? (
          <div className="mt-4 border-t border-slate-200 pt-3">
            <p className="mb-1.5 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wide text-slate-500">
              <AdminProvinLucide icon={SUBHEADING_LUCIDE.registryTimeline} />
              Laikposma ieraksti
            </p>
            <p className="mb-1.5 text-[10px] text-slate-500">
              Pēc ielasīšanas izslēgti (tehniskās apskates, bojājumi un nobraukuma krituma rādījumi - ieslēgti). Atzīmē PDF, lai rādītu laikposma joslā. Var labot, dzēst vai atstāt ārā.
              Sludinājuma, izsoles un vēsturiskās cenas rindas nav fiziska valstu maiņa.
            </p>
            <div className="w-full min-w-0 overflow-x-auto rounded-lg border border-slate-200/90 bg-gradient-to-b from-slate-50/50 to-white shadow-[0_1px_8px_rgba(15,23,42,0.04)]">
              <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[420px]`}>
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/90 text-left text-[10px] font-medium text-[var(--color-provin-muted)]">
                    <th className={`w-12 ${mileCell}`}>PDF</th>
                    <th className={mileCell}>Datums</th>
                    <th className={mileCell}>Km</th>
                    <th className={mileCell}>Valsts</th>
                    <th className={mileCell}>Notikums</th>
                    {!readOnly ? <th className={`w-9 ${mileCell}`} aria-hidden /> : null}
                  </tr>
                </thead>
                <tbody>
                  {timelineRows.map((row, ti) => {
                    const rowOn =
                      row.includeInPdf === true ||
                      (row.pdfManual !== true && Boolean(autoPdfTimelineKeys?.has(vendorTimelineAutoPdfRowKey(row))));
                    const rowData = carVerticalTimelineRowHasData(row);
                    return (
                      <tr
                        key={ti}
                        className={
                          rowOn
                            ? "border-b border-slate-100 last:border-b-0"
                            : "border-b border-slate-100/70 last:border-b-0 opacity-60"
                        }
                      >
                        <td className={`${mileCell} align-middle`}>
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 rounded border-slate-300/80 text-[var(--color-provin-accent)] focus:ring-[var(--color-provin-accent)]/25"
                            checked={rowOn}
                            disabled={readOnly || disabled}
                            onChange={(e) => setTimelineRow(ti, { includeInPdf: e.target.checked, pdfManual: true })}
                            aria-label={`${blockKey} laikposma rinda ${ti + 1} rādīt PDF`}
                          />
                        </td>
                        <td className={`${mileCell} align-top`}>
                          {readOnly ? (
                            <span className="text-[var(--color-provin-muted)]">{row.date.trim() || "-"}</span>
                          ) : (
                            <input
                              type="text"
                              className={inp}
                              placeholder="13.10.2025"
                              value={row.date}
                              disabled={disabled}
                              onChange={(e) => setTimelineRow(ti, { date: e.target.value })}
                              aria-label={`${blockKey} laikposma datums ${ti + 1}`}
                            />
                          )}
                        </td>
                        <td className={`${mileCell} align-top`}>
                          {readOnly ? (
                            <span className="text-[var(--color-provin-muted)]">{(row.odometer ?? "").trim() || "-"}</span>
                          ) : (
                            <input
                              type="text"
                              inputMode="numeric"
                              className={inp}
                              value={row.odometer ?? ""}
                              disabled={disabled}
                              onChange={(e) =>
                                setTimelineRow(ti, { odometer: e.target.value.replace(/[^\d]/g, "") })
                              }
                              aria-label={`${blockKey} laikposma km ${ti + 1}`}
                            />
                          )}
                        </td>
                        <td className={`${mileCell} align-top`}>
                          {readOnly ? (
                            <CountryFlagWithCode countryLabel={row.country.trim() || "-"} />
                          ) : (
                            <AdminCountryCombobox
                              className={inp}
                              value={row.country}
                              disabled={disabled}
                              onChange={(next) => setTimelineRow(ti, { country: next })}
                              aria-label={`${blockKey} laikposma valsts ${ti + 1}`}
                            />
                          )}
                        </td>
                        <td className={`${mileCell} align-top`}>
                          {readOnly ? (
                            <span className="text-[var(--color-apple-text)]">{row.description.trim() || "-"}</span>
                          ) : (
                            <input
                              type="text"
                              className={inp}
                              placeholder="Reģistrēts / Tehniskā apskate"
                              value={row.description}
                              disabled={disabled}
                              onChange={(e) => setTimelineRow(ti, { description: e.target.value })}
                              aria-label={`${blockKey} laikposma notikums ${ti + 1}`}
                            />
                          )}
                        </td>
                        {!readOnly ? (
                          <td className={`${mileCell} align-top`}>
                            <AdminFieldResetButton
                              disabled={disabled || (!rowData && timelineRows.length <= 1)}
                              title="Nodzēst laikposma rindu"
                              aria-label={`${blockKey} nodzēst laikposma rindu ${ti + 1}`}
                              onClick={() => removeTimelineRow(ti)}
                            />
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!readOnly && !disabled ? (
              <button
                type="button"
                className="mt-1.5 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:bg-slate-50"
                onClick={addTimelineRow}
              >
                + Rinda
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="mt-4 border-t border-slate-200 pt-3">
          <p className="mb-2 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wide text-slate-500">
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.incidents} />
            {NEGADIJUMU_VESTURE_TITLE}
          </p>
          {!readOnly || incidentsHaveData ? (
          <div className="w-full min-w-0 overflow-x-auto rounded-lg border border-slate-200/90 bg-gradient-to-b from-slate-50/50 to-white shadow-[0_1px_8px_rgba(15,23,42,0.04)]">
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[280px]`}>
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-left text-[10px] font-medium text-[var(--color-provin-muted)]">
                  <th className={mileCell}>Datums</th>
                  <th className={mileCell}>Zaudējumu summa:</th>
                  <th className={mileCell}>Valsts</th>
                  {!readOnly ? <th className={`w-9 ${mileCell}`} aria-hidden /> : null}
                  <th className={`w-8 ${mileCell}`}>PDF</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((row, ri) => {
                  const damageDetail = matchCarVerticalDamageDetail(
                    {
                      csngDate: row.csngDate,
                      incidentNo: row.incidentNo,
                      lossAmount: row.lossAmount,
                    },
                    block.damageDetails,
                  );
                  const showDamageSub =
                    damageDetail &&
                    (damageDetail.damagedSides.trim() || damageDetail.damageGroups.trim());
                  const colSpan = readOnly ? 4 : 5;
                  const rowHasData = ltabRowHasData(row);
                  return (
                    <Fragment key={ri}>
                      <tr
                        className={
                          (rowHasData
                            ? "border-b border-slate-100 last:border-b-0"
                            : "border-b border-slate-100/70 last:border-b-0 opacity-60") +
                          (rowPdfOn(pdfRowsPrefix(pdfBlock, "incidents"), row) ? "" : ` ${PDF_ROW_OFF_CLASS}`)
                        }
                      >
                    <td className={`${mileCell} align-top`}>
                      {readOnly ? (
                        <span className="text-[var(--color-provin-muted)]">{row.csngDate.trim() || "-"}</span>
                      ) : (
                        <div>
                          <input
                            type="text"
                            className={inp}
                            placeholder="piem., 2024"
                            value={row.csngDate}
                            disabled={disabled}
                            id={`${idBase}-${PROVIN_VENDOR_FIELD.csngDatums}-${ri}`}
                            name={`${PROVIN_VENDOR_FIELD.csngDatums}[${ri}]`}
                            data-provin-field={PROVIN_VENDOR_FIELD.csngDatums}
                            data-row-index={ri}
                            onChange={(e) => setIncidentRow(ri, { csngDate: e.target.value })}
                            aria-label={`Datums, ${blockKey}, rinda ${ri + 1}`}
                          />
                          <AdminIncidentFieldFillOption
                            value={row.csngDate}
                            disabled={disabled}
                            onFill={() => setIncidentRow(ri, { csngDate: ADMIN_INCIDENT_DATA_UNAVAILABLE })}
                          />
                        </div>
                      )}
                    </td>
                    <td className={`${mileCell} align-top`}>
                      <LossAmountFieldChrome value={row.lossAmount}>
                        {readOnly ? (
                          <span
                            className={
                              !row.lossAmount.trim()
                                ? "text-[var(--color-provin-muted)]"
                                : "font-semibold"
                            }
                          >
                            {row.lossAmount.trim() || "-"}
                          </span>
                        ) : (
                          <div>
                            <input
                              type="text"
                              className={`${inp} max-w-full border-0 bg-transparent shadow-none ring-0 focus:ring-0`}
                              placeholder="2930.00 €"
                              value={row.lossAmount}
                              disabled={disabled}
                              id={`${idBase}-${PROVIN_VENDOR_FIELD.zaudejumuSumma}-${ri}`}
                              name={`${PROVIN_VENDOR_FIELD.zaudejumuSumma}[${ri}]`}
                              data-provin-field={PROVIN_VENDOR_FIELD.zaudejumuSumma}
                              data-row-index={ri}
                              onChange={(e) => setIncidentRow(ri, { lossAmount: e.target.value })}
                              onBlur={(e) => {
                                if (isIncidentDataUnavailableText(e.target.value)) return;
                                const n = normalizeLossAmountEurDisplay(e.target.value);
                                if (n !== e.target.value.trim()) {
                                  setIncidentRow(ri, { lossAmount: n });
                                }
                              }}
                              aria-label={`Zaudējumu summa, ${blockKey}, rinda ${ri + 1}`}
                            />
                            <AdminIncidentFieldFillOption
                              value={row.lossAmount}
                              disabled={disabled}
                              onFill={() => setIncidentRow(ri, { lossAmount: ADMIN_INCIDENT_DATA_UNAVAILABLE })}
                            />
                          </div>
                        )}
                      </LossAmountFieldChrome>
                    </td>
                    <td className={`${mileCell} align-top`}>
                      {readOnly ? (
                        <CountryFlagWithCode countryLabel={row.incidentNo.trim() || "-"} />
                      ) : (
                        <div>
                          <AdminCountryCombobox
                            className={inp}
                            placeholder="Latvija"
                            value={row.incidentNo}
                            disabled={disabled}
                            id={`${idBase}-${PROVIN_VENDOR_FIELD.negadijumuSkaits}-${ri}`}
                            name={`${PROVIN_VENDOR_FIELD.negadijumuSkaits}[${ri}]`}
                            data-provin-field={PROVIN_VENDOR_FIELD.negadijumuSkaits}
                            data-row-index={ri}
                            onChange={(next) => setIncidentRow(ri, { incidentNo: next })}
                            aria-label={`Valsts, ${blockKey}, rinda ${ri + 1}`}
                          />
                          <AdminIncidentFieldFillOption
                            value={row.incidentNo}
                            disabled={disabled}
                            onFill={() => setIncidentRow(ri, { incidentNo: ADMIN_INCIDENT_DATA_UNAVAILABLE })}
                          />
                        </div>
                      )}
                    </td>
                    {!readOnly ? (
                      <td className={`${mileCell} align-top`}>
                        <AdminFieldResetButton
                          disabled={disabled}
                          title="Nodzēst negadījuma rindu"
                          aria-label={`Nodzēst negadījuma rindu, ${blockKey}, ${ri + 1}`}
                          onClick={() => removeIncidentRow(ri)}
                        />
                      </td>
                    ) : null}
                    <td className={`${mileCell} align-middle`}>
                      <AdminPdfFieldToggle rowPrefix={pdfRowsPrefix(pdfBlock, "incidents")} row={row} label={`${blockKey} negadījuma rinda ${ri + 1}`} />
                    </td>
                      </tr>
                      {showDamageSub ? (
                        <tr className="border-b border-slate-100/80 bg-slate-50/80">
                          <td colSpan={colSpan} className={`${mileCell} py-1`}>
                            <div className="overflow-hidden rounded-md border border-slate-200/90 bg-white/90 shadow-sm">
                              <div className="grid grid-cols-2 gap-2 border-b border-slate-200/80 px-2 py-0.5 text-[9px] font-medium uppercase tracking-wide text-slate-500">
                                <span>Bojātā puse</span>
                                <span>Bojājumu grupas</span>
                              </div>
                              <div className="grid grid-cols-2 gap-2 px-2 py-1 text-[11px]">
                                <span className="font-medium text-[var(--color-apple-text)]">
                                  {damageDetail!.damagedSides.trim() || "-"}
                                </span>
                                <span className="text-[var(--color-provin-muted)]">
                                  {damageDetail!.damageGroups.trim() || "-"}
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          ) : (
            <p className="rounded-lg border border-dashed border-slate-200/90 bg-slate-50/60 px-3 py-2 text-[11px] text-[var(--color-provin-muted)]">
              Nav ievadītu negadījumu.
            </p>
          )}
          {!readOnly && !disabled ? (
            <button
              type="button"
              className="mt-1.5 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:bg-slate-50"
              onClick={addIncidentRow}
            >
              + Rinda
            </button>
          ) : null}
        </div>
      </div>

      <div className={`mt-auto w-full min-w-0 shrink-0 pt-2 ${embedded ? "" : trafficFillLevel ? "px-2 pb-2" : ""}`}>
        {blockKey === "autodna" ? (
          <AdminAutodnaPreviousSearches
            rows={block.previousSearches}
            readOnly={readOnly || !!disabled}
            onRemove={() => onChange({ ...block, previousSearches: undefined })}
          />
        ) : null}
        {blockKey === "autodna" || blockKey === "carvertical" ? (
          <AdminSourcePdfChecklist
            idPrefix={idBase}
            value={block.pdfChecklist}
            readOnly={readOnly}
            disabled={disabled}
            onChange={(next) =>
              onChange({
                ...block,
                pdfChecklist: sourcePdfChecklistHasAny(next) ? next : undefined,
              })
            }
          />
        ) : null}
        {sessionId && onPhotoGroupsStructuralCommit ? (
          <AdminSourceBlockPhotos
            sessionId={sessionId}
            photoGroups={block.photoGroups ?? []}
            disabled={readOnly || !!disabled || !photosPersistenceEnabled}
            onCommit={onPhotoGroupsStructuralCommit}
            hidePhotoWatermarks={block.hidePhotoWatermarks === true}
            onHidePhotoWatermarksChange={(next) => onChange({ ...block, hidePhotoWatermarks: next })}
          />
        ) : null}
        {!readOnly && !disabled ? (
          <AdminSourceCommentTemplates
            value={block.comments ?? ""}
            onChange={(next) => onChange({ ...block, comments: next })}
          />
        ) : null}
        <AdminSourceCommentField
          value={block.comments ?? ""}
          onChange={(next) => onChange({ ...block, comments: next })}
          readOnly={readOnly}
          disabled={disabled}
          compact
          ai={aiComment}
          pdfKey={`${pdfBlock}:comments`}
          aria-label="Avota komentāri"
        />
        <AdminAiContextRawField
          value={block.aiContextRaw ?? ""}
          onChange={(next) => onChange({ ...block, aiContextRaw: next })}
          readOnly={readOnly}
          disabled={disabled}
          ariaLabel="Avots - AI papildu konteksts"
        />
      </div>
    </div>
  );

  if (embedded) return inner;

  return (
    <AdminCollapsibleShell
      sessionId={sessionId}
      blockId={`vendor-${blockKey}`}
      header={
        <AdminSourceBlockHeader
          blockKey={blockKey}
          trafficFillLevel={trafficFillLevel}
          className={`shrink-0 ${trafficFillLevel ? "mb-0" : "mb-0"}`}
        />
      }
      headerActions={
        <AdminSourceBlockHeaderTools
          sourceLabel={SOURCE_BLOCK_LABELS[blockKey]}
          readOnly={readOnly}
          disabled={disabled}
          onClear={() => onChange(emptyVendorAvotuBlock())}
        >
          {onPdfIncludeChange ? (
            <AdminPdfIncludeToggle checked={pdfInclude} onChange={onPdfIncludeChange} />
          ) : null}
        </AdminSourceBlockHeaderTools>
      }
    >
      {inner}
    </AdminCollapsibleShell>
  );
}
