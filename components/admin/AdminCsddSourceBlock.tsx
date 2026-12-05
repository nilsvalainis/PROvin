"use client";

import { AdminCsddBlokiPanel } from "@/components/admin/AdminCsddBlokiPanel";
import type { CsddPdfBlokKey, CsddPdfBlokiFlags } from "@/lib/pdf-visibility";
import { AdminMileageRangeBar } from "@/components/admin/AdminMileageRangeBar";
import { useEffect, useMemo, useRef } from "react";
import { CountryFlagWithCode } from "@/components/admin/CountryFlagWithCode";
import { AdminSourceBlockHeader } from "@/components/admin/AdminSourceBlockHeader";
import { AdminSourceBlockPhotos } from "@/components/admin/AdminSourceBlockPhotos";
import type { SourceBlockPhotoGroup } from "@/lib/source-block-photo-types";
import { AdminProvinLucide } from "@/components/admin/AdminProvinLucide";
import type { CsddFormFields, CsddMileageRow } from "@/lib/admin-source-blocks";
import {
  CSDD_FORM_STRUCTURED_FIELDS,
  CSDD_MILEAGE_COUNTRY_UNKNOWN_LABEL,
  CSDD_MILEAGE_UNIFIED_TITLE,
  CSDD_PREVIOUS_INSPECTION_TITLE,
  CSDD_TECHNICAL_INSPECTION_HISTORY_TITLE,
  emptyCsddFields,
  emptyCsddMileageRow,
  finalizeMileageHistory,
  LISTING_ANALYSIS_COMMENT_LABEL,
  PROVIN_MILEAGE_TABLE_DOM_KIND,
  PROVIN_MILEAGE_TABLE_FIELD,
  sourcePdfChecklistHasAny,
  SOURCE_BLOCK_LABELS,
} from "@/lib/admin-source-blocks";
import { AdminAutoGrowField, longValueSpanClass } from "@/components/admin/AdminAutoGrowField";
import { AdminSourcePdfChecklist } from "@/components/admin/AdminSourcePdfChecklist";
import {
  AdminCsddInspectionHistoryTable,
  AdminCsddPreviousInspectionBlock,
} from "@/components/admin/AdminCsddInspectionHistoryTable";
import { previousInspectionBlockHasData, resolveCsddInspectionDisplay } from "@/lib/csdd-extended-parse";
import { AdminCsddPdfUpload } from "@/components/admin/AdminCsddPdfUpload";
import { AdminEcsddAutoPanel } from "@/components/admin/AdminEcsddAutoPanel";
import { AdminCsddPaidReportButton } from "@/components/admin/AdminCsddPaidReportButton";
import { AdminCsddTechFetchButton } from "@/components/admin/AdminCsddTechFetchButton";
import {
  applyCsddPasteToForm,
  applyCsddPdfImportToForm,
  backfillCsddExtendedFromRaw,
  parseCsddPaste,
} from "@/lib/csdd-paste-parse";
import { normalizeCalendarDateForDateInput } from "@/lib/date-riga";
import {
  acceptCsddConflictValue,
  csddApiValueFor,
  csddFieldIsApiLocked,
  isCsddApiLockedKey,
  restoreCsddApiValue,
  setCsddFieldManually,
} from "@/lib/csdd-field-lock";
import { buildCsddOwnerMileageBlockHtml, OWNER_MILEAGE_BLOCK_ADMIN_CSS } from "@/lib/owner-mileage-block-html";
import { ownerMileageReadingsFromUnifiedRows, type OwnerMileageCountryRecord } from "@/lib/owner-mileage-periods";
import type { UnifiedMileageRow } from "@/lib/unified-mileage";
import type { TrafficFillLevel } from "@/lib/admin-block-traffic-status";
import { SUBHEADING_LUCIDE } from "@/lib/admin-lucide-registry";
import {
  assessLvVignette,
  getLvVignetteFieldUiFlag,
  getNextInspectionDateUiFlag,
  getInsuranceValidUntilUiFlag,
  getParticulateMatterUiFlag,
  getVinMismatchUiFlag,
  insuranceValidUntilFlagTitle,
  VIN_MISMATCH_FLAG_TITLE,
  type CsddFieldUiFlag,
} from "@/lib/csdd-ui-flags";
import { AdminSourceBlockHeaderTools } from "@/components/admin/AdminClearSourceBlockButton";
import { AdminPdfIncludeToggle } from "@/components/admin/AdminPdfIncludeToggle";
import { AdminPdfFieldToggle, PDF_ROW_OFF_CLASS, usePdfRowOnFn } from "@/components/admin/AdminPdfFieldToggle";
import { PDF_FIELD_GROUPS, PDF_FIELD_ROWS } from "@/lib/pdf-field-toggles-apply";
import { AdminCollapsibleShell } from "@/components/admin/AdminCollapsibleShell";
import { AdminAiPolishTextareaShell } from "@/components/admin/AdminAiPolishTextareaShell";
import {
  AdminSourceCommentField,
  type AdminAiSourceCommentSlot,
} from "@/components/admin/AdminSourceCommentField";
import { AdminAiContextRawField } from "@/components/admin/AdminAiContextRawField";
import { AdminCountryCombobox } from "@/components/admin/AdminCountryCombobox";
import { AdminClearOdometerButton } from "@/components/admin/AdminClearOdometerButton";
import { AdminFieldResetButton } from "@/components/admin/AdminFieldResetButton";
import {
  clearCsddOdometerReadings,
  countCsddOdometerReadings,
} from "@/lib/admin-clear-odometer-readings";
import { dropOrResetRow } from "@/lib/admin-drop-or-reset-row";
import { ADMIN_SOURCE_DATA_TABLE_CLASS, ADMIN_SOURCE_TABLE_WRAP_CLASS } from "@/lib/admin-source-data-table";
import { CSDD_COMMENT_TEMPLATES, applyCsddCommentTemplate } from "@/lib/admin-csdd-comment-presets";
import { AlertTriangle, Lock } from "lucide-react";
import { collectCsddFirstRegistrationWarnings } from "@/lib/csdd-first-registration-guard";

