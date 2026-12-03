"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import {
  pdfFieldIsEdited,
  pdfFieldOn,
  pdfFieldValue,
  pdfRowKey,
  type PdfFieldToggles,
  type PdfFieldValues,
} from "@/lib/pdf-field-toggles";

type Ctx = {
  toggles: PdfFieldToggles | undefined;
  setToggle: (key: string, on: boolean) => void;
  /** Vērtību labojumi (`pdfVisibility.values`). */
  values?: PdfFieldValues;
  /** `null` - atjaunot oriģinālu. */
  setValue?: (key: string, value: string | null, original: string) => void;
  readOnly: boolean;
};

const PdfFieldTogglesContext = createContext<Ctx | null>(null);

/** Pasūtījuma darba zona: lauku / rindu PDF slēdžu stāvoklis (`pdfVisibility.fields`). */
export function PdfFieldTogglesProvider({
  toggles,
  setToggle,
  values,
  setValue,
  readOnly = false,
  children,
}: {
  toggles: PdfFieldToggles | undefined;
  setToggle: (key: string, on: boolean) => void;
  values?: PdfFieldValues;
  setValue?: (key: string, value: string | null, original: string) => void;
  readOnly?: boolean;
  children: ReactNode;
}) {
  const value = useMemo(
    () => ({ toggles, setToggle, values, setValue, readOnly }),
    [toggles, setToggle, values, setValue, readOnly],
  );
  return <PdfFieldTogglesContext.Provider value={value}>{children}</PdfFieldTogglesContext.Provider>;
}

/** `on` = iet klienta PDF. Bez providera (konsultācijas u.c.) vienmēr `true`, slēdzis netiek rādīts. */
export function usePdfFieldOn(key: string): boolean {
  const ctx = useContext(PdfFieldTogglesContext);
  return ctx ? pdfFieldOn(ctx.toggles, key) : true;
}

/** Rindas klase: izslēgta rinda adminā redzama pelēcīgi (kā laikposma rindas). */
export const PDF_ROW_OFF_CLASS = "opacity-50";

/**
 * Mazs PDF ķeksis lauka etiķetes vai tabulas rindas galā (tas pats stils kā laikposma rindu «PDF» ķekšiem).
 * `k` - pilna atslēga; tabulas rindai lieto `rowPrefix` + `row`.
 */
export function AdminPdfFieldToggle({
  k,
  rowPrefix,
  row,
  label,
  className = "",
}: {
  k?: string;
  rowPrefix?: string;
  row?: unknown;
  label: string;
  className?: string;
}) {
  const ctx = useContext(PdfFieldTogglesContext);
  const key = k ?? (rowPrefix ? pdfRowKey(rowPrefix, row) : "");
  if (!ctx || !key) return null;
  const on = pdfFieldOn(ctx.toggles, key);
  return (
    <input
      type="checkbox"
      className={`provin-pdf-field-toggle h-3 w-3 shrink-0 cursor-pointer rounded border-slate-300/80 text-[var(--color-provin-accent)] opacity-70 hover:opacity-100 focus:ring-[var(--color-provin-accent)]/25 ${className}`}
      checked={on}
      disabled={ctx.readOnly}
      onChange={(e) => ctx.setToggle(key, e.target.checked)}
      title={on ? "Rāda PDF" : "Nerāda PDF"}
      aria-label={`${label} - rādīt PDF`}
      data-pdf-field-key={key}
    />
  );
}

/** Funkcija rindu PDF stāvoklim cilpās (rindas izgaismošanai): `rowOn(prefix, row)`. */
export function usePdfRowOnFn(): (rowPrefix: string, row: unknown) => boolean {
  const ctx = useContext(PdfFieldTogglesContext);
  return (rowPrefix, row) => (ctx ? pdfFieldOn(ctx.toggles, pdfRowKey(rowPrefix, row)) : true);
}

/**
 * Vairāku atslēgu PDF slēdzis vienai skata rindai (03.12: dīlera vizīšu tabulā viena rinda = vizīte
 * `serviceWorks` + odometra rādījums `serviceHistory`). `on` = visas atslēgas ieslēgtas; `set` maina visas.
 * Bez providera - `null` (slēdzi nerāda).
 */
