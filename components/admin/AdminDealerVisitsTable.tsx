"use client";

/**
 * 03.12.2026 (Nils «jā», makets A): dīlera datu viena vizīšu tabula.
 * Dators: viena zema rinda = datums, km, valsts, serviss, darbi; «⋯» izvērš oriģinālu, fakta kodu, tagus, dzēšanu.
 * Telefons: saraksts; pieskāriens atver apakšējo lapu ar 44 px laukiem.
 * Dati paliek `serviceWorks` + `serviceHistory` (sk. `lib/dealer-visits-view.ts`).
 * PDF ķeksis (`pdf`): datorā mazs ķeksis rindas galā, telefonā apakšējā lapā; izslēgta rinda pelēcīga.
 */

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AdminCountryCombobox } from "@/components/admin/AdminCountryCombobox";
import { CountryFlagWithCode } from "@/components/admin/CountryFlagWithCode";
import { AdminMobileSheet } from "@/components/admin/AdminMobileSheet";
import { formatServiceWorkOdometer } from "@/lib/auto-records-service-works";
import { pdfCountryCodeLetters, pdfCountryFlagEmoji } from "@/lib/pdf-country-flags";
import type { DealerVisitPatch, DealerVisitViewRow } from "@/lib/dealer-visits-view";
import {
  odometerEntryErrorHintLv,
  type OdometerEntryError,
} from "@/lib/odometer-entry-errors";

/** Rindas PDF slēdzis (vizīte + tai piesaistītais odometra rādījums vienlaikus). */
export type DealerVisitPdfControl = {
  isOn: (row: DealerVisitViewRow) => boolean;
  set: (row: DealerVisitViewRow, on: boolean) => void;
  readOnly: boolean;
};

const PDF_OFF_ROW = "opacity-50";

export type DealerVisitRowMeta = {
  original: string;
  factId: string | null;
  tags: string[];
  needsLv: boolean;
};

type Props = {
  rows: DealerVisitViewRow[];
  errors: Map<string, OdometerEntryError>;
  meta: (row: DealerVisitViewRow) => DealerVisitRowMeta;
  readOnly: boolean;
  disabled?: boolean;
  mobile: boolean;
  onPatch: (row: DealerVisitViewRow, patch: DealerVisitPatch) => void;
  onAdd: (input: DealerVisitPatch) => void;
  onDelete: (row: DealerVisitViewRow) => void;
  /** Rīki virs tabulas labajā pusē (piem. «Dzēst odometru»). */
  tools?: ReactNode;
  /** Zem virsrakstes (km josla, brīdinājumi). */
  belowHeader?: ReactNode;
  ariaPrefix: string;
  /** Rindu PDF ķekši (tikai pasūtījuma darba zonā). */
  pdf?: DealerVisitPdfControl | null;
};

const COUNTRY_SET = new Set([
  "Latvija",
  "Vācija",
  "Beļģija",
  "Francija",
  "Dānija",
  "Nīderlande",
  "Igaunija",
  "Lietuva",
  "Spānija",
  "Itālija",
  "Somija",
  "Zviedrija",
  "Polija",
  "Austrija",
  "ASV",
]);

type Field = "date" | "odometer" | "country" | "location" | "works";

const flatBtn =
  "inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const primaryBtn =
  "inline-flex items-center gap-1 rounded-md border border-[var(--color-provin-accent)] bg-[var(--color-provin-accent)] px-2 py-0.5 text-[11px] font-semibold text-white disabled:opacity-50";
const pill =
  "inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-1.5 py-px text-[10px] font-semibold text-slate-700";
const pillAmber =
  "inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-1.5 py-px text-[10px] font-semibold text-slate-700";
const editInp =
  "block w-full min-w-0 rounded-md border border-[var(--color-provin-accent)] bg-white px-1.5 py-0.5 text-[12px] text-[var(--color-apple-text)] shadow-[0_0_0_3px_rgba(0,97,210,0.12)] focus:outline-none";

/** Latviešu vienskaitlis skaitļiem, kas beidzas ar 1 (izņemot 11). */
function lv(n: number, one: string, many: string): string {
  return `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : many}`;
}

function kmText(raw: string): string {
  const f = formatServiceWorkOdometer(raw);
  return f ? f.replace(/ km$/, "") : "";
}

