"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  sourceLabel: string;
  count: number;
  disabled?: boolean;
  onClear: () => void;
};

/**
 * «Dzēst odometru» - neitrāla plakana poga (Nila likums: nekādu krāsainu burtu).
 * Apstiprinājums lapā (nevis pārlūka dialogs): klikšķis atver nelielu paneli ar «Atcelt» / «Dzēst».
 */
export function AdminClearOdometerButton({ sourceLabel, count, disabled, onClear }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        disabled={disabled}
        className="rounded-md border border-[var(--amx-hair,#e2e8f0)] bg-[var(--amx-glass,#ffffff)] px-2 py-0.5 text-[10px] font-medium text-[var(--amx-mut,#475569)] hover:opacity-80 disabled:opacity-50"
        title={`Dzēst visus ielasītos odometra rādījumus - ${sourceLabel}`}
        aria-label={`Dzēst odometra rādījumus: ${sourceLabel}`}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        Dzēst odometru
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="Apstiprināt odometra dzēšanu"
          data-clear-odometer-confirm="1"
          className="absolute right-0 top-[calc(100%+4px)] z-40 flex w-[240px] flex-col gap-2 rounded-lg border border-[var(--amx-hair,#e2e8f0)] bg-[var(--amx-w1,#ffffff)] p-2.5 text-[12px] leading-snug text-[var(--amx-tx,#1e293b)] shadow-[0_10px_26px_rgba(15,23,42,0.14)]"
        >
          <div>
            {count > 0
              ? `Dzēst ${count} odometra ${count % 10 === 1 && count % 100 !== 11 ? "rādījumu" : "rādījumus"}? Šo nevar atsaukt.`
              : "Strukturētu rādījumu nav. Notīrīt odometra iekopējumu?"}
          </div>
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              className="min-h-[32px] rounded-md border border-[var(--amx-hair,#e2e8f0)] bg-transparent px-3 text-[12px] font-medium text-[var(--amx-tx,#334155)]"
              onClick={() => setOpen(false)}
            >
              Atcelt
            </button>
            <button
              type="button"
              className="min-h-[32px] rounded-md border border-[var(--amx-tx,#1e293b)] bg-[var(--amx-tx,#1e293b)] px-3 text-[12px] font-semibold text-[var(--amx-base,#ffffff)]"
              onClick={() => {
                setOpen(false);
                onClear();
              }}
            >
              Dzēst
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
