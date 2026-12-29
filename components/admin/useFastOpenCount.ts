"use client";

import { useEffect, useState } from "react";

/** Atvērto (neatbildēto) ātro vērtējumu skaits cilnei «Ātrie»; atsevišķs no apmaksātajiem pasūtījumiem. `null` - vēl nav zināms. */
export function useFastOpenCount(enabled = true): number | null {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    fetch("/api/admin/badges", { credentials: "include" })
      .then((r) => (r.ok ? (r.json() as Promise<{ openCount?: number }>) : null))
      .then((j) => alive && typeof j?.openCount === "number" && setN(j.openCount))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [enabled]);
  return n;
}
