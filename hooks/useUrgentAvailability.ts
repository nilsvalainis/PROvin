"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { urgentQuote, type UrgentOpen, type UrgentProduct, type UrgentQuote } from "@/lib/urgent-order";

export type UrgentClientAvailability = Record<UrgentProduct, UrgentQuote | null>;

export type UrgentServerState = { open: UrgentOpen; cutoff: string; clockOffsetMs: number };

const REFRESH_MS = 5 * 60 * 1000;
/** Termiņš kartītē (HH:MM) seko pulkstenim, kamēr lapa atvērta. */
const TICK_MS = 15 * 1000;

export function parseUrgentServerState(raw: unknown, clientNowMs: number): UrgentServerState | null {
  const o = raw as { nowMs?: unknown; cutoff?: unknown; open?: { audits?: unknown; dealer?: unknown } } | null;
  if (typeof o?.nowMs !== "number" || typeof o.cutoff !== "string" || !o.open) return null;
  return {
    open: { audits: o.open.audits === true, dealer: o.open.dealer === true },
    cutoff: o.cutoff,
    clockOffsetMs: o.nowMs - clientNowMs,
  };
}

/** Ko kartīte rāda šajā brīdī - tas pats aprēķins, ko checkout veic serverī. */
export function urgentClientAvailability(state: UrgentServerState, clientNowMs: number): UrgentClientAvailability {
  const now = clientNowMs + state.clockOffsetMs;
  const pick = (p: UrgentProduct) => (state.open[p] ? urgentQuote(p, now, state) : null);
  return { audits: pick("audits"), dealer: pick("dealer") };
}

/** «Steidzami» pieejamība (`/api/urgent`). Kamēr nav ielādēts - null (opciju nerāda). `nowMs` - servera pulkstenis. */
export function useUrgentAvailability(): {
  availability: UrgentClientAvailability | null;
  nowMs: number;
  refresh: () => Promise<void>;
} {
  const [state, setState] = useState<UrgentServerState | null>(null);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/urgent", { cache: "no-store" });
      if (!res.ok) return;
      const next = parseUrgentServerState(await res.json().catch(() => null), Date.now());
      if (!next) return;
      setState(next);
      setTick(Date.now());
    } catch {
      /* tīkls - paliek iepriekšējais */
    }
  }, []);
  useEffect(() => {
    void refresh();
    const poll = window.setInterval(() => void refresh(), REFRESH_MS);
    const clock = window.setInterval(() => setTick(Date.now()), TICK_MS);
    const onVis = () => {
      if (document.visibilityState !== "visible") return;
      setTick(Date.now());
      void refresh();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(clock);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refresh]);
  const availability = useMemo(() => (state ? urgentClientAvailability(state, tick) : null), [state, tick]);
  return { availability, nowMs: tick + (state?.clockOffsetMs ?? 0), refresh };
}
