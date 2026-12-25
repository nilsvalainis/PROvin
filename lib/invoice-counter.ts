import "server-only";

import { randomUUID } from "node:crypto";
import { orderDraftJsonTarget, readOrderDraftJsonDoc, updateOrderDraftJsonDoc } from "@/lib/order-draft-json-doc";

/** PRV skaitītājs. 25.12: numuru piešķir reģistrs (`invoice-number-registry`), šis fails tam ir zemākā robeža. */
export const PRV_INVOICE_COUNTER_FILENAME = "invoice-year-sequence.json";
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

/** Pēdējais PRV numurs gadā; `null` = skaitītāja faila nav vispār. Lasīšanas kļūda tiek mesta. */
export async function readPrvInvoiceCounter(year: number): Promise<number | null> {
  if (!orderDraftJsonTarget(metaRel(PRV_INVOICE_COUNTER_FILENAME))) throw new Error("invoice_counter_no_storage");
  const raw = await readOrderDraftJsonDoc(metaRel(PRV_INVOICE_COUNTER_FILENAME));
  return raw === null ? null : (parseCounter(raw)[String(year)] ?? 0);
}

/** Paceļ PRV skaitītāju līdz `seq`; nekad nesamazina. */
export async function raisePrvInvoiceCounter(year: number, seq: number): Promise<void> {
  await updateOrderDraftJsonDoc<void>(metaRel(PRV_INVOICE_COUNTER_FILENAME), (raw) => {
    const data = parseCounter(raw);
    if ((data[String(year)] ?? 0) >= seq) return { result: undefined };
    return { result: undefined, next: { ...data, [String(year)]: seq, _write: randomUUID() } };
  });
}

/**
 * Atomiski palielina gada secības skaitītāju un atgriež nākamo numuru (1…). Tikai IRS sērijai (maka papildināšana);
 * PRV numurus piešķir vienīgi `claimPrvInvoiceNumber`.
 * CAS raksts: divi vienlaicīgi rēķini nesaņem vienu numuru.
 */
export async function nextInvoiceSequenceForYear(year: number, filename: string): Promise<number> {
  if (!orderDraftJsonTarget(metaRel(filename))) throw new Error("invoice_counter_no_storage");
  return updateOrderDraftJsonDoc<number>(metaRel(filename), (raw) => {
    const data = parseCounter(raw);
    const next = (data[String(year)] ?? 0) + 1;
    // Unikāla atzīme: divas instances, kas vienlaikus ņem nākamo numuru, sūtītu identisku saturu, un konflikta
    // pārbaude (`json-doc-cas`) citādi abām atdotu vienu numuru.
    return { result: next, next: { ...data, [String(year)]: next, _write: randomUUID() } };
  });
}
