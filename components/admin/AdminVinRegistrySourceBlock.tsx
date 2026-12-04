"use client";

import { AdminMileageRangeBar } from "@/components/admin/AdminMileageRangeBar";
import { useState } from "react";
import { useAdminStableRowKeys } from "@/hooks/useAdminStableRowKeys";
import { AdminCollapsibleShell } from "@/components/admin/AdminCollapsibleShell";
import { AdminCountryCombobox } from "@/components/admin/AdminCountryCombobox";
import { AdminAiContextRawField } from "@/components/admin/AdminAiContextRawField";
import { AdminSourceBlockHeaderTools } from "@/components/admin/AdminClearSourceBlockButton";
import { AdminPdfIncludeToggle } from "@/components/admin/AdminPdfIncludeToggle";
import { AdminPdfFieldToggle, PDF_ROW_OFF_CLASS, usePdfRowOnFn } from "@/components/admin/AdminPdfFieldToggle";
import { pdfRowsPrefix } from "@/lib/pdf-field-toggles-apply";

import { AdminProvinLucide } from "@/components/admin/AdminProvinLucide";
import {
  AdminSourceCommentField,
  type AdminAiSourceCommentSlot,
} from "@/components/admin/AdminSourceCommentField";
import { AdminSourceCommentTemplates } from "@/components/admin/AdminSourceCommentTemplates";
import { AdminSourceBlockHeader } from "@/components/admin/AdminSourceBlockHeader";
import { AdminSourceBlockPhotos } from "@/components/admin/AdminSourceBlockPhotos";
import type { SourceBlockPhotoGroup } from "@/lib/source-block-photo-types";
import { CountryFlagWithCode } from "@/components/admin/CountryFlagWithCode";
import { LossAmountFieldChrome } from "@/components/admin/LossAmountFieldChrome";
import type { TrafficFillLevel } from "@/lib/admin-block-traffic-status";
import { SUBHEADING_LUCIDE } from "@/lib/admin-lucide-registry";
import { ADMIN_RAW_UNPROCESSED_MAX_LEN } from "@/lib/admin-raw-field-limits";
import {
  CSDD_MILEAGE_UNIFIED_TITLE,
  NEGADIJUMU_VESTURE_TITLE,
  emptyVinRegistryBlock,
  emptyVinRegistryIncidentRow,
  emptyVinRegistryMileageRow,
  emptyVinRegistryTimelineRow,
  repairVinRegistryBlock,
  sortVinRegistryMileage,
  sortVinRegistryTimeline,
  SOURCE_BLOCK_LABELS,
  VIN_REGISTRY_TIMELINE_TITLE,
  type WorkspaceSourceBlocks,
  type VinRegistryBlockKey,
  type VinRegistryBlockState,
  type VinRegistryIncidentRow,
  type VinRegistryMileageRow,
  type VinRegistryTimelineRow,
} from "@/lib/admin-source-blocks";
import { normalizeLossAmountEurDisplay } from "@/lib/loss-amount-format";
import { AdminHistoryVendorPdfUpload } from "@/components/admin/AdminHistoryVendorPdfUpload";
import { AdminClearOdometerButton } from "@/components/admin/AdminClearOdometerButton";
import { AdminFieldResetButton } from "@/components/admin/AdminFieldResetButton";
import {
  clearVinRegistryOdometerReadings,
  countVinRegistryOdometerReadings,
} from "@/lib/admin-clear-odometer-readings";
import { dropOrResetRow } from "@/lib/admin-drop-or-reset-row";
import {
  buildCarinfoVinCheckUrl,
  normalizeVinForServiceUrls,
  VIN_REGISTRY_CLIENT_FETCH_TIMEOUT_MS,
} from "@/lib/admin-vin-urls";
import type { CopilotSourceKey } from "@/lib/admin-copilot-types";
import { applyFinnikReportToBlock, looksLikeFinnikReport } from "@/lib/finnik-report-parse";
import { applyTraficomReportToBlock, looksLikeTraficomReport } from "@/lib/traficom-report-parse";
import { AdminTraficomFiAutoPanel } from "@/components/admin/AdminTraficomFiAutoPanel";
import { parseCarinfoPastedText } from "@/lib/vin-sources/carinfo-parse";
import { VIN_REGISTRY_AUTO_FIELD_LABELS } from "@/lib/vin-sources/registry-block-refresh";

/** «atjaunots 14:05» (Rīgas laiks; vecākam par šodienu - arī datums). */
function rescanClockLv(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const time = d.toLocaleTimeString("lv-LV", { timeZone: "Europe/Riga", hour: "2-digit", minute: "2-digit" });
  const day = (x: Date) => x.toLocaleDateString("lv-LV", { timeZone: "Europe/Riga" });
  return day(d) === day(new Date()) ? time : `${day(d)} ${time}`;
}
import {
  looksLikeVinRegistryTimelinePaste,
  parseVinRegistryTimelinePaste,
  VIN_REGISTRY_TIMELINE_PASTE_HEADER,
} from "@/lib/vin-sources/registry-timeline-parse";

const inp =
  "min-w-0 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/25";
const cell = "px-1.5 py-0.5";
const areaCls =
  "w-full resize-y rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] leading-snug text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-provin-accent)]/20";
const labelCls = "mb-0.5 block text-[10px] font-medium text-[var(--color-provin-muted)]";

type Props = {
  blockKey: VinRegistryBlockKey | "finnik" | "traficom_fi";
  value: VinRegistryBlockState;
  readOnly: boolean;
  disabled?: boolean;
  onChange: (next: VinRegistryBlockState) => void;
  trafficFillLevel?: TrafficFillLevel;
  sessionId: string;
  /** Pasūtījuma VIN automātiskajai ielādei. */
  vin: string;
  aiComment?: AdminAiSourceCommentSlot;
  pdfInclude?: boolean;
  onPdfIncludeChange?: (next: boolean) => void;
  photosPersistenceEnabled?: boolean;
  onPhotoGroupsStructuralCommit?: (next: SourceBlockPhotoGroup[]) => void;
  getSourceBlocks?: () => WorkspaceSourceBlocks;
  applyPatchedBlocks?: (patched: Partial<WorkspaceSourceBlocks>, changedKeys: CopilotSourceKey[]) => void;
};

