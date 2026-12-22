"use client";

import { adminErrorLv } from "@/lib/admin-error-lv";
import { decodeVinLocal } from "@/lib/vin-scan/vin-decode";
import { AdminDealerPhotos, type DealerPhotosUpdater } from "@/components/admin/AdminDealerPhotos";
import type { DealerPhotoGallery } from "@/lib/dealer-photos";
import { useEffect, useMemo, useRef, useState } from "react";
import { AdminMileageRangeBar } from "@/components/admin/AdminMileageRangeBar";
import { inferServiceWorkCountries } from "@/lib/service-works-country";
import type { CountryTimelineEntry } from "@/lib/vehicle-country-timeline";
import {
  AdminSourceCommentField,
  type AdminAiSourceCommentSlot,
} from "@/components/admin/AdminSourceCommentField";
import { AdminAiContextRawField } from "@/components/admin/AdminAiContextRawField";
import { AdminAiPolishTextareaShell } from "@/components/admin/AdminAiPolishTextareaShell";
import { AdminSourceBlockHeader } from "@/components/admin/AdminSourceBlockHeader";
import type {
  AutoRecordsBlockState,
  AutoRecordsServiceWorkRow,
  WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import type { CopilotSourceKey } from "@/lib/admin-copilot-types";
import { AdminHistoryVendorPdfUpload } from "@/components/admin/AdminHistoryVendorPdfUpload";
import { AdminDealerDataJobStrip } from "@/components/admin/AdminDealerDataJobStrip";
import type { DealerSendBridge } from "@/components/admin/AdminDealerSendDialog";
import { AdminOneautoIngestBar } from "@/components/admin/AdminOneautoIngestBar";
import { AdminOneautoServiceSchedulePanel } from "@/components/admin/AdminOneautoServiceSchedulePanel";
import { oneautoServiceScheduleFromResults } from "@/lib/oneauto-service-schedule";
import { AdminSpeckrCompactBar } from "@/components/admin/AdminSpeckrCompactBar";
import {
  autoRecordsServiceWorkRowHasData,
  emptyAutoRecordsServiceWorkRow,
  mergeAutoRecordsServiceWorkRow,
  parseDealerNarrativeServiceWorks,
} from "@/lib/auto-records-service-works";
import {
  DEALER_MILEAGE_TABLE_EMPTY_VISITS_WARNING,
  dealerMileageTableEmptyButVisitsHaveOdometer,
} from "@/lib/unified-mileage";
import {
  PROVIN_MILEAGE_TABLE_DOM_KIND,
  emptyAutoRecordsBlock,
  emptyAutoRecordsServiceRow,
  SOURCE_BLOCK_LABELS,
  sourcePdfChecklistHasAny,
} from "@/lib/admin-source-blocks";
import { AdminSourcePdfChecklist } from "@/components/admin/AdminSourcePdfChecklist";
import {
  looksLikeOfficialDealerServiceNarrative,
  parseAutoRecordsPaste,
  parseOfficialDealerServiceNarrativePaste,
  sortAutoRecordsDescending,
} from "@/lib/auto-records-paste-parse";
import {
  emptyOutvinDealerReport,
  outvinDealerReportHasContent,
  outvinVehicleInfoHasData,
  type OutvinVehicleInfo,
} from "@/lib/outvin-dealer-types";
import {
  applyOneautoFetchedToAutoRecords,
  canFillAutoRecordsFromSavedOneauto,
  fillAutoRecordsFromSavedOneauto,
} from "@/lib/oneauto-ingest-apply";
import { registryModelCandidates } from "@/lib/oneauto-decoder-trust";
import { emptyOneautoIngest } from "@/lib/oneauto-to-auto-records";
import { AdminOutvinDealerReportFields } from "@/components/admin/AdminOutvinDealerReportFields";
import { parseOutvinVehicleInfoFromAutoRecordsText } from "@/lib/auto-records-vehicle-info-parse";
import type { TrafficFillLevel } from "@/lib/admin-block-traffic-status";
import { AdminSourceBlockHeaderTools } from "@/components/admin/AdminClearSourceBlockButton";
import { AdminPdfIncludeToggle } from "@/components/admin/AdminPdfIncludeToggle";
import { usePdfKeysToggle } from "@/components/admin/AdminPdfFieldToggle";
import { PDF_FIELD_ROWS } from "@/lib/pdf-field-toggles-apply";
import { pdfRowKey } from "@/lib/pdf-field-toggles";
import { AdminOilChangeIntervalEditor } from "@/components/admin/AdminOilChangeIntervalEditor";
import { AdminCollapsibleShell } from "@/components/admin/AdminCollapsibleShell";
import { AdminListingAnalysisPhotos } from "@/components/admin/AdminListingAnalysisPhotos";
import {
  AUTO_RECORDS_MAX_PHOTOS,
  emptyAutoRecordsPhotoGroup,
} from "@/lib/auto-records-photo-types";
import { AdminClearOdometerButton } from "@/components/admin/AdminClearOdometerButton";
import { AdminFieldResetButton } from "@/components/admin/AdminFieldResetButton";
import {
  clearAutoRecordsOdometerReadings,
  countAutoRecordsOdometerReadings,
} from "@/lib/admin-clear-odometer-readings";
import { clearAutoRecordsEquipment } from "@/lib/outvin-admin-sync";
import { extractDealerFactsFromServiceWorks } from "@/lib/admin-ai-dealer-facts";
import {
  AdminDealerVisitsTable,
  type DealerVisitPdfControl,
  type DealerVisitRowMeta,
} from "@/components/admin/AdminDealerVisitsTable";
import { useAdminMobileViewport } from "@/components/admin/useAdminMobileViewport";
import {
  addDealerVisit,
  applyDealerVisitPatch,
  buildDealerVisitRows,
  dealerVisitEntryErrors,
  deleteDealerVisitRow,
  type DealerVisitViewRow,
  type DealerVisitsState,
} from "@/lib/dealer-visits-view";
import { AdminDealerMajorWorksEditor } from "@/components/admin/AdminDealerMajorWorksEditor";
import type { DealerMajorWorkOverride } from "@/lib/dealer-major-works-overrides";
import type { TechnicalRiskMap } from "@/lib/admin-ai-technical-risk-map-types";
import {
  collectDealerAdminWarnings,
  countUntranslatedDealerWorkRows,
  dealerFactComponentLabels,
  dealerFactForWorkRow,
  dealerWorkRowNeedsLvTranslation,
  originalDealerWorksForRow,
} from "@/lib/dealer-admin-service-rows";

const DEALER_ARIA = "Oficiālā dīlera dati";

/** Automātiskā tulkojuma mēģinājumi vienam nepārtulkoto rindu kopumam (lapas dzīves laikā, arī pēc pārmontēšanas). */
export const DEALER_AUTO_TRANSLATE_MAX_TRIES = 2;
const dealerAutoTranslateTriesBySession = new Map<string, Map<string, number>>();
function dealerAutoTranslateTries(sessionId: string, sig: string): number {
  return dealerAutoTranslateTriesBySession.get(sessionId)?.get(sig) ?? 0;
}
function bumpDealerAutoTranslateTries(sessionId: string, sig: string): void {
  let m = dealerAutoTranslateTriesBySession.get(sessionId);
  if (!m) {
    m = new Map();
    dealerAutoTranslateTriesBySession.set(sessionId, m);
  }
  m.set(sig, (m.get(sig) ?? 0) + 1);
}


type Props = {
  value: AutoRecordsBlockState;
  readOnly: boolean;
  disabled?: boolean;
  onChange: (next: AutoRecordsBlockState) => void;
  trafficFillLevel?: TrafficFillLevel;
  sessionId: string;
  /** OneAuto licences 9. p.: RU/BY klients - OneAuto joslas pogas atslēgtas. */
  oneautoRegionBlocked?: "RU" | "BY" | null;
  orderVin?: string;
  customerEmail?: string | null;
  /** Stripe cs_* sesijām true - manuāliem refund nerāda. */
  canDealerRefund?: boolean;
  walletRefund?: boolean;
  onGenerateDealerPdf?: () => void;
  onGenerateDealerPdfEn?: () => void;
  onGenerateDealerPdfRu?: () => void;
  onGenerateDealerPdfDe?: () => void;
  pdfLangLock?: "lv" | "en" | "ru" | "de" | null;
  onUnlockPdfLang?: () => void;
  b2bClient?: boolean;
  reportLang?: string | null;
  walletProduct?: string | null;
  dealerPdfProgressKey?: string | null;
  dealerPdfProgressPct?: number | null;
  /** Dīlera «Sūtīt klientam»: servera PDF + sūtīšana no pasūtījuma darba zonas. */
  dealerSend?: DealerSendBridge | null;
  /** Copilot dīlera PDF aģentam vajag visus avotu blokus (valstu noteikšanai). */
  getSourceBlocks?: () => WorkspaceSourceBlocks;
  applyPatchedBlocks?: (
    patched: Partial<WorkspaceSourceBlocks>,
    changedKeys: CopilotSourceKey[],
  ) => void;
  pdfInclude: boolean;
  onPdfIncludeChange: (next: boolean) => void;
  pdfIncludeOil?: boolean;
  onPdfIncludeOilChange?: (next: boolean) => void;
  pdfIncludeEquipment?: boolean;
  onPdfIncludeEquipmentChange?: (next: boolean) => void;
  /** OneAuto servisa laika līnija klienta PDF (`pdfVisibility.oneauto`). */
  pdfIncludeOneauto?: boolean;
  onPdfIncludeOneautoChange?: (next: boolean) => void;
  aiComment?: AdminAiSourceCommentSlot;
  aiServiceHistory?: AdminAiSourceCommentSlot;
  aiOilChangeInterval?: AdminAiSourceCommentSlot;
  photosPersistenceEnabled?: boolean;
  onAutoRecordsPhotoGroupsStructuralCommit?: (
    next: AutoRecordsBlockState["photoGroups"],
  ) => void | Promise<void>;
  /** Tehnisko risku teksts / karte: DF1/DF2/L14/L15. Tukšs, ja audita nav. */
  techRiskText?: string | null;
  techRiskMap?: TechnicalRiskMap | null;
  dealerMajorWorkOverrides?: DealerMajorWorkOverride[];
  onDealerMajorWorkOverridesChange?: (next: DealerMajorWorkOverride[]) => void;
  /** Dīlera atskaites foto (tikai dīlera pasūtījumiem): galeriju saraksts + saglabāšana. */
  getDealerPhotoGalleries?: () => DealerPhotoGallery[];
  onDealerPhotosCommit?: (update: DealerPhotosUpdater, uploadedIds?: string[]) => void | Promise<void>;
  /** Citu avotu valstu laika josla: vizītei bez valsts rāda secināto valsti (nesaglabā). */
  countryEvidence?: CountryTimelineEntry[];
};

export function AdminAutoRecordsSourceBlock({
  value,
  readOnly,
  disabled,
  onChange,
  trafficFillLevel,
  sessionId,
  oneautoRegionBlocked = null,
  orderVin = "",
  customerEmail = null,
  canDealerRefund = false,
  walletRefund = false,
  onGenerateDealerPdf,
  onGenerateDealerPdfEn,
  onGenerateDealerPdfRu,
  onGenerateDealerPdfDe,
  pdfLangLock = null,
  onUnlockPdfLang,
  b2bClient = false,
  reportLang = null,
  walletProduct = null,
  dealerPdfProgressKey = null,
  dealerPdfProgressPct = null,
  dealerSend = null,
  getSourceBlocks,
  applyPatchedBlocks,
  pdfInclude,
  onPdfIncludeChange,
  pdfIncludeOil = true,
  onPdfIncludeOilChange,
  pdfIncludeEquipment = true,
  pdfIncludeOneauto,
  onPdfIncludeOneautoChange,
  onPdfIncludeEquipmentChange,
  aiComment,
  aiServiceHistory,
  aiOilChangeInterval,
  photosPersistenceEnabled = false,
  onAutoRecordsPhotoGroupsStructuralCommit,
  techRiskText = null,
  techRiskMap = null,
  dealerMajorWorkOverrides = [],
  onDealerMajorWorkOverridesChange,
  getDealerPhotoGalleries,
  onDealerPhotosCommit,
  countryEvidence,
}: Props) {
  const mergeVehicleInfoFromText = (raw: string, base: AutoRecordsBlockState): AutoRecordsBlockState => {
    const patch = parseOutvinVehicleInfoFromAutoRecordsText(raw);
    if (!Object.values(patch).some((v) => typeof v === "string" && v.trim())) return base;
    const reportBase = base.outvinReport ?? emptyOutvinDealerReport();
    const nextVehicleInfo: OutvinVehicleInfo = { ...reportBase.vehicleInfo };
    for (const [k, v] of Object.entries(patch) as [keyof OutvinVehicleInfo, string][]) {
      if (typeof v === "string" && v.trim()) nextVehicleInfo[k] = v.trim();
    }
    if (!outvinVehicleInfoHasData(nextVehicleInfo)) return base;
    return { ...base, outvinReport: { ...reportBase, vehicleInfo: nextVehicleInfo } };
  };

  const handleRaw = (raw: string) => {
    let next: AutoRecordsBlockState = { ...value, rawUnprocessedData: raw };
    if (/VEHICLE\s+INFORMATION/i.test(raw)) {
      next = mergeVehicleInfoFromText(raw, next);
    }
    if (/ODOMETER\s+CHECK/i.test(raw)) {
      const parsed = parseAutoRecordsPaste(raw);
      next = {
        ...next,
        serviceHistory: parsed.length > 0 ? parsed : [emptyAutoRecordsServiceRow()],
      };
    } else if (looksLikeOfficialDealerServiceNarrative(raw)) {
      const parsed = parseOfficialDealerServiceNarrativePaste(raw);
      if (parsed.length > 0) {
        next = { ...next, serviceHistory: parsed };
      }
      // Nobraukuma tabula neglabā darbu aprakstu — tas iet servisa tabulā.
      const works = parseDealerNarrativeServiceWorks(raw);
      if (works.length > 0) {
        let rows = next.serviceWorks ?? [];
        for (const row of works) rows = mergeAutoRecordsServiceWorkRow(rows, row);
        next = { ...next, serviceWorks: rows };
      }
    }
    onChange(next);
  };

  const outvinReport = value.outvinReport ?? emptyOutvinDealerReport();
  /** 03.12: ielādētie OneAuto dati var aizpildīt tukšus transporta laukus / komplektāciju (bez maksas). */
  const canFillFromSavedOneauto = useMemo(
    () => !readOnly && canFillAutoRecordsFromSavedOneauto(value, registryModelCandidates(getSourceBlocks?.() ?? null)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [readOnly, value.oneautoIngest, value.outvinReport],
  );

  const displayRows =
    value.serviceHistory.length > 0
      ? sortAutoRecordsDescending([...value.serviceHistory])
      : [emptyAutoRecordsServiceRow()];

  const [bulkTranslateBusy, setBulkTranslateBusy] = useState(false);
  const bulkBusyRef = useRef(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const latestValueRef = useRef(value);
  useEffect(() => {
    latestValueRef.current = value;
  }, [value]);

  const workRows = useMemo(
    () =>
      (value.serviceWorks ?? []).length > 0 ? (value.serviceWorks ?? []) : [emptyAutoRecordsServiceWorkRow()],
    [value.serviceWorks],
  );
  const workRowCountries = useMemo(
    () =>
      countryEvidence && countryEvidence.length > 0
        ? inferServiceWorkCountries(workRows, countryEvidence)
        : [],
    [workRows, countryEvidence],
  );

  const originalTimeline = useMemo(
    () => value.oneautoIngest?.serviceTimelineOriginal ?? [],
    [value.oneautoIngest?.serviceTimelineOriginal],
  );
  const oneautoSchedule = useMemo(
    () => oneautoServiceScheduleFromResults(value.oneautoIngest?.results),
    [value.oneautoIngest?.results],
  );
  const dealerFacts = useMemo(
    () => extractDealerFactsFromServiceWorks(workRows, originalTimeline),
    [workRows, originalTimeline],
  );
  const dealerWarnings = useMemo(
    () =>
      collectDealerAdminWarnings({
        serviceWorks: workRows,
        techRiskText,
        techRiskMap,
      }),
    [workRows, techRiskText, techRiskMap],
  );

  /** Visas svešvalodas rindas latviski; rezultātu liek tikai tām rindām, kuras operators pa to laiku nav mainījis. */
  const translateAllWorkRows = async (base: AutoRecordsBlockState) => {
    if (readOnly || disabled || bulkBusyRef.current) return;
    const sent = base.serviceWorks ?? [];
    if (countUntranslatedDealerWorkRows(sent) === 0) return;
    bulkBusyRef.current = true;
    setBulkTranslateBusy(true);
    setTranslateError(null);
    try {
      const res = await fetch("/api/admin/ai/oneauto-translate", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          scope: "serviceWorks",
          serviceWorks: sent,
          originalTimeline: base.oneautoIngest?.serviceTimelineOriginal ?? [],
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        serviceWorks?: AutoRecordsServiceWorkRow[];
        translatedCount?: number;
        warning?: string | null;
        error?: string;
      };
      if (!res.ok || !Array.isArray(body.serviceWorks)) {
        setTranslateError(`Tulkojums neizdevās (${body.error ?? `HTTP ${res.status}`}).`);
        return;
      }
      if (body.warning) setTranslateError(body.warning);
      const translated = body.serviceWorks;
      const latest = latestValueRef.current;
      const rows = [...(latest.serviceWorks ?? [])];
      let changed = false;
      sent.forEach((before, i) => {
        const after = translated[i];
        if (!after || after.works === before.works) return;
        const at = rows.findIndex(
          (r) => r.date === before.date && r.odometer === before.odometer && r.works === before.works,
        );
        if (at < 0) return;
        rows[at] = { ...rows[at]!, works: after.works };
        changed = true;
      });
      if (changed) onChange({ ...latest, serviceWorks: rows });
    } catch (e) {
      setTranslateError(`Tulkojums neizdevās (${adminErrorLv(e, "tīkla kļūda")}).`);
    } finally {
      bulkBusyRef.current = false;
      setBulkTranslateBusy(false);
    }
  };

  /**
   * Nils 03.12: tulkošana notiek automātiski (pogu nav). Ja pēc jebkuras ielases (OneAuto, CheckThisReg, PDF,
   * Copilot, RAW) rinda palikusi svešvalodā, bloks pats mēģina vēlreiz - katram nepārtulkoto rindu kopumam
   * ne vairāk kā {@link DEALER_AUTO_TRANSLATE_MAX_TRIES} reizes lapas dzīves laikā (bez cikla un liekiem AI tēriņiem).
   */
  useEffect(() => {
    if (readOnly || disabled || bulkTranslateBusy || !sessionId) return;
    const pending = (value.serviceWorks ?? []).filter((r) => dealerWorkRowNeedsLvTranslation(r.works ?? ""));
    if (pending.length === 0) return;
    const sig = pending.map((r) => `${r.date}|${r.odometer}|${r.works}`).join("\n");
    const tries = dealerAutoTranslateTries(sessionId, sig);
    if (tries >= DEALER_AUTO_TRANSLATE_MAX_TRIES) return;
    const timer = window.setTimeout(
      () => {
        bumpDealerAutoTranslateTries(sessionId, sig);
        void translateAllWorkRows(latestValueRef.current);
      },
      tries === 0 ? 1500 : 20_000,
    );
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- translateAllWorkRows lasa jaunāko vērtību no ref
  }, [value.serviceWorks, readOnly, disabled, bulkTranslateBusy, sessionId]);

  const isMobile = useAdminMobileViewport();
  const visitRows = useMemo(
    () => buildDealerVisitRows(value.serviceHistory, value.serviceWorks ?? [], workRowCountries),
    [value.serviceHistory, value.serviceWorks, workRowCountries],
  );
  const visitEntryErrors = useMemo(() => dealerVisitEntryErrors(visitRows), [visitRows]);
  const visitMeta = (row: DealerVisitViewRow): DealerVisitRowMeta => {
    const work = row.workIndex != null ? (value.serviceWorks ?? [])[row.workIndex] : undefined;
    if (!work) return { original: "", factId: null, tags: [], needsLv: false };
    const fact = dealerFactForWorkRow(work, dealerFacts);
    return {
      original: originalDealerWorksForRow(work, originalTimeline).trim(),
      factId: fact?.id ?? null,
      tags: dealerFactComponentLabels(fact),
      needsLv: dealerWorkRowNeedsLvTranslation(work.works),
    };
  };
  const visitsState = (): DealerVisitsState => ({
    serviceHistory: value.serviceHistory,
    serviceWorks: value.serviceWorks ?? [],
  });
  /** PDF ķeksis apvienotajai rindai: vizīte (`serviceWorks`) un piesaistītais odometra rādījums (`serviceHistory`). */
  const pdfKeysToggle = usePdfKeysToggle();
  const visitPdfKeys = (row: DealerVisitViewRow): string[] => {
    const keys: string[] = [];
    const work = row.workIndex != null ? (value.serviceWorks ?? [])[row.workIndex] : undefined;
    if (work) keys.push(pdfRowKey(PDF_FIELD_ROWS.arWorks, work));
    const odo = row.odoIndex != null ? value.serviceHistory[row.odoIndex] : undefined;
    if (odo) keys.push(pdfRowKey(PDF_FIELD_ROWS.arMileage, odo));
    return keys;
  };
  const visitPdf: DealerVisitPdfControl | null = pdfKeysToggle
    ? {
        isOn: (row) => pdfKeysToggle.on(visitPdfKeys(row)),
        set: (row, on) => pdfKeysToggle.set(visitPdfKeys(row), on),
        readOnly: pdfKeysToggle.readOnly,
      }
    : null;
  const commitVisits = (next: DealerVisitsState) =>
    onChange({ ...value, serviceHistory: next.serviceHistory, serviceWorks: next.serviceWorks });

  return (
    <AdminCollapsibleShell
      sessionId={sessionId}
      blockId="auto-records"
      header={
        <AdminSourceBlockHeader
          blockKey="auto_records"
          trafficFillLevel={trafficFillLevel}
          className={`shrink-0 ${trafficFillLevel ? "mb-0" : "mb-0"}`}
        />
      }
      headerActions={
        <AdminSourceBlockHeaderTools
          sourceLabel={SOURCE_BLOCK_LABELS.auto_records}
          readOnly={readOnly}
          disabled={disabled}
          onClear={() => onChange(emptyAutoRecordsBlock())}
        >
          <AdminPdfIncludeToggle checked={pdfInclude} onChange={onPdfIncludeChange} />
        </AdminSourceBlockHeaderTools>
      }
    >
      <div className={`flex h-full min-h-0 flex-col overflow-hidden ${trafficFillLevel ? "p-0" : "p-2"}`}>
        <div className={`min-h-0 flex-1 overflow-y-auto ${trafficFillLevel ? "px-2 pt-2" : ""}`}>
          {getSourceBlocks && applyPatchedBlocks ? (
            <AdminHistoryVendorPdfUpload
              target="auto_records"
              sessionId={sessionId}
              disabled={disabled}
              readOnly={readOnly}
              getSourceBlocks={getSourceBlocks}
              applyPatchedBlocks={applyPatchedBlocks}
            />
          ) : null}
          {sessionId ? (
            <AdminDealerDataJobStrip
              sessionId={sessionId}
              orderVin={orderVin}
              editable={!readOnly && !disabled}
              customerEmail={customerEmail}
              canRefund={canDealerRefund}
              walletRefund={walletRefund}
              onGenerateDealerPdf={onGenerateDealerPdf}
              onGenerateDealerPdfEn={onGenerateDealerPdfEn}
              onGenerateDealerPdfRu={onGenerateDealerPdfRu}
              onGenerateDealerPdfDe={onGenerateDealerPdfDe}
              pdfLangLock={pdfLangLock}
              onUnlockPdfLang={onUnlockPdfLang}
              b2bClient={b2bClient}
              reportLang={reportLang}
              walletProduct={walletProduct}
              pdfProgressKey={dealerPdfProgressKey}
              pdfProgressPct={dealerPdfProgressPct}
              dealerSend={dealerSend}
              autoRecords={value}
              getSourceBlocks={getSourceBlocks}
            />
          ) : null}
          {onPdfIncludeOneautoChange && pdfIncludeOneauto !== undefined ? (
            <div className="flex justify-end px-1">
              <AdminPdfIncludeToggle
                id={`oneauto-pdf-${sessionId}`}
                label="OneAuto PDF"
                checked={pdfIncludeOneauto}
                onChange={onPdfIncludeOneautoChange}
              />
            </div>
          ) : null}
          <AdminOneautoIngestBar
            ingest={value.oneautoIngest ?? emptyOneautoIngest()}
            orderVin={orderVin}
            sessionId={sessionId}
            regionBlocked={oneautoRegionBlocked}
            editable={!readOnly && !disabled}
            hasMappedData={
              (value.serviceWorks ?? []).some(autoRecordsServiceWorkRowHasData) ||
              outvinDealerReportHasContent(value.outvinReport)
            }
            onIngestChange={(next) => onChange({ ...value, oneautoIngest: next })}
            onFillFromSaved={
              canFillFromSavedOneauto
                ? () => {
                    const filled = fillAutoRecordsFromSavedOneauto(value, registryModelCandidates(getSourceBlocks?.() ?? null));
                    if (filled) onChange(filled);
                  }
                : undefined
            }
            onFetched={(ingest, display) => {
              // VIN Decoder modelis nepārraksta reģistru (CSDD, mnt.ee) - tas pats kā fona darbā.
              const applied = applyOneautoFetchedToAutoRecords(value, ingest, display, registryModelCandidates(getSourceBlocks?.() ?? null));
              // Nepārtulkotās rindas pārtulko automātiskais mēģinājums (useEffect augstāk).
              onChange(applied);
            }}
          />
          {oneautoSchedule ? <AdminOneautoServiceSchedulePanel schedule={oneautoSchedule} /> : null}
          <AdminSpeckrCompactBar
            orderVin={orderVin}
            sessionId={sessionId}
            snapshot={value.speckrSnapshot}
            editable={!readOnly && !disabled}
            onSnapshotChange={(next) => onChange({ ...value, speckrSnapshot: next })}
          />
          <div className="mb-0.5 flex items-center gap-1">
          <label className="block text-[10px] font-medium text-[var(--color-provin-muted)]">
            RAW dati (ielīmē šeit)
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
            <div className="mb-2 min-h-[72px] whitespace-pre-wrap rounded-lg border border-slate-200/90 bg-slate-100 px-2 py-1.5 text-[11px] text-[var(--color-provin-muted)]">
              {value.rawUnprocessedData.trim() ? value.rawUnprocessedData : <span className="text-slate-400">-</span>}
            </div>
          ) : (
            <AdminAiPolishTextareaShell
              value={value.rawUnprocessedData}
              onPolished={(next) => handleRaw(next)}
              showReset={false}
              disabled={disabled}
            >
              <textarea
                className="mb-2 w-full min-h-[88px] resize-y rounded-lg border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] leading-snug text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-provin-accent)]/20"
                rows={4}
                value={value.rawUnprocessedData}
                disabled={disabled}
                placeholder="Ielīmē tekstu, kas sākas ar ODOMETER CHECK…"
                onChange={(e) => handleRaw(e.target.value)}
                aria-label={`${DEALER_ARIA} - neapstrādātie dati`}
              />
            </AdminAiPolishTextareaShell>
          )}

          <AdminOutvinDealerReportFields
            report={outvinReport}
            readOnly={readOnly}
            disabled={disabled}
            onChange={(next) => onChange({ ...value, outvinReport: next })}
            pdfIncludeEquipment={pdfIncludeEquipment}
            onPdfIncludeEquipmentChange={onPdfIncludeEquipmentChange}
            onClearEquipment={() => onChange(clearAutoRecordsEquipment(value))}
            equipmentHighlights={value.equipmentHighlights}
            onEquipmentHighlightsChange={(equipmentHighlights) => onChange({ ...value, equipmentHighlights })}
            makeModel={`${decodeVinLocal(orderVin).make} ${outvinReport.vehicleInfo.model}`.trim()}
          />

          <div
            data-provin-mileage-table={PROVIN_MILEAGE_TABLE_DOM_KIND}
            data-provin-block="auto_records"
          >
            <AdminDealerVisitsTable
              rows={visitRows}
              errors={visitEntryErrors}
              meta={visitMeta}
              readOnly={readOnly}
              disabled={disabled}
              mobile={isMobile}
              ariaPrefix={DEALER_ARIA}
              pdf={visitPdf}
              onPatch={(row, patch) => commitVisits(applyDealerVisitPatch(visitsState(), row, patch))}
              onAdd={(input) => commitVisits(addDealerVisit(visitsState(), input))}
              onDelete={(row) => commitVisits(deleteDealerVisitRow(visitsState(), row))}
              tools={
                !readOnly && !disabled ? (
                  <AdminClearOdometerButton
                    sourceLabel={DEALER_ARIA}
                    count={countAutoRecordsOdometerReadings(value)}
                    onClear={() => onChange(clearAutoRecordsOdometerReadings(value))}
                  />
                ) : null
              }
              belowHeader={
                <>
                  {dealerMileageTableEmptyButVisitsHaveOdometer(value) ? (
                    <p className="mb-1.5 rounded-md bg-amber-50 px-2 py-1 text-[10px] leading-snug text-slate-800" role="status">
                      {DEALER_MILEAGE_TABLE_EMPTY_VISITS_WARNING}
                    </p>
                  ) : null}
                  <AdminMileageRangeBar rows={displayRows} />
                  {translateError ? (
                    <p className="mb-1.5 rounded-md bg-rose-50 px-2 py-1 text-[11px] text-slate-800" role="alert">
                      {translateError}
                    </p>
                  ) : null}
                </>
              }
            />
          </div>

          {dealerWarnings.length > 0 ? (
            <div
              className="mb-1.5 mt-3 rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-[10px] leading-snug text-slate-800"
              role="status"
            >
              <p className="font-medium uppercase tracking-wide">Dīlera / kartes brīdinājumi</p>
              <ul className="mt-1 list-disc pl-4">
                {dealerWarnings.map((w) => (
                  <li key={`${w.id}-${w.message.slice(0, 40)}`}>
                    <span className="font-semibold">{w.id}</span> {w.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {onDealerMajorWorkOverridesChange ? (
            <AdminDealerMajorWorksEditor
              facts={dealerFacts}
              overrides={dealerMajorWorkOverrides}
              onChange={onDealerMajorWorkOverridesChange}
              readOnly={readOnly}
              disabled={disabled}
            />
          ) : null}
        </div>

        <div className={`mt-auto w-full min-w-0 shrink-0 pt-2 ${trafficFillLevel ? "px-2 pb-2" : ""}`}>
          <AdminSourcePdfChecklist
            idPrefix="auto-records"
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
          <AdminSourceCommentField
            label="Servisa vēsture"
            value={value.serviceHistoryNotes ?? ""}
            onChange={(next) => onChange({ ...value, serviceHistoryNotes: next })}
            readOnly={readOnly}
            disabled={disabled}
            compact
            ai={aiServiceHistory}
            pdfKey="auto_records:serviceHistoryNotes"
            readonlyClassName="min-h-[36px] rounded-lg border border-slate-200/90 bg-white px-2 py-1.5 text-[11px] text-[var(--color-provin-muted)]"
            aria-label={`${DEALER_ARIA} - Servisa vēsture`}
          />
          <AdminOilChangeIntervalEditor
            value={value}
            onChange={onChange}
            readOnly={readOnly}
            disabled={disabled}
            pdfIncludeOil={pdfIncludeOil}
            onPdfIncludeOilChange={onPdfIncludeOilChange}
            aiOilChangeInterval={aiOilChangeInterval}
            dealerAria={DEALER_ARIA}
          />
          {sessionId && onAutoRecordsPhotoGroupsStructuralCommit ? (
            <AdminListingAnalysisPhotos
              sessionId={sessionId}
              photoGroups={value.photoGroups ?? []}
              disabled={readOnly || !!disabled || !photosPersistenceEnabled}
              onPhotoGroupsStructuralCommit={(next) => onAutoRecordsPhotoGroupsStructuralCommit(next)}
              apiBasePath="/api/admin/auto-records-photo"
              maxPhotos={AUTO_RECORDS_MAX_PHOTOS}
              emptyGroup={emptyAutoRecordsPhotoGroup}
              sectionTitle="Fotogrāfijas (PDF)"
              hidePhotoWatermarks={value.hidePhotoWatermarks === true}
              onHidePhotoWatermarksChange={(next) =>
                onChange({ ...value, hidePhotoWatermarks: next })
              }
            />
          ) : null}
          {sessionId && getDealerPhotoGalleries && onDealerPhotosCommit ? (
            <AdminDealerPhotos
              sessionId={sessionId}
              state={value.dealerPhotos}
              getGalleries={getDealerPhotoGalleries}
              onCommit={onDealerPhotosCommit}
              uploadedCount={(value.photos ?? []).length}
              disabled={readOnly || !!disabled || !photosPersistenceEnabled}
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
            pdfKey="auto_records:comments"
            aria-label={`${DEALER_ARIA} - komentāri`}
          />
          <AdminAiContextRawField
            value={value.aiContextRaw}
            onChange={(next) => onChange({ ...value, aiContextRaw: next })}
            readOnly={readOnly}
            disabled={disabled}
            ariaLabel={`${DEALER_ARIA} - AI papildu konteksts`}
          />
        </div>
      </div>
    </AdminCollapsibleShell>
  );
}
