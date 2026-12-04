/**
 * Formas melnraksta glabāšana (localStorage): drošības tīkls, lai ievadītie dati nepazūd, ja
 * logs aizveras nejauši, pārlādējas lapa vai aizveras cilne, pirms lietotājs spiedis "Saglabāt".
 * Krātuve ir injicējama (nevis tieši `window.localStorage`), lai šo loģiku var testēt bez DOM.
 */
import { parseStorageJson, safeGetItem, safeRemoveItem, safeSetItem, stringifyStorageJson } from "@/lib/safe-browser-storage";

export type FormDraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type FormDraftEnvelope<T> = {
  savedAt: string;
  data: T;
};

export function saveFormDraft<T>(storage: FormDraftStorage, key: string, data: T, nowIso = new Date().toISOString()): void {
  const body = stringifyStorageJson({ savedAt: nowIso, data } satisfies FormDraftEnvelope<T>);
  if (body) safeSetItem(storage, key, body);
}

export function loadFormDraft<T>(storage: FormDraftStorage, key: string): FormDraftEnvelope<T> | null {
  const raw = safeGetItem(storage, key);
  return parseStorageJson(raw, (v) => {
    if (!v || typeof v !== "object" || !("data" in v) || !("savedAt" in v)) return null;
    return v as FormDraftEnvelope<T>;
  });
}

export function clearFormDraft(storage: FormDraftStorage, key: string): void {
  safeRemoveItem(storage, key);
}