const inp =
  "min-w-0 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/25";

const inpAlertInner =
  "min-w-0 w-full flex-1 rounded border-0 bg-transparent px-0 py-0 text-[11px] text-[var(--color-apple-text)] focus:outline-none focus:ring-0";

/** Maigs fons, neitrāla apmale (kā `inp`); krāsainā kontūra nav — brīdinājumu rāda ikona kreisajā pusē. */
function csddAlertFrameClass(flag: Exclude<CsddFieldUiFlag, "none">): string {
  if (flag === "red") {
    return "rounded-lg border-l-2 border-l-[#FF4D4D] bg-[#FF4D4D]/[0.04] px-3 py-1.5 shadow-[0_2px_16px_rgba(15,23,42,0.06)]";
  }
  return "rounded-lg border-l-2 border-l-[#FFC107] bg-[#FFC107]/[0.04] px-3 py-1.5 shadow-[0_2px_16px_rgba(15,23,42,0.06)]";
}

function FieldAlertTriangleIcon({ flag }: { flag: Exclude<CsddFieldUiFlag, "none"> }) {
  const cls = flag === "red" ? "text-[#FF4D4D]" : "text-[#FFC107]";
  return (
    <span className="inline-flex shrink-0 items-center self-center" aria-hidden>
      <AlertTriangle className={`h-4 w-4 ${cls} [stroke-width:1.5]`} strokeWidth={1.5} />
    </span>
  );
}

const dateKeys = new Set<keyof CsddFormFields>([
  "firstRegistration",
  "firstRegistrationLatvia",
  "nextInspectionDate",
  "prevInspectionDate",
  "insuranceValidUntil",
]);

/** e.csdd „Civiltiesiskā apdrošināšana: Nav” - teksts, ko datuma ievade nerādītu. */
function isNonDateOctaValue(key: keyof CsddFormFields, value: string): boolean {
  const v = value.trim();
  return key === "insuranceValidUntil" && v !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(v);
}

/** `type=date` value: ISO vai vecais DD.MM.GGGG → YYYY-MM-DD; glabāto string nemaina. */
function csddDateInputValue(key: keyof CsddFormFields, strVal: string): string {
  if (isNonDateOctaValue(key, strVal)) return strVal;
  return normalizeCalendarDateForDateInput(strVal);
}

const CONFLICT_SOURCE_LABEL = { pdf: "PDF", raw: "RAW", manual: "Iepriekš laukā" } as const;

