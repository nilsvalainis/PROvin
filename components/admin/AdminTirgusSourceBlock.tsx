"use client";

import { useEffect, useState } from "react";
import { AdminAiFieldError } from "@/components/admin/AdminAiFieldError";
import { AdminAiGenerateWithPrefill } from "@/components/admin/AdminAiGenerateWithPrefill";
import { AdminClearSourceBlockButton } from "@/components/admin/AdminClearSourceBlockButton";
import { AdminCountryCombobox } from "@/components/admin/AdminCountryCombobox";
import { AdminListingPriceHistoryTable } from "@/components/admin/AdminListingPriceHistoryTable";
import { AdminPdfFieldToggle } from "@/components/admin/AdminPdfFieldToggle";
import { PDF_FIELD_ROWS } from "@/lib/pdf-field-toggles-apply";
import { AdminSourceCommentField, type AdminAiSourceCommentSlot } from "@/components/admin/AdminSourceCommentField";
import { AdminSourceCommentTemplates } from "@/components/admin/AdminSourceCommentTemplates";
import { AdminAiContextRawField } from "@/components/admin/AdminAiContextRawField";
import { ListedForSaleFieldChrome } from "@/components/admin/ListedForSaleFieldChrome";
import { AdminSourceBlockHeader } from "@/components/admin/AdminSourceBlockHeader";
import { AdminSourceBlockPhotos } from "@/components/admin/AdminSourceBlockPhotos";
import { AdminArchivePhotoGroupBar } from "@/components/admin/AdminArchivePhotoGroupBar";
import { LISTING_HISTORY_MAX_PHOTOS, type SourceBlockPhotoGroup } from "@/lib/source-block-photo-types";
import { PriceDropArrowIcon } from "@/components/icons/PriceDropArrowIcon";
import { loadListingPriceHistorySnapshot } from "@/lib/admin-listing-history-client";
import { applyAdifyHistoryToTirgus, ADIFY_HISTORY_PAGE_URL } from "@/lib/adify-listing-history";
import { tirgusDatiHistoryPageLookupUrl } from "@/lib/tirgusdati-listing-history";
import type { TirgusFormFields } from "@/lib/admin-source-blocks";
import {
  emptyTirgusFields,
  SOURCE_BLOCK_LABELS,
  LISTING_ANALYSIS_COMMENT_LABEL,
  LISTING_HISTORY_SUBSECTION_TITLE,
  PROVIN_MILEAGE_TABLE_DOM_KIND,
  PROVIN_MILEAGE_TABLE_FIELD,
  TIRGUS_LABEL_CREATED,
  TIRGUS_LABEL_LISTED,
  TIRGUS_LABEL_LISTING_ODO_COUNTRY,
  TIRGUS_LABEL_LISTING_ODO_DATE,
  TIRGUS_LABEL_LISTING_ODOMETER,
  TIRGUS_LABEL_PRICE_DROP,
  tirgusPriceHistoryHasRows,
} from "@/lib/admin-source-blocks";
import {
  applyListingOdometerToTirgus,
  isSsLvListingUrl,
  listingMileageReadingDate,
  LISTING_ODOMETER_COUNTRY_LV,
} from "@/lib/listing-odometer";
import type { ListingMarketSnapshot } from "@/lib/listing-scrape";
import { parseListedForSaleDays, shouldShowListedForSaleCriticalBanner } from "@/lib/tirgus-listed-ui";

import type { AiAdminModelTier } from "@/lib/ai-admin-model-tier";
import { ADMIN_SOURCE_DATA_TABLE_CLASS, ADMIN_SOURCE_TABLE_CELL, ADMIN_SOURCE_TABLE_WRAP_CLASS } from "@/lib/admin-source-data-table";

const inp =
  "min-w-0 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-[var(--color-apple-text)] placeholder:text-slate-400 focus:border-[var(--color-provin-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--color-provin-accent)]/25";

