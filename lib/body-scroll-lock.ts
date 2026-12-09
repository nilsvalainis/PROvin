"use client";

let depth = 0;
let savedOverflow = "";
let savedPaddingRight = "";

export function bodyScrollLockDepth(): number {
  return depth;
}

/** Atgriež scrollbar platumu (0, ja nav vertikālās ritjoslas). */
export function measureScrollbarWidth(
  doc: Document = document,
  viewportInnerWidth: number = typeof window !== "undefined" ? window.innerWidth : 0,
): number {
  const clientW = doc.documentElement.clientWidth;
  if (!clientW) return 0;
  return Math.max(0, viewportInnerWidth - clientW);
}

/**
 * Bloķē lapas ritināšanu (overflow: hidden) un kompensē pazudušo scrollbar platumu.
 * Atsauču skaitītājs: vairāki pārklājumi drīkst būt atvērti vienlaikus.
 */
export function acquireBodyScrollLock(
  doc: Document = document,
  /** Tikai testiem (node vidē nav window.innerWidth). */
  viewportInnerWidthForMeasure?: number,
): () => void {
  const body = doc.body;
  depth += 1;
  if (depth === 1) {
    savedOverflow = body.style.overflow;
    savedPaddingRight = body.style.paddingRight;
    const gap = measureScrollbarWidth(doc, viewportInnerWidthForMeasure);
    body.style.overflow = "hidden";
    if (gap > 0) {
      body.style.paddingRight = `${gap}px`;
    }
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    depth = Math.max(0, depth - 1);
    if (depth > 0) return;
    body.style.overflow = savedOverflow;
    body.style.paddingRight = savedPaddingRight;
    savedOverflow = "";
    savedPaddingRight = "";
  };
}