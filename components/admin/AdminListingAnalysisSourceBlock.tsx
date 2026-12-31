"use client";

/**
 * Sludinājuma analīze: pārdevēja portrets, foto un iekopētais apraksts.
 */

import { ExternalLink } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { AdminAiPolishRichCommentShell } from "@/components/admin/AdminAiPolishRichCommentShell";
import { AdminAiPolishTextareaShell } from "@/components/admin/AdminAiPolishTextareaShell";
import { AdminAiFieldError } from "@/components/admin/AdminAiFieldError";
import { AdminAiGenerateWithPrefill } from "@/components/admin/AdminAiGenerateWithPrefill";
import { AdminListingAnalysisPhotos } from "@/components/admin/AdminListingAnalysisPhotos";
import { AdminListingPeekTopicChips } from "@/components/admin/AdminListingPeekTopicChips";
import { AdminAiContextRawField } from "@/components/admin/AdminAiContextRawField";
import { AdminRichCommentReadonly } from "@/components/admin/AdminInternalRichCommentEditor";
import { AdminClearSourceBlockButton } from "@/components/admin/AdminClearSourceBlockButton";
import { AdminSourceBlockHeader } from "@/components/admin/AdminSourceBlockHeader";
import { AdminSellerRecordsField } from "@/components/admin/AdminSellerRecordsField";
import { AdminSourceCommentField } from "@/components/admin/AdminSourceCommentField";
import { ListingAnalysisSubsectionHeading } from "@/components/admin/AdminListingAnalysisSectionChrome";
import { AdminPdfFieldToggle } from "@/components/admin/AdminPdfFieldToggle";
import {
  emptyListingAnalysisBlock,
  SOURCE_BLOCK_LABELS,
  LISTING_ANALYSIS_COMMENT_LABEL,
  LISTING_ANALYSIS_EXTRA_SELLER_LABEL,
  LISTING_ANALYSIS_LISTING_PASTE_LABEL,
  LISTING_ANALYSIS_SUBSECTIONS,
  type ListingAnalysisBlockState,
} from "@/lib/admin-source-blocks";
import { ADMIN_LISTING_PASTE_RAW_MAX_LEN } from "@/lib/admin-raw-field-limits";
import { LISTING_ANALYSIS_FIELD_LUCIDE } from "@/lib/admin-lucide-registry";
import { aiExpertSourceCommentToRichHtml, adminRichHtmlToPlainText, plainTextToMinimalRichHtml } from "@/lib/admin-rich-comment-html";
import { toggleListingPeekSentence } from "@/lib/listing-peek-comment-presets";
import {
  LISTING_PHOTO_NO_DEFECTS_LABEL,
  LISTING_PHOTO_NO_DEFECTS_TEXT,
  applyListingPhotoNoDefectsTemplate,
} from "@/lib/admin-listing-photo-comment-presets";
import {
  applyGeneratedAdminAiText,
  parseAdminAiResponse,
  readGeneratedAdminAiText,
} from "@/lib/admin-ai-client-errors";
import { generateAdminAiText } from "@/lib/admin-ai-stream-client";
import type { AiListingCommentField } from "@/lib/admin-ai-listing-field";
import { AI_ADMIN_FIELD_DEFAULT_TIER } from "@/lib/ai-admin-field-defaults";
import type { AiAdminModelTier } from "@/lib/ai-admin-model-tier";
import { isValidHttpUrl } from "@/lib/order-field-validation";
import { ssListingClipboardHtmlToText } from "@/lib/listing-scrape";

const ta =
  "min-h-[72px] w-full rounded-md border border-[var(--admin-field-border)] bg-[var(--admin-field-bg)] px-2 py-1.5 text-[11px] leading-snug text-[var(--admin-field-text)] placeholder:text-[var(--admin-field-placeholder)] focus:border-[var(--color-provin-accent)]/60 focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/20";

/** Foto lauks ir rich HTML; chipi strādā ar plain toggle un atkal ievieto HTML. */
function togglePhotoPeekPhrase(currentHtml: string, phrase: string): string {
  const plain = adminRichHtmlToPlainText(currentHtml);
  const next = toggleListingPeekSentence(plain, phrase);
  if (!next.trim()) return "";
  return plainTextToMinimalRichHtml(next);
}

