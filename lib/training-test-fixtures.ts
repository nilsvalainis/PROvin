/** Tikai testiem: izdomāti AI apmācības dati. */
import type { KnowledgeItem } from "@/lib/admin-audit-knowledge-items-types";

const T = "2026-12-23T08:00:00.000Z";

export function knowledgeCandidate(aggregate: string, claim: string, session: string, id = `ki_${session}`): KnowledgeItem {
  return {
    id,
    aggregate,
    claim,
    origin: "correction",
    status: "candidate",
    sources: [{ type: "report", ref: session }],
    fromOrders: [session],
    seenCount: 1,
    createdAt: T,
    updatedAt: T,
    history: [{ at: T, action: "create", claim }],
  };
}
