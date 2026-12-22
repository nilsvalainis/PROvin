"use client";

import { useEffect, useState } from "react";

import { CTR_TASK_CHANGED_EVENT } from "@/lib/checkthisreg-task";

type Chip = { text: string; tone: "ok" | "missing" | "manual" };

const TONE: Record<Chip["tone"], string> = {
  ok: "border-emerald-200 bg-emerald-50 text-emerald-700",
  // Datu trūkums - sarkans (admin likums).
  missing: "border-rose-200 bg-rose-50 text-rose-700",
  manual: "border-amber-200 bg-amber-50 text-amber-700",
};

/**
 * CheckThisReg automātiskās ievades statuss dīlera blokā (27.11): «dati ievadīti DD.MM» / «nav datu».
 * Ja uzdevums «Jāpasūta CheckThisReg» paslēpts ar «Nav vajadzīgs» - poga «atjaunot» (26.10 LAW: var atcelt).
 */
export function AdminCheckThisRegChip({ sessionId }: { sessionId: string }) {
  const [chip, setChip] = useState<Chip | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    const onChange = (e: Event) => {
      const d = (e as CustomEvent<{ sessionId?: string; from?: string }>).detail;
      if (d?.sessionId === sessionId && d?.from === "card") setReloadKey((k) => k + 1);
    };
    window.addEventListener(CTR_TASK_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(CTR_TASK_CHANGED_EVENT, onChange);
  }, [sessionId]);
  useEffect(() => {
    if (!sessionId) return;
    let alive = true;
    void fetch(`/api/admin/dealer-data/checkthisreg?sessionId=${encodeURIComponent(sessionId)}`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => r.json().catch(() => ({})))
      .then((b: { chip?: Chip | null; mark?: { state?: string } | null }) => {
        if (!alive) return;
        setChip(b?.chip ?? null);
        setDismissed(b?.mark?.state === "dismissed");
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [sessionId, reloadKey]);
  const restore = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const r = await fetch("/api/admin/dealer-data/checkthisreg", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, action: "clear" }),
      });
      if (r.ok) {
        setDismissed(false);
        window.dispatchEvent(new CustomEvent(CTR_TASK_CHANGED_EVENT, { detail: { sessionId, from: "chip" } }));
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const restoreBtn = dismissed ? (
    <button
      type="button"
      disabled={busy}
      onClick={() => void restore()}
      title="Atjauno uzdevumu «Jāpasūta CheckThisReg» pasūtījuma augšā"
      className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 max-md:min-h-11 max-md:px-3 max-md:text-[13px]"
      data-ctr-restore
    >
      CheckThisReg nav vajadzīgs · {failed ? "neizdevās atjaunot" : "atjaunot"}
    </button>
  ) : null;
  if (!chip) return restoreBtn;
  return (
    <>
      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${TONE[chip.tone]}`} data-ctr-chip={chip.tone}>
        {chip.text}
      </span>
      {restoreBtn}
    </>
  );
}