function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
      <path d="M5 12h.01M12 12h.01M19 12h.01" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

/** Teksts, kas pēc klikšķa kļūst par lauku; saglabā uz blur / Enter, Esc atceļ. */
function InlineEdit({
  value,
  display,
  editing,
  onStart,
  onCommit,
  onCancel,
  multiline,
  numeric,
  ariaLabel,
  placeholder,
}: {
  value: string;
  display: ReactNode;
  editing: boolean;
  onStart: () => void;
  onCommit: (next: string) => void;
  onCancel: () => void;
  multiline?: boolean;
  numeric?: boolean;
  ariaLabel: string;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState(value);
  const doneRef = useRef(false);
  useEffect(() => {
    if (editing) {
      setDraft(value);
      doneRef.current = false;
    }
  }, [editing, value]);
  if (!editing) {
    return (
      <button
        type="button"
        className="block w-full min-w-0 cursor-text truncate !rounded-none !border-0 !bg-transparent px-0 py-0 text-left"
        onClick={onStart}
        aria-label={ariaLabel}
      >
        {display}
      </button>
    );
  }
  const finish = (commit: boolean) => {
    if (doneRef.current) return;
    doneRef.current = true;
    if (commit && draft !== value) onCommit(draft);
    else onCancel();
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      finish(false);
    } else if (e.key === "Enter" && (!multiline || !e.shiftKey)) {
      e.preventDefault();
      finish(true);
    }
  };
  return multiline ? (
    <textarea
      autoFocus
      rows={Math.min(6, Math.max(2, draft.split("\n").length))}
      className={`${editInp} resize-y leading-snug`}
      value={draft}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={onKey}
    />
  ) : (
    <input
      autoFocus
      type="text"
      inputMode={numeric ? "numeric" : undefined}
      className={`${editInp} ${numeric ? "text-right tabular-nums" : ""}`}
      value={draft}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={onKey}
    />
  );
}

function CountryEdit({
  value,
  onCommit,
  onCancel,
  ariaLabel,
}: {
  value: string;
  onCommit: (next: string) => void;
  onCancel: () => void;
  ariaLabel: string;
}) {
  const [draft, setDraft] = useState(value);
  const doneRef = useRef(false);
  const finish = (next: string | null) => {
    if (doneRef.current) return;
    doneRef.current = true;
    if (next != null && next.trim() !== value.trim()) onCommit(next);
    else onCancel();
  };
  return (
    <div
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) finish(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") finish(null);
        else if (e.key === "Enter") finish(draft);
      }}
    >
      <AdminCountryCombobox
        className={editInp}
        value={draft}
        aria-label={ariaLabel}
        onChange={(next) => {
          setDraft(next);
          if (COUNTRY_SET.has(next)) finish(next);
        }}
      />
    </div>
  );
}

