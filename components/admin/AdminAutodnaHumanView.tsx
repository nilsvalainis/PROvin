"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { autodnaPrecheckLine, autodnaVinPageUrl } from "@/lib/autodna-auto-logic";

type Phase = "phone" | "found" | "reading" | "ready" | "not_bought" | "view" | "waiting" | "running" | "error" | "idle";

type HumanState = {
  phase: Phase;
  configured: boolean;
  ref: string | null;
  info: { viewerUrl: string | null; expiresAt?: string; nextAttemptAt?: string; cf?: "waiting" | "failed"; attempt?: number; attemptsMax?: number } | null;
  status: { state: string; code: string | null; message: string | null; vin: string | null; precheck?: { photos: number | null; history: number | null } | null } | null;
};

const POLL_MS = 5000;
const btnBase = "inline-flex h-11 items-center justify-center rounded px-4 text-[13px] font-semibold uppercase tracking-wide";
const btn = `${btnBase} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`;
const btnPrimary = `${btnBase} w-full bg-slate-900 text-white hover:bg-slate-800`;

function minutesLeft(iso: string | undefined, now: number): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.max(0, Math.ceil((t - now) / 60_000)) : null;
}

const PHASE_LINE: Partial<Record<Phase, string>> = {
  phone: "Gaida pirkumu",
  found: "Atskaite atrasta",
  reading: "Ielasa atskaiti",
  ready: "Atskaite gatava",
  not_bought: "Nav nopirkts",
  running: "Pārbauda kontu",
};

/**
 * «Nopērc atskaiti»: AutoDNA pirkumu veic Nils savā telefonā (Cloudflare mūsu servera pārlūku noraida), relejs tikai
 * lasa konta atskaišu sarakstu un pats ielasa atskaiti. Šeit nekādu automātisku klikšķu. noVNC skatu (ķeksim) rāda
 * tikai tad, ja relejs tiešām dod aktīvu skatu.
 */
export function AdminAutodnaHumanView({ initialRef }: { initialRef?: string }) {
  const [state, setState] = useState<HumanState | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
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
  const terminal = phase === "ready" || phase === "error" || phase === "not_bought";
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
  const vin = (state?.status?.vin ?? "").trim().toUpperCase();
  const mins = minutesLeft(state?.info?.nextAttemptAt, now);
  const cfFailed = state?.info?.cf === "failed" || (state?.status?.message ?? "").startsWith("Cloudflare noraidīja");
  const counts = autodnaPrecheckLine(state?.status?.precheck);

  const copyVin = async () => {
    try {
      await navigator.clipboard.writeText(vin);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* kopēšana nav pieejama - VIN ir redzams */
    }
  };

  let line = "Ielādē...";
  if (failed && !state) line = "Nav savienojuma";
  else if (state) {
    if (viewerUrl) line = cfFailed ? "Cloudflare noraidīja ķeksi" : "Ieliec ķeksi";
    else if (phase === "waiting") line = mins != null ? `${cfFailed ? "Cloudflare noraidīja. " : ""}Nākamais mēģinājums pēc ${mins} min` : "Gaida nākamo mēģinājumu";
    else if (phase === "error") line = state.status?.message ? `Pirkums apstājās: ${state.status.message}` : "Pirkums apstājās";
    else if (phase && PHASE_LINE[phase]) line = PHASE_LINE[phase]!;
    else line = state.configured ? "AutoDNA šobrīd pirkumu negaida" : "AutoDNA relejs nav pieslēgts";
  }

  const showBuy = vin.length === 17 && (phase === "phone" || phase === "not_bought" || phase === "running" || phase === "waiting");

  return (
    <div className="amx amx-pg mx-auto w-full max-w-[560px] px-4 py-5" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <h1 className="mb-1 text-[18px] font-semibold text-slate-900">AutoDNA: nopērc atskaiti</h1>
      {vin ? (
        <div className="mb-3 flex items-center gap-2">
          <span className="font-mono text-[15px] tracking-wide text-slate-900">{vin}</span>
          <button type="button" className="inline-flex h-11 items-center px-2 text-[13px] font-semibold uppercase tracking-wide text-slate-600 hover:text-slate-900" onClick={() => void copyVin()}>
            {copied ? "Nokopēts" : "Kopēt"}
          </button>
        </div>
      ) : null}
      {showBuy ? (
        <a className={`${btnPrimary} mb-3`} href={autodnaVinPageUrl(vin)} target="_blank" rel="noreferrer">
          Atvērt AutoDNA
        </a>
      ) : null}
      <p className="mb-1 text-[15px] font-semibold text-slate-900" role="status" aria-live="polite">
        {line}
      </p>
      {counts ? <p className="mb-3 text-[13px] text-slate-600">{counts}</p> : null}
      {viewerUrl ? (
        <>
          <iframe
            key="autodna-vnc"
            src={viewerUrl}
            title="AutoDNA ķeksis"
            referrerPolicy="no-referrer"
            className="mt-2 block w-full rounded border border-slate-300 bg-white"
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
        <div className="mt-3 flex flex-wrap gap-2">
          <a className={btn} href={orderHref}>
            {state?.ref ? "Uz pasūtījumu" : "Uz adminu"}
          </a>
        </div>
      )}
    </div>
  );
}