export async function requestVinRegistryFetch(
  source: VinRegistryBlockKey,
  vin: string,
  regMark = "",
): Promise<
  | { ok: true; found: boolean; message: string; block: VinRegistryBlockState }
  | { ok: false; error: string; browserRequired?: boolean; openUrl?: string | null }
> {
  let res: Response;
  try {
    res = await fetch("/api/admin/vin-sources/fetch", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vin, source, regMark }),
      signal: AbortSignal.timeout(VIN_REGISTRY_CLIENT_FETCH_TIMEOUT_MS),
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError");
    if (timedOut) {
      const sec = Math.round(VIN_REGISTRY_CLIENT_FETCH_TIMEOUT_MS / 1000);
      return { ok: false, error: `Reģistra ielase noildza pārlūkā (${sec} s)` };
    }
    throw e;
  }
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    found?: boolean;
    message?: string;
    block?: VinRegistryBlockState;
    error?: string;
    detail?: string;
    openUrl?: string | null;
  };
  if (data.error === "browser_required") {
    return {
      ok: false,
      error: data.detail ?? data.error ?? "Nepieciešams atvērt avotu pārlūkā",
      browserRequired: true,
      openUrl: data.openUrl,
    };
  }
  if (!res.ok || !data.ok || !data.block) {
    return { ok: false, error: data.detail ?? data.error ?? `Ielāde neizdevās (HTTP ${res.status})` };
  }
  return {
    ok: true,
    found: data.found === true,
    message: data.message ?? (data.found ? "Dati ielasīti" : "Dati netika atrasti"),
    block: repairVinRegistryBlock(data.block),
  };
}