function CountryDisplay({ row }: { row: DealerVisitViewRow }) {
  if (!row.country.trim()) return <span className="text-slate-400">-</span>;
  return (
    <span className={row.countryInferred ? "opacity-60" : ""} title={row.countryInferred ? "Secināta no citiem avotiem" : row.country}>
      <CountryFlagWithCode countryLabel={row.country} className="!justify-start !gap-1 !text-[11px]" />
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Dators                                                              */
/* ------------------------------------------------------------------ */

function DesktopTable({
  rows,
  errors,
  meta,
  readOnly,
  disabled,
  onPatch,
  onDelete,
  ariaPrefix,
  pdf,
}: Omit<Props, "mobile" | "onAdd" | "tools" | "belowHeader">) {
  const [editing, setEditing] = useState<{ key: string; field: Field } | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const editable = !readOnly && !disabled;
  const isEditing = (row: DealerVisitViewRow, field: Field) =>
    editable && editing?.key === row.key && editing.field === field;
  const start = (row: DealerVisitViewRow, field: Field) => {
    if (editable) setEditing({ key: row.key, field });
  };
  const stop = () => setEditing(null);
  const commit = (row: DealerVisitViewRow, patch: DealerVisitPatch) => {
    setEditing(null);
    onPatch(row, patch);
  };
  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const td = "h-7 overflow-hidden whitespace-nowrap border-b border-slate-100 px-1.5 align-middle";

  return (
    <table className="w-full table-fixed border-collapse text-[12px] text-[var(--color-apple-text)]" data-dealer-visits="desktop">
      <colgroup>
        <col style={{ width: 90 }} />
        <col style={{ width: 70 }} />
        <col style={{ width: 58 }} />
        <col style={{ width: 150 }} />
        <col />
        <col style={{ width: (errors.size > 0 ? 132 : 34) + (pdf ? 20 : 0) }} />
      </colgroup>
      <thead>
        <tr className="text-left text-[9.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">
          <th className="border-b border-slate-200 px-1.5 pb-1">Datums</th>
          <th className="border-b border-slate-200 px-1.5 pb-1 text-right">km</th>
          <th className="border-b border-slate-200 px-1.5 pb-1">Valsts</th>
          <th className="border-b border-slate-200 px-1.5 pb-1">Serviss</th>
          <th className="border-b border-slate-200 px-1.5 pb-1">Darbi (LV)</th>
          <th className="border-b border-slate-200 px-1.5 pb-1 pr-7 text-right" aria-label="Darbības">
            {pdf ? "PDF" : null}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const err = errors.get(row.key) ?? null;
          const m = meta(row);
          const open = expanded.has(row.key);
          const kmMissing = row.kind === "visit" && !row.odometer.replace(/\D/g, "");
          const rowBg = err ? "[&>td]:!bg-amber-50" : open ? "[&>td]:!bg-[#f5f8fe]" : "";
          const editingWorks = isEditing(row, "works");
          const pdfOn = pdf ? pdf.isOn(row) : true;
          return [
            <tr key={row.key} className={`${rowBg}${pdfOn ? "" : ` ${PDF_OFF_ROW}`}`} data-pdf-off={pdfOn ? undefined : "1"} data-dealer-visit-kind={row.kind} data-entry-error={err ? err.reason : undefined}>
              <td className={`${td} tabular-nums`}>
                <InlineEdit
                  value={row.date}
                  display={row.date || <span className="text-slate-400">-</span>}
                  editing={isEditing(row, "date")}
                  onStart={() => start(row, "date")}
                  onCommit={(v) => commit(row, { date: v })}
                  onCancel={stop}
                  ariaLabel={`${ariaPrefix} datums ${row.date}`}
                  placeholder="01.12.2023"
                />
              </td>
              <td className={`${td} text-right tabular-nums ${kmMissing && !isEditing(row, "odometer") ? "!bg-rose-50" : ""}`}>
                <InlineEdit
                  value={row.odometer}
                  numeric
                  display={kmMissing ? <span className="block text-right">nav</span> : <span className="block text-right">{kmText(row.odometer)}</span>}
                  editing={isEditing(row, "odometer")}
                  onStart={() => start(row, "odometer")}
                  onCommit={(v) => commit(row, { odometer: v })}
                  onCancel={stop}
                  ariaLabel={`${ariaPrefix} km ${row.date}`}
                />
              </td>
              <td className={td}>
                {isEditing(row, "country") ? (
                  <CountryEdit
                    value={row.countryInferred ? "" : row.country}
                    onCommit={(v) => commit(row, { country: v })}
                    onCancel={stop}
                    ariaLabel={`${ariaPrefix} valsts ${row.date}`}
                  />
                ) : (
                  <button
                    type="button"
                    className="block w-full !rounded-none !border-0 !bg-transparent text-left"
                    onClick={() => start(row, "country")}
                    disabled={!editable || (row.odoIndex == null && !row.odometer.replace(/\D/g, ""))}
                    aria-label={`${ariaPrefix} valsts ${row.date}`}
                  >
                    <CountryDisplay row={row} />
                  </button>
                )}
              </td>
              {row.kind === "odometer" && !isEditing(row, "location") && !editingWorks && !err ? (
                <td className={td} colSpan={2}>
                  <button
                    type="button"
                    className="block w-full !rounded-none !border-0 !bg-transparent text-left"
                    onClick={() => start(row, "works")}
                    disabled={!editable}
                    aria-label={`${ariaPrefix} pievienot darbus ${row.date}`}
                  >
                    <span className={pill}>Tikai odometrs</span>
                  </button>
                </td>
              ) : (
                <>
                  <td className={`${td} text-slate-600`} title={row.location}>
                    <InlineEdit
                      value={row.location}
                      display={row.location || <span className="text-slate-300">-</span>}
                      editing={isEditing(row, "location")}
                      onStart={() => start(row, "location")}
                      onCommit={(v) => commit(row, { location: v })}
                      onCancel={stop}
                      ariaLabel={`${ariaPrefix} serviss ${row.date}`}
                    />
                  </td>
                  <td
                    className={`${td} ${editingWorks ? "h-auto whitespace-normal py-1" : ""} ${m.needsLv && !err ? "!bg-amber-50" : ""}`}
                    title={editingWorks ? undefined : row.works}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {err && !editingWorks ? (
                        <span className="inline-flex shrink-0 items-center rounded-full border border-amber-300 bg-amber-100 px-1.5 py-px text-[10px] font-semibold text-slate-800">
                          {`Iespējama ievades kļūda: ${odometerEntryErrorHintLv(err)}`}
                        </span>
                      ) : null}
                      <span className="min-w-0 flex-1">
                        {err && row.kind === "odometer" && !editingWorks ? (
                          <span className={pill}>Tikai odometrs</span>
                        ) : (
                          <InlineEdit
                            value={row.works}
                            multiline
                            display={
                              row.works ||
                              (m.original ? <span className="text-slate-400">{m.original}</span> : <span className="text-slate-300">-</span>)
                            }
                            editing={editingWorks}
                            onStart={() => start(row, "works")}
                            onCommit={(v) => commit(row, { works: v })}
                            onCancel={stop}
                            ariaLabel={`${ariaPrefix} darbi ${row.date}`}
                          />
                        )}
                      </span>
                    </span>
                  </td>
                </>
              )}
              <td className={`${td} pr-0 text-right`}>
                <span className="inline-flex items-center justify-end gap-1">
                  {err && editable && err.expectedKm != null ? (
                    <button
                      type="button"
                      className="rounded-md border border-slate-300 bg-white px-1.5 py-px text-[10px] font-semibold text-slate-800 hover:bg-slate-50"
                      onClick={() => onPatch(row, { odometer: String(err.expectedKm) })}
                      title={`Labot uz ${kmText(String(err.expectedKm))} km`}
                      aria-label={`${ariaPrefix} labot km ${row.date}`}
                    >
                      Labot
                    </button>
                  ) : null}
                  {err && editable ? (
                    <button
                      type="button"
                      className="rounded-md border border-slate-300 bg-white px-1.5 py-px text-[10px] font-semibold text-slate-800 hover:bg-slate-50"
                      onClick={() => onDelete(row)}
                      aria-label={`${ariaPrefix} dzēst rindu ${row.date}`}
                    >
                      Dzēst
                    </button>
                  ) : null}
                  {pdf ? (
                    <input
                      type="checkbox"
                      className="provin-pdf-field-toggle h-3 w-3 shrink-0 cursor-pointer rounded border-slate-300/80 text-[var(--color-provin-accent)] opacity-70 hover:opacity-100 focus:ring-[var(--color-provin-accent)]/25"
                      checked={pdfOn}
                      disabled={pdf.readOnly}
                      onChange={(e) => pdf.set(row, e.target.checked)}
                      title={pdfOn ? "Rāda PDF" : "Nerāda PDF"}
                      aria-label={`${ariaPrefix} rinda ${row.date} - rādīt PDF`}
                      data-dealer-visit-pdf="1"
                    />
                  ) : null}
                  <button
                    type="button"
                    className="inline-flex h-6 w-6 items-center justify-center !rounded-md !border-0 !bg-transparent text-slate-500 hover:!bg-slate-100"
                    onClick={() => toggle(row.key)}
                    aria-expanded={open}
                    aria-label={`${ariaPrefix} vairāk ${row.date}`}
                  >
                    <MoreIcon />
                  </button>
                </span>
              </td>
            </tr>,
            open ? (
              <tr key={`${row.key}-x`} className="[&>td]:!bg-[#f5f8fe]">
                <td colSpan={6} className="border-b border-slate-100 px-1.5 pb-2 pt-1">
                  <div className="grid grid-cols-[72px_1fr] gap-x-2.5 gap-y-1 text-[11px] leading-snug">
                    {m.original ? (
                      <>
                        <span className="pt-px text-[9.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">Oriģināls</span>
                        <span className="whitespace-pre-wrap text-slate-600">{m.original}</span>
                      </>
                    ) : null}
                    {m.factId || m.tags.length > 0 ? (
                      <>
                        <span className="pt-px text-[9.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">Tagi</span>
                        <span className="flex flex-wrap gap-1">
                          {m.factId ? <span className={pill}>{m.factId}</span> : null}
                          {m.tags.map((t) => (
                            <span key={t} className={pill}>
                              {t}
                            </span>
                          ))}
                        </span>
                      </>
                    ) : null}
                    {editable ? (
                      <div className="col-start-2 mt-0.5 flex gap-1.5">
                        <button type="button" className={flatBtn} onClick={() => onDelete(row)}>
                          Dzēst rindu
                        </button>
                      </div>
                    ) : null}
                  </div>
                </td>
              </tr>
            ) : null,
          ];
        })}
      </tbody>
    </table>
  );
}

