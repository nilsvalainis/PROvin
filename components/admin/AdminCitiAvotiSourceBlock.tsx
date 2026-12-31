"use client";

import { useRef } from "react";

import { AdminVendorAvotuSourceBlock } from "@/components/admin/AdminVendorAvotuSourceBlock";
import { AdminSourceBlockHeader } from "@/components/admin/AdminSourceBlockHeader";
import type { AdminAiSourceCommentSlot } from "@/components/admin/AdminSourceCommentField";
import {
  citiAvotiSectionLabel,
  citiAvotiSectionPdfTitle,
  emptyCitiAvotiBlock,
  emptyCitiAvotiSection,
  freezeCitiSectionPdfIds,
  newCitiSectionPdfId,
  SOURCE_BLOCK_LABELS,
  type CitiAvotiBlockState,
  type CitiAvotiSectionState,
  type VendorAvotuBlockState,
} from "@/lib/admin-source-blocks";
import {
  ADMIN_MILEAGE_PASTE_RAW_MAX_LEN,
  ADMIN_RAW_UNPROCESSED_MAX_LEN,
} from "@/lib/admin-raw-field-limits";
import type { TrafficFillLevel } from "@/lib/admin-block-traffic-status";
import { AdminSourceBlockHeaderTools } from "@/components/admin/AdminClearSourceBlockButton";
import { AdminPdfIncludeToggle } from "@/components/admin/AdminPdfIncludeToggle";
import { AdminPdfFieldToggle } from "@/components/admin/AdminPdfFieldToggle";
import { citiSectionPdfBlock } from "@/lib/pdf-field-toggles-apply";
import { AdminCollapsibleShell } from "@/components/admin/AdminCollapsibleShell";
import {
  looksLikeMileageHistoryOdometerPaste,
  parseMileageHistoryOdometerPaste,
} from "@/lib/mileage-history-odometer-paste-parse";
import { AdminCitiAvotiCopilotUpload } from "@/components/admin/AdminCitiAvotiCopilotUpload";
import { AdminKfzGutachtenPanel } from "@/components/admin/AdminKfzGutachtenPanel";
import type { CopilotSourceKey } from "@/lib/admin-copilot-types";
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";

const inp =
  "min-w-0 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/25";

type Props = {
  value: CitiAvotiBlockState;
  readOnly: boolean;
  disabled?: boolean;
  onChange: (next: CitiAvotiBlockState) => void;
  trafficFillLevel?: TrafficFillLevel;
  sessionId: string;
  pdfInclude: boolean;
  onPdfIncludeChange: (next: boolean) => void;
  aiComment?: (sectionIndex: number) => AdminAiSourceCommentSlot;
  photosPersistenceEnabled?: boolean;
  onPhotoGroupsStructuralCommit?: (
    sectionIndex: number,
    next: import("@/lib/source-block-photo-types").SourceBlockPhotoGroup[],
  ) => void;
  getSourceBlocks?: () => WorkspaceSourceBlocks;
  applyPatchedBlocks?: (
    patched: Partial<WorkspaceSourceBlocks>,
    changedKeys: CopilotSourceKey[],
  ) => void;
  /** Pasūtījuma VIN - kfzgutachten.at (Austrijas §57a apskates) panelim. */
  orderVin?: string;
  /** 18.12: PDF noklusējumā ieslēgtās laikposma rindas pēc PDF bloka nosaukuma (sk. `vendorTimelineAutoPdfKeysByBlock`). */
  autoPdfTimelineKeysByTitle?: ReadonlyMap<string, ReadonlySet<string>>;
};

function sectionFromVendor(
  prev: CitiAvotiSectionState,
  vendor: VendorAvotuBlockState,
): CitiAvotiSectionState {
  return {
    ...vendor,
    rawUnprocessedData: prev.rawUnprocessedData ?? "",
    label: prev.label ?? "",
    ...(prev.pdfId ? { pdfId: prev.pdfId } : {}),
    ...(prev.sellerProvided ? { sellerProvided: true } : {}),
  };
}

