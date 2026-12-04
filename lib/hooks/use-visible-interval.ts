"use client";

import { useEffect, useRef } from "react";

export function isDocumentVisible(doc: Pick<Document, "visibilityState"> = document): boolean {
  return doc.visibilityState === "visible";
}

/**
 * Intervāls izpilda `onTick` tikai redzamā cilnē; atgriežoties uz lapu - viens `onTick`.
 * Atgriež cleanup (unmount / efekta maiņa).
 */
export function attachVisibleInterval(
  onTick: () => void,
  intervalMs: number,
  win: Pick<Window, "setInterval" | "clearInterval">,
  doc: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">,
): () => void {
  const run = () => {
    if (isDocumentVisible(doc)) onTick();
  };
  const onVisible = () => {
    if (isDocumentVisible(doc)) onTick();
  };
  const id = win.setInterval(run, intervalMs);
  doc.addEventListener("visibilitychange", onVisible);
  return () => {
    win.clearInterval(id);
    doc.removeEventListener("visibilitychange", onVisible);
  };
}

/**
 * Tas pats, kas `IrissKomandaAivaramChat` / admin badge: bez fona tīkla/refresh paslēptā cilnē.
 */
export function useVisibleInterval(onTick: () => void, intervalMs: number | null | undefined, enabled = true): void {
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  useEffect(() => {
    if (!enabled || intervalMs == null || intervalMs <= 0) return;
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const fire = () => onTickRef.current();
    return attachVisibleInterval(fire, intervalMs, window, document);
  }, [enabled, intervalMs]);
}