/* ------------------------------------------------------------------ */
/* Telefons                                                            */
/* ------------------------------------------------------------------ */

type Draft = { date: string; odometer: string; country: string; location: string; works: string };

const sheetInp =
  "block w-full min-w-0 min-h-[44px] rounded-[10px] border border-[var(--am-hair,#e2e8f0)] bg-[var(--am-s1,#ffffff)] px-3 py-2.5 text-[16px] leading-snug text-[var(--am-ink,#1d1d1f)] focus:border-[var(--color-provin-accent)] focus:outline-none";
const sheetLbl = "mb-1 block text-[11px] font-semibold text-[var(--am-ink2,#6e6e73)]";

function MobileSheet({
  target,
  meta,
  error,
  editable,
  onClose,
  onSave,
  onDelete,
  pdf,
}: {
  pdf?: DealerVisitPdfControl | null;
  target: { row: DealerVisitViewRow | null } | null;
  meta: DealerVisitRowMeta | null;
  error: OdometerEntryError | null;
  editable: boolean;
  onClose: () => void;
  onSave: (draft: Draft) => void;
  onDelete: (() => void) | null;
}) {
  const row = target?.row ?? null;
  const [draft, setDraft] = useState<Draft>({ date: "", odometer: "", country: "", location: "", works: "" });
  useEffect(() => {
    if (!target) return;
    setDraft({
      date: row?.date ?? "",
      odometer: row?.odometer ?? "",
      country: row && !row.countryInferred ? row.country : "",
      location: row?.location ?? "",
      works: row?.works ?? "",
    });
  }, [target, row]);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const title = !row ? "Jauna rinda" : row.kind === "odometer" ? "Odometrs" : "Vizīte";
  return (
    <AdminMobileSheet open={target != null} title={title} subtitle={error ? `Iespējama ievades kļūda: ${odometerEntryErrorHintLv(error)}` : undefined} onClose={onClose} opaque>
      <div className="pb-1" data-dealer-visit-sheet="1">
        <div className="mb-2.5 grid grid-cols-[1.1fr_1fr_0.9fr] gap-2">
          <label>
            <span className={sheetLbl}>Datums</span>
            <input className={sheetInp} value={draft.date} disabled={!editable} inputMode="numeric" placeholder="01.12.2023" onChange={(e) => set({ date: e.target.value })} />
          </label>
          <label>
            <span className={sheetLbl}>km</span>
            <input
              className={`${sheetInp} tabular-nums ${!draft.odometer.replace(/\D/g, "") && row?.kind === "visit" ? "!bg-[rgba(239,68,68,0.14)]" : ""}`}
              value={draft.odometer}
              disabled={!editable}
              inputMode="numeric"
              onChange={(e) => set({ odometer: e.target.value })}
            />
          </label>
          <label>
            <span className={sheetLbl}>Valsts</span>
            <AdminCountryCombobox className={sheetInp} value={draft.country} disabled={!editable} onChange={(v) => set({ country: v })} aria-label="Valsts" />
          </label>
        </div>
        {editable && error?.expectedKm != null && draft.odometer.replace(/\D/g, "") !== String(error.expectedKm) ? (
          <button
            type="button"
            className="mb-2.5 flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[var(--am-hair,#e2e8f0)] bg-[var(--am-s1,#ffffff)] text-[15px] font-semibold text-[var(--am-ink,#1d1d1f)]"
            onClick={() => set({ odometer: String(error.expectedKm) })}
          >
            {`Labot uz ${kmText(String(error.expectedKm))} km`}
          </button>
        ) : null}
        <label className="mb-2.5 block">
          <span className={sheetLbl}>Serviss</span>
          <input className={sheetInp} value={draft.location} disabled={!editable} onChange={(e) => set({ location: e.target.value })} />
        </label>
        <label className="mb-2.5 block">
          <span className={sheetLbl}>Darbi (LV)</span>
          <textarea
            className={`${sheetInp} min-h-[88px] resize-y ${meta?.needsLv ? "!bg-[rgba(245,158,11,0.12)]" : ""}`}
            rows={3}
            value={draft.works}
            disabled={!editable}
            onChange={(e) => set({ works: e.target.value })}
          />
        </label>
        {meta?.original ? (
          <div className="mb-2.5 rounded-[10px] bg-[var(--am-fill,#f1f5f9)] px-3 py-2 text-[13px] leading-snug text-[var(--am-ink2,#475569)]">
            <span className="font-semibold">Oriģināls: </span>
            {meta.original}
          </div>
        ) : null}
        {meta && (meta.factId || meta.tags.length > 0) ? (
          <div className="mb-2.5 flex flex-wrap gap-1">
            {meta.factId ? <span className={pill}>{meta.factId}</span> : null}
            {meta.tags.map((t) => (
              <span key={t} className={pill}>
                {t}
              </span>
            ))}
          </div>
        ) : null}
        {pdf && row ? (
          <label className="mb-2.5 flex min-h-[44px] items-center gap-3 rounded-[10px] border border-[var(--am-hair,#e2e8f0)] bg-[var(--am-s1,#ffffff)] px-3 text-[15px] text-[var(--am-ink,#1d1d1f)]">
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0 rounded border-slate-300 text-[var(--color-provin-accent)]"
              checked={pdf.isOn(row)}
              disabled={pdf.readOnly}
              onChange={(e) => pdf.set(row, e.target.checked)}
              data-dealer-visit-pdf="1"
            />
            <span className="flex-1">Rādīt klienta PDF</span>
          </label>
        ) : null}
        {editable ? (
          <div className="mt-3 flex gap-2">
            {onDelete ? (
              <button
                type="button"
                className="min-h-[44px] flex-1 rounded-xl border border-[var(--am-hair,#e2e8f0)] bg-[var(--am-s1,#ffffff)] text-[15px] font-semibold text-[var(--am-ink,#1d1d1f)]"
                onClick={onDelete}
              >
                Dzēst
              </button>
            ) : null}
            <button
              type="button"
              className="min-h-[44px] flex-[2] rounded-xl bg-[var(--color-provin-accent)] text-[15px] font-semibold text-white"
              onClick={() => onSave(draft)}
            >
              Saglabāt
            </button>
          </div>
        ) : null}
      </div>
    </AdminMobileSheet>
  );
}