/** API bloķēta lauka žetons + konflikta rinda ar „Pieņemt PDF vērtību” / „Atjaunot API”. */
function CsddApiFieldMeta({
  value,
  fieldKey,
  readOnly,
  disabled,
  onChange,
}: {
  value: CsddFormFields;
  fieldKey: keyof CsddFormFields;
  readOnly: boolean;
  disabled?: boolean;
  onChange: (next: CsddFormFields) => void;
}) {
  if (!value.registry || !isCsddApiLockedKey(fieldKey)) return null;
  const apiVal = csddApiValueFor(value, fieldKey);
  if (!apiVal) return null;
  const locked = csddFieldIsApiLocked(value, fieldKey);
  const conflict = value.conflicts?.[fieldKey];
  // 03.12 (audits nr. 2): «CSDD API» zīme ir lauka etiķetes rindā (CsddApiBadge) - zem lauka tikai konflikts / atbloķēts stāvoklis.
  if (locked && !conflict) return null;
  const current = String(value[fieldKey] ?? "").trim();
  const btn =
    "rounded border border-slate-300 bg-white px-1.5 py-0 text-[9px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";
  return (
    <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-1 text-[9px]">
      {locked ? null : (
        <span
          className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1 py-0 font-medium text-slate-600 ring-1 ring-slate-200"
          title={`CSDD API vērtība: ${apiVal}`}
        >
          Manuāli mainīts{current !== apiVal ? ` · API: ${apiVal}` : ""}
        </span>
      )}
      {conflict ? (
        <span
          className="inline-flex min-w-0 items-center gap-0.5 rounded bg-amber-50 px-1 py-0 text-amber-900 ring-1 ring-amber-200"
          title={`${CONFLICT_SOURCE_LABEL[conflict.source]} vērtība atšķiras no CSDD API: ${conflict.value}`}
          data-csdd-conflict={fieldKey}
        >
          <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-[#FFC107]" aria-hidden />
          <span className="truncate">
            {CONFLICT_SOURCE_LABEL[conflict.source]}: {conflict.value}
          </span>
        </span>
      ) : null}
      {!readOnly && conflict ? (
        <button
          type="button"
          className={btn}
          disabled={disabled}
          onClick={() => onChange(acceptCsddConflictValue(value, fieldKey))}
        >
          Pieņemt PDF vērtību
        </button>
      ) : null}
      {!readOnly && !locked ? (
        <button
          type="button"
          className={btn}
          disabled={disabled}
          onClick={() => onChange(restoreCsddApiValue(value, fieldKey))}
        >
          Atjaunot API
        </button>
      ) : null}
    </div>
  );
}

/** «CSDD API» zīme lauka etiķetes rindā (neitrāls teksts, statuss ar fonu). */
function CsddApiBadge({ value, fieldKey, inField = false }: { value: CsddFormFields; fieldKey: keyof CsddFormFields; inField?: boolean }) {
  if (!value.registry || !csddFieldIsApiLocked(value, fieldKey)) return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-50 px-1 py-0 text-[9px] font-medium text-slate-700 ring-1 ring-emerald-200${inField ? " pointer-events-none absolute right-1.5 top-1.5" : ""}`}
      title="Vērtība no CSDD reģistra (API). RAW un PDF to nepārraksta."
      data-csdd-api-badge={fieldKey}
    >
      <Lock className="h-2.5 w-2.5" aria-hidden /> API
    </span>
  );
}

type Props = {
  value: CsddFormFields;
  readOnly: boolean;
  disabled?: boolean;
  onChange: (next: CsddFormFields) => void;
  trafficFillLevel?: TrafficFillLevel;
  pdfIncludeBlock: boolean;
  onPdfIncludeBlockChange: (next: boolean) => void;
  pdfIncludeMileageTable: boolean;
  onPdfIncludeMileageTableChange: (next: boolean) => void;
  /** e.csdd papildu bloku PDF ķekši (noklusējums izslēgts). Bez tiem sadaļa tiek rādīta bez ķekšiem. */
  pdfBloki?: CsddPdfBlokiFlags;
  onPdfBlokiChange?: (key: CsddPdfBlokKey, next: boolean) => void;
  sessionId: string;
  /** Pasūtījuma VIN vai numurzīme, ja CSDD bloka reģistrācijas numurs vēl tukšs. */
  orderVin?: string;
  /** localStorage atslēgai — noklusējums `csdd`. */
  collapseBlockId?: string;
  aiComment?: AdminAiSourceCommentSlot;
  photosPersistenceEnabled?: boolean;
  onPhotoGroupsStructuralCommit?: (next: SourceBlockPhotoGroup[]) => void;
  /** Citu avotu datumi FR1 pārbaudei (pasaules pirmā reģistrācija pret agrāko ierakstu). */
  otherRecordDates?: string[];
  /** e.csdd automātika (tikai pasūtījumiem, ne konsultācijām). */
  ecsddAuto?: boolean;
  /** Visu avotu nobraukuma rindas blokam «Īpašnieki un nobraukums» (ja nav - tikai CSDD rādījumi). */
  ownerMileageRows?: UnifiedMileageRow[];
  /** Datēti ieraksti ar valsti - ārvalstu perioda valstij (26.11). */
  ownerMileageCountryRecords?: OwnerMileageCountryRecord[];
};

const mileCell = "px-1.5 py-0.5";

export function AdminCsddSourceBlock({
  value,
  readOnly,
  disabled,
  onChange,
  trafficFillLevel,
  pdfIncludeBlock,
  onPdfIncludeBlockChange,
  pdfIncludeMileageTable,
  onPdfIncludeMileageTableChange,
  pdfBloki,
  onPdfBlokiChange,
  sessionId,
  orderVin = "",
  collapseBlockId = "csdd",
  aiComment,
  photosPersistenceEnabled = false,
  onPhotoGroupsStructuralCommit,
  otherRecordDates,
  ecsddAuto = false,
  ownerMileageRows,
  ownerMileageCountryRecords,
}: Props) {
  const ownerMileageHtml = useMemo(() => {
    const html = buildCsddOwnerMileageBlockHtml(
      value,
      ownerMileageRows ? ownerMileageReadingsFromUnifiedRows(ownerMileageRows) : undefined,
      { responsive: true, countryRecords: ownerMileageCountryRecords },
    );
    return html ? `<style>${OWNER_MILEAGE_BLOCK_ADMIN_CSS}</style>${html}` : "";
  }, [value, ownerMileageRows, ownerMileageCountryRecords]);
  const firstRegWarnings = useMemo(
    () => collectCsddFirstRegistrationWarnings({ csdd: value, otherRecordDates }),
    [value, otherRecordDates],
  );
  const setField = (key: keyof CsddFormFields, v: string) => {
    onChange(setCsddFieldManually(value, key, v));
  };

  const handleRawInput = (raw: string) => {
    const parsed = parseCsddPaste(raw);
    onChange(applyCsddPasteToForm(value, raw, parsed));
  };

  const backfillAttemptedRef = useRef<string>("");
  useEffect(() => {
    const raw = value.rawUnprocessedData.trim();
    if (!raw || backfillAttemptedRef.current === raw) return;
    const backfilled = backfillCsddExtendedFromRaw(value);
    backfillAttemptedRef.current = raw;
    if (
      backfilled.previousRegistrationCountry !== value.previousRegistrationCountry ||
      backfilled.ownerCountLatvia !== value.ownerCountLatvia ||
      backfilled.vin !== value.vin ||
      backfilled.modelYear !== value.modelYear ||
      backfilled.fuelType !== value.fuelType ||
      backfilled.insuranceValidUntil !== value.insuranceValidUntil ||
      backfilled.ownerRegistrationEvents.length !== value.ownerRegistrationEvents.length ||
      backfilled.technicalInspectionHistory.length !== value.technicalInspectionHistory.length ||
      backfilled.technicalInspectionHistory.some(
        (r, i) => (r.defects?.length ?? 0) !== (value.technicalInspectionHistory[i]?.defects?.length ?? 0),
      ) ||
      previousInspectionBlockHasData(backfilled.prevInspectionBlock) !==
        previousInspectionBlockHasData(value.prevInspectionBlock)
    ) {
      onChange(backfilled);
    }
  }, [value.rawUnprocessedData, value, onChange]);

  // Viena apskate nav divreiz, secība jaunākā augšā (tas pats PDF).
  const taDisplay = resolveCsddInspectionDisplay(
    value.prevInspectionBlock,
    value.technicalInspectionHistory,
    value.prevInspectionDate,
    { mileageHistory: value.mileageHistory, nextInspectionDateIso: value.nextInspectionDate },
  );
  const taRows = taDisplay.historyRows;
  const hasPrevInspection = taDisplay.showPrevBlock;
  const rowPdfOn = usePdfRowOnFn();
  const mileageRows =
    value.mileageHistory.length > 0 ? value.mileageHistory : [emptyCsddMileageRow()];

  const setMileage = (index: number, patch: Partial<CsddMileageRow>) => {
    const base = value.mileageHistory.length > 0 ? [...value.mileageHistory] : [emptyCsddMileageRow()];
    const row = base[index] ?? emptyCsddMileageRow();
    base[index] = { ...row, ...patch };
    onChange({ ...value, mileageHistory: finalizeMileageHistory(base) });
  };

  const addMileageRow = () => {
    const base =
      value.mileageHistory.length > 0 ? value.mileageHistory : [emptyCsddMileageRow()];
    onChange({
      ...value,
      mileageHistory: finalizeMileageHistory([...base, emptyCsddMileageRow()]),
    });
  };

  const removeMileageRow = (index: number) => {
    const base = value.mileageHistory.length > 0 ? value.mileageHistory : [emptyCsddMileageRow()];
    onChange({
      ...value,
      mileageHistory: finalizeMileageHistory(dropOrResetRow(base, index, emptyCsddMileageRow)),
    });
  };

  return (
    <AdminCollapsibleShell
      sessionId={sessionId}
      blockId={collapseBlockId}
      header={
        <AdminSourceBlockHeader
          blockKey="csdd"
          trafficFillLevel={trafficFillLevel}
          className={trafficFillLevel ? "mb-0" : "mb-0"}
        />
      }
      headerActions={
        <AdminSourceBlockHeaderTools
          sourceLabel={SOURCE_BLOCK_LABELS.csdd}
          readOnly={readOnly}
          disabled={disabled}
          onClear={() => onChange(emptyCsddFields())}
        >
          <AdminPdfIncludeToggle checked={pdfIncludeBlock} onChange={onPdfIncludeBlockChange} />
        </AdminSourceBlockHeaderTools>
      }
    >
      <div className={trafficFillLevel ? "space-y-2 p-2" : "space-y-2 p-2"}>
      {!readOnly ? (
        <AdminCsddTechFetchButton
          sessionId={sessionId}
          value={value}
          orderVin={orderVin}
          disabled={disabled}
          onChange={onChange}
        />
      ) : null}
      {ecsddAuto ? (
        <AdminEcsddAutoPanel
          sessionId={sessionId}
          orderVin={orderVin}
          value={value}
          disabled={disabled}
          readOnly={readOnly}
          onApplyRaw={handleRawInput}
        />
      ) : null}
      {ecsddAuto && !readOnly ? (
        <AdminCsddPaidReportButton
          sessionId={sessionId}
          orderVin={orderVin}
          value={value}
          disabled={disabled}
          onChange={onChange}
        />
      ) : null}
      {!readOnly ? (
        <AdminCsddPdfUpload
          sessionId={sessionId}
          disabled={disabled}
          readOnly={readOnly}
          onImported={({ rawUnprocessedData, fields }) => {
            onChange(applyCsddPdfImportToForm(value, fields, rawUnprocessedData));
          }}
        />
      ) : null}
      <div className="mb-2 min-w-0">
        <div className="mb-0.5 flex items-center gap-1">
        <label
          className="block text-[10px] font-medium text-[var(--color-provin-muted)]"
          htmlFor="csdd_raw_data"
        >
          CSDD Neapstrādātie dati (Paste here)
        </label>
        {!readOnly ? (
          <AdminFieldResetButton
            disabled={disabled || !value.rawUnprocessedData.trim()}
            title="Nodzēst RAW"
            onClick={() => onChange({ ...value, rawUnprocessedData: "" })}
          />
        ) : null}
        </div>
        {readOnly ? (
          <div className="max-h-[480px] min-h-[120px] overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200/90 bg-slate-100 px-2 py-1.5 text-[11px] text-[var(--color-provin-muted)]">
            {value.rawUnprocessedData.trim() ? (
              value.rawUnprocessedData
            ) : (
              <span className="text-slate-400">-</span>
            )}
          </div>
        ) : (
          <AdminAiPolishTextareaShell
            value={value.rawUnprocessedData}
            onPolished={(next) => handleRawInput(next)}
            showReset={false}
            disabled={disabled}
          >
            <textarea
              id="csdd_raw_data"
              className="w-full min-h-[240px] max-h-[480px] resize-y rounded-lg border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] leading-snug text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-provin-accent)]/20"
              rows={12}
              value={value.rawUnprocessedData}
              disabled={disabled}
              placeholder="Ielīmē šeit visu tekstu no CSDD…"
              onChange={(e) => handleRawInput(e.target.value)}
              aria-label="CSDD neapstrādātie dati"
            />
          </AdminAiPolishTextareaShell>
        )}
      </div>

      {value.rawUnprocessedData.trim() ? (
        <AdminCsddBlokiPanel value={value} flags={pdfBloki} onFlagChange={onPdfBlokiChange} />
      ) : null}

      {firstRegWarnings.length > 0 ? (
        <div
          className="mb-2 rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-[10px] leading-snug text-amber-900"
          role="status"
          data-csdd-first-reg-warnings=""
        >
          <p className="font-medium uppercase tracking-wide">Pirmās reģistrācijas brīdinājumi</p>
          <ul className="mt-1 list-disc pl-4">
            {firstRegWarnings.map((w) => (
              <li key={`${w.id}-${w.message.slice(0, 40)}`}>
                <span className="font-semibold">{w.id}</span> {w.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* 03.12 (audits nr. 2, A): tehniskie dati 4 kolonnās (šaurā blokā - 2); «CSDD API» zīme etiķetes rindā. */}
      <div className="@container">
      <div className="grid grid-cols-2 gap-2 @xl:grid-cols-4">
        {CSDD_FORM_STRUCTURED_FIELDS.map(({ key, label }) => {
          const strVal = typeof value[key] === "string" ? (value[key] as string) : String(value[key] ?? "");
          const vignette = assessLvVignette({
            vehicleType: value.vehicleType,
            grossMassKg: value.grossMassKg,
            seatCount: value.seatCount,
          });
          const isVignetteField =
            key === "vehicleType" || key === "grossMassKg" || key === "seatCount";
          const isFirstRegField = key === "firstRegistration" || key === "firstRegistrationLatvia";
          const isFlagField =
            key === "particulateMatter" ||
            key === "nextInspectionDate" ||
            key === "insuranceValidUntil" ||
            key === "vin" ||
            isVignetteField ||
            isFirstRegField;
          let flag: CsddFieldUiFlag = "none";
          let flagTitle = "";
          if (key === "particulateMatter") {
            flag = getParticulateMatterUiFlag(strVal);
            if (flag === "red") flagTitle = "Brīdinājums: vērtība virs 1 000 000.";
            else if (flag === "yellow") flagTitle = "Brīdinājums: vērtība virs 100 000.";
          } else if (key === "nextInspectionDate") {
            flag = getNextInspectionDateUiFlag(strVal);
            if (flag === "red")
              flagTitle =
                "Brīdinājums: apskates datums nokavēts vai līdz tam mazāk par 30 dienām.";
            else if (flag === "yellow") flagTitle = "Brīdinājums: līdz apskatei mazāk par 90 dienām.";
          } else if (key === "insuranceValidUntil") {
            flag = getInsuranceValidUntilUiFlag(strVal);
            flagTitle = insuranceValidUntilFlagTitle(flag);
          } else if (key === "vin") {
            flag = getVinMismatchUiFlag(strVal, orderVin);
            if (flag !== "none") flagTitle = `${VIN_MISMATCH_FLAG_TITLE} Pasūtījumā: ${String(orderVin ?? "").trim().toUpperCase()}`;
          } else if (isVignetteField) {
            flag = getLvVignetteFieldUiFlag(vignette, key, strVal);
            if (flag === "yellow") {
              flagTitle = key === "seatCount" ? vignette.seatWarningTitle : vignette.warningTitle;
            }
          } else if (isFirstRegField && firstRegWarnings.length > 0) {
            flag = "yellow";
            flagTitle = firstRegWarnings.map((w) => w.message).join(" ");
          }
          const showFlag = isFlagField && flag !== "none";

          const isOwnerCountField = key === "ownerCountLatvia";

          return (
            <div key={key} className={`min-w-0 ${isOwnerCountField ? "col-span-full" : longValueSpanClass(strVal, 4)}`}>
              {isFlagField && showFlag ? (
                <div
                  className="flex min-w-0 items-center gap-2"
                  title={flagTitle || undefined}
                  role="group"
                  aria-label={flagTitle || label}
                >
                  <FieldAlertTriangleIcon flag={flag === "red" ? "red" : "yellow"} />
                  <div
                    className={`min-w-0 flex-1 ${csddAlertFrameClass(flag === "red" ? "red" : "yellow")}`}
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-normal text-[var(--color-provin-muted)]">
                        {label}
                        <AdminPdfFieldToggle k={`csdd:${key}`} label={label} />
                        <CsddApiBadge value={value} fieldKey={key} />
                      </span>
                      {/* Min. platums: šaurā kolonnā datums pārnesas jaunā rindā, nevis saspiežas līdz «0:» (03.12 QA). */}
                      <div className="min-w-[8.5rem] flex-1">
                        {readOnly ? (
                          <div className="min-h-[20px] whitespace-pre-wrap text-[11px] text-[var(--color-apple-text)]">
                            {strVal.trim() ? strVal : <span className="text-slate-400">-</span>}
                          </div>
                        ) : dateKeys.has(key) && !isNonDateOctaValue(key, strVal) ? (
                          <input
                            type="date"
                            className={inpAlertInner}
                            value={csddDateInputValue(key, strVal)}
                            disabled={disabled}
                            onChange={(e) => setField(key, e.target.value)}
                            aria-label={label}
                          />
                        ) : (
                          <AdminAutoGrowField
                            className={inpAlertInner}
                            value={strVal}
                            disabled={disabled}
                            onChange={(v) => setField(key, v)}
                            aria-label={label}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="mb-0.5 flex items-center gap-1">
                    <label className="block text-[10px] font-medium text-[var(--color-provin-muted)]">{label}</label>
                    <AdminPdfFieldToggle k={`csdd:${key}`} label={label} />
                    {isOwnerCountField ? (
                      <span className="ml-2 inline-flex items-center gap-1 text-[10px] text-[var(--color-provin-muted)]">
                        Īpašnieki un nobraukums
                        <AdminPdfFieldToggle k={PDF_FIELD_GROUPS.csddOwners} label="Īpašnieki un nobraukums" />
                      </span>
                    ) : null}
                  </div>
                  {readOnly ? (
                    <>
                      <div className="min-h-[28px] whitespace-pre-wrap rounded-md border border-slate-200/90 bg-white px-2 py-1 text-[11px] text-[var(--color-provin-muted)]">
                        {strVal.trim() ? strVal : <span className="text-slate-400">-</span>}
                      </div>
                      {isOwnerCountField && ownerMileageHtml ? (
                    <div
                      className="provin-csdd-owner-chart mt-2"
                      data-owner-mileage-admin=""
                      dangerouslySetInnerHTML={{ __html: ownerMileageHtml }}
                    />
                  ) : null}
                    </>
                  ) : dateKeys.has(key) && !isNonDateOctaValue(key, strVal) ? (
                    <div className="relative">
                      <input
                        type="date"
                        className={`${inp}${csddFieldIsApiLocked(value, key) ? " pr-10" : ""}`}
                        value={csddDateInputValue(key, strVal)}
                        disabled={disabled}
                        onChange={(e) => setField(key, e.target.value)}
                        aria-label={label}
                      />
                      <CsddApiBadge value={value} fieldKey={key} inField />
                    </div>
                  ) : (
                    <div className="relative">
                      <AdminAutoGrowField
                        className={`${inp}${csddFieldIsApiLocked(value, key) ? " pr-10" : ""}`}
                        value={strVal}
                        disabled={disabled}
                        onChange={(v) => setField(key, v)}
                        aria-label={label}
                      />
                      <CsddApiBadge value={value} fieldKey={key} inField />
                    </div>
                  )}
                  {isOwnerCountField && ownerMileageHtml ? (
                    <div
                      className="provin-csdd-owner-chart mt-2"
                      data-owner-mileage-admin=""
                      dangerouslySetInnerHTML={{ __html: ownerMileageHtml }}
                    />
                  ) : null}
                </>
              )}
              <CsddApiFieldMeta
                value={value}
                fieldKey={key}
                readOnly={readOnly}
                disabled={disabled}
                onChange={onChange}
              />
            </div>
          );
        })}
      </div>
      </div>

      <div className="mt-3 border-t border-slate-200/80 pt-2">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-wide text-slate-500">
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.mileage} />
            {CSDD_MILEAGE_UNIFIED_TITLE}
          </p>
          <AdminPdfIncludeToggle checked={pdfIncludeMileageTable} onChange={onPdfIncludeMileageTableChange} />
        </div>
        <AdminMileageRangeBar rows={mileageRows} />
        <div
          className={ADMIN_SOURCE_TABLE_WRAP_CLASS}
          data-provin-mileage-table={PROVIN_MILEAGE_TABLE_DOM_KIND}
          data-provin-block="csdd"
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
              {mileageRows.map((row, i) => (
                <tr
                  key={i}
                  className={`border-b border-slate-100 last:border-b-0${rowPdfOn(PDF_FIELD_ROWS.csddMileage, row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}
                >
                  <td className={`${mileCell} align-top`}>
                    {readOnly ? (
                      <span
                        className="text-[var(--color-provin-muted)]"
                        data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.datums}
                        data-provin-block="csdd"
                        data-row-index={i}
                      >
                        {row.date.trim() || "-"}
                      </span>
                    ) : (
                      <input
                        type="text"
                        className={inp}
                        value={row.date}
                        disabled={disabled}
                        id={`csdd-${PROVIN_MILEAGE_TABLE_FIELD.datums}-${i}`}
                        name={`${PROVIN_MILEAGE_TABLE_FIELD.datums}[${i}]`}
                        data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.datums}
                        data-provin-block="csdd"
                        data-row-index={i}
                        onChange={(e) => setMileage(i, { date: e.target.value })}
                        aria-label={`Nobraukuma datums rinda ${i + 1}`}
                      />
                    )}
                  </td>
                  <td className={`${mileCell} align-top`}>
                    {readOnly ? (
                      <span
                        className="text-[var(--color-provin-muted)]"
                        data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.odometrsKm}
                        data-provin-block="csdd"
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
                        id={`csdd-${PROVIN_MILEAGE_TABLE_FIELD.odometrsKm}-${i}`}
                        name={`${PROVIN_MILEAGE_TABLE_FIELD.odometrsKm}[${i}]`}
                        data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.odometrsKm}
                        data-provin-block="csdd"
                        data-row-index={i}
                        onChange={(e) => setMileage(i, { odometer: e.target.value })}
                        aria-label={`Odometrs rinda ${i + 1}`}
                      />
                    )}
                  </td>
                  <td className={`${mileCell} align-top`}>
                    {readOnly ? (
                      <CountryFlagWithCode
                        countryLabel={row.country.trim() || CSDD_MILEAGE_COUNTRY_UNKNOWN_LABEL}
                        data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.valsts}
                        data-provin-block="csdd"
                        data-row-index={i}
                      />
                    ) : (
                      <AdminCountryCombobox
                        className={inp}
                        value={row.country}
                        disabled={disabled}
                        id={`csdd-${PROVIN_MILEAGE_TABLE_FIELD.valsts}-${i}`}
                        name={`${PROVIN_MILEAGE_TABLE_FIELD.valsts}[${i}]`}
                        data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.valsts}
                        data-provin-block="csdd"
                        data-row-index={i}
                        onChange={(next) => setMileage(i, { country: next })}
                        aria-label={`Valsts rinda ${i + 1}`}
                      />
                    )}
                  </td>
                  {!readOnly ? (
                    <td className={`${mileCell} align-top`}>
                      <AdminFieldResetButton
                        disabled={disabled}
                        title="Nodzēst odometra rindu"
                        aria-label={`Nodzēst odometra rindu ${i + 1}`}
                        onClick={() => removeMileageRow(i)}
                      />
                    </td>
                  ) : null}
                  <td className={`${mileCell} align-middle`}>
                    <AdminPdfFieldToggle rowPrefix={PDF_FIELD_ROWS.csddMileage} row={row} label={`Nobraukuma rinda ${i + 1}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!readOnly && !disabled && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:bg-slate-50"
              onClick={addMileageRow}
            >
              + Rinda
            </button>
            <AdminClearOdometerButton
              sourceLabel={SOURCE_BLOCK_LABELS.csdd}
              count={countCsddOdometerReadings(value)}
              onClear={() => onChange(clearCsddOdometerReadings(value))}
            />
          </div>
        )}
      </div>

      <div className="mt-3 border-t border-slate-200/80 pt-2">
        <p className="mb-1.5 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wide text-slate-500">
          <AdminProvinLucide icon={SUBHEADING_LUCIDE.mileage} />
          {CSDD_PREVIOUS_INSPECTION_TITLE}
          <AdminPdfFieldToggle k={PDF_FIELD_GROUPS.csddPrevInspection} label={CSDD_PREVIOUS_INSPECTION_TITLE} />
        </p>
        {hasPrevInspection ? (
          <AdminCsddPreviousInspectionBlock
            block={value.prevInspectionBlock}
            prevInspectionDateIso={value.prevInspectionDate}
            display={taDisplay}
          />
        ) : !readOnly && !disabled ? null : (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/80 px-2 py-2 text-[10px] text-slate-400">
            Ielīmē pilnu CSDD raw tekstu - iepriekšējās apskates bloks (defektu tabula) aizpildīsies
            automātiski.
          </p>
        )}
      </div>

      <div className="mt-3 border-t border-slate-200/80 pt-2">
        <p className="mb-1.5 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wide text-slate-500">
          <AdminProvinLucide icon={SUBHEADING_LUCIDE.mileage} />
          {CSDD_TECHNICAL_INSPECTION_HISTORY_TITLE}
          <AdminPdfFieldToggle k={PDF_FIELD_GROUPS.csddTaHistory} label={CSDD_TECHNICAL_INSPECTION_HISTORY_TITLE} />
        </p>
        {taRows.length > 0 ? (
          <AdminCsddInspectionHistoryTable rows={taRows} />
        ) : !readOnly && !disabled ? null : (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/80 px-2 py-2 text-[10px] text-slate-400">
            Ielīmē pilnu CSDD raw tekstu - tehnisko apskašu tabula (pa gadiem, katrs aizrādījums atsevišķā rindā)
            aizpildīsies automātiski.
          </p>
        )}
      </div>

      <div className={`mt-2 w-full min-w-0 shrink-0 border-t border-slate-200/80 pt-2`}>
        <AdminSourcePdfChecklist
          idPrefix="csdd"
          value={value.pdfChecklist}
          readOnly={readOnly}
          disabled={disabled}
          onChange={(next) =>
            onChange({
              ...value,
              pdfChecklist: sourcePdfChecklistHasAny(next) ? next : undefined,
            })
          }
        />
        {sessionId && onPhotoGroupsStructuralCommit ? (
          <AdminSourceBlockPhotos
            sessionId={sessionId}
            photoGroups={value.photoGroups ?? []}
            disabled={readOnly || !!disabled || !photosPersistenceEnabled}
            onCommit={onPhotoGroupsStructuralCommit}
            hidePhotoWatermarks={value.hidePhotoWatermarks === true}
            onHidePhotoWatermarksChange={(next) => onChange({ ...value, hidePhotoWatermarks: next })}
          />
        ) : null}
        {!readOnly && !disabled ? (
          <div className="mb-1.5 flex flex-wrap items-center gap-1">
            <span className="text-[9px] font-medium uppercase tracking-wide text-[var(--color-provin-muted)]">
              Šabloni
            </span>
            {CSDD_COMMENT_TEMPLATES.map((template) => (
              <button
                key={template.id}
                type="button"
                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:border-[var(--color-provin-accent)]/40 hover:bg-slate-50"
                title={template.text}
                onClick={() =>
                  onChange({
                    ...value,
                    comments: applyCsddCommentTemplate(value.comments, template.text),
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
          pdfKey="csdd:comments"
          aria-label={`CSDD - ${LISTING_ANALYSIS_COMMENT_LABEL}`}
        />
        <AdminAiContextRawField
          value={value.aiContextRaw}
          onChange={(next) => onChange({ ...value, aiContextRaw: next })}
          readOnly={readOnly}
          disabled={disabled}
          ariaLabel="CSDD - AI papildu konteksts"
        />
      </div>
      </div>
    </AdminCollapsibleShell>
  );
}
