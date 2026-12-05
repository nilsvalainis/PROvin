import type { IrissPasutijumiListOrder } from "@/lib/iriss-pasutijumi-types";

/** Debounce intervāls saraksta secības PUT (nemainīt bez produkta lēmuma). */
export const IRISS_LIST_ORDER_PERSIST_DEBOUNCE_MS = 380;

/**
 * Atceļ gaidošo timeout un nekavējoties saglabā pēdējo zināmo secību (unmount / pagehide).
 */
export function flushPendingIrissListOrderPersist(
  timerRef: { current: number | null },
  latest: IrissPasutijumiListOrder | null,
  persist: (order: IrissPasutijumiListOrder) => void,
  clearTimeoutFn: (id: number) => void = (id) => globalThis.clearTimeout(id),
): void {
  if (timerRef.current != null) {
    clearTimeoutFn(timerRef.current);
    timerRef.current = null;
  }
  if (latest) persist(latest);
}