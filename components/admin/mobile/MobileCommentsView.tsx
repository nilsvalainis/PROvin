"use client";

import { useState, type ReactNode } from "react";
import { AdminPdfIncludeToggle } from "@/components/admin/AdminPdfIncludeToggle";
import "@/components/admin/mobile/order-comments-view.css";
import {
  MOBILE_COMMENT_VIEWS,
  mobileCommentCounterLabel,
  type MobileCommentView,
} from "@/lib/admin-mobile-comment-fields";

/** Segmentētas cilnes «Dati / Komentāri / Kopsavilkumi» (telefons; nav sticky). */
export function MobileOrderViewTabs({
  view,
  onChange,
}: {
  view: MobileCommentView;
  onChange: (next: MobileCommentView) => void;
}) {
  return (
    <div
      data-m-tabs
      role="tablist"
      aria-label="Pasūtījuma skats"
      className="grid grid-cols-3 gap-0 rounded-md border border-slate-200 bg-slate-100 p-0.5"
    >
      {MOBILE_COMMENT_VIEWS.map((t) => {
        const on = t.id === view;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.id)}
            className={`min-h-11 rounded px-2 text-[13px] font-semibold ${
              on ? "bg-slate-900 text-white" : "bg-transparent text-slate-600"
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export type MobileCommentRow = {
  id: string;
  title: string;
  filled: boolean;
  /** `null` - šim laukam PDF slēdža nav. */
  pdf: { checked: boolean; onChange: (next: boolean) => void } | null;
  /** Esošais komentāra lauks (rediģēšana + ✨ + ģenerēšana) - tas pats stāvoklis, ko izmanto avota bloks. */
  editor: ReactNode;
};

/** Akordeons katram laukam; tukšie noklusēti slēpti aiz «Rādīt tukšos». */
export function MobileCommentsView({
  rows,
  initialShowEmpty = false,
  initialOpenIds = [],
}: {
  rows: readonly MobileCommentRow[];
  initialShowEmpty?: boolean;
  initialOpenIds?: readonly string[];
}) {
  const [showEmpty, setShowEmpty] = useState(initialShowEmpty);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(initialOpenIds));
  const filled = rows.filter((r) => r.filled).length;
  const emptyCount = rows.length - filled;
  // Atvērts lauks nepazūd, arī ja lietotājs to iztukšo (rediģēšanas laikā).
  const visible = rows.filter((r) => r.filled || showEmpty || open.has(r.id));

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div data-m-comments className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span data-m-counter className="rounded bg-slate-100 px-2 py-1 text-[12px] font-semibold text-slate-700">
          {mobileCommentCounterLabel({ filled, total: rows.length })}
        </span>
        {emptyCount > 0 ? (
          <button
            type="button"
            aria-pressed={showEmpty}
            onClick={() => setShowEmpty((v) => !v)}
            className="min-h-11 rounded-md border border-slate-300 bg-white px-3 text-[12px] font-semibold text-slate-700"
          >
            {showEmpty ? "Slēpt tukšos" : "Rādīt tukšos"}
          </button>
        ) : null}
      </div>
      {visible.map((r) => {
        const isOpen = open.has(r.id);
        return (
          <section key={r.id} data-m-row={r.id} className="rounded-md border border-slate-200 bg-white">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => toggle(r.id)}
              className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-[14px] font-semibold text-slate-900"
            >
              <span aria-hidden className="w-3 shrink-0 text-[12px] text-slate-500">
                {isOpen ? "v" : ">"}
              </span>
              <span className="min-w-0 flex-1 truncate">{r.title}</span>
              <span
                className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold ${
                  r.filled ? "bg-[#1c1c1e] text-white" : "bg-slate-100 text-slate-500"
                }`}
              >
                {r.filled ? "Ir" : "Tukšs"}
              </span>
            </button>
            {isOpen ? (
              <div className="space-y-2 border-t border-slate-200 px-3 py-2">
                {r.editor}
                {r.pdf ? (
                  <div className="flex justify-end">
                    <AdminPdfIncludeToggle label="PDF" checked={r.pdf.checked} onChange={r.pdf.onChange} />
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
