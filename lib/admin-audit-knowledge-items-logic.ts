/**
 * Zināšanu v2 tīrā loģika (bez Blob) - testējama.
 */
import type {
  KnowledgeAggregateRow,
  KnowledgeItem,
  KnowledgeItemHistoryEntry,
  KnowledgeItemStatus,
} from "@/lib/admin-audit-knowledge-items-types";
import { isKnowledgeItemStatus, KNOWLEDGE_ORIGINS } from "@/lib/admin-audit-knowledge-items-types";
import {
  aggregatesMatchOwnerSeed,
  mergeOwnerVerifiedKnowledge,
  OWNER_VERIFIED_KNOWLEDGE_ITEMS,
  restatesOwnerVerifiedClaim,
} from "@/lib/admin-audit-knowledge-owner-seed";
import { claimKey, claimsConflict } from "@/lib/training-claim-similarity";
import {
  trainingAggregateMatches,
  trainingCodeConflict,
  trainingPrivacyIssue,
  trainingRestatesCode,
  type TrainingVehicle,
} from "@/lib/training-guards";

export type KnowledgeItemsDoc = {
  version: 1;
  updatedAt: string;
  items: Record<string, KnowledgeItem>;
  /** Pauze no paneļa: AI iemācīto nelieto (saraksts paliek). */
  paused: boolean;
  /** Vecās atskaites, kas jau nolasītas - atkārtota nolasīšana iet tālāk, nevis no sākuma. */
  readOrders: string[];
};

const READ_ORDERS_MAX = 3000;

export function emptyKnowledgeItemsDoc(): KnowledgeItemsDoc {
  return { version: 1, updatedAt: new Date(0).toISOString(), items: {}, paused: false, readOrders: [] };
}

function parseHistory(raw: unknown): KnowledgeItemHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: KnowledgeItemHistoryEntry[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const o = row as Record<string, unknown>;
    if (typeof o.at !== "string" || typeof o.action !== "string") continue;
    out.push({
      at: o.at,
      action: o.action as KnowledgeItemHistoryEntry["action"],
      ...(typeof o.by === "string" ? { by: o.by } : {}),
      ...(typeof o.claim === "string" ? { claim: o.claim } : {}),
      ...(typeof o.reason === "string" ? { reason: o.reason } : {}),
    });
  }
  return out.slice(-40);
}

export function parseKnowledgeItem(raw: unknown): KnowledgeItem | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id.trim()) return null;
  if (typeof o.aggregate !== "string" || !o.aggregate.trim()) return null;
  if (typeof o.claim !== "string" || !o.claim.trim()) return null;
  if (!isKnowledgeItemStatus(o.status)) return null;
  const sources: KnowledgeItem["sources"] = [];
  if (Array.isArray(o.sources)) {
    for (const s of o.sources) {
      if (!s || typeof s !== "object") continue;
      const so = s as Record<string, unknown>;
      if ((so.type === "report" || so.type === "kb" || so.type === "url") && typeof so.ref === "string") {
        sources.push({ type: so.type, ref: so.ref.slice(0, 200) });
      }
    }
  }
  const fromOrders = Array.isArray(o.fromOrders)
    ? o.fromOrders.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, 40)
    : [];
  return {
    id: o.id.trim(),
    aggregate: o.aggregate.trim().slice(0, 80),
    claim: o.claim.trim().slice(0, 500),
    ...((KNOWLEDGE_ORIGINS as readonly unknown[]).includes(o.origin) ? { origin: o.origin as KnowledgeItem["origin"] } : {}),
    ...(typeof o.before === "string" && o.before.trim() ? { before: o.before.trim().slice(0, 500) } : {}),
    status: o.status,
    sources,
    fromOrders,
    seenCount: typeof o.seenCount === "number" && o.seenCount > 0 ? Math.round(o.seenCount) : 1,
    ...(typeof o.reviewedBy === "string" ? { reviewedBy: o.reviewedBy.slice(0, 80) } : {}),
    ...(typeof o.reviewedAt === "string" ? { reviewedAt: o.reviewedAt } : {}),
    ...(typeof o.rejectReason === "string" ? { rejectReason: o.rejectReason.slice(0, 400) } : {}),
    createdAt: typeof o.createdAt === "string" ? o.createdAt : new Date(0).toISOString(),
    updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : new Date(0).toISOString(),
    history: parseHistory(o.history),
  };
}

