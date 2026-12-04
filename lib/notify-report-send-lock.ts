/**
 * notify-report-ready: idempotence pēc pasūtījuma id + satura atslēgas (contentKey).
 * Tīrā daļa (lēmumi, TTL) - bez server-only.
 */

export const NOTIFY_REPORT_SEND_STALE_MS = 2 * 60 * 1000;

export type NotifyReportSendLockStatus = "pending" | "done";

export type NotifyReportSendLockEntry = {
  status: NotifyReportSendLockStatus;
  claimedAt: string;
  sessionId: string;
  contentKey: string;
  response?: Record<string, unknown>;
};

export type NotifyReportSendLockDecision = "begin" | "replay" | "in_progress" | "reclaim";

export function notifyReportSendLockDocKey(sessionId: string, contentKey: string): string {
  return `${sessionId.trim()}__${contentKey.trim()}`;
}

export function isSafeNotifyReportSendLockKey(key: string): boolean {
  return /^[a-zA-Z0-9_]{1,120}__[a-f0-9]{32}$/.test(key);
}

export function parseNotifyReportSendLockEntry(raw: unknown): NotifyReportSendLockEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const status = o.status === "pending" || o.status === "done" ? o.status : null;
  const claimedAt = typeof o.claimedAt === "string" && o.claimedAt.trim() ? o.claimedAt.trim() : "";
  const sessionId = typeof o.sessionId === "string" && o.sessionId.trim() ? o.sessionId.trim() : "";
  const contentKey = typeof o.contentKey === "string" && o.contentKey.trim() ? o.contentKey.trim() : "";
  if (!status || !claimedAt || !sessionId || !contentKey) return null;
  const claimedMs = Date.parse(claimedAt);
  if (!Number.isFinite(claimedMs)) return null;
  const response =
    o.response && typeof o.response === "object" && !Array.isArray(o.response)
      ? (o.response as Record<string, unknown>)
      : undefined;
  return {
    status,
    claimedAt,
    sessionId,
    contentKey,
    ...(response ? { response } : {}),
  };
}

export function notifyReportSendLockDecision(
  entry: NotifyReportSendLockEntry | null | undefined,
  now: number,
  staleMs = NOTIFY_REPORT_SEND_STALE_MS,
): NotifyReportSendLockDecision {
  if (!entry) return "begin";
  if (entry.status === "done" && entry.response) return "replay";
  const claimedMs = Date.parse(entry.claimedAt);
  if (!Number.isFinite(claimedMs) || now - claimedMs > staleMs) return "reclaim";
  return "in_progress";
}

export function newNotifyReportSendPending(args: {
  sessionId: string;
  contentKey: string;
  now: number;
}): NotifyReportSendLockEntry {
  return {
    status: "pending",
    claimedAt: new Date(args.now).toISOString(),
    sessionId: args.sessionId,
    contentKey: args.contentKey,
  };
}

export function newNotifyReportSendDone(args: {
  sessionId: string;
  contentKey: string;
  now: number;
  response: Record<string, unknown>;
}): NotifyReportSendLockEntry {
  return {
    status: "done",
    claimedAt: new Date(args.now).toISOString(),
    sessionId: args.sessionId,
    contentKey: args.contentKey,
    response: args.response,
  };
}