/** Citi avoti — vairākas identiskas avotu sekcijas ar RAW žurnālu katram. */
export function AdminCitiAvotiSourceBlock({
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
  getSourceBlocks,
  applyPatchedBlocks,
  orderVin,
  autoPdfTimelineKeysByTitle,
}: Props) {
  const sections = (value.sections ?? []).length > 0 ? value.sections! : [emptyCitiAvotiSection()];
  const total = sections.length;
  // K4: stabilas React atslēgas sekcijām (tikai UI; datos/PDF netiek glabātas), lai dzēšot sekciju
  // redaktora iekšējais stāvoklis nepārlēk uz nākamo.
  const keySeq = useRef(0);
  const keysRef = useRef<string[]>([]);
  const newKey = () => `citi-${++keySeq.current}`;
  if (keysRef.current.length !== sections.length) {
    const k = keysRef.current.slice(0, sections.length);
    while (k.length < sections.length) k.push(newKey());
    keysRef.current = k;
  }

  const setSections = (next: CitiAvotiSectionState[]) => {
    onChange({ sections: next.length > 0 ? next : [emptyCitiAvotiSection()] });
  };

  const updateSection = (index: number, patch: Partial<CitiAvotiSectionState>) => {
    const next = sections.map((s, i) => (i === index ? { ...s, ...patch } : s));
    setSections(next);
  };

  const addSection = () => {
    keysRef.current = [...keysRef.current, newKey()];
    setSections([...sections, { ...emptyCitiAvotiSection(), pdfId: newCitiSectionPdfId() }]);
  };

  const removeSection = (index: number) => {
    if (sections.length <= 1) return;
    keysRef.current = keysRef.current.filter((_, i) => i !== index);
    // PDF ķekši piesaistīti sadaļas id - pirms dzēšanas iesaldē numurus, lai nākamās sadaļas nenobīdās.
    setSections(freezeCitiSectionPdfIds(sections).filter((_, i) => i !== index));
  };

  const applyCitiAvotiRawPaste = (index: number, raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || !looksLikeMileageHistoryOdometerPaste(trimmed)) return;
    const parsed = parseMileageHistoryOdometerPaste(trimmed);
    if (parsed.length === 0) return;
    updateSection(index, {
      rawUnprocessedData: trimmed.slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN),
      mileagePasteRaw: trimmed.slice(0, ADMIN_MILEAGE_PASTE_RAW_MAX_LEN),
      serviceHistory: parsed,
    });
  };

  return (
    <AdminCollapsibleShell
      sessionId={sessionId}
      blockId="citi-avoti"
      header={
        <AdminSourceBlockHeader
          blockKey="citi_avoti"
          trafficFillLevel={trafficFillLevel}
          className={`shrink-0 ${trafficFillLevel ? "mb-0" : "mb-0"}`}
        />
      }
      headerActions={
        <AdminSourceBlockHeaderTools
          sourceLabel={SOURCE_BLOCK_LABELS.citi_avoti}
          readOnly={readOnly}
          disabled={disabled}
          onClear={() => onChange(emptyCitiAvotiBlock())}
        >
          <AdminPdfIncludeToggle checked={pdfInclude} onChange={onPdfIncludeChange} />
        </AdminSourceBlockHeaderTools>
      }
    >
      <div className={`flex min-h-0 flex-col overflow-hidden ${trafficFillLevel ? "p-0" : "p-2"}`}>
        <div className={`min-h-0 flex-1 space-y-3 overflow-y-auto ${trafficFillLevel ? "px-2 pt-2" : ""}`}>
          {orderVin && !readOnly ? (
            <AdminKfzGutachtenPanel
              vin={orderVin}
              sessionId={sessionId}
              value={value}
              onChange={onChange}
              getSourceBlocks={getSourceBlocks}
              disabled={disabled}
            />
          ) : null}
          {sections.map((section, index) => {
            const heading = citiAvotiSectionLabel(section, index, total);
            const titled = Boolean(section.label?.trim());
            return (
              <div
                key={keysRef.current[index] ?? index}
                className="overflow-hidden rounded-lg border border-slate-300 bg-white/70 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-l-4 border-[var(--color-provin-accent)] bg-slate-100 px-2 py-1.5">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-800">
                      {heading}
                    </span>
                    <AdminPdfFieldToggle k={`${citiSectionPdfBlock(section, index)}:section`} label={`${heading} - visa sadaļa`} />
                    {!readOnly && !disabled ? (
                      <input
                        type="text"
                        className={`${inp} max-w-[220px] bg-white`}
                        placeholder="Avota nosaukums (neobligāti)"
                        value={section.label ?? ""}
                        onChange={(e) => updateSection(index, { label: e.target.value.slice(0, 120) })}
                        aria-label={`Citi avoti - avota nosaukums ${index + 1}`}
                      />
                    ) : section.label?.trim() ? (
                      <span className="text-[10px] font-medium text-slate-600">({section.label.trim()})</span>
                    ) : null}
                    <label className="flex min-h-[28px] items-center gap-1.5 text-[11px] text-slate-700">
                      <input
                        type="checkbox"
                        checked={section.sellerProvided === true}
                        disabled={readOnly || disabled}
                        onChange={(e) => updateSection(index, { sellerProvided: e.target.checked || undefined })}
                      />
                      Iesniedza pārdevējs (nepierādīts)
                    </label>
                  </div>
                  {!readOnly && !disabled && sections.length > 1 ? (
                    <button
                      type="button"
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-red-600 hover:bg-red-50"
                      onClick={() => removeSection(index)}
                    >
                      Noņemt avotu
                    </button>
                  ) : null}
                </div>
                <div className="p-2">
                {titled && getSourceBlocks && applyPatchedBlocks && !readOnly ? (
                  <AdminCitiAvotiCopilotUpload
                    sessionId={sessionId}
                    sectionIndex={index}
                    sectionLabel={section.label!.trim()}
                    disabled={disabled}
                    getSourceBlocks={getSourceBlocks}
                    applyPatchedBlocks={applyPatchedBlocks}
                  />
                ) : null}

                <label
                  className="mb-0.5 block text-[10px] font-medium text-[var(--color-provin-muted)]"
                  htmlFor={`citi-avoti-raw-${index}`}
                >
                  RAW datu žurnāls
                </label>
                {readOnly ? (
                  <div
                    id={`citi-avoti-raw-${index}`}
                    className="mb-2 min-h-[56px] whitespace-pre-wrap rounded-lg border border-slate-200/90 bg-slate-100 px-2 py-1.5 text-[11px] text-[var(--color-provin-muted)]"
                  >
                    {(section.rawUnprocessedData ?? "").trim() ? (
                      section.rawUnprocessedData
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </div>
                ) : (
                  <>
                    <textarea
                      id={`citi-avoti-raw-${index}`}
                      className="mb-1 w-full min-h-[72px] resize-y rounded-lg border border-slate-200 bg-slate-100 px-2 py-1.5 text-[11px] leading-snug text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--color-provin-accent)]/20"
                      rows={3}
                      disabled={disabled}
                      placeholder="Iekopē avota RAW (piem. Mileage history + km + YYYY-MM-DD)…"
                      value={section.rawUnprocessedData ?? ""}
                      onChange={(e) =>
                        updateSection(index, { rawUnprocessedData: e.target.value.slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN) })
                      }
                      onBlur={(e) => applyCitiAvotiRawPaste(index, e.currentTarget.value)}
                      aria-label={`Citi avoti RAW žurnāls ${index + 1}`}
                    />
                    {!disabled ? (
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:bg-slate-50"
                          onClick={() => applyCitiAvotiRawPaste(index, section.rawUnprocessedData ?? "")}
                        >
                          Ielasīt tabulā
                        </button>
                        <span className="text-[10px] text-slate-400">
                          Atpazīst „Mileage history” - odometrs (km) + datums (YYYY-MM-DD).
                        </span>
                      </div>
                    ) : null}
                  </>
                )}

                <AdminVendorAvotuSourceBlock
                  embedded
                  blockKey="citi_avoti"
                  sectionIndex={index}
                  value={section}
                  readOnly={readOnly}
                  disabled={disabled}
                  sessionId={sessionId}
                  aiComment={aiComment?.(index)}
                  onChange={(vendor) => updateSection(index, sectionFromVendor(section, vendor))}
                  autoPdfTimelineKeys={autoPdfTimelineKeysByTitle?.get(citiAvotiSectionPdfTitle(section, index, total))}
                  photosPersistenceEnabled={photosPersistenceEnabled}
                  onPhotoGroupsStructuralCommit={
                    onPhotoGroupsStructuralCommit
                      ? (next) => onPhotoGroupsStructuralCommit(index, next)
                      : undefined
                  }
                />
                </div>
              </div>
            );
          })}

          {!readOnly && !disabled ? (
            <button
              type="button"
              className="w-full rounded-md border border-dashed border-slate-300 bg-slate-50/80 px-2 py-1.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:border-[var(--color-provin-accent)] hover:bg-white"
              onClick={addSection}
            >
              + Pievienot papildu avotu
            </button>
          ) : null}
        </div>
      </div>
    </AdminCollapsibleShell>
  );
}
