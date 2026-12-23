import "server-only";

import { readTrainingDoc, updateTrainingDoc } from "@/lib/ai-training-doc-store";
import type { KnowledgeItem, KnowledgeItemStatus, KnowledgeUsageSnapshot } from "@/lib/admin-audit-knowledge-items-types";
import {
  applyKnowledgeReview,
  emptyKnowledgeItemsDoc,
  listKnowledgeItems,
  normalizeKnowledgeItemsDoc,
  summarizeKnowledgeByAggregate,
  upsertCandidateItem,
  type KnowledgeItemsDoc,
} from "@/lib/admin-audit-knowledge-items-logic";
import { mergeOwnerVerifiedKnowledge } from "@/lib/admin-audit-knowledge-owner-seed";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";

export type { KnowledgeItemsDoc };

const FILENAME = "provin_audit_knowledge_items.json";

function toDoc(raw: Record<string, unknown> | null): KnowledgeItemsDoc {
  return raw ? normalizeKnowledgeItemsDoc(raw) : mergeOwnerVerifiedKnowledge(emptyKnowledgeItemsDoc());
}

/** Atsaukums šajā serverī strādā uzreiz, citos - ne vēlāk kā pēc šī laika. */
const CACHE_MS = 30_000;
let cache: { at: number; doc: KnowledgeItemsDoc } | null = null;

export function invalidateKnowledgeItemsCache(): void {
  cache = null;
}

/** Lasīšanas kļūda tiek izmesta (izsaucējs AI ceļā turpina bez iemācītā). */
export async function readKnowledgeItemsDoc(): Promise<KnowledgeItemsDoc> {
  const now = Date.now();
  if (cache && now - cache.at < CACHE_MS) return cache.doc;
  const doc = toDoc(await readTrainingDoc(FILENAME));
  cache = { at: now, doc };
  return doc;
}

async function update<R>(fn: (doc: KnowledgeItemsDoc) => { result: R; changed: boolean }): Promise<R> {
  try {
    return await updateTrainingDoc(FILENAME, (raw) => {
      const doc = toDoc(raw);
      const { result, changed } = fn(doc);
      return changed ? { next: doc, result } : { result };
    });
  } finally {
    invalidateKnowledgeItemsCache();
  }
}

/** `readOrders` - nolasītās vecās atskaites (arī tās, kurās nekā nebija). */
export async function saveCandidateKnowledgeItems(
  items: KnowledgeItem[],
  readOrders: readonly string[] = [],
): Promise<KnowledgeItem[]> {
  if (items.length === 0 && readOrders.length === 0) return [];
  return update((doc) => {
    let changed = false;
    const saved = items.map((item) => {
      const r = upsertCandidateItem(doc, item);
      changed ||= r.changed;
      return r.item;
    });
    const newRead = readOrders.filter((o) => !doc.readOrders.includes(o));
    if (newRead.length > 0) {
      doc.readOrders = [...doc.readOrders, ...newRead];
      changed = true;
    }
    return { result: saved, changed };
  });
}

/** `null` - ieraksta nav. Ja saglabāt neizdodas - izņēmums (lēmums nav pieņemts). */
export async function reviewKnowledgeItem(
  id: string,
  action: "approve" | "reject" | "delete" | "restore",
  opts: { by?: string; reason?: string; claim?: string },
): Promise<KnowledgeItem | null> {
  return update((doc) => {
    const item = doc.items[id];
    if (!item) return { result: null, changed: false };
    const next = applyKnowledgeReview(item, action, opts);
    doc.items[id] = next;
    doc.updatedAt = next.updatedAt;
    return { result: next, changed: true };
  });
}

export async function editKnowledgeItem(id: string, claim: string, opts: { by?: string }): Promise<KnowledgeItem | null> {
  return update((doc) => {
    const item = doc.items[id];
    if (!item) return { result: null, changed: false };
    const now = new Date().toISOString();
    const text = claim.trim().slice(0, 500);
    const next: KnowledgeItem = {
      ...item,
      claim: text,
      updatedAt: now,
      reviewedBy: opts.by,
      reviewedAt: now,
      history: [...item.history, { at: now, action: "edit" as const, by: opts.by, claim: text }].slice(-40),
    };
    doc.items[id] = next;
    doc.updatedAt = now;
    return { result: next, changed: true };
  });
}

export async function setKnowledgePaused(paused: boolean): Promise<void> {
  await update((doc) => {
    if (doc.paused === paused) return { result: undefined, changed: false };
    doc.paused = paused;
    doc.updatedAt = new Date().toISOString();
    return { result: undefined, changed: true };
  });
}

export async function listKnowledgeItemsFromStore(
  status?: KnowledgeItemStatus | "all",
  aggregate?: string,
): Promise<KnowledgeItem[]> {
  return listKnowledgeItems(await readKnowledgeItemsDoc(), status, aggregate);
}

export async function summarizeKnowledgeStore() {
  const doc = await readKnowledgeItemsDoc();
  return {
    updatedAt: doc.updatedAt,
    itemCount: Object.keys(doc.items).length,
    aggregates: summarizeKnowledgeByAggregate(doc),
  };
}

// Ko AI saņēma šajā pasūtījumā: atsevišķs mazs dokuments, lai AI darbs nekad nepārraksta tavus lēmumus.
const usageName = (sessionId: string) => `ai-training/usage/${sessionId}.json`;

export async function recordKnowledgeUsage(snapshot: KnowledgeUsageSnapshot): Promise<void> {
  if (!isSafeOrderDraftSessionId(snapshot.sessionId)) return;
  const ids = (u: { approved?: unknown; rejected?: unknown }) => JSON.stringify([u.approved, u.rejected]);
  await updateTrainingDoc(usageName(snapshot.sessionId), (cur) =>
    cur && ids(cur) === ids(snapshot) ? { result: undefined } : { next: snapshot, result: undefined },
  );
}

export async function getKnowledgeUsage(sessionId: string): Promise<KnowledgeUsageSnapshot | null> {
  if (!isSafeOrderDraftSessionId(sessionId)) return null;
  const raw = await readTrainingDoc(usageName(sessionId));
  if (!raw || !Array.isArray(raw.approved) || !Array.isArray(raw.rejected)) return null;
  return { sessionId, at: typeof raw.at === "string" ? raw.at : "", approved: raw.approved, rejected: raw.rejected };
}
