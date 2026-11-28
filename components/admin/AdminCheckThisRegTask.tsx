"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties } from "react";

import { CHECKTHISREG_URL, copyVinToClipboard } from "@/lib/checkthisreg";
import { CTR_TASK_CHANGED_EVENT, ctrCarShort, type CtrTaskMark, type CtrTaskView } from "@/lib/checkthisreg-task";
import { formatRigaIsoShort } from "@/lib/riga-datetime";

/**
 * CheckThisReg uzdevums adminā - Nila apstiprinātais makets C (28.11.2026): indigo-violeta pāreja.
 * Krāsas un izmēri tieši no maketa ģeneratora (gen2.py, T['C']).
 */
export const CTR_C = {
  bg: "linear-gradient(100deg,#4338ca 0%,#7e22ce 100%)",
  sub: "#e9d5ff",
  tile: "rgba(255,255,255,.18)",
  btn: "#5b21b6",
  rib: "linear-gradient(180deg,#4338ca,#7e22ce)",
  tint: "#f8f5ff",
  pill: "rgba(255,255,255,.16)",
  edge: "rgba(255,255,255,.32)",
  shadow: "0 10px 30px rgba(20,22,30,.12)",
} as const;

export function CtrIcon({ size = 18, color = "#fff", stroke = 2.2 }: { size?: number; color?: string; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M8.5 12.2l2.4 2.4 4.6-4.9" />
    </svg>
  );
}

function ExtIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14 4h6v6" />
      <path d="M20 4l-9 9" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </svg>
  );
}

function Tile({ size, icon }: { size: number; icon: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size, borderRadius: size >= 40 ? 10 : 9, background: CTR_C.tile }}
    >
      <CtrIcon size={icon} />
    </span>
  );
}

type TaskResponse = { task?: CtrTaskView | null; mark?: CtrTaskMark | null };

async function postAction(sessionId: string, action: "ordered" | "dismissed" | "clear"): Promise<TaskResponse | null> {
  try {
    const r = await fetch("/api/admin/dealer-data/checkthisreg", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, action }),
    });
    if (!r.ok) return null;
    return (await r.json()) as TaskResponse;
  } catch {
    return null;
  }
}

const BTN_BASE =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-semibold transition disabled:opacity-60 h-11 flex-1 rounded-xl text-[15px] md:h-9 md:flex-none md:rounded-[10px] md:px-3.5 md:text-[13.5px]";

/**
 * Pasūtījuma lapa, zem atsauksmju rindas: «Jāpasūta CheckThisReg» (pilna platuma kartīte) ->
 * «Pasūtīts» -> kompakta «Gaida CheckThisReg datus» -> zaļa «CheckThisReg · dati ievadīti DD.MM.» -> pazūd.
 * Rādīšanu izlemj serveris (`ctrTaskView`), piezīme nav jāraksta.
 */
