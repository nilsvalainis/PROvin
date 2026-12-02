"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { pdfFieldOn, pdfRowKey, type PdfFieldToggles } from "@/lib/pdf-field-toggles";

type Ctx = {
  toggles: PdfFieldToggles | undefined;
  setToggle: (key: string, on: boolean) => void;
  readOnly: boolean;
};

const PdfFieldTogglesContext = createContext<Ctx | null>(null);

/** Pasūtījuma darba zona: lauku / rindu PDF slēdžu stāvoklis (`pdfVisibility.fields`). */
export function PdfFieldTogglesProvider({
  toggles,
  setToggle,
  readOnly = false,
  children,
}: {
  toggles: PdfFieldToggles | undefined;
  setToggle: (key: string, on: boolean) => void;
  readOnly?: boolean;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ toggles, setToggle, readOnly }), [toggles, setToggle, readOnly]);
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

/** Vai komponents ir pasūtījuma darba zonā ar PDF slēdžiem (citur slēdžu paneļus nerāda). */
export function usePdfFieldTogglesActive(): boolean {
  return useContext(PdfFieldTogglesContext) != null;
}