export function AdminVinRegistrySourceBlock({
  blockKey,
  value,
  readOnly,
  disabled,
  onChange,
  trafficFillLevel,
  sessionId,
  vin,
  aiComment,
  pdfInclude,
  onPdfIncludeChange,
  photosPersistenceEnabled = false,
  onPhotoGroupsStructuralCommit,
  getSourceBlocks,
  applyPatchedBlocks,
}: Props) {
  const block = repairVinRegistryBlock(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const emptyMileageRow = (): VinRegistryMileageRow =>
    blockKey === "traficom_fi"
      ? { ...emptyVinRegistryMileageRow(), country: "Somija" }
      : emptyVinRegistryMileageRow();
  const emptyIncidentRow = (): VinRegistryIncidentRow =>
    blockKey === "traficom_fi"
      ? { ...emptyVinRegistryIncidentRow(), country: "Somija" }
      : emptyVinRegistryIncidentRow();
  const mileage = block.mileage.length > 0 ? block.mileage : [emptyMileageRow()];
  const incidents = block.incidents.length > 0 ? block.incidents : [emptyIncidentRow()];
  const timeline = block.timeline.length > 0 ? block.timeline : [emptyVinRegistryTimelineRow()];
  const mileageKeys = useAdminStableRowKeys(mileage.length);
  const timelineKeys = useAdminStableRowKeys(timeline.length);
  const incidentKeys = useAdminStableRowKeys(incidents.length);
  const rowPdfOn = usePdfRowOnFn();
  const label = SOURCE_BLOCK_LABELS[blockKey];

  const setMileageRow = (index: number, patch: Partial<VinRegistryMileageRow>) => {
    const rows = mileage.map((r, i) => (i === index ? { ...r, ...patch } : r));
    onChange({ ...block, mileage: sortVinRegistryMileage(rows) });
  };

  const setIncidentRow = (index: number, patch: Partial<VinRegistryIncidentRow>) => {
    onChange({ ...block, incidents: incidents.map((r, i) => (i === index ? { ...r, ...patch } : r)) });
  };

  const removeMileageRow = (index: number) => {
    mileageKeys.beforeRemove(index);
    onChange({ ...block, mileage: dropOrResetRow(mileage, index, emptyMileageRow) });
  };

  const removeIncidentRow = (index: number) => {
    incidentKeys.beforeRemove(index);
    onChange({ ...block, incidents: dropOrResetRow(incidents, index, emptyIncidentRow) });
  };

  const setTimelineRow = (index: number, patch: Partial<VinRegistryTimelineRow>) => {
    const rows = timeline.map((r, i) => (i === index ? { ...r, ...patch } : r));
    onChange({ ...block, timeline: sortVinRegistryTimeline(rows) });
  };

  const removeTimelineRow = (index: number) => {
    timelineKeys.beforeRemove(index);
    onChange({ ...block, timeline: dropOrResetRow(timeline, index, emptyVinRegistryTimelineRow) });
  };

  const loadByVin = async () => {
    setError(null);
    setStatus(null);
    const cleanVin = vin.trim();
    if (!cleanVin) {
      setError("Pasūtījumā nav VIN - ievadi to pārskata sadaļā.");
      return;
    }
    if (blockKey === "finnik" || blockKey === "traficom_fi") return;
    setBusy(true);
    try {
      const data = await requestVinRegistryFetch(blockKey, cleanVin);
      if (!data.ok) {
        if (data.browserRequired && data.openUrl) {
          window.open(data.openUrl, "_blank", "noopener,noreferrer");
        }
        setError(data.error);
        return;
      }
      // operatora komentārs un AI konteksts saglabājas — pārrakstām tikai avota datus
      onChange({
        ...data.block,
        comments: block.comments,
        aiContextRaw: block.aiContextRaw,
        photos: block.photos ?? [],
        photoGroups: block.photoGroups ?? [],
      });
      setStatus(data.message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ielāde neizdevās");
    } finally {
      setBusy(false);
    }
  };

  const applyFinnikPaste = (raw: string) => {
    const clipped = raw.slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN);
    const applied = applyFinnikReportToBlock({ ...block, rawUnprocessedData: clipped }, clipped);
    if (!applied) {
      onChange({ ...block, rawUnprocessedData: clipped });
      setError(null);
      setStatus("RAW saglabāts. Teksts neizskatās pēc Finnik / RDW atskaites.");
      return;
    }
    onChange({
      ...applied.block,
      rawUnprocessedData: clipped,
      comments: block.comments,
      photos: block.photos ?? [],
      photoGroups: block.photoGroups ?? [],
    });
    setError(null);
    setStatus(applied.summary);
  };

  const applyTraficomFiPaste = (raw: string) => {
    const clipped = raw.slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN);
    const applied = applyTraficomReportToBlock({ ...block, rawUnprocessedData: clipped }, clipped);
    if (!applied) {
      onChange({ ...block, rawUnprocessedData: clipped });
      setError(null);
      setStatus("RAW saglabāts. Teksts neizskatās pēc Traficom / Somijas reģistra atskaites.");
      return;
    }
    onChange({
      ...applied.block,
      rawUnprocessedData: clipped,
      comments: block.comments,
      photos: block.photos ?? [],
      photoGroups: block.photoGroups ?? [],
    });
    setError(null);
    setStatus(applied.summary);
  };

  const applyCarinfoPaste = (raw: string) => {
    const clipped = raw.slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN);
    if (blockKey !== "carinfo") {
      onChange({ ...block, rawUnprocessedData: clipped });
      return;
    }
    const parsed = parseCarinfoPastedText(clipped);
    if (!parsed.found) {
      onChange({ ...block, rawUnprocessedData: clipped });
      setError(null);
      setStatus("RAW saglabāts. Ja nav nobraukuma rindu - nokopē visu car.info rezultātu lapu (ne tikai izvēlni).");
      return;
    }
    onChange({
      ...block,
      rawUnprocessedData: clipped,
      mileage: parsed.mileage.map((r) => ({
        date: r.date,
        odometer: r.odometer,
        country: r.country,
        origin: r.origin ?? "car.info",
      })),
      incidents:
        parsed.incidents.length > 0
          ? parsed.incidents.map((r) => ({
              date: r.date,
              amount: r.amount,
              country: r.country,
              note: r.note ?? "",
            }))
          : block.incidents,
      ownersSummary: parsed.ownersSummary.trim() ? parsed.ownersSummary : block.ownersSummary,
      statusRecords: parsed.statusRecords.trim() ? parsed.statusRecords : block.statusRecords,
      autoNotes: parsed.notes.length > 0 ? parsed.notes.join("\n") : block.autoNotes,
      fetchedAt: new Date().toISOString(),
      fetchMessage: `Ielīmēts no car.info (${parsed.mileage.length} nobraukuma ieraksti)`,
    });
    setError(null);
    setStatus(`Ielasīti ${parsed.mileage.length} nobraukuma ieraksti no iekopētā teksta.`);
  };

  const applyTimelinePaste = (raw: string) => {
    const clipped = raw.slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN);
    if (!looksLikeVinRegistryTimelinePaste(clipped)) {
      onChange({ ...block, rawUnprocessedData: clipped });
      return;
    }
    const parsed = parseVinRegistryTimelinePaste(clipped);
    if (!parsed.found) {
      onChange({ ...block, rawUnprocessedData: clipped });
      return;
    }
    onChange({
      ...block,
      rawUnprocessedData: clipped,
      mileage: parsed.mileage.some((r) => r.date || r.odometer)
        ? sortVinRegistryMileage(parsed.mileage)
        : block.mileage,
      timeline: parsed.timeline.some((r) => r.date || r.event)
        ? sortVinRegistryTimeline(parsed.timeline)
        : block.timeline,
      ownersSummary: parsed.ownersSummary.trim() ? parsed.ownersSummary : block.ownersSummary,
      statusRecords: parsed.statusRecords.trim() ? parsed.statusRecords : block.statusRecords,
      autoNotes: parsed.notes.trim() ? parsed.notes : block.autoNotes,
      fetchedAt: new Date().toISOString(),
      fetchMessage: `Ielīmēta reģistra hronoloģija (${parsed.timeline.filter((r) => r.date || r.event).length} notikumi)`,
    });
    setError(null);
    setStatus(
      `Ielasīti ${parsed.timeline.filter((r) => r.date || r.event).length} hronoloģijas notikumi un ${parsed.mileage.filter((r) => r.odometer).length} nobraukuma rindas.`,
    );
  };

  const textField = (
    key: "ownersSummary" | "statusRecords" | "autoNotes" | "rawUnprocessedData",
    fieldLabel: string,
    placeholder: string,
    rows: number,
  ) => (
    <div className="min-w-0">
      <div className="mb-0.5 flex items-center gap-1">
        <label className={`${labelCls} mb-0`} htmlFor={`${blockKey}-${key}`}>
          {fieldLabel}
        </label>
        {!readOnly ? (
          <AdminFieldResetButton
            disabled={disabled || !block[key].trim()}
            title="Nodzēst lauku"
            aria-label={`Nodzēst: ${fieldLabel}`}
            onClick={() => onChange({ ...block, [key]: "" })}
          />
        ) : null}
      </div>
      {readOnly ? (
        <div className="min-h-[40px] whitespace-pre-wrap rounded-lg border border-slate-200/90 bg-slate-100 px-2 py-1.5 text-[11px] text-[var(--color-provin-muted)]">
          {block[key].trim() || "-"}
        </div>
      ) : (
        <textarea
          id={`${blockKey}-${key}`}
          className={areaCls}
          rows={rows}
          disabled={disabled}
          placeholder={placeholder}
          value={block[key]}
          onChange={(e) => onChange({ ...block, [key]: e.target.value.slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN) })}
        />
      )}
    </div>
  );

  const inner = (
    <div className="flex min-h-0 flex-col overflow-hidden p-2">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {blockKey === "traficom_fi" && sessionId ? (
          <AdminTraficomFiAutoPanel
            sessionId={sessionId}
            orderVin={vin}
            value={block}
            disabled={disabled || busy}
            readOnly={readOnly}
            onChange={onChange}
            onRestoreRaw={applyTraficomFiPaste}
          />
        ) : null}
        {!readOnly &&
        (blockKey === "finnik" || blockKey === "traficom_fi") &&
        getSourceBlocks &&
        applyPatchedBlocks ? (
          <div className="mb-2">
            <AdminHistoryVendorPdfUpload
              target={blockKey}
              sessionId={sessionId}
              disabled={disabled}
              readOnly={readOnly}
              getSourceBlocks={getSourceBlocks}
              applyPatchedBlocks={applyPatchedBlocks}
              onParseActiveChange={(active) => setBusy(active)}
            />
            <p className="mt-1 text-[10px] text-slate-500">
              {blockKey === "traficom_fi"
                ? "Traficom PDF vai ielīmēts teksts RAW laukā. Ja izrakstā ir nobraukuma vai negadījumu datumi, tie nonāk tabulās. Citādi tabulas paliek tukšas, lai var ievadīt manuāli."
                : "PDF bez VIN. Numurs ir reģistrācijas zīme. Pasūtījuma VIN sasaisti pats. Tas pats parseris nolasa ielīmētu tekstu RAW laukā."}
            </p>
          </div>
        ) : null}
        {!readOnly && blockKey !== "finnik" && blockKey !== "traficom_fi" ? (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled || busy}
              onClick={() => void loadByVin()}
              className="rounded-md border border-[var(--color-provin-accent)]/40 bg-[var(--color-provin-accent-soft)]/40 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-apple-text)] transition hover:bg-[var(--color-provin-accent-soft)]/70 disabled:opacity-50"
            >
              {busy ? "Ielasu…" : "Ielasīt pēc VIN"}
            </button>
            {blockKey === "carinfo" && vin.trim() ? (
              <a
                href={buildCarinfoVinCheckUrl(vin) ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10px] font-medium text-[var(--color-provin-accent)] hover:underline"
                data-provin-handoff-vin={normalizeVinForServiceUrls(vin) || undefined}
              >
                MENU saite →
              </a>
            ) : null}
            <span className="font-mono text-[10px] text-slate-500">{vin.trim() || "- nav VIN -"}</span>
            {blockKey === "tjekbil" ? (
              <span className="text-[10px] text-slate-400">
                tjekbil.dk (DMR + Færdselsstyrelsen apskates). Nummerplade.net - ja API atslēga ir iestatīta serverī.
              </span>
            ) : null}
            {blockKey === "mnt_ee" ? (
              <span className="text-[10px] text-slate-400">
                reCAPTCHA v3: CapSolver ProxyLess, M1, tad Anti-Captcha / 2Captcha / CapMonster minScore 0.9 (ja
                atslēga). HTTP no Vercel; īsts Cloudflare Challenge caur FIXIE_URL.
              </span>
            ) : null}
            {blockKey === "lkf_ee" ? (
              <span className="text-[10px] text-slate-400">
                reCAPTCHA v2 ar sticky proxy (CAPSOLVER_PROXY vai FIXIE_URL). Citādi lokāls pārlūks.
              </span>
            ) : null}
            {blockKey === "carinfo" ? (
              <span className="text-[10px] text-slate-400">
                HTTP super-search. Cloudflare Challenge: CapSolver + CAPSOLVER_PROXY vai FIXIE_URL. RAW ielīmēšana paliek.
              </span>
            ) : null}
            {block.fetchedAt ? (
              <span className="text-[10px] text-slate-400">
                Pēdējā ielāde: {new Date(block.fetchedAt).toLocaleString("lv-LV")}
                {!status && block.fetchMessage?.trim() ? ` · ${block.fetchMessage.trim()}` : ""}
              </span>
            ) : null}
            {block.refreshedAt ? (
              <span className="text-[10px] font-medium text-slate-600" data-registry-refreshed={blockKey}>
                Atjaunots pēc pārskenēšanas {rescanClockLv(block.refreshedAt)}
                {block.refreshKeptFields?.length
                  ? ` · manuāli labotie lauki saglabāti: ${block.refreshKeptFields.map((f) => VIN_REGISTRY_AUTO_FIELD_LABELS[f]).join(", ")}`
                  : " · visi avota lauki no jaunās ielases"}
              </span>
            ) : null}
          </div>
        ) : null}
        {status ? (
          <p className="mb-2 text-[10px] font-medium text-emerald-700" role="status">
            {status}
          </p>
        ) : null}
        {error ? (
          <p className="mb-2 text-[10px] font-medium text-red-700" role="alert">
            {error}
          </p>
        ) : null}

        <p className="mb-1.5 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wide text-slate-500">
          <AdminProvinLucide icon={SUBHEADING_LUCIDE.mileage} />
          {CSDD_MILEAGE_UNIFIED_TITLE}
        </p>
        <AdminMileageRangeBar rows={mileage} />
        <div className="w-full min-w-0 overflow-x-auto rounded-lg border border-slate-200/90">
          <table className="w-full min-w-[320px] border-collapse text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-left text-[10px] font-medium text-[var(--color-provin-muted)]">
                <th className={cell}>Datums</th>
                <th className={cell}>Odometrs (km)</th>
                <th className={cell}>Valsts</th>
                <th className={cell}>Ieraksta avots</th>
                {!readOnly ? <th className={`w-9 ${cell}`} aria-hidden /> : null}
              <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
            </thead>
            <tbody>
              {mileage.map((row, i) => (
                <tr key={mileageKeys.keyAt(i)} className={`border-b border-slate-100 last:border-b-0${rowPdfOn(pdfRowsPrefix(blockKey, "mileage"), row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}>
                  <td className={`${cell} align-top`}>
                    {readOnly ? (
                      <span className="text-[var(--color-provin-muted)]">{row.date.trim() || "-"}</span>
                    ) : (
                      <input
                        type="text"
                        className={inp}
                        value={row.date}
                        disabled={disabled}
                        placeholder="2023-05-14"
                        onChange={(e) => setMileageRow(i, { date: e.target.value })}
                        aria-label={`${label} nobraukuma datums ${i + 1}`}
                      />
                    )}
                  </td>
                  <td className={`${cell} align-top`}>
                    {readOnly ? (
                      <span className="text-[var(--color-provin-muted)]">{row.odometer.trim() || "-"}</span>
                    ) : (
                      <input
                        type="text"
                        inputMode="numeric"
                        className={inp}
                        value={row.odometer}
                        disabled={disabled}
                        onChange={(e) => setMileageRow(i, { odometer: e.target.value.replace(/[^\d]/g, "") })}
                        aria-label={`${label} odometrs ${i + 1}`}
                      />
                    )}
                  </td>
                  <td className={`${cell} align-top`}>
                    {readOnly ? (
                      <CountryFlagWithCode countryLabel={row.country.trim() || "-"} />
                    ) : (
                      <AdminCountryCombobox
                        className={inp}
                        value={row.country}
                        disabled={disabled}
                        onChange={(next) => setMileageRow(i, { country: next })}
                        aria-label={`${label} valsts ${i + 1}`}
                      />
                    )}
                  </td>
                  <td className={`${cell} align-top`}>
                    {readOnly ? (
                      <span className="text-[var(--color-provin-muted)]">{row.origin.trim() || "-"}</span>
                    ) : (
                      <input
                        type="text"
                        className={inp}
                        value={row.origin}
                        disabled={disabled}
                        placeholder="reģistrs / apskate"
                        onChange={(e) => setMileageRow(i, { origin: e.target.value })}
                        aria-label={`${label} ieraksta avots ${i + 1}`}
                      />
                    )}
                  </td>
                  {!readOnly ? (
                    <td className={`${cell} align-top`}>
                      <AdminFieldResetButton
                        disabled={disabled}
                        title="Nodzēst odometra rindu"
                        aria-label={`${label} nodzēst odometra rindu ${i + 1}`}
                        onClick={() => removeMileageRow(i)}
                      />
                    </td>
                  ) : null}
                <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={pdfRowsPrefix(blockKey, "mileage")} row={row} label={`${label} rinda ${i + 1}`} />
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
              onClick={() => onChange({ ...block, mileage: [...mileage, emptyMileageRow()] })}
            >
              + Rinda
            </button>
            <AdminClearOdometerButton
              sourceLabel={label}
              count={countVinRegistryOdometerReadings(block)}
              onClear={() => onChange(clearVinRegistryOdometerReadings(block))}
            />
          </div>
        ) : null}

        <div className="mt-4 border-t border-slate-200 pt-3">
          <p className="mb-1.5 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wide text-slate-500">
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.registryTimeline} />
            {VIN_REGISTRY_TIMELINE_TITLE}
          </p>
          <p className="mb-1.5 text-[10px] text-slate-500">
            Visas reģistra darbības pa datumiem - īpašnieki, apskates, līzings, apdrošināšana. Nonāk PDF vēstures kopsavilkumā.
          </p>
          <div className="w-full min-w-0 overflow-x-auto rounded-lg border border-slate-200/90">
            <table className="w-full min-w-[360px] border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-left text-[10px] font-medium text-[var(--color-provin-muted)]">
                  <th className={cell}>Datums</th>
                  <th className={cell}>Km</th>
                  <th className={cell}>Valsts</th>
                  <th className={cell}>Notikums</th>
                  {!readOnly ? <th className={`w-9 ${cell}`} aria-hidden /> : null}
                <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
              </thead>
              <tbody>
                {timeline.map((row, i) => (
                  <tr key={timelineKeys.keyAt(i)} className={`border-b border-slate-100 last:border-b-0${rowPdfOn(pdfRowsPrefix(blockKey, "timeline"), row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}>
                    <td className={`${cell} align-top`}>
                      {readOnly ? (
                        <span className="text-[var(--color-provin-muted)]">{row.date.trim() || "-"}</span>
                      ) : (
                        <input
                          type="text"
                          className={inp}
                          value={row.date}
                          disabled={disabled}
                          placeholder="18.12.2013"
                          onChange={(e) => setTimelineRow(i, { date: e.target.value })}
                          aria-label={`${label} hronoloģijas datums ${i + 1}`}
                        />
                      )}
                    </td>
                    <td className={`${cell} align-top`}>
                      {readOnly ? (
                        <span className="text-[var(--color-provin-muted)]">{row.odometer.trim() || "-"}</span>
                      ) : (
                        <input
                          type="text"
                          inputMode="numeric"
                          className={inp}
                          value={row.odometer}
                          disabled={disabled}
                          onChange={(e) => setTimelineRow(i, { odometer: e.target.value.replace(/[^\d]/g, "") })}
                          aria-label={`${label} hronoloģijas km ${i + 1}`}
                        />
                      )}
                    </td>
                    <td className={`${cell} align-top`}>
                      {readOnly ? (
                        <CountryFlagWithCode countryLabel={row.country.trim() || "-"} />
                      ) : (
                        <AdminCountryCombobox
                          className={inp}
                          value={row.country}
                          disabled={disabled}
                          onChange={(next) => setTimelineRow(i, { country: next })}
                          aria-label={`${label} hronoloģijas valsts ${i + 1}`}
                        />
                      )}
                    </td>
                    <td className={`${cell} align-top`}>
                      {readOnly ? (
                        <span className="text-[var(--color-provin-muted)]">{row.event.trim() || "-"}</span>
                      ) : (
                        <input
                          type="text"
                          className={inp}
                          value={row.event}
                          disabled={disabled}
                          placeholder="Pirmā reģistrācija / Tehniskā apskate: izieta"
                          onChange={(e) => setTimelineRow(i, { event: e.target.value })}
                          aria-label={`${label} hronoloģijas notikums ${i + 1}`}
                        />
                      )}
                    </td>
                    {!readOnly ? (
                      <td className={`${cell} align-top`}>
                        <AdminFieldResetButton
                          disabled={disabled}
                          title="Nodzēst hronoloģijas rindu"
                          aria-label={`${label} nodzēst hronoloģijas rindu ${i + 1}`}
                          onClick={() => removeTimelineRow(i)}
                        />
                      </td>
                    ) : null}
                  <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={pdfRowsPrefix(blockKey, "timeline")} row={row} label={`${label} rinda ${i + 1}`} />
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!readOnly && !disabled ? (
            <button
              type="button"
              className="mt-1.5 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:bg-slate-50"
              onClick={() => onChange({ ...block, timeline: [...timeline, emptyVinRegistryTimelineRow()] })}
            >
              + Rinda
            </button>
          ) : null}
        </div>

        <div className="mt-4 border-t border-slate-200 pt-3">
          <p className="mb-2 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wide text-slate-500">
            <AdminProvinLucide icon={SUBHEADING_LUCIDE.incidents} />
            {NEGADIJUMU_VESTURE_TITLE}
          </p>
          <div className="w-full min-w-0 overflow-x-auto rounded-lg border border-slate-200/90">
            <table className="w-full min-w-[320px] border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-left text-[10px] font-medium text-[var(--color-provin-muted)]">
                  <th className={cell}>Datums</th>
                  <th className={cell}>Summa (ja pieejama)</th>
                  <th className={cell}>Valsts</th>
                  <th className={cell}>Apraksts</th>
                  {!readOnly ? <th className={`w-9 ${cell}`} aria-hidden /> : null}
                <th className={`${cell} w-[32px]`}>PDF</th>
                    </tr>
              </thead>
              <tbody>
                {incidents.map((row, i) => (
                  <tr key={incidentKeys.keyAt(i)} className={`border-b border-slate-100 last:border-b-0${rowPdfOn(pdfRowsPrefix(blockKey, "incidents"), row) ? "" : ` ${PDF_ROW_OFF_CLASS}`}`}>
                    <td className={`${cell} align-top`}>
                      {readOnly ? (
                        <span className="text-[var(--color-provin-muted)]">{row.date.trim() || "-"}</span>
                      ) : (
                        <input
                          type="text"
                          className={inp}
                          value={row.date}
                          disabled={disabled}
                          onChange={(e) => setIncidentRow(i, { date: e.target.value })}
                          aria-label={`${label} negadījuma datums ${i + 1}`}
                        />
                      )}
                    </td>
                    <td className={`${cell} align-top`}>
                      <LossAmountFieldChrome value={row.amount}>
                        {readOnly ? (
                          <span className={row.amount.trim() ? "font-semibold" : "text-[var(--color-provin-muted)]"}>
                            {row.amount.trim() || "-"}
                          </span>
                        ) : (
                          <input
                            type="text"
                            className={`${inp} max-w-full border-0 bg-transparent shadow-none ring-0 focus:ring-0`}
                            placeholder="2930.00 €"
                            value={row.amount}
                            disabled={disabled}
                            onChange={(e) => setIncidentRow(i, { amount: e.target.value })}
                            onBlur={(e) => {
                              const n = normalizeLossAmountEurDisplay(e.target.value);
                              if (n !== e.target.value.trim()) setIncidentRow(i, { amount: n });
                            }}
                            aria-label={`${label} zaudējumu summa ${i + 1}`}
                          />
                        )}
                      </LossAmountFieldChrome>
                    </td>
                    <td className={`${cell} align-top`}>
                      {readOnly ? (
                        <CountryFlagWithCode countryLabel={row.country.trim() || "-"} />
                      ) : (
                        <AdminCountryCombobox
                          className={inp}
                          value={row.country}
                          disabled={disabled}
                          onChange={(next) => setIncidentRow(i, { country: next })}
                          aria-label={`${label} negadījuma valsts ${i + 1}`}
                        />
                      )}
                    </td>
                    <td className={`${cell} align-top`}>
                      {readOnly ? (
                        <span className="text-[var(--color-provin-muted)]">{row.note.trim() || "-"}</span>
                      ) : (
                        <input
                          type="text"
                          className={inp}
                          value={row.note}
                          disabled={disabled}
                          onChange={(e) => setIncidentRow(i, { note: e.target.value })}
                          aria-label={`${label} negadījuma apraksts ${i + 1}`}
                        />
                      )}
                    </td>
                    {!readOnly ? (
                      <td className={`${cell} align-top`}>
                        <AdminFieldResetButton
                          disabled={disabled}
                          title="Nodzēst negadījuma rindu"
                          aria-label={`${label} nodzēst negadījuma rindu ${i + 1}`}
                          onClick={() => removeIncidentRow(i)}
                        />
                      </td>
                    ) : null}
                  <td className={`${cell} align-middle`}>
<AdminPdfFieldToggle rowPrefix={pdfRowsPrefix(blockKey, "incidents")} row={row} label={`${label} rinda ${i + 1}`} />
</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!readOnly && !disabled ? (
            <button
              type="button"
              className="mt-1.5 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:bg-slate-50"
              onClick={() => onChange({ ...block, incidents: [...incidents, emptyIncidentRow()] })}
            >
              + Rinda
            </button>
          ) : null}
        </div>

        {/* 03.12 (Nils, audits nr. 4): divās kolonnās - Īpašnieku skaits + Piezīmes, Fakti + RAW; šaurā blokā (Igaunija pa pāriem) - viena kolonna. */}
        <div className="@container mt-3">
          <div className="grid grid-cols-1 gap-x-3 gap-y-3 @xl:grid-cols-2">
        {textField(
          "ownersSummary",
          "Īpašnieku skaits",
          blockKey === "finnik"
            ? "Ķēde pa datumiem, piem. 04.12.2020-13.07.2026 Līzinga uzņēmums"
            : blockKey === "traficom_fi"
              ? "Piem.: Īpašnieku skaits Somijā: 2."
              : "Piem.: Īpašnieku skaits Dānijā: 2.",
          3,
        )}
        {textField(
          "autoNotes",
          "Piezīmes: tikai sarkanie karogi",
          "TAXI, neizturēta apskate, aizdomīgs km, ķīla. Hronoloģijas dublikātus šeit neliek…",
          3,
        )}
        {textField(
          "statusRecords",
          "Fakti: izmantošana, degviela, līzings, apskate",
          "Izmantošanas veids, degviela, jauda, līzings, reģistrācijas statuss, pēdējā / nākamā apskate, OCTA…",
          6,
        )}
        <div className="min-w-0">
          <div className="mb-0.5 flex items-center gap-1">
            <label className={`${labelCls} mb-0`} htmlFor={`${blockKey}-rawUnprocessedData`}>
              {blockKey === "carinfo"
                ? "RAW - ielīmē car.info lapas tekstu"
                : blockKey === "finnik"
                  ? "RAW - ielīmē Finnik / RDW tekstu"
                  : blockKey === "traficom_fi"
                    ? "RAW - ielīmē Traficom (Somija) tekstu"
                    : blockKey === "tjekbil"
                      ? "RAW - ielīmē hronoloģijas šablonu (DATUMS, KM, VALSTS, NOTIKUMS)"
                      : "RAW dati (avota valodā)"}
            </label>
            {!readOnly ? (
              <AdminFieldResetButton
                disabled={disabled || !block.rawUnprocessedData.trim()}
                title="Nodzēst RAW"
                onClick={() => onChange({ ...block, rawUnprocessedData: "" })}
              />
            ) : null}
          </div>
          {readOnly ? (
            <div className="min-h-[40px] whitespace-pre-wrap rounded-lg border border-slate-200/90 bg-slate-100 px-2 py-1.5 text-[11px] text-[var(--color-provin-muted)]">
              {block.rawUnprocessedData.trim() || "-"}
            </div>
          ) : (
            <textarea
              id={`${blockKey}-rawUnprocessedData`}
              className={areaCls}
              rows={5}
              disabled={disabled}
              placeholder={
                blockKey === "carinfo"
                  ? "Pēc car.info ielīmē šeit visu lapas tekstu (Cmd+V). Nobraukums, īpašnieki un RED FLAG aizpildās paši."
                  : blockKey === "finnik"
                    ? "Ielīmē Finnik / RDW atskaites tekstu. Oficiālajā nobraukumā nonāk tikai Kilometerstand gerapporteerd."
                    : blockKey === "traficom_fi"
                      ? "Ielīmē Traficom (Somija) atskaites tekstu. Nobraukuma un negadījumu datumi nonāk tabulās, ja izrakstā ir. Hronoloģijā arī īpašnieki, statuss, apdrošināšana un noņemšana."
                      : `${VIN_REGISTRY_TIMELINE_PASTE_HEADER}
18.12.2013	17	Vācija	Pirmā reģistrācija
18.12.2017	29000	Dānija	Tehniskā apskate: izieta ar pirmo reizi

ĪPAŠNIEKI
3 iepriekšējie īpašnieki.

STATUSI
Nav ķīlas. Nav meklēšanā.

PIEZĪMES
Neviena periodiskā apskate nav izgāzta.`
              }
              value={block.rawUnprocessedData}
              onChange={(e) => onChange({ ...block, rawUnprocessedData: e.target.value.slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN) })}
              onPaste={(e) => {
                const text = e.clipboardData.getData("text");
                if (!text.trim()) return;
                if (blockKey === "carinfo") {
                  e.preventDefault();
                  applyCarinfoPaste(text);
                  return;
                }
                if (blockKey === "finnik" && looksLikeFinnikReport(text)) {
                  e.preventDefault();
                  applyFinnikPaste(text);
                  return;
                }
                if (blockKey === "traficom_fi" && looksLikeTraficomReport(text)) {
                  e.preventDefault();
                  applyTraficomFiPaste(text);
                  return;
                }
                if (looksLikeVinRegistryTimelinePaste(text)) {
                  e.preventDefault();
                  applyTimelinePaste(text);
                }
              }}
              onBlur={(e) => {
                const text = e.currentTarget.value;
                if (!text.trim()) return;
                if (blockKey === "carinfo") applyCarinfoPaste(text);
                else if (blockKey === "finnik" && looksLikeFinnikReport(text)) applyFinnikPaste(text);
                else if (blockKey === "traficom_fi" && looksLikeTraficomReport(text)) applyTraficomFiPaste(text);
                else if (looksLikeVinRegistryTimelinePaste(text)) applyTimelinePaste(text);
              }}
            />
          )}
        </div>
          </div>
        </div>
      </div>

      <div className="mt-auto w-full min-w-0 shrink-0 pt-2">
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
            value={block.comments}
            onChange={(next) => onChange({ ...block, comments: next })}
          />
        ) : null}
        <AdminSourceCommentField
          value={block.comments}
          onChange={(next) => onChange({ ...block, comments: next })}
          readOnly={readOnly}
          disabled={disabled}
          compact
          ai={aiComment}
          aria-label={`${label} komentāri`}
        />
        <AdminAiContextRawField
          value={block.aiContextRaw}
          onChange={(next) => onChange({ ...block, aiContextRaw: next })}
          readOnly={readOnly}
          disabled={disabled}
          ariaLabel={`${label} - AI papildu konteksts`}
        />
      </div>
    </div>
  );

  return (
    <AdminCollapsibleShell
      sessionId={sessionId}
      blockId={`vin-registry-${blockKey}`}
      header={
        <AdminSourceBlockHeader blockKey={blockKey} trafficFillLevel={trafficFillLevel} className="shrink-0 mb-0" />
      }
      headerActions={
        <AdminSourceBlockHeaderTools
          sourceLabel={SOURCE_BLOCK_LABELS[blockKey]}
          readOnly={readOnly}
          disabled={disabled}
          onClear={() => onChange(emptyVinRegistryBlock())}
        >
          {onPdfIncludeChange ? (
            <AdminPdfIncludeToggle checked={pdfInclude ?? true} onChange={onPdfIncludeChange} />
          ) : null}
        </AdminSourceBlockHeaderTools>
      }
    >
      {inner}
    </AdminCollapsibleShell>
  );
}

type EstoniaPairProps = {
  mnt: VinRegistryBlockState;
  lkf: VinRegistryBlockState;
  onChangeMnt: (next: VinRegistryBlockState) => void;
  onChangeLkf: (next: VinRegistryBlockState) => void;
  trafficMnt?: TrafficFillLevel;
  trafficLkf?: TrafficFillLevel;
  pdfIncludeMnt: boolean;
  pdfIncludeLkf: boolean;
  onPdfIncludeMnt: (next: boolean) => void;
  onPdfIncludeLkf: (next: boolean) => void;
  aiMnt?: AdminAiSourceCommentSlot;
  aiLkf?: AdminAiSourceCommentSlot;
  sessionId: string;
  vin: string;
  readOnly: boolean;
  disabled?: boolean;
  photosPersistenceEnabled?: boolean;
  onPhotoGroupsStructuralCommitMnt?: (next: SourceBlockPhotoGroup[]) => void;
  onPhotoGroupsStructuralCommitLkf?: (next: SourceBlockPhotoGroup[]) => void;
};

/** mnt.ee + lkf.ee vienā sadaļā, blakus. */
export function AdminEstoniaVinRegistryPair({
  mnt,
  lkf,
  onChangeMnt,
  onChangeLkf,
  trafficMnt,
  trafficLkf,
  pdfIncludeMnt,
  pdfIncludeLkf,
  onPdfIncludeMnt,
  onPdfIncludeLkf,
  aiMnt,
  aiLkf,
  sessionId,
  vin,
  readOnly,
  disabled,
  photosPersistenceEnabled = false,
  onPhotoGroupsStructuralCommitMnt,
  onPhotoGroupsStructuralCommitLkf,
}: EstoniaPairProps) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const loadBoth = async () => {
    const cleanVin = vin.trim();
    if (!cleanVin) {
      setStatus("Pasūtījumā nav VIN - ievadi to pārskata sadaļā.");
      return;
    }
    setBusy(true);
    setStatus("Ielasu Transpordiamet…");
    try {
      const mntRes = await requestVinRegistryFetch("mnt_ee", cleanVin);
      if (mntRes.ok) {
        onChangeMnt({
          ...mntRes.block,
          comments: mnt.comments,
          aiContextRaw: mnt.aiContextRaw,
          photos: mnt.photos ?? [],
          photoGroups: mnt.photoGroups ?? [],
        });
      }
      setStatus("Ielasu LKF kahjukontroll…");
      const lkfRes = await requestVinRegistryFetch("lkf_ee", cleanVin);
      if (lkfRes.ok) {
        onChangeLkf({
          ...lkfRes.block,
          comments: lkf.comments,
          aiContextRaw: lkf.aiContextRaw,
          photos: lkf.photos ?? [],
          photoGroups: lkf.photoGroups ?? [],
        });
      }
      const parts = [
        mntRes.ok ? `MNT: ${mntRes.message}` : `MNT: ${mntRes.error}`,
        lkfRes.ok ? `LKF: ${lkfRes.message}` : `LKF: ${lkfRes.error}`,
      ];
      setStatus(parts.join(" · "));
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Ielāde neizdevās");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <h2 className="text-[11px] font-semibold uppercase tracking-wide text-cyan-700">EST</h2>
      {!readOnly ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-100 bg-slate-50/60 px-2 py-1.5">
          <button
            type="button"
            disabled={disabled || busy}
            onClick={() => void loadBoth()}
            className="rounded-md border border-[var(--color-provin-accent)]/40 bg-[var(--color-provin-accent-soft)]/40 px-2 py-1 text-[10px] font-semibold uppercase max-md:min-h-11 max-md:px-3.5 max-md:text-[13px] tracking-wide text-[var(--color-apple-text)] transition hover:bg-[var(--color-provin-accent-soft)]/70 disabled:opacity-50"
          >
            {busy ? "Ielasu…" : "Ielasīt abus pēc VIN"}
          </button>
          <span className="font-mono text-[10px] text-slate-500">{vin.trim() || "- nav VIN -"}</span>
          {status ? (
            <span className="text-[10px] text-slate-600" role="status">
              {status}
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="grid min-h-0 min-w-0 grid-cols-1 gap-3 lg:grid-cols-2">
        <div id="admin-order-block-mnt-ee" className="flex min-h-0 min-w-0 flex-col">
          <AdminVinRegistrySourceBlock
            blockKey="mnt_ee"
            value={mnt}
            readOnly={readOnly}
            disabled={disabled}
            onChange={onChangeMnt}
            trafficFillLevel={trafficMnt}
            sessionId={sessionId}
            vin={vin}
            aiComment={aiMnt}
            pdfInclude={pdfIncludeMnt}
            onPdfIncludeChange={onPdfIncludeMnt}
            photosPersistenceEnabled={photosPersistenceEnabled}
            onPhotoGroupsStructuralCommit={onPhotoGroupsStructuralCommitMnt}
          />
        </div>
        <div id="admin-order-block-lkf-ee" className="flex min-h-0 min-w-0 flex-col">
          <AdminVinRegistrySourceBlock
            blockKey="lkf_ee"
            value={lkf}
            readOnly={readOnly}
            disabled={disabled}
            onChange={onChangeLkf}
            trafficFillLevel={trafficLkf}
            sessionId={sessionId}
            vin={vin}
            aiComment={aiLkf}
            pdfInclude={pdfIncludeLkf}
            onPdfIncludeChange={onPdfIncludeLkf}
            photosPersistenceEnabled={photosPersistenceEnabled}
            onPhotoGroupsStructuralCommit={onPhotoGroupsStructuralCommitLkf}
          />
        </div>
      </div>
    </div>
  );
}
