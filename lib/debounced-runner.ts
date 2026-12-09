/**
 * Vienkāršs debounce ar cancel/flush (DOM taimeriem; testē ar vitest fake timers).
 */
export type DebouncedRunner = {
  schedule: (fn: () => void) => void;
  flush: () => void;
  cancel: () => void;
  /** Vai gaida izpildi pēc delay. */
  pending: () => boolean;
};

export function createDebouncedRunner(
  delayMs: number,
  timers: Pick<typeof globalThis, "setTimeout" | "clearTimeout"> = globalThis,
): DebouncedRunner {
  let timer: ReturnType<typeof timers.setTimeout> | null = null;
  let queued: (() => void) | null = null;

  const cancel = () => {
    if (timer != null) timers.clearTimeout(timer);
    timer = null;
    queued = null;
  };

  const flush = () => {
    if (queued == null) return;
    const fn = queued;
    cancel();
    fn();
  };

  const schedule = (fn: () => void) => {
    queued = fn;
    if (timer != null) timers.clearTimeout(timer);
    timer = timers.setTimeout(() => {
      timer = null;
      const run = queued;
      queued = null;
      run?.();
    }, delayMs);
  };

  return {
    schedule,
    flush,
    cancel,
    pending: () => queued != null,
  };
}