export function normalizeKnowledgeItemsDoc(raw: unknown): KnowledgeItemsDoc {
  if (!raw || typeof raw !== "object") return emptyKnowledgeItemsDoc();
  const o = raw as Record<string, unknown>;
  const items: Record<string, KnowledgeItem> = {};
  const src = o.items && typeof o.items === "object" ? (o.items as Record<string, unknown>) : {};
  for (const val of Object.values(src)) {
    const item = parseKnowledgeItem(val);
    if (item) items[item.id] = item;
  }
  return mergeOwnerVerifiedKnowledge({
    version: 1,
    updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : new Date(0).toISOString(),
    items,
    paused: o.paused === true,
    readOrders: Array.isArray(o.readOrders)
      ? o.readOrders.filter((x): x is string => typeof x === "string" && x.length > 0).slice(-READ_ORDERS_MAX)
      : [],
  });
}

export function listKnowledgeItems(
  doc: KnowledgeItemsDoc,
  status?: KnowledgeItemStatus | "all",
  aggregate?: string,
): KnowledgeItem[] {
  return Object.values(doc.items)
    .filter((i) => (status && status !== "all" ? i.status === status : i.status !== "deleted"))
    .filter((i) => (aggregate ? i.aggregate === aggregate : true))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function summarizeKnowledgeByAggregate(doc: KnowledgeItemsDoc): KnowledgeAggregateRow[] {
  const map = new Map<string, KnowledgeAggregateRow>();
  for (const item of Object.values(doc.items)) {
    const row = map.get(item.aggregate) ?? {
      aggregate: item.aggregate,
      approved: 0,
      candidate: 0,
      rejected: 0,
      deleted: 0,
    };
    row[item.status] += 1;
    map.set(item.aggregate, row);
  }
  return [...map.values()].sort((a, b) => a.aggregate.localeCompare(b.aggregate, "lv"));
}

/** Visas teikuma versijas (arī pirms labojuma) - pēc tām pazīst jau izskatītu ierakstu. */
function knownClaimKeys(item: KnowledgeItem): Set<string> {
  return new Set([item.claim, ...item.history.map((h) => h.claim ?? "")].map(claimKey).filter(Boolean));
}

/**
 * Pievieno kandidātu. Ja teikums (vai tā versija pirms labojuma) jau ir bijis - arī apstiprināts, noraidīts vai izmests -
 * jaunu nerada un lēmumu nemaina; tikai pieskaita atskaiti, ja tā ir cita. `changed: false` - rakstīt nav ko.
 */
export function upsertCandidateItem(
  doc: KnowledgeItemsDoc,
  incoming: KnowledgeItem,
): { item: KnowledgeItem; changed: boolean } {
  const key = claimKey(incoming.claim);
  const existing = Object.values(doc.items).find((i) => i.aggregate === incoming.aggregate && knownClaimKeys(i).has(key));
  if (!existing) {
    doc.items[incoming.id] = incoming;
    doc.updatedAt = incoming.updatedAt;
    return { item: incoming, changed: true };
  }
  const fresh = incoming.fromOrders.filter((o) => !existing.fromOrders.includes(o));
  if (fresh.length === 0) return { item: existing, changed: false };
  const next: KnowledgeItem = {
    ...existing,
    seenCount: existing.seenCount + 1,
    fromOrders: [...existing.fromOrders, ...fresh].slice(-40),
    sources: [...existing.sources, ...incoming.sources].slice(-40),
    updatedAt: incoming.updatedAt,
  };
  doc.items[existing.id] = next;
  doc.updatedAt = incoming.updatedAt;
  return { item: next, changed: true };
}

/** Kodā rakstīts īpašnieka ieraksts - panelī to nevar ne atsaukt, ne labot. */
export function isCodeOwnedItem(id: string): boolean {
  return OWNER_VERIFIED_KNOWLEDGE_ITEMS.some((s) => s.id === id);
}

/** Kāpēc teikumu nedrīkst apstiprināt / saglabāt (cilvēkam saprotami) vai `null`. */
export function knowledgeClaimProblem(claim: string, aggregate: string): string | null {
  const priv = trainingPrivacyIssue(claim);
  if (priv) return `Teikumā ir ${priv}. Izņem to - AI māca tikai par agregātiem.`;
  const code = trainingCodeConflict(claim, { aggregate });
  return code ? `Par to jau ir likums kodā: ${code}` : null;
}

/** Kāpēc teikumu nedrīkst aizliegt: kods pats to saka. */
export function knowledgeRejectProblem(claim: string, aggregate: string, reason: string): string | null {
  const priv = trainingPrivacyIssue(reason);
  if (priv) return `Iemeslā ir ${priv}. Izņem to.`;
  if (restatesOwnerVerifiedClaim(claim, aggregate) || (trainingRestatesCode(claim, { aggregate }) && !trainingCodeConflict(claim, { aggregate }))) {
    return "Kodā tas ir pārbaudīts fakts, tāpēc aizliegt to nevar. Izvēlies «Vienkārši nevajag».";
  }
  return null;
}

export function applyKnowledgeReview(
  item: KnowledgeItem,
  action: "approve" | "reject" | "delete" | "restore",
  opts: { by?: string; reason?: string; claim?: string; now?: string },
): KnowledgeItem {
  const now = opts.now ?? new Date().toISOString();
  const status: KnowledgeItemStatus =
    action === "approve"
      ? "approved"
      : action === "reject"
        ? "rejected"
        : action === "delete"
          ? "deleted"
          : "candidate";
  const { rejectReason: _old, ...rest } = item;
  void _old;
  return {
    ...rest,
    status,
    ...(opts.claim && opts.claim.trim() ? { claim: opts.claim.trim().slice(0, 500) } : {}),
    reviewedBy: opts.by,
    reviewedAt: now,
    ...(action === "reject" ? { rejectReason: (opts.reason ?? "").trim().slice(0, 400) } : {}),
    updatedAt: now,
    history: [
      ...item.history,
      {
        at: now,
        action,
        by: opts.by,
        ...(opts.claim ? { claim: opts.claim } : {}),
        ...(opts.reason ? { reason: opts.reason } : {}),
      },
    ].slice(-40),
  };
}

export function approvedClaimsForAggregate(doc: KnowledgeItemsDoc, aggregate: string): string[] {
  return Object.values(doc.items)
    .filter((i) => i.aggregate === aggregate && i.status === "approved")
    .map((i) => i.claim);
}

export function conflictWarningFor(doc: KnowledgeItemsDoc, item: KnowledgeItem): string | null {
  if (restatesOwnerVerifiedClaim(item.claim, item.aggregate)) return null;
  const local = approvedClaimsForAggregate(doc, item.aggregate);
  const related = Object.values(doc.items)
    .filter(
      (i) =>
        i.status === "approved" &&
        i.aggregate !== item.aggregate &&
        aggregatesMatchOwnerSeed(i.aggregate, item.aggregate),
    )
    .map((i) => i.claim);
  const owner = OWNER_VERIFIED_KNOWLEDGE_ITEMS.filter((s) =>
    aggregatesMatchOwnerSeed(item.aggregate, s.aggregate),
  ).map((s) => s.claim);
  const hit = [...local, ...related, ...owner].find((c) => claimsConflict(item.claim, c));
  return hit ? `pretrunā ar apstiprināto: ${hit}` : null;
}

/**
 * Zināšanas šim auto. Kods uzvar arī šeit: apstiprināts ieraksts, kas (tagad) ir pretrunā likumam vai pārbaudītam
 * faktam, AI netiek dots; aizliegums, kas aizliegtu koda faktu - arī ne.
 */
export function itemsForAiContext(
  doc: KnowledgeItemsDoc,
  aggregates: string[],
  vehicle: Omit<TrainingVehicle, "aggregate"> = {},
): {
  approved: KnowledgeItem[];
  rejected: KnowledgeItem[];
} {
  if (doc.paused) return { approved: [], rejected: [] };
  const approved: KnowledgeItem[] = [];
  const rejected: KnowledgeItem[] = [];
  for (const item of Object.values(doc.items)) {
    if (item.status !== "approved" && item.status !== "rejected") continue;
    if (!trainingAggregateMatches(item.aggregate, aggregates)) continue;
    // Auto dzinēja kods (pirmais) der precīzāk nekā ieraksta ģimene.
    const checks: TrainingVehicle[] = [
      { ...vehicle, aggregate: item.aggregate },
      ...aggregates.slice(0, 1).map((aggregate) => ({ ...vehicle, aggregate })),
    ];
    if (trainingPrivacyIssue(item.claim)) continue;
    if (item.status === "approved") {
      if (isCodeOwnedItem(item.id) || !checks.some((v) => trainingCodeConflict(item.claim, v))) approved.push(item);
    } else if (!checks.some((v) => trainingRestatesCode(item.claim, v) && !trainingCodeConflict(item.claim, v))) {
      rejected.push(item);
    }
  }
  approved.sort((a, b) => b.seenCount - a.seenCount || Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  rejected.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return { approved: approved.slice(0, 12), rejected: rejected.slice(0, 8) };
}

export const KNOWLEDGE_AI_MAX_CHARS = 3_000;

/** Atstāj tik ierakstu, cik ietilpst - teikumu nekad negriež pa vidu. */
export function fitKnowledgeForAi(
  picked: { approved: KnowledgeItem[]; rejected: KnowledgeItem[] },
  maxChars = KNOWLEDGE_AI_MAX_CHARS,
): { approved: KnowledgeItem[]; rejected: KnowledgeItem[]; text: string } {
  const approved = [...picked.approved];
  const rejected = [...picked.rejected];
  let text = formatKnowledgeItemsForAi(approved, rejected);
  while (text.length > maxChars && approved.length + rejected.length > 0) {
    if (rejected.length >= approved.length) rejected.pop();
    else approved.pop();
    text = formatKnowledgeItemsForAi(approved, rejected);
  }
  return { approved, rejected, text };
}

function oneLine(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

export function formatKnowledgeItemsForAi(approved: KnowledgeItem[], rejected: KnowledgeItem[]): string {
  if (approved.length === 0 && rejected.length === 0) return "";
  const parts: string[] = [
    "### Iemācītais no iepriekšējām atskaitēm (zemākā prioritāte)",
    "Ja kaut kas šeit nesakrīt ar likumiem, pārbaudītajiem faktiem, situācijas karti, faktu lapu vai operatora ar roku rakstītu tekstu - uzvar tie. Lieto tikai, ja attiecas uz šo auto un šo lauku.",
  ];
  if (approved.length > 0) {
    parts.push("Apstiprinātās agregātu zināšanas:");
    for (const i of approved) parts.push(`- ${i.aggregate}: ${oneLine(i.claim)}`);
  }
  if (rejected.length > 0) {
    parts.push("Nepareizi apgalvojumi (AI NEDRĪKST atkārtot):");
    for (const i of rejected) {
      const why = i.rejectReason ? ` Iemesls: ${oneLine(i.rejectReason)}` : "";
      parts.push(`- ${i.aggregate}: ${oneLine(i.claim)}${why}`);
    }
  }
  return parts.join("\n");
}
