"use client";

import { useEffect, useState } from "react";

/**
 * Redzamā loga augstums (px). iOS/Android ar atvērtu tastatūru `100dvh` nesamazinās,
 * bet `visualViewport.height` samazinās - modāļa pogas paliek sasniedzamas.
 * `null`, ja pārlūks to neatbalsta (tad lieto CSS `dvh`).
 */
export function useVisualViewportHeight(active = true): number | null {
  const [h, setH] = useState<number | null>(null);
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setH(Math.round(vv.height));
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [active]);
  return h;
}

/** Redzamā daļa, kamēr atvērta tastatūra (augstums un nobīde no loga augšas); `null` - tastatūras nav. */
export function useKeyboardViewport(active = true): { top: number; height: number } | null {
  const [box, setBox] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const vv = active && typeof window !== "undefined" ? window.visualViewport : null;
    if (!vv) return;
    const update = () => {
      const next = keyboardViewportBox({ innerHeight: window.innerHeight, height: vv.height, offsetTop: vv.offsetTop, scale: vv.scale });
      setBox((cur) => (cur?.top === next?.top && cur?.height === next?.height ? cur : next));
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [active]);
  return box;
}

/** iOS tastatūra logu (`position: fixed; bottom: 0`) nesamazina - tikai redzamo daļu. Tuvināta lapa (scale) nav tastatūra. */
export function keyboardViewportBox(v: { innerHeight: number; height: number; offsetTop: number; scale: number }): { top: number; height: number } | null {
  if (v.scale > 1.05 || v.innerHeight - v.height < 120) return null;
  return { top: Math.round(v.offsetTop), height: Math.round(v.height) };
}
