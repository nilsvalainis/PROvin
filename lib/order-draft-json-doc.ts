import "server-only";

import path from "node:path";
import { getOrderDraftBlobConfig, getOrderDraftStorageDir } from "@/lib/admin-order-draft-store";
import { readJsonDoc, updateJsonDoc, type JsonDocTarget } from "@/lib/json-doc-cas";

/** Dokuments pasūtījumu melnrakstu krātuvē: `{prefix}{rel}` Blob un/vai `{dir}/{rel}` diskā. `null` = nav noturīgas krātuves. */
export function orderDraftJsonTarget(rel: string): JsonDocTarget | null {
  const blob = getOrderDraftBlobConfig();
  const dir = getOrderDraftStorageDir();
  if (!blob && (!dir || process.env.VERCEL === "1")) return null;
  const prefix = blob && !blob.prefix.endsWith("/") ? `${blob.prefix}/` : blob?.prefix;
  return {
    blob: blob ? { pathname: `${prefix}${rel}`, token: blob.token } : null,
    file: dir ? path.join(dir, rel) : null,
  };
}

/** `null` = dokumenta (vai krātuves) nav. Lasīšanas kļūda tiek mesta. */
export async function readOrderDraftJsonDoc(rel: string): Promise<unknown | null> {
  const target = orderDraftJsonTarget(rel);
  return target ? readJsonDoc(target) : null;
}

/** Sk. `updateJsonDoc`. Bez noturīgas krātuves met `store_disabled`. */
export async function updateOrderDraftJsonDoc<R>(
  rel: string,
  mutate: Parameters<typeof updateJsonDoc<R>>[1],
): Promise<R> {
  const target = orderDraftJsonTarget(rel);
  if (!target) throw new Error("store_disabled");
  return updateJsonDoc(target, mutate);
}
