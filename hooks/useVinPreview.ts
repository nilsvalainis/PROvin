"use client";

import { useEffect, useRef, useState } from "react";
import { normalizeVin } from "@/lib/order-field-validation";
import type { VinPreviewStep } from "@/lib/vin-check-stats";
import { VIN_PREVIEW_BUDGET_MS, isPreviewVin, parseVinPreviewLine, type VinPreviewItem, type VinPreviewState } from "@/lib/vin-preview";

/** `loading` - gaida (rindas var jau būt); `found` / `empty` - gatavs. Kļūdu nerāda: tad ir `null`. */
export type VinPreviewView = { status: "loading" | "found" | "empty"; items: VinPreviewItem[]; slow?: boolean };

const TYPING_PAUSE_MS = 400;
const SLOW_AFTER_MS = 2_500;

/** Soļu uzskaite: tikai soļa nosaukums, bez VIN. */
export function trackVinPreview(step: VinPreviewStep): void {
  try {
    navigator.sendBeacon?.("/api/vin-dekoders/event", new Blob([JSON.stringify({ preview: step })], { type: "application/json" }));
  } catch {
    /* uzskaite nedrīkst traucēt */
  }
}

async function readPreview(vin: string, signal: AbortSignal, onItems: (items: VinPreviewItem[]) => void) {
  const res = await fetch("/api/vin-prieksskats", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ vin }),
    signal,
  });
  const none: { items: VinPreviewItem[]; state: VinPreviewState } = { items: [], state: "unavailable" };
  if (!res.ok || !res.body) return none;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const event = parseVinPreviewLine(line);
      if (event && "state" in event) return event;
      if (event) onItems(event.items);
    }
    if (done) return none;
  }
}

/**
 * Priekšskats pilnam VIN, kamēr `active`. Pilnīgi atsevišķs no pasūtīšanas: neko nebloķē, kļūdas gadījumā pazūd.
 * `count: false` - testa slēdzis, uzskaitē neiet.
 */
export function useVinPreview(vinRaw: string, active: boolean, count: boolean): VinPreviewView | null {
  const vin = normalizeVin(vinRaw);
  const target = active && isPreviewVin(vin) ? vin : "";
  const [result, setResult] = useState<{ vin: string; view: VinPreviewView } | null>(null);
  /** Gatavie rezultāti šajā lapā: paketes maiņa turp-atpakaļ neprasa vēlreiz un neskaita divreiz. */
  const ready = useRef(new Map<string, VinPreviewView | null>());

  useEffect(() => {
    if (!target) return;
    const known = ready.current.get(target);
    if (known !== undefined) {
      setResult(known && { vin: target, view: known });
      return;
    }
    const ctrl = new AbortController();
    let view: VinPreviewView = { status: "loading", items: [] };
    const show = (next: VinPreviewView | null) => {
      if (ctrl.signal.aborted) return;
      if (next) view = next;
      setResult(next && { vin: target, view: next });
    };
    const finish = (next: VinPreviewView | null) => {
      if (ctrl.signal.aborted) return;
      ready.current.set(target, next);
      show(next);
      if (count && next) trackVinPreview(next.status === "found" ? "shown_found" : "shown_empty");
    };
    show(view);
    const slow = setTimeout(() => view.status === "loading" && show({ ...view, slow: true }), TYPING_PAUSE_MS + SLOW_AFTER_MS);
    const start = setTimeout(() => {
      // Ja savienojums iekaras ilgāk par servera limitu, paliek jau atnākušās rindas vai nekas.
      const giveUp = new Promise<{ items: VinPreviewItem[]; state: VinPreviewState }>((resolve) =>
        setTimeout(() => resolve({ items: [], state: "unavailable" }), VIN_PREVIEW_BUDGET_MS + 2_000),
      );
      void Promise.race([readPreview(target, ctrl.signal, (items) => show({ ...view, items })), giveUp])
        .catch(() => ({ items: [] as VinPreviewItem[], state: "unavailable" as VinPreviewState }))
        .then(({ items, state }) => {
          const rows = items.length ? items : view.items;
          finish(rows.length ? { status: "found", items: rows } : state === "empty" ? { status: "empty", items: [] } : null);
          ctrl.abort();
        });
    }, TYPING_PAUSE_MS);
    return () => {
      ctrl.abort();
      clearTimeout(slow);
      clearTimeout(start);
    };
  }, [target, count]);

  return target && result?.vin === target ? result.view : null;
}
