import "server-only";

import { randomUUID } from "node:crypto";
import { orderDraftJsonTarget, readOrderDraftJsonDoc, updateOrderDraftJsonDoc } from "@/lib/order-draft-json-doc";
import { repairPaidOrderInvoiceNumbers } from "@/lib/invoice-sequence-repair";

const COUNTER_FILENAME = "invoice-year-sequence.json";
const REPAIR_FLAG_FILENAME = "invoice-sequence-repaired-v1.json";
const META_DIRNAME = "_meta";

type CounterData = Record<string, number>;

const metaRel = (filename: string) => `${META_DIRNAME}/${filename}`;

/** `null` = skaitītāja vēl nav. Lasīšanas kļūda tiek mesta - citādi numerācija sāktos no 1 (dublēti rēķini). */
function parseCounter(raw: unknown | null): CounterData {
  const out: CounterData = {};
  for (const [k, v] of Object.entries((raw ?? {}) as Record<string, unknown>)) {
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) out[k] = v;
  }
  return out;
}

let repairOncePromise: Promise<CounterData> | null = null;

/** Vienreiz salabo vēsturiskos dublikātus un sinhronizē skaitītāju (Stripe apmaksātie pēc datuma). */
async function ensureInvoiceSequenceRepairedOnce(): Promise<CounterData> {
  if (!repairOncePromise) {
    repairOncePromise = (async () => {
      if (!orderDraftJsonTarget(metaRel(COUNTER_FILENAME))) return {};
      if (await readOrderDraftJsonDoc(metaRel(REPAIR_FLAG_FILENAME))) {
        return parseCounter(await readOrderDraftJsonDoc(metaRel(COUNTER_FILENAME)));
      }

      const counter = await repairPaidOrderInvoiceNumbers();
      await updateOrderDraftJsonDoc(metaRel(COUNTER_FILENAME), () => ({ result: undefined, next: counter }));
      await updateOrderDraftJsonDoc(metaRel(REPAIR_FLAG_FILENAME), () => ({
        result: undefined,
        next: { repairedAt: new Date().toISOString() },
      }));
      console.info("[invoice-counter] repaired invoice sequence", counter);
      return counter;
    })().catch((e) => {
      repairOncePromise = null;
      throw e;
    });
  }
  return repairOncePromise;
}

/** Admin / webhook fons — nebloķē klienta rēķina lejupielādi. */
export function triggerInvoiceSequenceRepairInBackground(): void {
  void ensureInvoiceSequenceRepairedOnce().catch((e) => {
    console.error("[invoice-counter] background repair failed", e);
  });
}

/**
 * Atomiski palielina gada secības skaitītāju un atgriež nākamo numuru (1…).
 * Produkcijā skaitītājs glabājas Vercel Blob (`_meta/invoice-year-sequence.json`), nevis /tmp.
 * CAS raksts: divi vienlaicīgi rēķini nesaņem vienu numuru.
 */
export async function nextInvoiceSequenceForYear(
  year: number,
  filename = COUNTER_FILENAME,
): Promise<number> {
  if (!orderDraftJsonTarget(metaRel(filename))) throw new Error("invoice_counter_no_storage");
  return updateOrderDraftJsonDoc<number>(metaRel(filename), (raw) => {
    const data = parseCounter(raw);
    const next = (data[String(year)] ?? 0) + 1;
    // Unikāla atzīme: divas instances, kas vienlaikus ņem nākamo numuru, sūtītu identisku saturu, un konflikta
    // pārbaude (`json-doc-cas`) citādi abām atdotu vienu numuru.
    return { result: next, next: { ...data, [String(year)]: next, _write: randomUUID() } };
  });
}
