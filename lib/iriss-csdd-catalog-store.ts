import "server-only";

import { createJsonDocStore } from "@/lib/b2b-json-doc-store";
import {
  emptyCsddCatalog,
  emptyCsddLearned,
  learnCsddModel,
  parseCsddCatalog,
  parseCsddLearned,
  type CsddCatalog,
  type CsddLearned,
  type CsddModelChoice,
} from "@/lib/iriss-csdd-catalog";

const catalogStore = createJsonDocStore<CsddCatalog>({
  blobPrefix: "iriss-csdd-catalog/",
  dirName: "iriss-csdd-catalog",
  isSafeKey: (key) => key === "catalog",
  parse: parseCsddCatalog,
  empty: emptyCsddCatalog,
});

const learnedStore = createJsonDocStore<CsddLearned>({
  blobPrefix: "iriss-csdd-catalog/",
  dirName: "iriss-csdd-catalog",
  isSafeKey: (key) => key === "learned",
  parse: parseCsddLearned,
  empty: emptyCsddLearned,
});

/** Katalogs mainās reti, bet forma meklē ar katru burtu: instance to tur atmiņā. */
const CACHE_MS = 5 * 60_000;
let cache: { at: number; value: CsddCatalog } | null = null;

export async function readCsddCatalog(nowMs = Date.now()): Promise<CsddCatalog> {
  if (cache && nowMs - cache.at < CACHE_MS) return cache.value;
  const value = await catalogStore.read("catalog");
  cache = { at: nowMs, value };
  return value;
}

/**
 * Nolasījums no servera. Papildina, nevis aizstāj: markas, kuru modeļi vai adreses šoreiz nav lasītas, paliek.
 * Marku saraksts vienmēr ir pilns, tāpēc to aizstāj.
 */
export async function saveCsddCatalog(next: CsddCatalog): Promise<CsddCatalog> {
  const saved = await catalogStore.update("catalog", (doc) => {
    const makeIds = new Set(next.makes.map((m) => m.id));
    const addresses = new Map([...doc.addresses, ...next.addresses].map((a) => [a.id, a]));
    const merged: CsddCatalog = {
      ...next,
      models: Object.fromEntries(Object.entries({ ...doc.models, ...next.models }).filter(([id]) => makeIds.has(id))),
      addresses: [...addresses.values()],
    };
    return { value: merged, next: merged };
  });
  cache = { at: Date.now(), value: saved };
  return saved;
}

export async function readCsddLearned(): Promise<CsddLearned> {
  return learnedStore.read("learned");
}

/** Mācīšanās nekad neaptur pavadzīmi: kļūda paliek tikai žurnālā. */
export async function rememberCsddModel(input: { text: string; vin?: string; choice: CsddModelChoice }): Promise<void> {
  try {
    await learnedStore.update("learned", (doc) => {
      const next = learnCsddModel(doc, input);
      return next ? { value: undefined, next } : { value: undefined };
    });
  } catch (err) {
    console.error("[iriss-waybill] csdd_learn_failed", err instanceof Error ? err.message : err);
  }
}
