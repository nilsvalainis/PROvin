import { attachVisibleInterval, isDocumentVisible } from "@/lib/hooks/use-visible-interval";

/** Vienreizējs delay + intervāls; abi respektē redzamību (piem. CSDD paid gaidīšana). */
export function attachVisibleDelayedInterval(
  onTick: () => void,
  initialDelayMs: number,
  intervalMs: number,
  win: Pick<Window, "setInterval" | "clearInterval" | "setTimeout" | "clearTimeout">,
  doc: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">,
): () => void {
  let disposed = false;
  let delayId: ReturnType<typeof win.setTimeout> | null = null;
  let disposeInterval: (() => void) | null = null;

  const startInterval = () => {
    if (disposed || disposeInterval) return;
    disposeInterval = attachVisibleInterval(onTick, intervalMs, win, doc);
  };

  const armDelay = () => {
    if (disposed || delayId != null || disposeInterval || !isDocumentVisible(doc)) return;
    delayId = win.setTimeout(() => {
      delayId = null;
      if (disposed) return;
      onTick();
      startInterval();
    }, initialDelayMs);
  };

  const onVisible = () => {
    if (disposed || !isDocumentVisible(doc)) return;
    if (!delayId && !disposeInterval) armDelay();
  };

  armDelay();
  doc.addEventListener("visibilitychange", onVisible);

  return () => {
    disposed = true;
    if (delayId) win.clearTimeout(delayId);
    disposeInterval?.();
    doc.removeEventListener("visibilitychange", onVisible);
  };
}