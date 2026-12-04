import "server-only";

/**
 * Izpilda asinhronu darbu pēc HTTP atbildes (Next.js `after`), ar fallback,
 * ja `after` nav pieejams, un vienotu kļūdu žurnālu.
 */
export function runInServerlessAfter(task: () => Promise<void>, logTag: string): void {
  void import("next/server")
    .then(({ after }) => {
      after(async () => {
        try {
          await task();
        } catch (err) {
          console.error(logTag, err instanceof Error ? err.message : err);
        }
      });
    })
    .catch(() => {
      void task().catch((err) => {
        console.error(logTag, err instanceof Error ? err.message : err);
      });
    });
}