function MobileList({
  rows,
  errors,
  meta,
  readOnly,
  disabled,
  onPatch,
  onAdd,
  onDelete,
  ariaPrefix,
  pdf,
}: Omit<Props, "mobile" | "tools" | "belowHeader">) {
  const [target, setTarget] = useState<{ row: DealerVisitViewRow | null } | null>(null);
  const editable = !readOnly && !disabled;
  const row = target?.row ?? null;
  return (
    <div data-dealer-visits="mobile">
      {rows.length > 0 ? (
        // Telefonā teksts `div`/`b` elementos ar --amx-* tokeniem: PRO tēmas `span { color: #000 }` tumšajā režīmā
        // citādi dod melnu uz tumša (sk. admin-ios-theme.css).
        <div className="overflow-hidden rounded-[14px] border border-[var(--amx-hair,#e5e7eb)] bg-[var(--amx-glass,#ffffff)] text-[var(--amx-tx,#1d1d1f)]">
          {rows.map((r) => {
            const err = errors.get(r.key) ?? null;
            const m = meta(r);
            const kmMissing = r.kind === "visit" && !r.odometer.replace(/\D/g, "");
            const pdfOn = pdf ? pdf.isOn(r) : true;
            const line2 = err
              ? `Iespējama ievades kļūda: ${odometerEntryErrorHintLv(err)}`
              : r.kind === "odometer"
                ? "Tikai odometrs"
                : r.works || (m.original ? `nav pārtulkots - ${m.original}` : r.location || "-");
            return (
              <div
                key={r.key}
                className={`flex items-center gap-1.5 border-b border-[var(--amx-hair,#f1f5f9)] last:border-b-0 ${
                  err ? "bg-[rgba(245,158,11,0.16)]" : m.needsLv ? "bg-[rgba(245,158,11,0.10)]" : ""
                }`}
                data-entry-error={err ? err.reason : undefined}
                data-dealer-visit-row="1"
                data-pdf-off={pdfOn ? undefined : "1"}
              >
                <button
                  type="button"
                  className="flex min-h-[44px] min-w-0 flex-1 items-center gap-1.5 !rounded-none !border-0 !bg-transparent py-[5px] pl-3 pr-1 text-left text-[var(--amx-tx,#1d1d1f)]"
                  onClick={() => setTarget({ row: r })}
                  aria-label={`${ariaPrefix} ${r.date}`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[14px] leading-[18px] tabular-nums">
                      <b className="font-semibold">{r.date || "-"}</b>
                      {r.country.trim() ? (
                        <b
                          className={`inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-[var(--amx-mut,#6e6e73)] ${r.countryInferred ? "opacity-60" : ""}`}
                          title={r.country}
                        >
                          <b className="text-[13px] font-normal leading-none" aria-hidden>
                            {pdfCountryFlagEmoji(r.country)}
                          </b>
                          {pdfCountryCodeLetters(r.country)}
                        </b>
                      ) : null}
                      {kmMissing ? (
                        <b className="ml-auto rounded-md bg-[rgba(239,68,68,0.18)] px-1.5 text-[12px] font-semibold">nav km</b>
                      ) : (
                        <b className="ml-auto font-semibold">{kmText(r.odometer)} km</b>
                      )}
                    </div>
                    <div
                      className={`text-[13px] leading-[16px] text-[var(--amx-mut,#6e6e73)] ${err ? "whitespace-normal" : "truncate"} ${pdfOn ? "" : PDF_OFF_ROW}`}
                    >
                      {pdfOn ? null : <b className="mr-1 rounded border border-[var(--amx-hair,#cbd5e1)] px-1 text-[11px] font-semibold">Nav PDF</b>}
                      {line2}
                    </div>
                  </div>
                  {!err ? (
                    <div className="w-3.5 shrink-0 text-[var(--amx-soft,#c7c7cc)]">
                      <ChevronIcon />
                    </div>
                  ) : null}
                </button>
                {err && editable ? (
                  <button
                    type="button"
                    className="mr-2 min-h-[44px] shrink-0 rounded-[10px] border border-[var(--amx-hair,#cbd5e1)] bg-[var(--amx-glass,#ffffff)] px-3 text-[14px] font-semibold text-[var(--amx-tx,#1d1d1f)]"
                    onClick={() => onDelete(r)}
                    aria-label={`${ariaPrefix} dzēst rindu ${r.date}`}
                  >
                    Dzēst
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
      {editable ? (
        <button
          type="button"
          className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[var(--color-provin-accent)] text-[15px] font-semibold text-white"
          onClick={() => setTarget({ row: null })}
        >
          + Rinda
        </button>
      ) : null}
      <MobileSheet
        pdf={pdf}
        target={target}
        meta={row ? meta(row) : null}
        error={row ? errors.get(row.key) ?? null : null}
        editable={editable}
        onClose={() => setTarget(null)}
        onDelete={
          row
            ? () => {
                onDelete(row);
                setTarget(null);
              }
            : null
        }
        onSave={(d) => {
          if (!row) {
            if (d.date.trim() || d.odometer.trim() || d.location.trim() || d.works.trim()) onAdd(d);
          } else {
            const patch: DealerVisitPatch = {};
            if (d.date !== row.date) patch.date = d.date;
            if (d.odometer !== row.odometer) patch.odometer = d.odometer;
            if (d.country !== (row.countryInferred ? "" : row.country)) patch.country = d.country;
            if (d.location !== row.location) patch.location = d.location;
            if (d.works !== row.works) patch.works = d.works;
            if (Object.keys(patch).length > 0) onPatch(row, patch);
          }
          setTarget(null);
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Datora «+ Rinda» forma                                              */
/* ------------------------------------------------------------------ */

function DesktopAddRow({ onAdd, onCancel }: { onAdd: (d: Draft) => void; onCancel: () => void }) {
  const [d, setD] = useState<Draft>({ date: "", odometer: "", country: "", location: "", works: "" });
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const inp =
    "min-w-0 rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[12px] focus:border-[var(--color-provin-accent)] focus:outline-none";
  return (
    <div className="mt-1.5 grid grid-cols-[84px_70px_96px_150px_1fr_auto] items-start gap-1.5 rounded-lg bg-[#f5f8fe] p-1.5" data-dealer-visit-add="1">
      <input autoFocus className={inp} placeholder="Datums" value={d.date} onChange={(e) => set({ date: e.target.value })} aria-label="Datums" />
      <input className={`${inp} text-right`} inputMode="numeric" placeholder="km" value={d.odometer} onChange={(e) => set({ odometer: e.target.value })} aria-label="km" />
      <AdminCountryCombobox className={`${inp} w-full`} value={d.country} placeholder="Valsts" onChange={(v) => set({ country: v })} aria-label="Valsts" />
      <input className={inp} placeholder="Serviss" value={d.location} onChange={(e) => set({ location: e.target.value })} aria-label="Serviss" />
      <input className={inp} placeholder="Darbi (LV)" value={d.works} onChange={(e) => set({ works: e.target.value })} aria-label="Darbi" />
      <div className="flex gap-1">
        <button type="button" className={flatBtn} onClick={onCancel}>
          Atcelt
        </button>
        <button
          type="button"
          className={primaryBtn}
          disabled={!(d.date.trim() || d.odometer.trim() || d.location.trim() || d.works.trim())}
          onClick={() => onAdd(d)}
        >
          Saglabāt
        </button>
      </div>
    </div>
  );
}

export function AdminDealerVisitsTable(props: Props) {
  const { rows, errors, meta, readOnly, disabled, mobile, onAdd, tools, belowHeader } = props;
  const [adding, setAdding] = useState(false);
  const editable = !readOnly && !disabled;
  const visits = rows.filter((r) => r.kind === "visit").length;
  const readings = rows.filter((r) => r.odometer.replace(/\D/g, "")).length;
  const untranslated = rows.filter((r) => r.kind === "visit" && meta(r).needsLv).length;
  const errorCount = errors.size;

  return (
    <div data-dealer-visits-root="1">
      <div className="mb-1.5 mt-3 flex flex-wrap items-center gap-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--amx-mut,#64748b)]">Servisa vēsture un nobraukums</div>
        {rows.length > 0 ? (
          <span className={pill}>
            {lv(visits, "vizīte", "vizītes")} · {lv(readings, "rādījums", "rādījumi")}
          </span>
        ) : null}
        {untranslated > 0 ? <span className={pillAmber}>{lv(untranslated, "nav pārtulkota", "nav pārtulkotas")}</span> : null}
        {errorCount > 0 ? <span className={pillAmber}>{lv(errorCount, "iespējama ievades kļūda", "iespējamas ievades kļūdas")}</span> : null}
        <span className="ml-auto flex items-center gap-1.5">
          {tools}
          {editable && !mobile ? (
            <button type="button" className={primaryBtn} onClick={() => setAdding(true)} disabled={adding}>
              + Rinda
            </button>
          ) : null}
        </span>
      </div>
      {belowHeader}
      {mobile ? (
        <MobileList {...props} />
      ) : (
        <>
          {rows.length > 0 ? <DesktopTable {...props} /> : null}
          {adding && editable ? (
            <DesktopAddRow
              onCancel={() => setAdding(false)}
              onAdd={(d) => {
                onAdd(d);
                setAdding(false);
              }}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
