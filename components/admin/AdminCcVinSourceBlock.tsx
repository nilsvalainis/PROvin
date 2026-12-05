"use client";

/**
 * Starptautiskās vēstures avots (admin: „Izsoļu portālu arhīvs”, internal id: cc_vin).
 *
 * Struktūra un noformējums seko pārējiem avotu blokiem: PDF augšupielāde → tabulas → fotogrāfijas →
 * komentārs → AI konteksts. Specifikācijas šeit netiek dublētas - akcents ir uz sarkanajiem karogiem.
 */

import { AdminAuctionArchiveReportStrip } from "@/components/admin/AdminAuctionArchiveReport";
import type { DealerSendBridge } from "@/components/admin/AdminDealerSendDialog";
import { AdminAutoGrowTextarea } from "@/components/admin/AdminAutoGrowTextarea";
import { AdminMileageRangeBar } from "@/components/admin/AdminMileageRangeBar";
import { AdminAiContextRawField } from "@/components/admin/AdminAiContextRawField";
import { AdminCcVinPhotoProbeButton } from "@/components/admin/AdminCcVinPhotoProbeButton";
import { AdminOrderDropboxSync } from "@/components/admin/AdminOrderDropboxSync";
import { AdminThecarapiIngestBar } from "@/components/admin/AdminThecarapiIngestBar";
import { AdminThecarapiRecords } from "@/components/admin/AdminThecarapiRecords";
import { AdminAuctionTextTranslations } from "@/components/admin/AdminAuctionTextTranslations";
import { useAdminVinHandoff } from "@/components/admin/AdminVinHandoffContext";
import { AdminAiPolishTextareaShell } from "@/components/admin/AdminAiPolishTextareaShell";
import { AdminClearOdometerButton } from "@/components/admin/AdminClearOdometerButton";
import { AdminFieldResetButton } from "@/components/admin/AdminFieldResetButton";
import { AdminCollapsibleShell } from "@/components/admin/AdminCollapsibleShell";
import { AdminCountryCombobox } from "@/components/admin/AdminCountryCombobox";
import { AdminHistoryVendorPdfUpload } from "@/components/admin/AdminHistoryVendorPdfUpload";
import { AdminListingAnalysisPhotos } from "@/components/admin/AdminListingAnalysisPhotos";
import { AdminArchivePhotoGroupBar } from "@/components/admin/AdminArchivePhotoGroupBar";
import { AdminSourceBlockHeaderTools } from "@/components/admin/AdminClearSourceBlockButton";
import { AdminPdfIncludeToggle } from "@/components/admin/AdminPdfIncludeToggle";
import { AdminPdfFieldToggle, PDF_ROW_OFF_CLASS, usePdfFieldOn, usePdfRowOnFn } from "@/components/admin/AdminPdfFieldToggle";
import { PDF_FIELD_GROUPS, PDF_FIELD_ROWS } from "@/lib/pdf-field-toggles-apply";
import { AdminProvinLucide } from "@/components/admin/AdminProvinLucide";
import { AdminSourceBlockHeader } from "@/components/admin/AdminSourceBlockHeader";
import {
  AdminSourceCommentField,
  type AdminAiSourceCommentSlot,
} from "@/components/admin/AdminSourceCommentField";
import { CountryFlagWithCode } from "@/components/admin/CountryFlagWithCode";
import type { CopilotSourceKey } from "@/lib/admin-copilot-types";
import type { TrafficFillLevel } from "@/lib/admin-block-traffic-status";
import { SUBHEADING_LUCIDE } from "@/lib/admin-lucide-registry";
import {
  CSDD_MILEAGE_UNIFIED_TITLE,
  PROVIN_MILEAGE_TABLE_DOM_KIND,
  PROVIN_MILEAGE_TABLE_FIELD,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import { ADMIN_SOURCE_DATA_TABLE_CLASS } from "@/lib/admin-source-data-table";
import {
  autoRecordsRowHasData,
  formatAutoRecordsDateForOutput,
  normalizeAutoRecordsOdometer,
  type AutoRecordsServiceRow,
} from "@/lib/auto-records-paste-parse";
import {
  CC_VIN_MAX_PHOTOS,
  emptyCcVinPhotoGroup,
} from "@/lib/cc-vin-photo-types";
import {
  CC_VIN_ADMIN_LABEL,
  CC_VIN_SUBTITLES,
  emptyCcVinBlock,
  emptyCcVinCheckRow,
  emptyCcVinDamageRow,
  emptyCcVinMileageRow,
  emptyCcVinRecordRow,
  emptyCcVinSaleRow,
  emptyCcVinServiceRow,
  emptyCcVinSpecRow,
  emptyCcVinTitleRow,
  type CcVinBlockState,
  type CcVinCheckRow,
  type CcVinDamageRow,
  type CcVinRecordRow,
  type CcVinSaleRow,
  type CcVinServiceRow,
  type CcVinSpecRow,
  type CcVinTitleRow,
} from "@/lib/cc-vin-report";
import { displayUsdAsEur } from "@/lib/currency-eur-convert";
import {
  CC_VIN_AUCTION_CHECK_HEADING,
  applyCcVinAuctionCheckTemplate,
} from "@/lib/admin-cc-vin-comment-presets";
import {
  SHARED_SOURCE_COMMENT_TEMPLATES,
  applySourceCommentTemplate,
} from "@/lib/admin-source-comment-presets";

const ARIA = "Starptautiskā vēsture";

const inp =
  "min-w-0 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/25";

const cell = "px-1.5 py-0.5";

/** Tukša tabula (visas rindas bez teksta): kolonnu galvene tiek rādīta tikai kā uzraksts laukā (03.12, audits nr. 8). */
const colPlaceholder = (label: string) => label.charAt(0).toUpperCase() + label.slice(1);

function rowsBlank(rows: readonly object[]): boolean {
  return rows.every((r) =>
    Object.entries(r).every(([k, v]) => typeof v !== "string" || v.trim() === "" || k === "severity"),
  );
}

const subhead =
  "mb-1.5 mt-3 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wide text-slate-500";

const tableWrap = "overflow-x-auto rounded-lg border border-slate-200/90";

const headRow =
  "border-b border-slate-200 bg-slate-50/90 text-left text-[10px] font-medium text-[var(--color-provin-muted)]";

const subheadRow = "mb-1.5 mt-3 flex items-center justify-between gap-2";
const subheadFlush = "flex min-w-0 items-center gap-2 text-[10px] font-medium uppercase tracking-wide text-slate-500";

const addBtnTop =
  "shrink-0 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:bg-slate-50";

type Props = {
  value: CcVinBlockState;
  readOnly: boolean;
  disabled?: boolean;
  onChange: (next: CcVinBlockState) => void;
  trafficFillLevel?: TrafficFillLevel;
  sessionId: string;
  getSourceBlocks?: () => WorkspaceSourceBlocks;
  applyPatchedBlocks?: (
    patched: Partial<WorkspaceSourceBlocks>,
    changedKeys: CopilotSourceKey[],
  ) => void;
  pdfInclude: boolean;
  onPdfIncludeChange: (next: boolean) => void;
  aiComment?: AdminAiSourceCommentSlot;
  photosPersistenceEnabled?: boolean;
  onPhotoGroupsStructuralCommit?: (
    next: CcVinBlockState["photoGroups"],
  ) => void | Promise<void>;
  /** «Izsoļu arhīvs» kā atsevišķs PDF/pakalpojums (23.11): klienta e-pasts, B2B, tālrunis + samaksātais. */
  customerEmail?: string | null;
  b2bClient?: boolean;
  archiveBridge?: Pick<DealerSendBridge, "customerPhoneDigits" | "paidCents" | "orderCreatedUnix"> | null;
  /** Palielina apakšējās joslas «Ģenerēt izsoļu arhīva PDF» pēc ģenerēšanas. */
  archiveRefreshKey?: number;
  /** AutoDNA / CarVertical arhīva foto grupa -> atpakaļ uz «Sludinājuma vēsture» (kļūdas teksts vai null). */
  onMoveArchiveGroup?: (groupId: string) => Promise<string | null>;
};

export function AdminCcVinSourceBlock({
  value,
  readOnly,
  disabled,
  onChange,
  trafficFillLevel,
  sessionId,
  getSourceBlocks,
  applyPatchedBlocks,
  pdfInclude,
  onPdfIncludeChange,
  aiComment,
  photosPersistenceEnabled = false,
  onPhotoGroupsStructuralCommit,
  customerEmail = null,
  b2bClient = false,
  archiveBridge = null,
  archiveRefreshKey = 0,
  onMoveArchiveGroup,
}: Props) {
  const editable = !readOnly && !disabled;
  const handoffVin = useAdminVinHandoff()?.vin ?? "";

  /** Katrai tabulai tāda pati rediģēšanas plūsma: rindas ar vismaz vienu tukšu rindu redzamībai. */
  function rowsOf<T>(rows: T[] | undefined, fallback: () => T): T[] {
    return rows && rows.length > 0 ? rows : [fallback()];
  }

  const setRows = <K extends keyof CcVinBlockState>(
    key: K,
    rows: CcVinBlockState[K],
  ) => {
    onChange({ ...value, [key]: rows });
  };

  const rowPdfOn = usePdfRowOnFn();
  /** Izslēgta grupa (specifikācija - noklusējumā OFF) - visa tabula pelēcīga, lai ieslēgtie rindu ķekši nemaldina (03.12 QA). */
  const servicesPdfOn = usePdfFieldOn(PDF_FIELD_GROUPS.ccServices);
  const specsPdfOn = usePdfFieldOn(PDF_FIELD_GROUPS.ccSpecs);
  const mileageRows = rowsOf(value.mileage, emptyCcVinMileageRow);
  const checkRows = rowsOf(value.checks, emptyCcVinCheckRow);
  const damageRows = rowsOf(value.damages, emptyCcVinDamageRow);
  const brandRows = rowsOf(value.brands, emptyCcVinRecordRow);
  const insuranceRows = rowsOf(value.insurance, emptyCcVinRecordRow);
  const titleRows = rowsOf(value.titles, emptyCcVinTitleRow);
  const saleRows = rowsOf(value.sales, emptyCcVinSaleRow);
  const serviceRows = rowsOf(value.services, emptyCcVinServiceRow);
  const specRows = rowsOf(value.specs, emptyCcVinSpecRow);

  const patchRow = <T,>(rows: T[], index: number, patch: Partial<T>): T[] => {
    const next = [...rows];
    next[index] = { ...next[index]!, ...patch };
    return next;
  };

  const dropRow = <T,>(rows: T[], index: number, fallback: () => T): T[] => {
    const next = rows.filter((_, i) => i !== index);
    return next.length > 0 ? next : [fallback()];
  };

  const odometerCount = mileageRows.filter(autoRecordsRowHasData).length;

  const clearOdometer = () => {
    onChange({ ...value, mileage: [emptyCcVinMileageRow()] });
  };

  const headerField = (
    label: string,
    field: "reportDate" | "attentionMarks" | "ownersCount",
    placeholder: string,
  ) => (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="inline-flex items-center gap-1 text-[9px] font-medium uppercase tracking-wide text-[var(--color-provin-muted)]">
        {label}
        <AdminPdfFieldToggle k={`cc_vin:${field}`} label={label} />
      </span>
      {readOnly ? (
        <span className="min-h-[24px] text-[11px] text-[var(--color-provin-muted)]">
          {value[field].trim() || "-"}
        </span>
      ) : (
        <input
          type="text"
          className={inp}
          value={value[field]}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(e) => onChange({ ...value, [field]: e.target.value })}
          aria-label={`${ARIA} - ${label}`}
        />
      )}
    </div>
  );

  const textCell = (
    index: number,
    fieldLabel: string,
    value_: string,
    onNext: (next: string) => void,
    opts?: {
      placeholder?: string;
      multiline?: boolean;
      numeric?: boolean;
      normalizeOnBlur?: (raw: string) => string;
    },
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
          placeholder={opts?.placeholder ?? colPlaceholder(fieldLabel)}
          onChange={(e) => onNext(e.target.value)}
          aria-label={`${ARIA} - ${fieldLabel} ${index + 1}`}
        />
      ) : (
        <input
          type="text"
          inputMode={opts?.numeric ? "numeric" : undefined}
          className={inp}
          value={value_}
          disabled={disabled}
          placeholder={opts?.placeholder ?? colPlaceholder(fieldLabel)}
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

  return (
    <AdminCollapsibleShell
      sessionId={sessionId}
      blockId="cc-vin"
      header={
        <AdminSourceBlockHeader
          blockKey="cc_vin"
          trafficFillLevel={trafficFillLevel}
          className="mb-0 shrink-0"
        />
      }
      headerActions={
        <AdminSourceBlockHeaderTools
          sourceLabel={CC_VIN_ADMIN_LABEL}
          readOnly={readOnly}
          disabled={disabled}
          onClear={() => onChange(emptyCcVinBlock())}
        >
          <AdminCcVinPhotoProbeButton vin={handoffVin} variant="quiet" />
          {sessionId && !readOnly ? <AdminOrderDropboxSync sessionId={sessionId} /> : null}
          <AdminPdfIncludeToggle
            checked={pdfInclude}
            onChange={onPdfIncludeChange}
          />
        </AdminSourceBlockHeaderTools>
      }
    >
      <div
        className={`flex h-full min-h-0 flex-col overflow-hidden ${trafficFillLevel ? "p-0" : "p-2"}`}
      >
        <div
          className={`min-h-0 flex-1 overflow-y-auto ${trafficFillLevel ? "px-2 pt-2" : ""}`}
        >
          {getSourceBlocks && applyPatchedBlocks ? (
            <AdminHistoryVendorPdfUpload
              target="cc_vin"
              sessionId={sessionId}
              disabled={disabled}
              readOnly={readOnly}
              getSourceBlocks={getSourceBlocks}
              applyPatchedBlocks={applyPatchedBlocks}
            />
          ) : null}

          <AdminThecarapiIngestBar
            orderVin={handoffVin}
            sessionId={sessionId}
            editable={editable}
            value={value}
            onChange={onChange}
          />
          <AdminThecarapiRecords vin={handoffVin} records={value.thecarapiRecords ?? []} />
          {sessionId ? <AdminAuctionTextTranslations sessionId={sessionId} editable={editable} /> : null}
          {sessionId ? (
            <AdminAuctionArchiveReportStrip
              sessionId={sessionId}
              customerEmail={customerEmail}
              b2bClient={b2bClient}
              bridge={archiveBridge}
              refreshKey={archiveRefreshKey}
            />
          ) : null}

          <div className="mb-1 flex flex-wrap items-end gap-2">
            {headerField("Atskaites datums", "reportDate", "13.07.2026")}
            {headerField("Atzīmes reģistros", "attentionMarks", "8/12")}
            {headerField("Īpašnieku skaits", "ownersCount", "4")}
          </div>

          <div className={subheadRow}><p className={subheadFlush}>
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.incidents} />
            {CC_VIN_SUBTITLES.checks}
          </p>
{editable ? (
            <button
              type="button"
              className={addBtnTop}
              onClick={() =>
                setRows("checks", [...checkRows, emptyCcVinCheckRow()])
              }
            >
              + Rinda
            </button>
          ) : null}</div>
          <div className={tableWrap}>
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[320px]`}>
              <thead className={rowsBlank(checkRows) ? "hidden" : undefined}>
                <tr className={headRow}>
                  <th className={cell}>Reģistrs</th>
                  <th className={`${cell} w-[130px]`}>Rezultāts</th>
                  <th className={`${cell} w-[92px]`}>Karogs</th>
                  {!readOnly ? (
                    <th className={`${cell} w-[28px]`} aria-label="Noņemt" />
                  ) : null}
                <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
              </thead>
              <tbody>
                {checkRows.map((row, i) => (
                  <tr
                    key={i}
                    className={`border-b border-slate-100 last:border-b-0${rowPdfOn(PDF_FIELD_ROWS.ccChecks, row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}
                  >
                    {textCell(i, "reģistrs", row.label, (next) =>
                      setRows(
                        "checks",
                        patchRow<CcVinCheckRow>(checkRows, i, { label: next }),
                      ),
                    )}
                    {textCell(i, "rezultāts", row.status, (next) =>
                      setRows(
                        "checks",
                        patchRow<CcVinCheckRow>(checkRows, i, { status: next }),
                      ),
                    )}
                    <td className={`${cell} align-top`}>
                      {readOnly ? (
                        <span
                          className={`text-[11px] font-medium ${
                            row.severity === "alert"
                              ? "text-red-700"
                              : "text-emerald-700"
                          }`}
                        >
                          {row.severity === "alert" ? "Sarkans" : "Tīrs"}
                        </span>
                      ) : (
                        <select
                          className={inp}
                          value={row.severity}
                          disabled={disabled}
                          onChange={(e) =>
                            setRows(
                              "checks",
                              patchRow<CcVinCheckRow>(checkRows, i, {
                                severity:
                                  e.target.value === "alert" ? "alert" : "ok",
                              }),
                            )
                          }
                          aria-label={`${ARIA} - karogs ${i + 1}`}
                        >
                          <option value="ok">Tīrs</option>
                          <option value="alert">Sarkans</option>
                        </select>
                      )}
                    </td>
                    {!readOnly ? (
                      <td className={`${cell} align-top`}>
                        {editable ? (
                          <AdminFieldResetButton
                            title="Nodzēst rindu"
                            aria-label={`${ARIA} - nodzēst pārbaudi ${i + 1}`}
                            onClick={() =>
                              setRows(
                                "checks",
                                dropRow(checkRows, i, emptyCcVinCheckRow),
                              )
                            }
                          />
                        ) : null}
                      </td>
                    ) : null}
                  <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={PDF_FIELD_ROWS.ccChecks} row={row} label={`${ARIA} rinda ${i + 1}`} />
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          

          <p className={subhead}>
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.mileage} />
            {CSDD_MILEAGE_UNIFIED_TITLE}
          </p>
          <AdminMileageRangeBar rows={mileageRows} />
          <div
            className={tableWrap}
            data-provin-mileage-table={PROVIN_MILEAGE_TABLE_DOM_KIND}
            data-provin-block="cc_vin"
          >
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[280px]`}>
              <thead>
                <tr className={headRow}>
                  <th
                    className={cell}
                    data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.datums}
                  >
                    Datums
                  </th>
                  <th
                    className={cell}
                    data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.odometrsKm}
                  >
                    Odometrs (km)
                  </th>
                  <th
                    className={cell}
                    data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.valsts}
                  >
                    Valsts
                  </th>
                  {!readOnly ? (
                    <th className={`${cell} w-[28px]`} aria-label="Noņemt" />
                  ) : null}
                <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
              </thead>
              <tbody>
                {mileageRows.map((row, i) => (
                  <tr
                    key={i}
                    className={`border-b border-slate-100 last:border-b-0${rowPdfOn(PDF_FIELD_ROWS.ccMileage, row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}
                  >
                    <td className={`${cell} align-top`}>
                      {readOnly ? (
                        <span
                          className="text-[var(--color-provin-muted)]"
                          data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.datums}
                          data-provin-block="cc_vin"
                          data-row-index={i}
                        >
                          {formatAutoRecordsDateForOutput(row.date).trim() ||
                            "-"}
                        </span>
                      ) : (
                        <input
                          type="text"
                          className={inp}
                          value={row.date}
                          disabled={disabled}
                          id={`cc_vin-${PROVIN_MILEAGE_TABLE_FIELD.datums}-${i}`}
                          name={`${PROVIN_MILEAGE_TABLE_FIELD.datums}[${i}]`}
                          data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.datums}
                          data-provin-block="cc_vin"
                          data-row-index={i}
                          onChange={(e) =>
                            setRows(
                              "mileage",
                              patchRow<AutoRecordsServiceRow>(mileageRows, i, {
                                date: e.target.value,
                              }),
                            )
                          }
                          aria-label={`${ARIA} datums ${i + 1}`}
                        />
                      )}
                    </td>
                    <td className={`${cell} align-top`}>
                      {readOnly ? (
                        <span
                          className="text-[var(--color-provin-muted)]"
                          data-provin-field={
                            PROVIN_MILEAGE_TABLE_FIELD.odometrsKm
                          }
                          data-provin-block="cc_vin"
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
                          id={`cc_vin-${PROVIN_MILEAGE_TABLE_FIELD.odometrsKm}-${i}`}
                          name={`${PROVIN_MILEAGE_TABLE_FIELD.odometrsKm}[${i}]`}
                          data-provin-field={
                            PROVIN_MILEAGE_TABLE_FIELD.odometrsKm
                          }
                          data-provin-block="cc_vin"
                          data-row-index={i}
                          onChange={(e) =>
                            setRows(
                              "mileage",
                              patchRow<AutoRecordsServiceRow>(mileageRows, i, {
                                odometer: normalizeAutoRecordsOdometer(
                                  e.target.value,
                                ),
                              }),
                            )
                          }
                          aria-label={`${ARIA} odometrs ${i + 1}`}
                        />
                      )}
                    </td>
                    <td className={`${cell} align-top`}>
                      {readOnly ? (
                        <CountryFlagWithCode
                          countryLabel={row.country.trim() || "-"}
                          data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.valsts}
                          data-provin-block="cc_vin"
                          data-row-index={i}
                        />
                      ) : (
                        <AdminCountryCombobox
                          className={inp}
                          value={row.country}
                          disabled={disabled}
                          id={`cc_vin-${PROVIN_MILEAGE_TABLE_FIELD.valsts}-${i}`}
                          name={`${PROVIN_MILEAGE_TABLE_FIELD.valsts}[${i}]`}
                          data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.valsts}
                          data-provin-block="cc_vin"
                          data-row-index={i}
                          onChange={(next) =>
                            setRows(
                              "mileage",
                              patchRow<AutoRecordsServiceRow>(mileageRows, i, {
                                country: next,
                              }),
                            )
                          }
                          aria-label={`${ARIA} valsts ${i + 1}`}
                        />
                      )}
                    </td>
                    {!readOnly ? (
                      <td className={`${cell} align-top`}>
                        {editable ? (
                          <AdminFieldResetButton
                            title="Nodzēst odometra rindu"
                            aria-label={`${ARIA} - nodzēst odometra rindu ${i + 1}`}
                            onClick={() =>
                              setRows(
                                "mileage",
                                dropRow(mileageRows, i, emptyCcVinMileageRow),
                              )
                            }
                          />
                        ) : null}
                      </td>
                    ) : null}
                  <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={PDF_FIELD_ROWS.ccMileage} row={row} label={`${ARIA} rinda ${i + 1}`} />
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editable ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:bg-slate-50"
                onClick={() =>
                  setRows("mileage", [...mileageRows, emptyCcVinMileageRow()])
                }
              >
                + Rinda
              </button>
              <AdminClearOdometerButton
                sourceLabel={ARIA}
                count={odometerCount}
                onClear={clearOdometer}
              />
            </div>
          ) : null}

          <div className={subheadRow}><p className={subheadFlush}>
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.incidents} />
            {CC_VIN_SUBTITLES.damages}
          </p>
{editable ? (
            <button
              type="button"
              className={addBtnTop}
              onClick={() =>
                setRows("damages", [...damageRows, emptyCcVinDamageRow()])
              }
            >
              + Rinda
            </button>
          ) : null}</div>
          <div className={tableWrap}>
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[420px]`}>
              <thead className={rowsBlank(damageRows) ? "hidden" : undefined}>
                <tr className={headRow}>
                  <th className={`${cell} `}>Datums</th>
                  <th className={`${cell} w-[110px]`}>Vieta / reģions</th>
                  <th className={`${cell} w-[92px]`}>Summa</th>
                  <th className={cell}>Bojājums</th>
                  {!readOnly ? (
                    <th className={`${cell} w-[28px]`} aria-label="Noņemt" />
                  ) : null}
                <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
              </thead>
              <tbody>
                {damageRows.map((row, i) => (
                  <tr
                    key={i}
                    className={`border-b border-slate-100 last:border-b-0${rowPdfOn(PDF_FIELD_ROWS.ccDamages, row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}
                  >
                    {textCell(
                      i,
                      "bojājuma datums",
                      row.date,
                      (next) =>
                        setRows(
                          "damages",
                          patchRow<CcVinDamageRow>(damageRows, i, {
                            date: next,
                          }),
                        ),
                      { placeholder: "06.08.2020" },
                    )}
                    {textCell(i, "bojājuma vieta", row.region, (next) =>
                      setRows(
                        "damages",
                        patchRow<CcVinDamageRow>(damageRows, i, {
                          region: next,
                        }),
                      ),
                    )}
                    {textCell(
                      i,
                      "bojājuma summa",
                      row.amount,
                      (next) =>
                        setRows(
                          "damages",
                          patchRow<CcVinDamageRow>(damageRows, i, {
                            amount: next,
                          }),
                        ),
                      { placeholder: "11 410 €", normalizeOnBlur: displayUsdAsEur },
                    )}
                    {textCell(
                      i,
                      "bojājuma apraksts",
                      row.description,
                      (next) =>
                        setRows(
                          "damages",
                          patchRow<CcVinDamageRow>(damageRows, i, {
                            description: next,
                          }),
                        ),
                      { multiline: true, placeholder: "Priekšpuses bojājums" },
                    )}
                    {!readOnly ? (
                      <td className={`${cell} align-top`}>
                        {editable ? (
                          <AdminFieldResetButton
                            title="Nodzēst rindu"
                            aria-label={`${ARIA} - nodzēst bojājumu ${i + 1}`}
                            onClick={() =>
                              setRows(
                                "damages",
                                dropRow(damageRows, i, emptyCcVinDamageRow),
                              )
                            }
                          />
                        ) : null}
                      </td>
                    ) : null}
                  <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={PDF_FIELD_ROWS.ccDamages} row={row} label={`${ARIA} rinda ${i + 1}`} />
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          

          {(
            [
              [
                "brands",
                CC_VIN_SUBTITLES.brands,
                brandRows,
                "Atzīme (total loss, salvage…)",
              ],
              [
                "insurance",
                CC_VIN_SUBTITLES.insurance,
                insuranceRows,
                "Uzņēmums / reģistrs",
              ],
            ] as const
          ).map(([key, title, rows, labelHead]) => (
            <div key={key}>
              <div className={subheadRow}><p className={subheadFlush}>
                <AdminProvinLucide icon={SUBHEADING_LUCIDE.incidents} />
                {title}
              </p>
{editable ? (
                <button
                  type="button"
                  className={addBtnTop}
                  onClick={() => setRows(key, [...rows, emptyCcVinRecordRow()])}
                >
                  + Rinda
                </button>
              ) : null}</div>
              <div className={tableWrap}>
                <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[380px]`}>
                  <thead className={rowsBlank(rows) ? "hidden" : undefined}>
                    <tr className={headRow}>
                      <th className={`${cell} `}>Datums</th>
                      <th className={`${cell} w-[170px]`}>{labelHead}</th>
                      <th className={cell}>Detaļas</th>
                      {!readOnly ? (
                        <th
                          className={`${cell} w-[28px]`}
                          aria-label="Noņemt"
                        />
                      ) : null}
                    <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, i) => (
                      <tr
                        key={i}
                        className={`border-b border-slate-100 last:border-b-0${rowPdfOn(`cc_vin:${key}`, row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}
                      >
                        {textCell(i, `${key} datums`, row.date, (next) =>
                          setRows(
                            key,
                            patchRow<CcVinRecordRow>(rows, i, { date: next }),
                          ),
                        )}
                        {textCell(i, `${key} nosaukums`, row.label, (next) =>
                          setRows(
                            key,
                            patchRow<CcVinRecordRow>(rows, i, { label: next }),
                          ),
                        )}
                        {textCell(
                          i,
                          `${key} detaļas`,
                          row.detail,
                          (next) =>
                            setRows(
                              key,
                              patchRow<CcVinRecordRow>(rows, i, {
                                detail: next,
                              }),
                            ),
                          { multiline: true },
                        )}
                        {!readOnly ? (
                          <td className={`${cell} align-top`}>
                            {editable ? (
                              <AdminFieldResetButton
                                title="Nodzēst rindu"
                                aria-label={`${ARIA} - nodzēst ierakstu ${i + 1}`}
                                onClick={() =>
                                  setRows(
                                    key,
                                    dropRow(rows, i, emptyCcVinRecordRow),
                                  )
                                }
                              />
                            ) : null}
                          </td>
                        ) : null}
                      <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={`cc_vin:${key}`} row={row} label={`${ARIA} rinda ${i + 1}`} />
</td>
                  </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              
            </div>
          ))}

          <div className={subheadRow}><p className={subheadFlush}>
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.incidents} />
            {CC_VIN_SUBTITLES.titles}
          </p>
{editable ? (
            <button
              type="button"
              className={addBtnTop}
              onClick={() =>
                setRows("titles", [...titleRows, emptyCcVinTitleRow()])
              }
            >
              + Rinda
            </button>
          ) : null}</div>
          <div className={tableWrap}>
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[380px]`}>
              <thead className={rowsBlank(titleRows) ? "hidden" : undefined}>
                <tr className={headRow}>
                  <th className={`${cell} `}>Datums</th>
                  <th className={`${cell} `}>Reģions</th>
                  <th className={`${cell} w-[92px]`}>Odometrs (km)</th>
                  <th className={cell}>Piezīme</th>
                  {!readOnly ? (
                    <th className={`${cell} w-[28px]`} aria-label="Noņemt" />
                  ) : null}
                <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
              </thead>
              <tbody>
                {titleRows.map((row, i) => (
                  <tr
                    key={i}
                    className={`border-b border-slate-100 last:border-b-0${rowPdfOn(PDF_FIELD_ROWS.ccTitles, row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}
                  >
                    {textCell(i, "title datums", row.date, (next) =>
                      setRows(
                        "titles",
                        patchRow<CcVinTitleRow>(titleRows, i, { date: next }),
                      ),
                    )}
                    {textCell(i, "title reģions", row.region, (next) =>
                      setRows(
                        "titles",
                        patchRow<CcVinTitleRow>(titleRows, i, { region: next }),
                      ),
                    )}
                    {textCell(
                      i,
                      "title odometrs",
                      row.odometer,
                      (next) =>
                        setRows(
                          "titles",
                          patchRow<CcVinTitleRow>(titleRows, i, {
                            odometer: normalizeAutoRecordsOdometer(next),
                          }),
                        ),
                      { numeric: true },
                    )}
                    {textCell(
                      i,
                      "title piezīme",
                      row.note,
                      (next) =>
                        setRows(
                          "titles",
                          patchRow<CcVinTitleRow>(titleRows, i, { note: next }),
                        ),
                      { multiline: true },
                    )}
                    {!readOnly ? (
                      <td className={`${cell} align-top`}>
                        {editable ? (
                          <AdminFieldResetButton
                            title="Nodzēst rindu"
                            aria-label={`${ARIA} - nodzēst īpašumtiesības ${i + 1}`}
                            onClick={() =>
                              setRows(
                                "titles",
                                dropRow(titleRows, i, emptyCcVinTitleRow),
                              )
                            }
                          />
                        ) : null}
                      </td>
                    ) : null}
                  <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={PDF_FIELD_ROWS.ccTitles} row={row} label={`${ARIA} rinda ${i + 1}`} />
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          

          <div className={subheadRow}><p className={subheadFlush}>
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.incidents} />
            {CC_VIN_SUBTITLES.sales}
          </p>
{editable ? (
            <button
              type="button"
              className={addBtnTop}
              onClick={() =>
                setRows("sales", [...saleRows, emptyCcVinSaleRow()])
              }
            >
              + Rinda
            </button>
          ) : null}</div>
          <div className={tableWrap}>
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[460px]`}>
              <thead className={rowsBlank(saleRows) ? "hidden" : undefined}>
                <tr className={headRow}>
                  <th className={`${cell} `}>Datums</th>
                  <th className={cell}>Vieta / izsole</th>
                  <th className={`${cell} w-[92px]`}>Odometrs (km)</th>
                  <th className={`${cell} w-[96px]`}>Cena</th>
                  <th className={`${cell} w-[96px]`}>Statuss</th>
                  {!readOnly ? (
                    <th className={`${cell} w-[28px]`} aria-label="Noņemt" />
                  ) : null}
                <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
              </thead>
              <tbody>
                {saleRows.map((row, i) => (
                  <tr
                    key={i}
                    className={`border-b border-slate-100 last:border-b-0${rowPdfOn(PDF_FIELD_ROWS.ccSales, row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}
                  >
                    {textCell(i, "pārdošanas datums", row.date, (next) =>
                      setRows(
                        "sales",
                        patchRow<CcVinSaleRow>(saleRows, i, { date: next }),
                      ),
                    )}
                    {textCell(i, "pārdošanas vieta", row.venue, (next) =>
                      setRows(
                        "sales",
                        patchRow<CcVinSaleRow>(saleRows, i, { venue: next }),
                      ),
                    )}
                    {textCell(
                      i,
                      "pārdošanas odometrs",
                      row.odometer,
                      (next) =>
                        setRows(
                          "sales",
                          patchRow<CcVinSaleRow>(saleRows, i, {
                            odometer: next,
                          }),
                        ),
                      { numeric: true },
                    )}
                    {textCell(
                      i,
                      "pārdošanas cena",
                      row.price,
                      (next) =>
                        setRows(
                          "sales",
                          patchRow<CcVinSaleRow>(saleRows, i, { price: next }),
                        ),
                      { placeholder: "7 662 EUR", normalizeOnBlur: displayUsdAsEur },
                    )}
                    {textCell(
                      i,
                      "pārdošanas statuss",
                      row.status,
                      (next) =>
                        setRows(
                          "sales",
                          patchRow<CcVinSaleRow>(saleRows, i, { status: next }),
                        ),
                      { placeholder: "Pārdots" },
                    )}
                    {!readOnly ? (
                      <td className={`${cell} align-top`}>
                        {editable ? (
                          <AdminFieldResetButton
                            title="Nodzēst rindu"
                            aria-label={`${ARIA} - nodzēst pārdošanu ${i + 1}`}
                            onClick={() =>
                              setRows(
                                "sales",
                                dropRow(saleRows, i, emptyCcVinSaleRow),
                              )
                            }
                          />
                        ) : null}
                      </td>
                    ) : null}
                  <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={PDF_FIELD_ROWS.ccSales} row={row} label={`${ARIA} rinda ${i + 1}`} />
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          

          <div className={subheadRow}><p className={subheadFlush}>
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.serviceWorks} />
            {CC_VIN_SUBTITLES.services}
            <AdminPdfFieldToggle k={PDF_FIELD_GROUPS.ccServices} label={CC_VIN_SUBTITLES.services} />
          </p>
{editable ? (
            <button
              type="button"
              className={addBtnTop}
              onClick={() => setRows("services", [...serviceRows, emptyCcVinServiceRow()])}
            >
              + Rinda
            </button>
          ) : null}</div>
          <div className={`${tableWrap}${servicesPdfOn ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}>
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[460px]`}>
              <thead className={rowsBlank(serviceRows) ? "hidden" : undefined}>
                <tr className={headRow}>
                  <th className={`${cell} w-[104px]`}>Datums</th>
                  <th className={`${cell} w-[92px]`}>Odometrs (km)</th>
                  <th className={cell}>Veiktie darbi un detaļas</th>
                  {!readOnly ? (
                    <th className={`${cell} w-[28px]`} aria-label="Noņemt" />
                  ) : null}
                <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
              </thead>
              <tbody>
                {serviceRows.map((row, i) => (
                  <tr key={i} className={`border-b border-slate-100 last:border-b-0${rowPdfOn(PDF_FIELD_ROWS.ccServices, row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}>
                    {textCell(i, "servisa datums", row.date, (next) =>
                      setRows("services", patchRow<CcVinServiceRow>(serviceRows, i, { date: next })),
                    )}
                    {textCell(
                      i,
                      "servisa odometrs",
                      row.odometer,
                      (next) => setRows("services", patchRow<CcVinServiceRow>(serviceRows, i, { odometer: next })),
                      { numeric: true },
                    )}
                    {textCell(
                      i,
                      "servisa darbi",
                      row.description,
                      (next) => setRows("services", patchRow<CcVinServiceRow>(serviceRows, i, { description: next })),
                      { multiline: true },
                    )}
                    {!readOnly ? (
                      <td className={`${cell} align-top`}>
                        {editable ? (
                          <AdminFieldResetButton
                            title="Nodzēst rindu"
                            aria-label={`${ARIA} - nodzēst servisa ierakstu ${i + 1}`}
                            onClick={() => setRows("services", dropRow(serviceRows, i, emptyCcVinServiceRow))}
                          />
                        ) : null}
                      </td>
                    ) : null}
                  <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={PDF_FIELD_ROWS.ccServices} row={row} label={`${ARIA} rinda ${i + 1}`} />
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          

          <div className={subheadRow}><p className={subheadFlush}>
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.listingHistory} />
            {CC_VIN_SUBTITLES.specs}
            <AdminPdfFieldToggle k={PDF_FIELD_GROUPS.ccSpecs} label={CC_VIN_SUBTITLES.specs} />
          </p>
{editable ? (
            <button
              type="button"
              className={addBtnTop}
              onClick={() => setRows("specs", [...specRows, emptyCcVinSpecRow()])}
            >
              + Rinda
            </button>
          ) : null}</div>
          <div className={`${tableWrap}${specsPdfOn ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}>
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[360px]`}>
              <thead>
                <tr className={headRow}>
                  <th className={`${cell} w-[40%]`}>Lauks</th>
                  <th className={cell}>Vērtība</th>
                  {!readOnly ? (
                    <th className={`${cell} w-[28px]`} aria-label="Noņemt" />
                  ) : null}
                <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
              </thead>
              <tbody>
                {specRows.map((row, i) => (
                  <tr key={i} className={`border-b border-slate-100 last:border-b-0${rowPdfOn(PDF_FIELD_ROWS.ccSpecs, row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}>
                    {textCell(i, "citu datu lauks", row.label, (next) =>
                      setRows("specs", patchRow<CcVinSpecRow>(specRows, i, { label: next })),
                    )}
                    {textCell(i, "citu datu vērtība", row.value, (next) =>
                      setRows("specs", patchRow<CcVinSpecRow>(specRows, i, { value: next })),
                    )}
                    {!readOnly ? (
                      <td className={`${cell} align-top`}>
                        {editable ? (
                          <AdminFieldResetButton
                            title="Nodzēst rindu"
                            aria-label={`${ARIA} - nodzēst citu datu rindu ${i + 1}`}
                            onClick={() => setRows("specs", dropRow(specRows, i, emptyCcVinSpecRow))}
                          />
                        ) : null}
                      </td>
                    ) : null}
                  <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={PDF_FIELD_ROWS.ccSpecs} row={row} label={`${ARIA} rinda ${i + 1}`} />
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          

          <p className={subhead}>
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.serviceWorks} />
            {CC_VIN_SUBTITLES.services}
          </p>
          <div className={tableWrap}>
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[460px]`}>
              <thead>
                <tr className={headRow}>
                  <th className={`${cell} w-[92px]`}>Datums</th>
                  <th className={`${cell} w-[92px]`}>Odometrs (km)</th>
                  <th className={cell}>Veiktie darbi un detaļas</th>
                  {!readOnly ? (
                    <th className={`${cell} w-[28px]`} aria-label="Noņemt" />
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {serviceRows.map((row, i) => (
                  <tr key={i} className="border-b border-slate-100 last:border-b-0">
                    {textCell(i, "servisa datums", row.date, (next) =>
                      setRows("services", patchRow<CcVinServiceRow>(serviceRows, i, { date: next })),
                    )}
                    {textCell(
                      i,
                      "servisa odometrs",
                      row.odometer,
                      (next) => setRows("services", patchRow<CcVinServiceRow>(serviceRows, i, { odometer: next })),
                      { numeric: true },
                    )}
                    {textCell(
                      i,
                      "servisa darbi",
                      row.description,
                      (next) => setRows("services", patchRow<CcVinServiceRow>(serviceRows, i, { description: next })),
                      { multiline: true },
                    )}
                    {!readOnly ? (
                      <td className={`${cell} align-top`}>
                        {editable ? (
                          <AdminFieldResetButton
                            title="Nodzēst rindu"
                            aria-label={`${ARIA} - nodzēst servisa ierakstu ${i + 1}`}
                            onClick={() => setRows("services", dropRow(serviceRows, i, emptyCcVinServiceRow))}
                          />
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editable ? (
            <button
              type="button"
              className={addBtnTop}
              onClick={() => setRows("services", [...serviceRows, emptyCcVinServiceRow()])}
            >
              + Rinda
            </button>
          ) : null}

          <p className={subhead}>
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.listingHistory} />
            {CC_VIN_SUBTITLES.specs}
          </p>
          <div className={tableWrap}>
            <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[360px]`}>
              <thead>
                <tr className={headRow}>
                  <th className={`${cell} w-[40%]`}>Lauks</th>
                  <th className={cell}>Vērtība</th>
                  {!readOnly ? (
                    <th className={`${cell} w-[28px]`} aria-label="Noņemt" />
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {specRows.map((row, i) => (
                  <tr key={i} className="border-b border-slate-100 last:border-b-0">
                    {textCell(i, "citu datu lauks", row.label, (next) =>
                      setRows("specs", patchRow<CcVinSpecRow>(specRows, i, { label: next })),
                    )}
                    {textCell(i, "citu datu vērtība", row.value, (next) =>
                      setRows("specs", patchRow<CcVinSpecRow>(specRows, i, { value: next })),
                    )}
                    {!readOnly ? (
                      <td className={`${cell} align-top`}>
                        {editable ? (
                          <AdminFieldResetButton
                            title="Nodzēst rindu"
                            aria-label={`${ARIA} - nodzēst citu datu rindu ${i + 1}`}
                            onClick={() => setRows("specs", dropRow(specRows, i, emptyCcVinSpecRow))}
                          />
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editable ? (
            <button
              type="button"
              className={addBtnTop}
              onClick={() => setRows("specs", [...specRows, emptyCcVinSpecRow()])}
            >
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
              onPolished={(next) =>
                onChange({ ...value, rawUnprocessedData: next })
              }
              disabled={disabled}
            >
              <textarea
                className="mb-2 w-full min-h-[72px] resize-y rounded-lg border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] leading-snug text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-provin-accent)]/20"
                rows={3}
                value={value.rawUnprocessedData}
                disabled={disabled}
                placeholder="Ielīmē atskaites tekstu, ja PDF nav pieejams…"
                onChange={(e) =>
                  onChange({ ...value, rawUnprocessedData: e.target.value })
                }
                aria-label={`${ARIA} - neapstrādātie dati`}
              />
            </AdminAiPolishTextareaShell>
          )}
        </div>

        <div
          className={`mt-auto w-full min-w-0 shrink-0 pt-2 ${trafficFillLevel ? "px-2 pb-2" : ""}`}
        >
          {sessionId && onPhotoGroupsStructuralCommit ? (
            <AdminListingAnalysisPhotos
              sessionId={sessionId}
              photoGroups={value.photoGroups ?? []}
              disabled={readOnly || !!disabled || !photosPersistenceEnabled}
              onPhotoGroupsStructuralCommit={(next) =>
                onPhotoGroupsStructuralCommit(next)
              }
              apiBasePath="/api/admin/cc-vin-photo"
              maxPhotos={CC_VIN_MAX_PHOTOS}
              emptyGroup={emptyCcVinPhotoGroup}
              sectionTitle="Fotogrāfijas (PDF)"
              hidePhotoWatermarks={value.hidePhotoWatermarks === true}
              onHidePhotoWatermarksChange={(next) =>
                onChange({ ...value, hidePhotoWatermarks: next })
              }
              renderGroupExtra={(group) => (
                <AdminArchivePhotoGroupBar
                  group={group}
                  disabled={readOnly || !!disabled || !photosPersistenceEnabled}
                  moveLabel="Uz sludinājuma vēsturi"
                  onMove={onMoveArchiveGroup}
                  onGroupChange={(next) =>
                    void onPhotoGroupsStructuralCommit(
                      (value.photoGroups ?? []).map((g) => (g.id === next.id ? { ...g, ...next } : g)),
                    )
                  }
                />
              )}
            />
          ) : null}
          {!readOnly && !disabled ? (
            <div className="mb-1.5 flex flex-wrap items-center gap-1">
              <span className="text-[9px] font-medium uppercase tracking-wide text-[var(--color-provin-muted)]">
                Šabloni
              </span>
              <button
                type="button"
                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:border-[var(--color-provin-accent)]/40 hover:bg-slate-50"
                title={CC_VIN_AUCTION_CHECK_HEADING}
                onClick={() =>
                  onChange({
                    ...value,
                    comments: applyCcVinAuctionCheckTemplate(value.comments),
                  })
                }
              >
                {CC_VIN_AUCTION_CHECK_HEADING}
              </button>
              {SHARED_SOURCE_COMMENT_TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:border-[var(--color-provin-accent)]/40 hover:bg-slate-50"
                  title={template.text}
                  onClick={() =>
                    onChange({
                      ...value,
                      comments: applySourceCommentTemplate(value.comments, template.text),
                    })
                  }
                >
                  {template.label}
                </button>
              ))}
            </div>
          ) : null}
          <AdminSourceCommentField
            value={value.comments}
            onChange={(next) => onChange({ ...value, comments: next })}
            readOnly={readOnly}
            disabled={disabled}
            compact
            ai={aiComment}
            readonlyClassName="min-h-[36px] rounded-lg border border-slate-200/90 bg-white px-2 py-1.5 text-[11px] text-[var(--color-provin-muted)]"
            pdfKey="cc_vin:comments"
            aria-label={`${CC_VIN_ADMIN_LABEL} - komentāri`}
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
