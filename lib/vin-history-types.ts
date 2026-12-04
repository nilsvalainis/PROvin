import type { SourceBlockKey } from "@/lib/admin-source-blocks";

export type VinHistoryEntry = {
  kind: "order" | "quick";
  /** Pasūtījumam `sessionId`, ātrajam vērtējumam `qe:<peekId>`. */
  id: string;
  createdAt: string;
  savedAt: string | null;
  /** Tikai rādīšanai adminā (nekad netiek kopēts). */
  who: string;
  status: string | null;
  dataKeys: SourceBlockKey[];
  purchasedKeys: SourceBlockKey[];
  labels: string[];
};