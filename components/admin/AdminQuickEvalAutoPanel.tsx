"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { QuickEvalAutoStatus, QuickEvalAutoStepId, QuickEvalAutoView } from "@/lib/quick-eval-auto-core";

/**
 * Ātrā vērtējuma automātikas statuss: redzams tikai, kamēr ielasa, ir kļūda vai ir karogi. Kad gatavs - nekā nerāda.
 * Ieteicamo piedāvājumu atzīmē pie «Piedāvājums» pogām.
 */

const STEP_LABEL: Record<QuickEvalAutoStepId, string> = {
  plate_vin: "Numurs -> VIN",
  free_sources: "Bezmaksas avoti",
  vin_scan: "VIN SCAN",
  auctions: "Izsoles",
  previews: "Priekšskati",
  ecsdd: "e.csdd",
  ltab: "LTAB",
  analysis: "Analīze",
};

const STEP_ORDER = Object.keys(STEP_LABEL) as QuickEvalAutoStepId[];

const STEP_TONE: Record<string, string> = {
  ok: "text-emerald-700",
  none: "text-[var(--color-provin-muted)]",
  skipped: "text-[var(--color-provin-muted)]",
  error: "text-rose-700",
  smartid_wait: "text-amber-700",
  running: "text-sky-700",
};

const FLAG_TONE = {
  red: "border-rose-200 bg-rose-50 text-rose-800",
  yellow: "border-amber-200 bg-amber-50 text-amber-900",
  info: "border-slate-200 bg-slate-50 text-slate-700",
} as const;

const btn =
  "inline-flex items-center justify-center rounded-[9px] border border-slate-300 bg-white px-3 py-1.5 text-[12px] font-semibold text-[var(--color-apple-text)] hover:bg-slate-50 max-md:min-h-11 disabled:opacity-50";

export function AdminQuickEvalAutoPanel({
  peekId,
  view,
  status,
}: {
  peekId: string;
  view: QuickEvalAutoView;
  status: QuickEvalAutoStatus | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [retryErr, setRetryErr] = useState(false);

  useEffect(() => {
    if (view !== "running") return;
    const t = window.setInterval(() => router.refresh(), 8_000);
    return () => window.clearInterval(t);
  }, [view, router]);

  const retry = async () => {
    setBusy(true);
    setRetryErr(false);
    const res = await fetch("/api/admin/quick-evals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ peekId, action: "auto_retry" }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setRetryErr(true);
      return;
    }
    router.refresh();
  };

  const flags = status?.flags ?? [];
  // 28.12 (Nils): kad viss gatavs, panelis neko neaizņem - paliek tikai karogi; soļus rāda, kamēr strādā vai ir kļūda.
  if (view === "ready" && flags.length === 0) return null;
  return (
    <section className="mt-2.5 rounded-[12px] border border-[#e5e5ea] bg-white px-3 py-2 text-[12px]" data-testid="qe-auto">
      {view !== "ready" ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <b className="font-semibold text-[var(--color-apple-text)]">
            {view === "running" ? "Ielasa avotus…" : view === "error" ? `Ielasīšana neizdevās${status?.error ? `: ${status.error}` : ""}` : "Avoti vēl nav ielasīti"}
          </b>
          {STEP_ORDER.filter((id) => status?.steps[id]).map((id) => {
            const s = status!.steps[id]!;
            return (
              <span key={id} className={STEP_TONE[s.state]} title={s.note}>
                {STEP_LABEL[id]}: {s.state === "smartid_wait" ? "Smart-ID gaida" : (s.note ?? s.state)}
              </span>
            );
          })}
          {view === "error" || view === "none" ? (
            <button type="button" className={`${btn} ml-auto`} disabled={busy} onClick={retry}>
              {busy ? "Sāk…" : retryErr ? "Neizdevās, atkārtot" : view === "none" ? "Ielasīt" : "Atkārtot"}
            </button>
          ) : null}
        </div>
      ) : null}
      {flags.length ? (
        <ul className={`flex flex-wrap gap-1.5 ${view !== "ready" ? "mt-1.5" : ""}`}>
          {flags.map((f) => (
            <li key={f.text} className={`rounded-lg border px-2 py-0.5 ${FLAG_TONE[f.severity]}`}>
              {f.text}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
