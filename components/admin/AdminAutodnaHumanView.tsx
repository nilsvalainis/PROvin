"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Phase = "view" | "waiting" | "running" | "ready" | "error" | "idle";

type HumanState = {
  phase: Phase;
  configured: boolean;
  ref: string | null;
  info: { viewerUrl: string | null; expiresAt?: string; nextAttemptAt?: string; cf?: "waiting" | "failed"; attempt?: number; attemptsMax?: number } | null;
  status: { state: string; code: string | null; message: string | null; vin: string | null } | null;
};

const POLL_MS = 5000;
const btn =
  "inline-flex h-10 items-center justify-center rounded border border-slate-300 bg-white px-4 text-[13px] font-semibold uppercase tracking-wide text-slate-800 hover:bg-slate-50";

function minutesLeft(iso: string | undefined, now: number): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.max(0, Math.ceil((t - now) / 60_000)) : null;
}

/**
 * «Ieliec ķeksi»: releja noVNC skats iegults tieši adminā (iframe), rezerves saite «Atvērt atsevišķi».
 * Ķeksi liek tikai cilvēks pats skatā; šeit nekādu automātisku klikšķu.
 */
export function AdminAutodnaHumanView({ initialRef }: { initialRef?: string }) {
  const [state, setState] = useState<HumanState | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const refRef = useRef(initialRef ?? "");

  const load = useCallback(async () => {
    try {
      const q = refRef.current ? `?ref=${encodeURIComponent(refRef.current)}` : "";
      const res = await fetch(`/api/admin/autodna/cilveks${q}`, { cache: "no-store", credentials: "same-origin" });
      if (!res.ok) throw new Error("bad");
      const data = (await res.json()) as HumanState;
      if (data.ref) refRef.current = data.ref;
      setState(data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  const phase = state?.phase;
  const terminal = phase === "ready" || phase === "error";
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (terminal) return;
    const t = setInterval(() => {
      setNow(Date.now());
      void load();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [load, terminal]);

  const orderHref = state?.ref ? `/admin/orders/${encodeURIComponent(state.ref)}` : "/admin";
  const viewerUrl = state?.info?.viewerUrl ?? null;
  const mins = minutesLeft(state?.info?.nextAttemptAt, now);
  const cfFailed = state?.info?.cf === "failed" || (state?.status?.message ?? "").startsWith("Cloudflare noraidīja");

  let line = "Ielādē...";
  if (failed && !state) line = "Nav savienojuma";
  else if (state) {
    if (phase === "view") line = cfFailed ? "Cloudflare noraidīja ķeksi" : "Ieliec ķeksi";
    else if (phase === "waiting") line = mins != null ? `${cfFailed ? "Cloudflare noraidīja. " : ""}Nākamais mēģinājums pēc ${mins} min` : "Gaida nākamo mēģinājumu";
    else if (phase === "running") line = "Pirkums turpinās";
    else if (phase === "ready") line = "Atskaite gatava";
    else if (phase === "error") line = state.status?.message ? `Pirkums apstājās: ${state.status.message}` : "Pirkums apstājās";
    else line = state.configured ? "AutoDNA šobrīd ķeksi negaida" : "AutoDNA relejs nav pieslēgts";
  }

  return (
    <div className="amx amx-pg mx-auto w-full max-w-[560px] px-4 py-5" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <p className="mb-3 text-[15px] font-semibold text-slate-900" role="status" aria-live="polite">
        {line}
      </p>
      {viewerUrl ? (
        <>
          <iframe
            key="autodna-vnc"
            src={viewerUrl}
            title="AutoDNA ķeksis"
            referrerPolicy="no-referrer"
            className="block w-full rounded border border-slate-300 bg-white"
            style={{ aspectRatio: "4 / 5", maxHeight: "78dvh" }}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <a className={btn} href={viewerUrl} target="_blank" rel="noreferrer">
              Atvērt atsevišķi
            </a>
            <a className={btn} href={orderHref}>
              Uz pasūtījumu
            </a>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={() => window.location.reload()}>
            Mēģināt vēlreiz
          </button>
          <a className={btn} href={orderHref}>
            {state?.ref ? "Uz pasūtījumu" : "Uz adminu"}
          </a>
        </div>
      )}
    </div>
  );
}
