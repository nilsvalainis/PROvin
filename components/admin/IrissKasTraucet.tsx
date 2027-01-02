"use client";

/** «Kas traucē» un «Kāpēc neder?» pasūtījuma sludinājumu cilnē. Aprēķins: lib/iriss-kas-traucet.ts, lib/iriss-neder-iemesli.ts. */

import { useState } from "react";
import type { IrissKasTrauceResult } from "@/lib/iriss-kas-traucet";
import { IRISS_DISMISS_REASONS, type IrissDismissReason } from "@/lib/iriss-listings-dismiss";
import { IRISS_NEDER_REASON_LV, type IrissNederSuggestion } from "@/lib/iriss-neder-iemesli";

/** «pirms 1 dienas», «pirms 100 dienām». */
const daysAgo = (n: number) => `pirms ${n} ${n % 10 === 1 && n % 100 !== 11 ? "dienas" : "dienām"}`;

/** Pogas labā vērtība: lielākais ieguvums vai godīgs iemesls, kāpēc tā nav. */
export function kasTrauceValue(view: IrissKasTrauceResult, loading: boolean): string {
  if (loading) return "Ielādē";
  if (!view.enough) return "Par maz auto";
  return view.rows[0] ? `līdz +${view.rows[0].gain} auto` : "Viss kārtībā";
}

const chip =
  "inline-flex min-h-11 items-center rounded-full border border-[var(--iriss-line)] bg-white px-3 text-[12.5px] font-semibold text-[var(--iriss-ink)] transition hover:bg-[var(--iriss-surface-2)]";

export function IrissKasTraucet({ view, loading, onFix }: { view: IrissKasTrauceResult; loading: boolean; onFix: () => void }) {
  const [open, setOpen] = useState(false);
  if (view.total === 0 && !loading) return null;
  return (
    <div className="rounded-[14px] border border-[var(--iriss-line)] bg-white">
      <button
        type="button"
        aria-expanded={open}
        disabled={loading}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left text-[13.5px] font-semibold text-[var(--iriss-ink)] disabled:opacity-60"
      >
        <span>Kas ierobežo atlasi</span>
        <span className="text-[var(--ink2)]">{kasTrauceValue(view, loading)}</span>
      </button>
      {open ? (
        <div className="space-y-2 border-t border-[var(--iriss-line)] px-3 py-3 text-[13px] text-[var(--ink2)]">
          <p>
            Atbilst tagad: <strong className="text-[var(--iriss-ink)]">{view.now} auto</strong>
          </p>
          {view.enough && view.rows.length > 0 ? (
            <>
              <p>Ja maina vienu kritēriju, klāt nāk:</p>
              <ul className="flex flex-wrap gap-2">
                {view.rows.map((r) => (
                  <li key={r.label}>
                    <button type="button" className={chip} onClick={onFix}>
                      {r.label}
                      <span className="ml-2 text-[var(--ink2)]">+{r.gain} auto</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : !view.enough ? (
            <p>Pagaidām tikai {view.total} auto - par maz, lai spriestu, kas ierobežo atlasi.</p>
          ) : (
            <p>Kritēriji neizslēdz nevienu auto.</p>
          )}
          <p className="text-[12px]">
            Pamatā: {view.total} auto{view.days ? `, vecākais atrasts ${daysAgo(view.days)}` : ""}
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** Pēc «Nav interesanti»: pieci īsie iemesli. «Izlaist» aizver bez iemesla, noraidīšana jau notikusi. */
export function IrissNederReason({
  current,
  onPick,
  onUndo,
  onClose,
}: {
  current: IrissDismissReason | null;
  onPick: (reason: IrissDismissReason | "") => void;
  onUndo: () => void;
  onClose: () => void;
}) {
  return (
    <div role="group" aria-label="Kāpēc neder?" className="rounded-[14px] border border-[var(--iriss-line)] bg-white px-3 py-3">
      <p className="mb-2 text-[13px] font-semibold text-[var(--iriss-ink)]">Kāpēc neder?</p>
      <div className="flex flex-wrap gap-2">
        {IRISS_DISMISS_REASONS.map((x) => (
          <button
            key={x}
            type="button"
            aria-pressed={current === x}
            className={`${chip} ${current === x ? "!border-[var(--iriss-ink)] !bg-[var(--iriss-graphite)] !text-white" : ""}`}
            onClick={() => (current === x ? onPick("") : onPick(x))}
          >
            {IRISS_NEDER_REASON_LV[x]}
          </button>
        ))}
        <button type="button" className={chip} onClick={onUndo}>
          Atsaukt
        </button>
        <button type="button" className={`${chip} text-[var(--ink2)]`} onClick={onClose}>
          Izlaist
        </button>
      </div>
    </div>
  );
}

/** Pēc 3 vienādiem iemesliem: «3 auto neder cenas dēļ - Labot budžetu». */
export function IrissNederSuggestionRow({ suggestion, onFix }: { suggestion: IrissNederSuggestion; onFix: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[var(--iriss-line)] bg-white px-3 py-2 text-[13px] text-[var(--iriss-ink)]">
      <span>{suggestion.text}</span>
      <button type="button" className={chip} onClick={onFix}>
        {suggestion.action}
      </button>
    </div>
  );
}