export type AiListingAnalysisPayload = {
  sessionId: string;
  vin: string | null;
  listingUrl: string | null;
  customerName: string | null;
  notes: string | null;
  sourceBlocks: unknown;
  iriss: string;
  apskatesPlāns: string;
  tehniskoRiskuAnalize: string;
  cenasAtbilstiba: string;
  internalComment?: string;
  mileageComment?: string;
};

/**
 * 02.12: AI lauks fonā serverī (serveris ieraksta melnrakstā, ja lauks pa to laiku nav mainīts).
 * `"unavailable"` - vecais ceļš; `null` - pasūtījums aizvērts (darbs turpinās); `written` - serveris ierakstīja.
 */
export type ListingAiBackgroundRunner = (
  field: "listing_photo" | "listing_seller",
  operatorNotes: string,
  modelTier: string,
  existingDraftPlain: string,
  extra?: Record<string, unknown>,
) => Promise<"unavailable" | null | (({ ok: true; text: string } | { ok: false; error: string; text?: string }) & { written: boolean })>;

type Props = {
  value?: ListingAnalysisBlockState | null;
  readOnly: boolean;
  disabled?: boolean;
  onChange: (next: ListingAnalysisBlockState) => void;
  /** Ārējā „SLUDINĀJUMA ANALĪZE” prioritārā josla — bez atkārtota bloka galvenes. */
  variant?: "default" | "priority";
  /** Zemāks augstums (admin kompaktais skats). */
  compact?: boolean;
  /** Teksta lauku augstums pēc scrollHeight (+ aptuveni viena rinda). */
  autoGrow?: boolean;
  /** AI — ja atļauts šim pasūtījumam (skat. AI_DEMO_ONLY). */
  aiAllowed?: boolean;
  buildAiPayload?: () => AiListingAnalysisPayload;
  sessionId?: string;
  photosPersistenceEnabled?: boolean;
  onListingPhotoGroupsStructuralCommit?: (next: ListingAnalysisBlockState["photoGroups"]) => void;
  /** Pasūtījuma sludinājuma saite — atvēršanai jaunā cilnē pie fotogrāfiju analīzes. */
  listingUrl?: string | null;
  /** Sadala sludinājuma soli: pārdevējs blakus vēsturei, foto blakus aprakstam. */
  panels?: "all" | "seller" | "media";
  runAiInBackground?: ListingAiBackgroundRunner;
};