const fetchBtn =
  "rounded-md border border-[var(--color-provin-accent)]/40 bg-[var(--color-provin-accent-soft)]/40 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-apple-text)] transition hover:bg-[var(--color-provin-accent-soft)]/70 disabled:opacity-50";

type StringTirgusKey =
  | "listedForSale"
  | "listingCreated"
  | "priceDrop"
  | "comments"
  | "aiContextRaw"
  | "listingMileageOdometer"
  | "listingMileageDate"
  | "listingMileageCountry";

type Props = {
  value?: TirgusFormFields | null;
  readOnly: boolean;
  disabled?: boolean;
  onChange: (next: TirgusFormFields) => void;
  /** Ievietots „Sludinājuma analīzē” — bez atsevišķas „Tirgus dati” galvenes un ārējā kartītes. */
  variant?: "default" | "embedded";
  /** Zemāks augstums (admin kompaktais skats). */
  compact?: boolean;
  aiComment?: AdminAiSourceCommentSlot;
  /** ss.lv + IRISS EU izsoles + LV tirgus — strukturēta AI analīze. */
  marketAiAllowed?: boolean;
  marketAiBusy?: boolean;
  marketAiError?: string | null;
  onMarketAiAnalyze?: (operatorNotes: string, modelTier: AiAdminModelTier) => void;
  /** Pasūtījuma sludinājuma URL — Adify vēstures ielādei. */
  listingUrl?: string | null;
  sessionId?: string;
  photosPersistenceEnabled?: boolean;
  onPhotoGroupsStructuralCommit?: (next: SourceBlockPhotoGroup[]) => void;
  /** AutoDNA / CarVertical arhīva foto grupa -> izsoļu portālu arhīvs (kļūdas teksts vai null). */
  onMoveArchiveGroup?: (groupId: string) => Promise<string | null>;
};

