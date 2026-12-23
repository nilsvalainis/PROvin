/**
 * Agregātu zināšanu v2 modelis: atsevišķs Blob blakus mācību fragmentiem.
 * Esošie pasūtījumu JSON netiek pārrakstīti.
 */

export const KNOWLEDGE_ITEM_STATUSES = ["candidate", "approved", "rejected", "deleted"] as const;
export type KnowledgeItemStatus = (typeof KNOWLEDGE_ITEM_STATUSES)[number];

export const KNOWLEDGE_ORIGINS = ["correction", "removed", "report"] as const;
export type KnowledgeOrigin = (typeof KNOWLEDGE_ORIGINS)[number];

export type KnowledgeSourceType = "report" | "kb" | "url";

export type KnowledgeSourceRef = {
  type: KnowledgeSourceType;
  ref: string;
};

export type KnowledgeHistoryAction = "create" | "edit" | "approve" | "reject" | "delete" | "restore";

export type KnowledgeItemHistoryEntry = {
  at: string;
  by?: string;
  action: KnowledgeHistoryAction;
  claim?: string;
  reason?: string;
};

export type KnowledgeItem = {
  id: string;
  aggregate: string;
  claim: string;
  /**
   * No kurienes teikums: `correction` - tu izlaboji AI teikumu (vai pierakstīji klāt), `removed` - AI to uzrakstīja un
   * tu izdzēsi, `report` - no nosūtītas atskaites, kurai AI melnraksts nav saglabāts. Nav - īpašnieka ieraksts kodā.
   */
  origin?: KnowledgeOrigin;
  /** Ko AI bija uzrakstījis pirms labojuma. */
  before?: string;
  status: KnowledgeItemStatus;
  sources: KnowledgeSourceRef[];
  fromOrders: string[];
  seenCount: number;
  reviewedBy?: string;
  reviewedAt?: string;
  rejectReason?: string;
  createdAt: string;
  updatedAt: string;
  history: KnowledgeItemHistoryEntry[];
};

export type KnowledgeUsageSnapshot = {
  sessionId: string;
  at: string;
  approved: Array<{ id: string; aggregate: string; claim: string }>;
  rejected: Array<{ id: string; aggregate: string; claim: string }>;
};

export type KnowledgeAggregateRow = {
  aggregate: string;
  approved: number;
  candidate: number;
  rejected: number;
  deleted: number;
};

export function isKnowledgeItemStatus(v: unknown): v is KnowledgeItemStatus {
  return typeof v === "string" && (KNOWLEDGE_ITEM_STATUSES as readonly string[]).includes(v);
}

export function newKnowledgeItemId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `ki_${Date.now().toString(36)}_${rand}`;
}
