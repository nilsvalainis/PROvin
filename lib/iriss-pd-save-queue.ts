/**
 * Secīgi PATCH pie vienam IRISS PD ierakstam (DND-009) - kārtīgai foto secības saglabāšanai.
 */

const chains = new Map<string, Promise<boolean>>();

export function enqueueIrissPdSave(recordId: string, save: () => Promise<boolean>): Promise<boolean> {
  const prev = chains.get(recordId);
  const run = async (): Promise<boolean> => {
    if (prev) {
      try {
        await prev;
      } catch {
        /* iepriekšējais nebloķē nākamo */
      }
    }
    return save();
  };
  const next = run();
  chains.set(recordId, next);
  void next.finally(() => {
    if (chains.get(recordId) === next) chains.delete(recordId);
  });
  return next;
}

export function clearIrissPdSaveQueue(recordId: string): void {
  chains.delete(recordId);
}