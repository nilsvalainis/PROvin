"use client";

import { useCallback, useEffect, useState } from "react";
import type { UrgentPhase, UrgentProduct } from "@/lib/urgent-order";

export type UrgentClientQuote = { phase: UrgentPhase; priceCents: number };
export type UrgentClientAvailability = Record<UrgentProduct, UrgentClientQuote | null>;

const REFRESH_MS = 5 * 60 * 1000;

function parseQuote(raw: unknown): UrgentClientQuote | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as { phase?: unknown; priceCents?: unknown };
  if ((o.phase !== "early" && o.phase !== "late") || typeof o.priceCents !== "number" || o.priceCents <= 0) return null;
  return { phase: o.phase, priceCents: o.priceCents };
}

/**
 * «Steidzami» pieejamība no servera (`/api/urgent`). Kamēr nav ielādēts vai kļūda - null (opciju nerāda).
 * Atsvaidzina ik 5 min un atgriežoties cilnē (robežlaiks 18:00 var pāriet).
 */
export function useUrgentAvailability(): { availability: UrgentClientAvailability | null; refresh: () => Promise<void> } {
  const [availability, setAvailability] = useState<UrgentClientAvailability | null>(null);
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/urgent", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json().catch(() => null)) as { audits?: unknown; dealer?: unknown } | null;
      if (!data) return;
      const next = { audits: parseQuote(data.audits), dealer: parseQuote(data.dealer) };
      setAvailability((prev) =>
        prev &&
        prev.audits?.phase === next.audits?.phase &&
        prev.audits?.priceCents === next.audits?.priceCents &&
        prev.dealer?.phase === next.dealer?.phase &&
        prev.dealer?.priceCents === next.dealer?.priceCents
          ? prev
          : next,
      );
    } catch {
      /* tīkls - paliek iepriekšējais */
    }
  }, []);
  useEffect(() => {
    void refresh();
    const t = window.setInterval(() => void refresh(), REFRESH_MS);
    const onVis = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refresh]);
  return { availability, refresh };
}