export function usePdfKeysToggle(): {
  on: (keys: readonly string[]) => boolean;
  set: (keys: readonly string[], on: boolean) => void;
  readOnly: boolean;
} | null {
  const ctx = useContext(PdfFieldTogglesContext);
  return useMemo(
    () =>
      ctx
        ? {
            on: (keys: readonly string[]) => keys.every((k) => pdfFieldOn(ctx.toggles, k)),
            set: (keys: readonly string[], on: boolean) => {
              for (const k of keys) ctx.setToggle(k, on);
            },
            readOnly: ctx.readOnly,
          }
        : null,
    [ctx],
  );
}

/** Vai komponents ir pasūtījuma darba zonā ar PDF slēdžiem (citur slēdžu paneļus nerāda). */
export function usePdfFieldTogglesActive(): boolean {
  return useContext(PdfFieldTogglesContext) != null;
}

/** Labotā vērtība (vai oriģināls) - lasīšanai cilpās ārpus `AdminPdfFieldValue`. */
export function usePdfFieldValueFn(): (key: string, original: string) => string {
  const ctx = useContext(PdfFieldTogglesContext);
  return (key, original) => (ctx ? pdfFieldValue(ctx.values, key, original) : original);
}

/**
 * API / PDF ielasīta vērtība, ko admins var labot (02.12): oriģināls paliek avota datos, labojums pārklāj
 * klienta PDF. Labota vērtība adminā izcelta, blakus poga «atjaunot oriģinālu» (virs tās redzams oriģināls).
 * Bez providera (vai bez `setValue`) - tikai teksts.
 */
export function AdminPdfFieldValue({
  k,
  value,
  label,
  className = "",
  display,
}: {
  k: string;
  value: string;
  label: string;
  className?: string;
  /** Attēlošanas formatētājs (piem. «12 300 €»); labošanā redz neformatēto vērtību. */
  display?: (v: string) => string;
}) {
  const ctx = useContext(PdfFieldTogglesContext);
  const [draft, setDraft] = useState<string | null>(null);
  const edited = ctx ? pdfFieldIsEdited(ctx.values, k) : false;
  const shown = ctx ? pdfFieldValue(ctx.values, k, value) : value;
  const text = (display ? display(shown) : shown) || "-";
  const canEdit = Boolean(ctx?.setValue) && !ctx?.readOnly;
  // `![color:inherit]`: admin tēma krāso visus `span` melnus - vērtība paliek šūnas krāsā (balts uz sarkana CARFAX u.c.).
  if (!canEdit) return <span className={`![color:inherit] ${className}`.trim()}>{text}</span>;
  const save = () => {
    if (draft != null) ctx!.setValue!(k, draft, value);
    setDraft(null);
  };
  if (draft != null) {
    return (
      <input
        autoFocus
        className="w-full min-w-[6rem] rounded border border-[var(--color-provin-accent)]/60 bg-white px-1 py-0 text-[12px] text-[var(--color-apple-text)] focus:outline-none"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          else if (e.key === "Escape") setDraft(null);
        }}
        aria-label={`${label} - labot`}
        data-pdf-field-value-input={k}
      />
    );
  }
  return (
    <span className={`inline-flex min-w-0 items-center gap-1 ![color:inherit] ${className}`} data-pdf-field-value={k}>
      <button
        type="button"
        className={`min-w-0 !rounded-none !border-0 bg-transparent p-0 break-words text-left hover:underline hover:decoration-dotted ${edited ? "text-[var(--color-provin-accent)]" : ""}`}
        onClick={() => setDraft(shown)}
        title={edited ? `Labots. Oriģināls: ${value || "-"}` : "Labot"}
        aria-label={`${label} - labot`}
      >
        {text}
      </button>
      {edited ? (
        <button
          type="button"
          className="shrink-0 !rounded-none !border-0 bg-transparent p-0 text-[10px] text-[var(--color-provin-muted)] hover:text-red-700"
          onClick={() => ctx!.setValue!(k, null, value)}
          title={`Atjaunot oriģinālu: ${value || "-"}`}
          aria-label={`${label} - atjaunot oriģinālu`}
          data-pdf-field-value-reset={k}
        >
          ↺
        </button>
      ) : null}
    </span>
  );
}