export function AdminTirgusSourceBlock({
  value,
  readOnly,
  disabled,
  onChange,
  variant = "default",
  compact = false,
  aiComment,
  marketAiAllowed = false,
  marketAiBusy = false,
  marketAiError = null,
  onMarketAiAnalyze,
  listingUrl = "",
  sessionId,
  photosPersistenceEnabled = false,
  onPhotoGroupsStructuralCommit,
  onMoveArchiveGroup,
}: Props) {
  const val = value ?? emptyTirgusFields();
  const [urlDraft, setUrlDraft] = useState(listingUrl?.trim() ?? "");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ssLv = isSsLvListingUrl(listingUrl || urlDraft);
  const setField = (key: StringTirgusKey, v: string) => {
    if (key === "listingCreated" && isSsLvListingUrl(listingUrl || urlDraft)) {
      onChange({
        ...val,
        listingCreated: v,
        listingMileageDate: listingMileageReadingDate(val.priceHistory, val.listingMileageOdometer) || v,
        listingMileageCountry: LISTING_ODOMETER_COUNTRY_LV,
      });
      return;
    }
    onChange({ ...val, [key]: v });
  };

  useEffect(() => {
    const next = listingUrl?.trim() ?? "";
    if (next) setUrlDraft(next);
  }, [listingUrl]);

  const loadAdify = async () => {
    const url = urlDraft.trim();
    if (!url || disabled || readOnly || busy) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const scrapePromise = fetch("/api/admin/scrape-listing", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url }),
          })
            .then(async (res) => (res.ok ? ((await res.json()) as ListingMarketSnapshot) : null))
            .catch(() => null);

      const [data, scrape] = await Promise.all([loadListingPriceHistorySnapshot(url, { onStatus: setProgress }), scrapePromise]);

      if (!data.found) {
        const scrapeNote =
          scrape && scrape.ok === false && typeof scrape.note === "string" && scrape.note.trim()
            ? ` Sludinājuma lapa: ${scrape.note.trim()}`
            : "";
        setError(`${data.message || "Meklētais objekts netika atrasts"}${scrapeNote}`);
        if (scrape?.ok) {
          onChange(
            applyListingOdometerToTirgus(val, {
              listingUrl: url,
              scrapeKm: scrape.currentKm,
              scrapePostedDate: scrape.postedDateRaw,
            }),
          );
        }
        return;
      }

      let next = applyAdifyHistoryToTirgus(val, data);
      setStatus(data.message);
      next = applyListingOdometerToTirgus(next, {
        listingUrl: url,
        scrapeKm: scrape?.ok ? scrape.currentKm : null,
        scrapePostedDate: scrape?.ok ? scrape.postedDateRaw : null,
      });
      onChange(next);
    } catch {
      setError("Neizdevās savienoties ar vēstures avotiem");
    } finally {
      setBusy(false);
    }
  };

  const shell =
    variant === "embedded"
      ? "w-full min-w-0 flex flex-col"
      : "flex h-full min-h-0 flex-col rounded-lg border border-slate-200/90 bg-white p-2 shadow-sm";

  const embDense = variant === "embedded" && compact;
  const cellPad = ADMIN_SOURCE_TABLE_CELL;

  const historyRows = val.priceHistory ?? [];
  const historyPriceChange =
    historyRows.length > 0 ? historyRows[0]!.price - historyRows[historyRows.length - 1]!.price : 0;
  const historyDays = parseListedForSaleDays(val.listedForSale);

  const adifyFetchRow =
    readOnly ? null : (
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="url"
            className={`${inp} min-w-[12rem] flex-1`}
            placeholder="Iekopē sludinājuma saiti (ss.lv, auto24, autoplius…)"
            value={urlDraft}
            disabled={disabled || busy}
            onChange={(e) => setUrlDraft(e.target.value)}
            aria-label="Sludinājuma saite Adify vēsturei"
          />
          <button
            type="button"
            disabled={disabled || busy || !urlDraft.trim()}
            onClick={() => void loadAdify()}
            className={fetchBtn}
          >
            {busy ? (progress.startsWith("Serveris") ? "Gaida pārlūku…" : "Ielasu…") : "Ielasīt vēsturi"}
          </button>
          <a
            href={ADIFY_HISTORY_PAGE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] font-semibold text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline"
          >
            adify.lv
          </a>
          <a
            href={
              urlDraft.trim() ? tirgusDatiHistoryPageLookupUrl(urlDraft.trim()) : "https://tirgusdati.lv/vesture"
            }
            target="_blank"
            rel="noopener noreferrer"
            className="text-[10px] font-semibold text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline"
          >
            tirgusdati.lv
          </a>
        </div>
        {error ? (
          <p className="text-[10px] font-medium text-red-700" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );

  const historyTable = tirgusPriceHistoryHasRows(historyRows) ? (
    <AdminListingPriceHistoryTable
      rows={historyRows}
      priceChangeEur={historyPriceChange}
      durationDays={historyDays}
      foundMessage={status}
      pdfRowPrefix={PDF_FIELD_ROWS.tirgusPrice}
    />
  ) : null;

  const tableBlock = (
    <div className={`min-h-0 w-full ${ADMIN_SOURCE_TABLE_WRAP_CLASS}`}>
      <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[280px] ${embDense ? "text-[10px]" : ""}`}>
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/90 text-left text-[10px] font-medium text-[var(--color-provin-muted)]">
            <th className={cellPad}>
              {TIRGUS_LABEL_LISTED} <AdminPdfFieldToggle k="tirgus:listedForSale" label={TIRGUS_LABEL_LISTED} className="align-middle" />
            </th>
            <th className={cellPad} data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.datums}>
              {TIRGUS_LABEL_CREATED} <AdminPdfFieldToggle k="tirgus:listingCreated" label={TIRGUS_LABEL_CREATED} className="align-middle" />
            </th>
            <th className={cellPad}>
              {TIRGUS_LABEL_PRICE_DROP} <AdminPdfFieldToggle k="tirgus:priceDrop" label={TIRGUS_LABEL_PRICE_DROP} className="align-middle" />
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-slate-100">
            <td className={`${cellPad} align-top`}>
              <ListedForSaleFieldChrome value={val.listedForSale}>
                {readOnly ? (
                  <span
                    className={
                      shouldShowListedForSaleCriticalBanner(val.listedForSale)
                        ? "font-semibold"
                        : "text-[var(--color-provin-muted)]"
                    }
                  >
                    {val.listedForSale.trim() || "-"}
                  </span>
                ) : (
                  <input
                    type="text"
                    className={`${inp} min-w-0`}
                    placeholder="piem., 22"
                    value={val.listedForSale}
                    disabled={disabled}
                    onChange={(e) => setField("listedForSale", e.target.value)}
                    aria-label={TIRGUS_LABEL_LISTED}
                  />
                )}
              </ListedForSaleFieldChrome>
            </td>
            <td className={`${cellPad} align-top`}>
              {readOnly ? (
                <span className="text-[var(--color-provin-muted)]">{val.listingCreated.trim() || "-"}</span>
              ) : (
                <input
                  type="text"
                  className={inp}
                  placeholder="piem., 20.05.2026"
                  value={val.listingCreated}
                  disabled={disabled}
                  data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.datums}
                  onChange={(e) => setField("listingCreated", e.target.value)}
                  aria-label={TIRGUS_LABEL_CREATED}
                />
              )}
            </td>
            <td className={`${cellPad} align-top`}>
              {readOnly ? (
                val.priceDrop.trim() ? (
                  <span className="inline-flex items-center gap-1.5 text-[var(--color-provin-muted)]">
                    <PriceDropArrowIcon />
                    {val.priceDrop.trim()}
                  </span>
                ) : (
                  <span className="text-[var(--color-provin-muted)]">-</span>
                )
              ) : (
                <span className="inline-flex w-full min-w-0 items-center gap-1.5">
                  <PriceDropArrowIcon className="shrink-0" />
                  <input
                    type="text"
                    className={`${inp} min-w-0 flex-1`}
                    placeholder='piem., "-3 790 €"'
                    value={val.priceDrop}
                    disabled={disabled}
                    onChange={(e) => setField("priceDrop", e.target.value)}
                    aria-label={TIRGUS_LABEL_PRICE_DROP}
                  />
                </span>
              )}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );

  const odoDate = ssLv
    ? listingMileageReadingDate(val.priceHistory, val.listingMileageOdometer, val.listingMileageDate) || val.listingCreated
    : val.listingMileageDate;
  const odoCountry = ssLv ? LISTING_ODOMETER_COUNTRY_LV : val.listingMileageCountry;
  const odometerBlock = (
    <div
      className={`min-h-0 w-full ${ADMIN_SOURCE_TABLE_WRAP_CLASS}`}
      data-provin-mileage-table={PROVIN_MILEAGE_TABLE_DOM_KIND}
      data-provin-block="tirgus"
    >
      <table className={`${ADMIN_SOURCE_DATA_TABLE_CLASS} min-w-[280px] ${embDense ? "text-[10px]" : ""}`}>
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/90 text-left text-[10px] font-medium text-[var(--color-provin-muted)]">
            <th className={cellPad} data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.datums}>
              {TIRGUS_LABEL_LISTING_ODO_DATE}
            </th>
            <th className={cellPad} data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.odometrsKm}>
              {TIRGUS_LABEL_LISTING_ODOMETER.replace(/:$/, "")}
            </th>
            <th className={cellPad} data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.valsts}>
              {TIRGUS_LABEL_LISTING_ODO_COUNTRY}{" "}
              <AdminPdfFieldToggle k="tirgus:listingMileage" label="Sludinājuma odometrs" className="align-middle" />
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-slate-100">
            <td className={`${cellPad} align-top`}>
              {readOnly || ssLv ? (
                <span
                  className="text-[var(--color-provin-muted)]"
                  data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.datums}
                  data-provin-block="tirgus"
                  data-row-index={0}
                >
                  {odoDate.trim() || "-"}
                </span>
              ) : (
                <input
                  type="text"
                  className={inp}
                  placeholder="piem., 16.07.2026"
                  value={val.listingMileageDate}
                  disabled={disabled}
                  id={`tirgus-${PROVIN_MILEAGE_TABLE_FIELD.datums}-0`}
                  name={`${PROVIN_MILEAGE_TABLE_FIELD.datums}[0]`}
                  data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.datums}
                  data-provin-block="tirgus"
                  data-row-index={0}
                  onChange={(e) => setField("listingMileageDate", e.target.value)}
                  aria-label={`${TIRGUS_LABEL_LISTING_ODO_DATE} - sludinājuma odometrs`}
                />
              )}
            </td>
            <td className={`${cellPad} align-top`}>
              {readOnly ? (
                <span
                  className="text-[var(--color-provin-muted)]"
                  data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.odometrsKm}
                  data-provin-block="tirgus"
                  data-row-index={0}
                >
                  {val.listingMileageOdometer.trim() || "-"}
                </span>
              ) : (
                <input
                  type="text"
                  inputMode="numeric"
                  className={inp}
                  placeholder="piem., 167 000"
                  value={val.listingMileageOdometer}
                  disabled={disabled}
                  id={`tirgus-${PROVIN_MILEAGE_TABLE_FIELD.odometrsKm}-0`}
                  name={`${PROVIN_MILEAGE_TABLE_FIELD.odometrsKm}[0]`}
                  data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.odometrsKm}
                  data-provin-block="tirgus"
                  data-row-index={0}
                  onChange={(e) => setField("listingMileageOdometer", e.target.value)}
                  aria-label={TIRGUS_LABEL_LISTING_ODOMETER}
                />
              )}
            </td>
            <td className={`${cellPad} align-top`}>
              {readOnly || ssLv ? (
                <span
                  className="text-[var(--color-provin-muted)]"
                  data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.valsts}
                  data-provin-block="tirgus"
                  data-row-index={0}
                >
                  {odoCountry.trim() || "-"}
                </span>
              ) : (
                <AdminCountryCombobox
                  className={inp}
                  value={val.listingMileageCountry}
                  disabled={disabled}
                  placeholder="Valsts"
                  id={`tirgus-${PROVIN_MILEAGE_TABLE_FIELD.valsts}-0`}
                  name={`${PROVIN_MILEAGE_TABLE_FIELD.valsts}[0]`}
                  data-provin-field={PROVIN_MILEAGE_TABLE_FIELD.valsts}
                  data-provin-block="tirgus"
                  data-row-index={0}
                  aria-label={TIRGUS_LABEL_LISTING_ODO_COUNTRY}
                  onChange={(next) => setField("listingMileageCountry", next)}
                />
              )}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );

  const commentsReadonlyClassEmbedded = embDense
    ? "min-h-[32px] whitespace-pre-wrap rounded border border-emerald-100 bg-white/95 px-1.5 py-1 text-[10px] text-[var(--color-provin-muted)]"
    : "min-h-[48px] whitespace-pre-wrap rounded-md border border-emerald-100 bg-white/95 px-2 py-1.5 text-[11px] text-[var(--color-provin-muted)]";
  const commentsReadonlyClassDefault =
    "min-h-[48px] whitespace-pre-wrap rounded-md border border-slate-100 bg-white/90 px-2 py-1.5 text-[11px] text-[var(--color-provin-muted)]";

  const photosBlock =
    sessionId && onPhotoGroupsStructuralCommit ? (
      <AdminSourceBlockPhotos
        sessionId={sessionId}
        photoGroups={val.photoGroups ?? []}
        disabled={readOnly || !!disabled || !photosPersistenceEnabled}
        onCommit={onPhotoGroupsStructuralCommit}
        hidePhotoWatermarks={val.hidePhotoWatermarks === true}
        onHidePhotoWatermarksChange={(next) => onChange({ ...val, hidePhotoWatermarks: next })}
        maxPhotos={LISTING_HISTORY_MAX_PHOTOS}
        blockKey="tirgus"
        renderGroupExtra={(group) => (
          <AdminArchivePhotoGroupBar
            group={group}
            disabled={readOnly || !!disabled || !photosPersistenceEnabled}
            moveLabel="Uz izsoļu arhīvu"
            onMove={onMoveArchiveGroup}
            onGroupChange={(next) =>
              onPhotoGroupsStructuralCommit((val.photoGroups ?? []).map((g) => (g.id === next.id ? { ...g, ...next } : g)))
            }
          />
        )}
      />
    ) : null;

  const commentsBlock =
    variant === "embedded" ? (
      <>
        {photosBlock}
        {!readOnly && !disabled ? (
          <AdminSourceCommentTemplates
            value={val.comments}
            onChange={(next) => setField("comments", next)}
          />
        ) : null}
        <AdminSourceCommentField
          value={val.comments}
          onChange={(next) => setField("comments", next)}
          readOnly={readOnly}
          disabled={disabled}
          compact={embDense}
          ai={aiComment}
          readonlyClassName={commentsReadonlyClassEmbedded}
          pdfKey="tirgus:comments"
          aria-label={`${LISTING_HISTORY_SUBSECTION_TITLE} - ${LISTING_ANALYSIS_COMMENT_LABEL}`}
        />
        <AdminAiContextRawField
          value={val.aiContextRaw}
          onChange={(next) => setField("aiContextRaw", next)}
          readOnly={readOnly}
          disabled={disabled}
          ariaLabel="Tirgus - AI papildu konteksts"
        />
      </>
    ) : (
      <div className="mt-auto w-full min-w-0 shrink-0 pt-2">
        {photosBlock}
        {!readOnly && !disabled ? (
          <AdminSourceCommentTemplates
            value={val.comments}
            onChange={(next) => setField("comments", next)}
          />
        ) : null}
        <AdminSourceCommentField
          value={val.comments}
          onChange={(next) => setField("comments", next)}
          readOnly={readOnly}
          disabled={disabled}
          ai={aiComment}
          readonlyClassName={commentsReadonlyClassDefault}
          pdfKey="tirgus:comments"
          aria-label={`Tirgus - ${LISTING_ANALYSIS_COMMENT_LABEL}`}
        />
        <AdminAiContextRawField
          value={val.aiContextRaw}
          onChange={(next) => setField("aiContextRaw", next)}
          readOnly={readOnly}
          disabled={disabled}
          ariaLabel="Tirgus - AI papildu konteksts"
        />
      </div>
    );

  const marketAnalyzeRow =
    onMarketAiAnalyze ? (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <AdminAiGenerateWithPrefill
          label="Analizēt tirgu (ss.lv + EU izsoles)"
          busy={marketAiBusy}
          disabled={!marketAiAllowed}
          demoOnly={!marketAiAllowed}
          onGenerate={(notes, tier) => onMarketAiAnalyze(notes, tier)}
        />
        <div className="w-full">
          <AdminAiFieldError message={marketAiError} />
        </div>
      </div>
    ) : null;

  const clearFieldsBtn =
    !readOnly ? (
      <AdminClearSourceBlockButton
        sourceLabel={SOURCE_BLOCK_LABELS.tirgus}
        disabled={disabled}
        onClear={() => onChange(emptyTirgusFields())}
      />
    ) : null;

  if (variant === "embedded") {
    return (
      <div className={shell}>
        <div className={embDense ? "space-y-1.5" : "space-y-2"}>
          {clearFieldsBtn ? <div className="flex justify-end">{clearFieldsBtn}</div> : null}
          {marketAnalyzeRow}
          {adifyFetchRow}
          {historyTable}
          {tableBlock}
          {odometerBlock}
          {commentsBlock}
        </div>
      </div>
    );
  }

  return (
    <div className={shell}>
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <AdminSourceBlockHeader blockKey="tirgus" className="mb-0 shrink-0" />
        {clearFieldsBtn}
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
        {adifyFetchRow}
        {historyTable}
        {tableBlock}
        {odometerBlock}
      </div>
      {commentsBlock}
    </div>
  );
}
