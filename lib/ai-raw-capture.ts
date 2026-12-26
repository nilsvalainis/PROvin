import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Neapstrādātais modeļa teksts (27.12) - lai var izmērīt, ko maina pēcapstrāde un ko - cilvēks. Glabājas TIKAI fona
 * darba rezultātā (`result.aiTrace`); admina saraksta skatā (`bgJobView`), melnrakstā un PDF tas nenonāk.
 */
export type AiRawCall = { model: string; text: string; truncated?: true };

/** Viena darba griesti - darbu dokumentu (līdz 40 darbiem) nolasa katrā aptaujā. */
export const AI_RAW_CAPTURE_MAX_CHARS = 12_000;

type Bag = { calls: AiRawCall[]; left: number };
const storage = new AsyncLocalStorage<Bag>();

/** Izsauc no modeļa failover ķēdēm; ārpus `withAiRawCapture` neko nedara. */
export function recordAiRawOutput(model: string, output: unknown): void {
  const bag = storage.getStore();
  if (!bag || typeof output !== "string" || !output.trim() || bag.left <= 0) return;
  if (bag.calls.some((c) => c.text === output)) return;
  const text = output.slice(0, bag.left);
  bag.left -= text.length;
  bag.calls.push({ model, text, ...(text.length < output.length ? { truncated: true as const } : {}) });
}

/** `calls` ir dzīvs masīvs - to drīkst lasīt pēc `fn`. */
export function withAiRawCapture<T>(calls: AiRawCall[], fn: () => Promise<T>): Promise<T> {
  return storage.run({ calls, left: AI_RAW_CAPTURE_MAX_CHARS }, fn);
}
