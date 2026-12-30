import "server-only";

import { parseUrgentAddonDoc, pruneUrgentAddonDoc, type UrgentAddonDoc, type UrgentAddonEntry } from "@/lib/urgent-addon-core";
import { readOrderDraftJsonDoc, updateOrderDraftJsonDoc } from "@/lib/order-draft-json-doc";

/** Viens dokuments visiem pasūtījumiem (pēc apmaksas piemaksāto ir maz), atomāri ar `ifMatch`. */
const REL = "urgent_addons.json";

/** Lasīšanas kļūda tiek mesta. */
export async function readUrgentAddonDoc(): Promise<UrgentAddonDoc> {
  return parseUrgentAddonDoc(await readOrderDraftJsonDoc(REL));
}

export async function readUrgentAddonEntry(parentSessionId: string): Promise<UrgentAddonEntry> {
  return (await readUrgentAddonDoc()).orders[parentSessionId] ?? {};
}

/** Atomāra viena pasūtījuma maiņa. `next` nav - neko neraksta. */
export function updateUrgentAddonEntry<R>(
  parentSessionId: string,
  mutate: (current: UrgentAddonEntry) => { value: R; next?: UrgentAddonEntry },
): Promise<R> {
  return updateOrderDraftJsonDoc(REL, (raw) => {
    const doc = parseUrgentAddonDoc(raw);
    const r = mutate(doc.orders[parentSessionId] ?? {});
    if (!r.next) return { result: r.value };
    return {
      result: r.value,
      next: pruneUrgentAddonDoc({ v: 1, orders: { ...doc.orders, [parentSessionId]: r.next } }, Date.now()),
    };
  });
}
