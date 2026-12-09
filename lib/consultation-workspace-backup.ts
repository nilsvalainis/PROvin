import { parseJsonArray, safeGetItem, safeSetItem, stringifyStorageJson } from "@/lib/safe-browser-storage";

export type ConsultationWorkspaceBackupEntry = { savedAt: string; data: string };

export function parseConsultationWorkspaceBackupList(
  raw: string | null,
  maxItems: number,
): ConsultationWorkspaceBackupEntry[] {
  return parseJsonArray(raw, (item) => {
    if (!item || typeof item !== "object") return null;
    const o = item as Record<string, unknown>;
    if (typeof o.savedAt !== "string" || typeof o.data !== "string") return null;
    return { savedAt: o.savedAt, data: o.data };
  }, maxItems);
}

export function pushConsultationWorkspaceBackup(
  storage: Pick<Storage, "getItem" | "setItem">,
  key: string,
  snapshot: string,
  limit: number,
): void {
  const prev = parseConsultationWorkspaceBackupList(safeGetItem(storage, key), limit);
  const next = [{ savedAt: new Date().toISOString(), data: snapshot }, ...prev].slice(0, limit);
  const body = stringifyStorageJson(next);
  if (body) safeSetItem(storage, key, body);
}