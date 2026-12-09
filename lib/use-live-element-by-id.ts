"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { ADMIN_MAIN_SCROLL_ID } from "@/lib/admin-scroll-lock";

/**
 * Vai portāla mērķis jānomaina: nav atrasts, atvienots no lapas (React to izveidoja no jauna) vai ar šo id tagad ir cits mezgls.
 * Tīra funkcija, lai uzvedību var pārbaudīt bez pārlūka.
 */
/** Observera sakne: admin galvenais ritinājums, ja mērķis tajā; citādi `body`. */
export function mutationObserveRootForElementId(id: string, doc: Document = document): Node {
  const target = doc.getElementById(id);
  const adminScroll = doc.getElementById(ADMIN_MAIN_SCROLL_ID);
  if (target && adminScroll?.contains(target)) return adminScroll;
  return doc.body;
}

export function nextLiveElement<T extends { isConnected: boolean }>(current: T | null, lookup: () => T | null): T | null {
  const found = lookup();
  if (found && found.isConnected) return found;
  if (current && current.isConnected) return current;
  return null;
}

/**
 * Elements pēc id, kas seko līdzi lapai (17.11): ja vecāks mērķa <div> izveido no jauna (cilnes maiņa, telefona
 * izkārtojums, sakļauts bloks), atgriež jauno mezglu. Agrāk mērķi meklēja vienreiz - portāla saturs palika atvienotā
 * mezglā un "Pielikumi" parādījās tikai pēc lapas pārlādes.
 */
export function useLiveElementById(id: string | undefined, resetKey?: unknown): HTMLElement | null {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const current = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const set = (next: HTMLElement | null) => {
      // Stāvokli maina tikai pie īstas maiņas: novērotājs izsaucas pēc katras DOM izmaiņas lielā lapā.
      if (next === current.current) return;
      current.current = next;
      setEl(next);
    };
    if (!id || typeof document === "undefined") {
      set(null);
      return;
    }
    const sync = () => set(nextLiveElement(current.current, () => document.getElementById(id)));
    sync();
    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(sync);
    const root = mutationObserveRootForElementId(id);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [id, resetKey]);
  return el;
}