export function AdminListingAnalysisSourceBlock({
  value,
  readOnly,
  disabled,
  onChange,
  variant = "default",
  compact = false,
  autoGrow = false,
  aiAllowed = true,
  buildAiPayload,
  sessionId,
  photosPersistenceEnabled = false,
  onListingPhotoGroupsStructuralCommit,
  listingUrl,
  panels = "all",
  runAiInBackground,
}: Props) {
  const v = value ?? emptyListingAnalysisBlock();
  const L = LISTING_ANALYSIS_SUBSECTIONS;
  const listingOpenHref = listingUrl?.trim() && isValidHttpUrl(listingUrl.trim()) ? listingUrl.trim() : null;
  const openListingAction = listingOpenHref ? (
    <a
      href={listingOpenHref}
      target="_blank"
      rel="noopener noreferrer"
      title={listingOpenHref}
      className="inline-flex items-center gap-1 rounded-md border border-[var(--admin-field-border)] bg-[var(--admin-field-bg)] px-2 py-1 text-[10px] font-medium text-[var(--admin-field-text)] hover:bg-black/[0.03]"
    >
      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
      Atvērt sludinājumu
    </a>
  ) : null;

  const [sellerAnalyzing, setSellerAnalyzing] = useState(false);
  const [sellerAnalyzeErr, setSellerAnalyzeErr] = useState<string | null>(null);
  const [listingFieldBusy, setListingFieldBusy] = useState<AiListingCommentField | null>(null);
  const [listingFieldErr, setListingFieldErr] = useState<{
    field: AiListingCommentField;
    msg: string;
  } | null>(null);
  const refPaste = useRef<HTMLTextAreaElement>(null);

  const bumpTa = useCallback((el: HTMLTextAreaElement | null) => {
    if (!autoGrow || !el) return;
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 16;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + lh}px`;
  }, [autoGrow]);

  useLayoutEffect(() => {
    if (!autoGrow || readOnly) return;
    bumpTa(refPaste.current);
  }, [autoGrow, readOnly, bumpTa, v.listingPasteRaw]);

  const canRunSellerAi =
    aiAllowed &&
    Boolean(buildAiPayload) &&
    (v.extraSellerName.trim().length > 0 || v.listingPasteRaw.trim().length > 0);

  const canRunPhotoAi = aiAllowed && Boolean(buildAiPayload);

  const runListingFieldAi = useCallback(
    async (
      field: AiListingCommentField,
      operatorNotes: string,
      modelTier: AiAdminModelTier = AI_ADMIN_FIELD_DEFAULT_TIER.listing,
    ) => {
      if (!buildAiPayload || disabled || readOnly || listingFieldBusy) return;
      if (field !== "photoAnalysis" || !canRunPhotoAi) return;
      setListingFieldBusy(field);
      setListingFieldErr(null);
      try {
        const existing = adminRichHtmlToPlainText(v.photoAnalysis).trim();
        const bg = runAiInBackground ? await runAiInBackground("listing_photo", operatorNotes, modelTier, existing) : "unavailable";
        if (bg === null) return;
        if (bg !== "unavailable") {
          applyGeneratedAdminAiText(
            bg,
            (text) => {
              if (!bg.written) onChange({ ...v, photoAnalysis: plainTextToMinimalRichHtml(text) });
            },
            (error) => setListingFieldErr({ field, msg: error }),
          );
          return;
        }
        const base = buildAiPayload();
        const res = await fetch("/api/admin/ai/listing-field-comment", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...base,
            field,
            operatorNotes,
            existingDraftPlain: existing,
            modelTier,
          }),
        });
        const { data, parseFailed } = await parseAdminAiResponse(res);
        const generated = readGeneratedAdminAiText(
          res,
          data,
          parseFailed,
          "AI: neizdevās ģenerēt komentāru",
        );
        if (
          !applyGeneratedAdminAiText(
            generated,
            (text) => onChange({ ...v, photoAnalysis: plainTextToMinimalRichHtml(text) }),
            (error) => setListingFieldErr({ field, msg: error }),
          )
        ) {
          return;
        }
      } catch {
        setListingFieldErr({ field, msg: "AI: neizdevās savienoties" });
      } finally {
        setListingFieldBusy(null);
      }
    },
    [
      buildAiPayload,
      canRunPhotoAi,
      disabled,
      listingFieldBusy,
      onChange,
      readOnly,
      runAiInBackground,
      v,
    ],
  );

  const runSellerAiAnalyze = useCallback(
    async (operatorNotes: string, modelTier: AiAdminModelTier = AI_ADMIN_FIELD_DEFAULT_TIER.seller) => {
      if (!canRunSellerAi || sellerAnalyzing || disabled || readOnly || !buildAiPayload) return;
      setSellerAnalyzing(true);
      setSellerAnalyzeErr(null);
      try {
        const existingSeller = adminRichHtmlToPlainText(v.sellerPortrait).trim();
        const bg = runAiInBackground
          ? await runAiInBackground("listing_seller", operatorNotes, modelTier, existingSeller, { extraSellerName: v.extraSellerName })
          : "unavailable";
        if (bg === null) return;
        if (bg !== "unavailable") {
          applyGeneratedAdminAiText(
            bg,
            (text) => {
              if (!bg.written) onChange({ ...v, sellerPortrait: aiExpertSourceCommentToRichHtml(text) });
            },
            setSellerAnalyzeErr,
          );
          return;
        }
        const generated = await generateAdminAiText(
          "/api/admin/ai/seller-analysis",
          {
            ...buildAiPayload(),
            extraSellerName: v.extraSellerName,
            operatorNotes,
            existingDraftPlain: adminRichHtmlToPlainText(v.sellerPortrait).trim(),
            modelTier,
          },
          "AI: neizdevās analizēt pārdevēju",
        );
        applyGeneratedAdminAiText(
          generated,
          (text) => onChange({ ...v, sellerPortrait: aiExpertSourceCommentToRichHtml(text) }),
          setSellerAnalyzeErr,
        );
      } catch {
        setSellerAnalyzeErr("AI: neizdevās savienoties");
      } finally {
        setSellerAnalyzing(false);
      }
    },
    [buildAiPayload, canRunSellerAi, disabled, onChange, readOnly, runAiInBackground, sellerAnalyzing, v],
  );

  const shell =
    variant === "priority"
      ? "w-full min-w-0 flex flex-col"
      : "flex h-full min-h-0 flex-col rounded-xl border-0 bg-transparent p-2 shadow-[0_2px_22px_rgba(15,23,42,0.055)]";

  const taPriority =
    "min-h-[72px] w-full rounded-md border border-[var(--admin-field-border)] bg-[var(--admin-field-bg)] px-2 py-1.5 text-[11px] leading-snug text-[var(--admin-field-text)] placeholder:text-[var(--admin-field-placeholder)] focus:border-emerald-500/70 focus:outline-none focus:ring-1 focus:ring-emerald-500/25 dark:focus:border-emerald-400/80";
  const taPriorityCompact =
    "min-h-[52px] w-full rounded-md border border-[var(--admin-field-border)] bg-[var(--admin-field-bg)] px-1.5 py-1 text-[10px] leading-snug text-[var(--admin-field-text)] placeholder:text-[var(--admin-field-placeholder)] focus:border-emerald-500/70 focus:outline-none focus:ring-1 focus:ring-emerald-500/25 dark:focus:border-emerald-400/80";
  const inputClass =
    "w-full rounded-md border border-[var(--admin-field-border)] bg-[var(--admin-field-bg)] px-2 py-1.5 text-[11px] leading-snug text-[var(--admin-field-text)] placeholder:text-[var(--admin-field-placeholder)] focus:border-[var(--color-provin-accent)]/60 focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/20";

  const pri = variant === "priority";
  const dense = compact && pri;

  const pasteTaClass = pri ? (dense ? taPriorityCompact : taPriority) : ta;

  const roBox = (denseInner: boolean) =>
    denseInner
      ? "min-h-[32px] rounded border border-emerald-100/50 bg-transparent px-1.5 py-1 text-[10px] text-slate-500"
      : "min-h-[48px] rounded-md border border-emerald-100/50 bg-transparent px-2 py-1.5 text-[11px] text-slate-500";

  const roDefault = "min-h-[48px] rounded-md border border-slate-200/40 bg-transparent px-2 py-1.5 text-[11px] text-slate-500";

  const showSeller = panels !== "media";
  const showMedia = panels !== "seller";
  const clearFieldsBtn =
    !readOnly && showSeller ? (
      <AdminClearSourceBlockButton
        sourceLabel={SOURCE_BLOCK_LABELS.listing_analysis}
        disabled={disabled}
        onClear={() => onChange(emptyListingAnalysisBlock())}
      />
    ) : null;

  return (
    <div className={shell}>
      {variant === "default" ? (
        <div className="mb-1.5 flex flex-wrap items-start justify-between gap-2">
          <AdminSourceBlockHeader blockKey="listing_analysis" className="mb-0" />
          {clearFieldsBtn}
        </div>
      ) : clearFieldsBtn ? (
        <div className="mb-1.5 flex justify-end">{clearFieldsBtn}</div>
      ) : null}
      <div className={dense ? "space-y-2" : "space-y-2.5"}>
        {showSeller ? (
        <ListingAnalysisSubsectionHeading
          className="h-full"
          icon={LISTING_ANALYSIS_FIELD_LUCIDE.sellerPortrait}
          title={L.sellerPortrait}
          titleExtra={<AdminPdfFieldToggle k="listing_analysis:sellerPortrait" label={L.sellerPortrait} />}
          compact={dense}
          action={
            !readOnly ? (
              <AdminAiGenerateWithPrefill
                label="Analizēt Pārdevēju"
                busy={sellerAnalyzing}
                disabled={!canRunSellerAi || readOnly || disabled}
                demoOnly={!aiAllowed}
                recommendedTier={AI_ADMIN_FIELD_DEFAULT_TIER.seller}
                onGenerate={(operatorNotes, modelTier) => void runSellerAiAnalyze(operatorNotes, modelTier)}
              />
            ) : undefined
          }
        >
          <label className="mb-1.5 block min-w-0">
            <span
              className={
                dense
                  ? "mb-0.5 block text-[9px] font-medium text-slate-400"
                  : "mb-0.5 block text-[10px] font-medium text-slate-400"
              }
            >
              {LISTING_ANALYSIS_EXTRA_SELLER_LABEL}
            </span>
            {readOnly ? (
              <div className={pri ? roBox(!!dense) : roDefault}>{v.extraSellerName.trim() || "-"}</div>
            ) : (
              <input
                type="text"
                className={dense ? `${inputClass} py-1 text-[10px]` : inputClass}
                disabled={disabled}
                value={v.extraSellerName}
                onChange={(e) => onChange({ ...v, extraSellerName: e.target.value })}
                placeholder="piem., SIA Auto Centrs"
                autoComplete="off"
                aria-label={LISTING_ANALYSIS_EXTRA_SELLER_LABEL}
              />
            )}
          </label>
          <AdminAiFieldError message={sellerAnalyzeErr} />
          {readOnly ? (
            <AdminRichCommentReadonly html={v.sellerPortrait} className={pri ? roBox(!!dense) : roDefault} />
          ) : (
            <AdminAiPolishRichCommentShell
              value={v.sellerPortrait}
              onChange={(next) => onChange({ ...v, sellerPortrait: next })}
              disabled={disabled}
              compact={pri && dense}
              aria-label={`${L.sellerPortrait} - ${LISTING_ANALYSIS_COMMENT_LABEL}`}
            />
          )}
        </ListingAnalysisSubsectionHeading>
        ) : null}

        {showMedia ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-stretch">
        <ListingAnalysisSubsectionHeading
          className="h-full"
          icon={LISTING_ANALYSIS_FIELD_LUCIDE.photoAnalysis}
          title={L.photoAnalysis}
          titleExtra={<AdminPdfFieldToggle k="listing_analysis:photoAnalysis" label={L.photoAnalysis} />}
          compact={dense}
          action={openListingAction}
        >
          {readOnly ? (
            <AdminRichCommentReadonly html={v.photoAnalysis} className={pri ? roBox(!!dense) : roDefault} />
          ) : (
            <>
              <div className="mb-1.5 flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[9px] font-medium uppercase tracking-wide text-[var(--color-provin-muted)]">
                    Šabloni
                  </span>
                  <button
                    type="button"
                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[var(--color-provin-muted)] hover:border-[var(--color-provin-accent)]/40 hover:bg-slate-50"
                    title={LISTING_PHOTO_NO_DEFECTS_TEXT}
                    onClick={() =>
                      onChange({
                        ...v,
                        photoAnalysis: applyListingPhotoNoDefectsTemplate(v.photoAnalysis),
                      })
                    }
                  >
                    {LISTING_PHOTO_NO_DEFECTS_LABEL}
                  </button>
                </div>
                <AdminListingPeekTopicChips
                  topicId="photos"
                  fieldText={adminRichHtmlToPlainText(v.photoAnalysis)}
                  disabled={disabled}
                  onToggle={(text) =>
                    onChange({ ...v, photoAnalysis: togglePhotoPeekPhrase(v.photoAnalysis, text) })
                  }
                />
              </div>
              <AdminSourceCommentField
                label=""
                value={v.photoAnalysis}
                onChange={(next) => onChange({ ...v, photoAnalysis: next })}
                disabled={disabled}
                compact={pri && dense}
                aria-label={`${L.photoAnalysis} - ${LISTING_ANALYSIS_COMMENT_LABEL}`}
                ai={{
                  allowed: aiAllowed,
                  busy: listingFieldBusy === "photoAnalysis",
                  error: listingFieldErr?.field === "photoAnalysis" ? listingFieldErr.msg : null,
                  hasSourceData: canRunPhotoAi,
                  onGenerate: (notes, tier) => void runListingFieldAi("photoAnalysis", notes, tier),
                }}
              />
            </>
          )}
          {sessionId && onListingPhotoGroupsStructuralCommit ? (
            <AdminListingAnalysisPhotos
              sessionId={sessionId}
              photoGroups={v.photoGroups ?? []}
              disabled={readOnly || disabled || !photosPersistenceEnabled}
              onPhotoGroupsStructuralCommit={(next) => onListingPhotoGroupsStructuralCommit(next)}
              hidePhotoWatermarks={v.hidePhotoWatermarks === true}
              onHidePhotoWatermarksChange={(next) => onChange({ ...v, hidePhotoWatermarks: next })}
            />
          ) : null}
        </ListingAnalysisSubsectionHeading>

        <ListingAnalysisSubsectionHeading
          className="h-full"
          icon={LISTING_ANALYSIS_FIELD_LUCIDE.listingPasteRaw}
          title={LISTING_ANALYSIS_LISTING_PASTE_LABEL}
          compact={dense}
        >
          {readOnly ? (
            <div
              className={
                pri
                  ? dense
                    ? "min-h-[32px] whitespace-pre-wrap rounded border border-emerald-100/50 bg-transparent px-1.5 py-1 text-[10px] text-slate-500"
                    : "min-h-[48px] whitespace-pre-wrap rounded-md border border-emerald-100/50 bg-transparent px-2 py-1.5 text-[11px] text-slate-500"
                  : "min-h-[48px] whitespace-pre-wrap rounded-md border border-slate-200/40 bg-transparent px-2 py-1.5 text-[11px] text-slate-500"
              }
            >
              {v.listingPasteRaw.trim() || "-"}
            </div>
          ) : (
            <AdminAiPolishTextareaShell
              value={v.listingPasteRaw}
              disabled={disabled}
              onPolished={(next) =>
                onChange({ ...v, listingPasteRaw: next.slice(0, ADMIN_LISTING_PASTE_RAW_MAX_LEN) })
              }
            >
              <textarea
                ref={refPaste}
                className={`${pasteTaClass} ${autoGrow && !readOnly ? "resize-none overflow-hidden" : ""}`}
                disabled={disabled}
                rows={dense ? 2 : 4}
                value={v.listingPasteRaw}
                maxLength={ADMIN_LISTING_PASTE_RAW_MAX_LEN}
                onChange={(e) =>
                  onChange({
                    ...v,
                    listingPasteRaw: e.target.value.slice(0, ADMIN_LISTING_PASTE_RAW_MAX_LEN),
                  })
                }
                onPaste={(e) => {
                  // 16.12 (Nils): ss.lv / ss.com aprīkojumā pārlūks kopē arī neatzīmētās (pelēkās) pozīcijas.
                  const cleaned = ssListingClipboardHtmlToText(e.clipboardData.getData("text/html"));
                  if (cleaned == null) return;
                  e.preventDefault();
                  const ta = e.currentTarget;
                  const start = ta.selectionStart ?? v.listingPasteRaw.length;
                  const end = ta.selectionEnd ?? start;
                  const next = `${v.listingPasteRaw.slice(0, start)}${cleaned}${v.listingPasteRaw.slice(end)}`;
                  onChange({ ...v, listingPasteRaw: next.slice(0, ADMIN_LISTING_PASTE_RAW_MAX_LEN) });
                }}
                placeholder=""
                aria-label={`${LISTING_ANALYSIS_LISTING_PASTE_LABEL} - ievade analīzei (nav PDF)`}
              />
            </AdminAiPolishTextareaShell>
          )}
        </ListingAnalysisSubsectionHeading>
        </div>
        ) : null}
        {showMedia ? (
          <AdminSellerRecordsField
            records={v.sellerRecords ?? []}
            note={v.sellerRecordsNote ?? ""}
            onChange={(patch) => onChange({ ...v, ...patch })}
            readOnly={readOnly}
            disabled={disabled}
            compact={dense}
          />
        ) : null}
      </div>
      {showMedia ? (
      <AdminAiContextRawField
        value={v.aiContextRaw}
        onChange={(next) => onChange({ ...v, aiContextRaw: next })}
        readOnly={readOnly}
        disabled={disabled}
        ariaLabel="Sludinājuma analīze - AI papildu konteksts"
      />
      ) : null}
    </div>
  );
}