export function AdminCheckThisRegTaskCard({ sessionId, vin }: { sessionId: string; vin: string }) {
  const [task, setTask] = useState<CtrTaskView | null>(null);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    const onChange = (e: Event) => {
      const d = (e as CustomEvent<{ sessionId?: string; from?: string }>).detail;
      if (d?.sessionId !== sessionId || d?.from !== "chip") return;
      setHidden(false);
      setReloadKey((k) => k + 1);
    };
    window.addEventListener(CTR_TASK_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(CTR_TASK_CHANGED_EVENT, onChange);
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    let alive = true;
    void fetch(`/api/admin/dealer-data/checkthisreg?task=1&sessionId=${encodeURIComponent(sessionId)}`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => r.json().catch(() => ({})))
      .then((b: TaskResponse) => {
        if (alive) setTask(b?.task ?? null);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [sessionId, reloadKey]);

  const act = useCallback(
    async (action: "ordered" | "dismissed" | "clear") => {
      setBusy(true);
      setError(false);
      const res = await postAction(sessionId, action);
      setBusy(false);
      if (!res) {
        setError(true);
        return;
      }
      setTask(res.task ?? null);
      setHidden(action === "dismissed");
      window.dispatchEvent(new CustomEvent(CTR_TASK_CHANGED_EVENT, { detail: { sessionId, from: "card" } }));
    },
    [sessionId],
  );

  if (hidden) {
    return (
      <div className="mb-3 flex items-center gap-2 text-[13px] text-[#6e6e73]" data-ctr-task="hidden">
        <span>CheckThisReg uzdevums paslēpts</span>
        <button type="button" className="font-semibold text-[#5b21b6] hover:underline disabled:opacity-60" disabled={busy} onClick={() => void act("clear")}>
          Atsaukt
        </button>
      </div>
    );
  }
  if (!task) return null;

  const openCtr = (
    <a
      href={CHECKTHISREG_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => copyVinToClipboard(vin)}
      title={vin.trim() ? `Atver CheckThisReg; VIN ${vin.trim()} nokopēts` : "Atver CheckThisReg"}
      data-ext-link="checkthisreg-task"
      className={BTN_BASE}
      style={{ background: "#fff", color: CTR_C.btn }}
    >
      <span className="md:hidden">Atvērt</span>
      <span className="max-md:hidden">Atvērt CheckThisReg</span>
      <ExtIcon />
    </a>
  );
  const errLine = error ? <p className="mt-1.5 text-[12px] font-medium text-[#c62828]">Neizdevās saglabāt - mēģini vēlreiz</p> : null;

  if (task.kind === "received") {
    return (
      <div
        className="mb-3 flex items-center gap-2 rounded-xl border border-[#bfe3cb] bg-[#ecfdf3] px-3 py-2 text-[13.5px] font-semibold text-[#1d7a3e]"
        data-ctr-task="received"
      >
        <CtrIcon size={18} color="#1d7a3e" stroke={2.4} />
        <span className="min-w-0 truncate">{task.label}</span>
      </div>
    );
  }

  if (task.kind === "waiting") {
    return (
      <div className="mb-3" data-ctr-task="waiting">
        <div
          className="relative flex flex-wrap items-center gap-x-3 gap-y-2 overflow-hidden rounded-xl border border-[#e9d5ff] py-2 pl-4 pr-3"
          style={{ background: CTR_C.tint }}
        >
          <span className="absolute inset-y-0 left-0 w-1" style={{ background: CTR_C.rib }} aria-hidden />
          <span
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
            style={{ background: CTR_C.bg }}
          >
            <CtrIcon size={16} stroke={2.4} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold text-[#1d1d1f]">Gaida CheckThisReg datus</p>
            <p className="truncate text-[12.5px] text-[#6e6e73]">
              {task.car} · pasūtīts {formatRigaIsoShort(task.orderedAt)}
            </p>
          </div>
          <a
            href={CHECKTHISREG_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => copyVinToClipboard(vin)}
            className="inline-flex items-center gap-1 text-[13px] font-semibold hover:underline"
            style={{ color: CTR_C.btn }}
          >
            CheckThisReg <ExtIcon />
          </a>
          <button
            type="button"
            className="text-[13px] font-medium text-[#6e6e73] hover:text-[#1d1d1f] hover:underline disabled:opacity-60"
            disabled={busy}
            onClick={() => void act("clear")}
            title="Noņem atzīmi «Pasūtīts»"
          >
            Atcelt
          </button>
        </div>
        {errLine}
      </div>
    );
  }

  // «Jāpasūta» - makets C (desktop dstrip / mobilais mstrip).
  return (
    <div className="mb-3" data-ctr-task="todo">
      <div
        className="flex flex-col gap-3 rounded-[14px] p-3.5 text-white md:flex-row md:items-center md:gap-3.5 md:px-3.5 md:py-3"
        style={{ background: CTR_C.bg, boxShadow: CTR_C.shadow }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3 md:gap-3.5">
          <Tile size={40} icon={22} />
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-semibold tracking-[-0.01em] md:text-[16px]">Jāpasūta CheckThisReg</p>
            <p className="mt-px truncate text-[13px]" style={{ color: CTR_C.sub }}>
              {task.car} · dīlera datu nav
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          {openCtr}
          <button
            type="button"
            className={BTN_BASE}
            style={{ border: `1px solid ${CTR_C.edge}`, color: "#fff" }}
            disabled={busy}
            onClick={() => void act("ordered")}
          >
            Pasūtīts
          </button>
        </div>
        <button
          type="button"
          className="self-center whitespace-nowrap text-[13px] font-medium hover:underline disabled:opacity-60 md:self-auto"
          style={{ color: CTR_C.sub }}
          disabled={busy}
          onClick={() => void act("dismissed")}
        >
          Nav vajadzīgs
        </button>
      </div>
      {errLine}
    </div>
  );
}

/** Saraksta žetons «CheckThisReg» (aizpildīts, ar ikonu). */
export function CtrListTag({ size = 11.5 }: { size?: number }) {
  return (
    <span
      className="inline-flex h-[22px] shrink-0 items-center gap-[5px] whitespace-nowrap rounded-md pl-1.5 pr-2 font-semibold text-white"
      style={{ background: CTR_C.bg, fontSize: size }}
      data-ctr-tag
    >
      <CtrIcon size={13} stroke={2.4} />
      CheckThisReg
    </span>
  );
}

/** Rindas kreisā 4 px lente (absolūta - vecākam vajag `position: relative`). */
export function CtrRibbon() {
  return <span className="pointer-events-none absolute inset-y-0 left-0 w-1" style={{ background: CTR_C.rib }} aria-hidden />;
}

export const CTR_ROW_TINT: CSSProperties = { background: CTR_C.tint };

export type CtrTaskBarItem = { id: string; href: string; car: string; timeLeft: string | null };

/** Pasūtījumu saraksta augšējā josla «Jāpasūta CheckThisReg N» ar ātrajām saitēm (makets C taskbar). */
export function AdminCheckThisRegTaskBar({ items, mobile = false }: { items: readonly CtrTaskBarItem[]; mobile?: boolean }) {
  if (items.length === 0) return null;
  const pills = items.map((it) => (
    <Link
      key={it.id}
      href={it.href}
      className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-[11px] text-[12.5px] font-medium text-white transition hover:brightness-110"
      style={{ background: CTR_C.pill }}
    >
      {ctrCarShort(it.car)}
      {it.timeLeft ? ` · ${it.timeLeft}` : ""}
    </Link>
  ));
  const count = (
    <span
      className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-[7px] text-[13px] font-bold"
      style={{ color: CTR_C.btn }}
    >
      {items.length}
    </span>
  );
  if (mobile) {
    return (
      <div className="rounded-[14px] p-3 text-white" style={{ background: CTR_C.bg, boxShadow: CTR_C.shadow }} data-ctr-taskbar="mobile">
        <div className="flex items-center gap-2.5">
          <Tile size={32} icon={18} />
          <span className="flex-1 text-[15px] font-semibold">Jāpasūta CheckThisReg</span>
          {count}
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">{pills}</div>
      </div>
    );
  }
  return (
    <div
      className="flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-white"
      style={{ background: CTR_C.bg, boxShadow: "0 10px 30px rgba(20,22,30,.1)" }}
      data-ctr-taskbar="desktop"
    >
      <Tile size={32} icon={18} />
      <span className="whitespace-nowrap text-[14.5px] font-semibold">Jāpasūta CheckThisReg</span>
      {count}
      <span className="flex-1" />
      <div className="flex min-w-0 flex-wrap justify-end gap-1.5">{pills}</div>
    </div>
  );
}
