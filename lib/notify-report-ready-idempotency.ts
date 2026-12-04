import type { CronNotifyEntries } from "@/lib/cron-notify-entries";
import { pruneCronNotifyEntries } from "@/lib/cron-notify-entries";
import { normalizeRecipient } from "@/lib/report-recipient-guard";

/** Dubultklikšķa / atkārtota POST logs (sekundes). Apzināts atkārtots sūtījums: `forceResend`. */
export const NOTIFY_REPORT_READY_DEDUPE_MS = 90_000;
export const NOTIFY_REPORT_READY_DEDUPE_SCOPE = "report-ready-send";

export function buildNotifyReportReadyDedupeKey(args: {
  sessionId: string;
  to: string;
  version: number;
  serverPdfPathname: string;
}): string {
  const to = normalizeRecipient(args.to);
  const pdf = (args.serverPdfPathname ?? "").trim() || "-";
  return `${args.sessionId}|${to}|v${args.version}|${pdf}`;
}

export function shouldSkipNotifyReportReadyDuplicate(
  entries: CronNotifyEntries,
  key: string,
  nowMs: number,
  ttlMs = NOTIFY_REPORT_READY_DEDUPE_MS,
): boolean {
  const sentAt = entries[key];
  if (!sentAt) return false;
  const t = Date.parse(sentAt);
  if (!Number.isFinite(t)) return false;
  return nowMs - t < ttlMs;
}

export function markNotifyReportReadySend(entries: CronNotifyEntries, key: string, nowMs: number): CronNotifyEntries {
  const next = { ...entries, [key]: new Date(nowMs).toISOString() };
  return pruneCronNotifyEntries(next, nowMs, 24 * 3600_000);
}