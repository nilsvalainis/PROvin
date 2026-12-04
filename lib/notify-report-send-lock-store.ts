import "server-only";

import { createJsonDocStore } from "@/lib/b2b-json-doc-store";
import {
  isSafeNotifyReportSendLockKey,
  newNotifyReportSendDone,
  newNotifyReportSendPending,
  notifyReportSendLockDocKey,
  notifyReportSendLockDecision,
  parseNotifyReportSendLockEntry,
  type NotifyReportSendLockEntry,
} from "@/lib/notify-report-send-lock";

const store = createJsonDocStore<NotifyReportSendLockEntry | null>({
  blobPrefix: "notify-report-send-lock/",
  dirName: "notify-report-send-lock",
  isSafeKey: isSafeNotifyReportSendLockKey,
  parse: (raw) => parseNotifyReportSendLockEntry(raw),
  empty: () => null,
});

const WAIT_POLL_MS = 75;
const WAIT_MAX_MS = 120_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type NotifyReportSendLockAcquire =
  | { action: "run" }
  | { action: "replay"; response: Record<string, unknown> };

type ClaimAttempt = NotifyReportSendLockAcquire | { action: "wait" };

async function tryClaimOnce(sessionId: string, contentKey: string, now: number): Promise<ClaimAttempt> {
  const key = notifyReportSendLockDocKey(sessionId, contentKey);
  if (!isSafeNotifyReportSendLockKey(key)) return { action: "run" };

  return store.update<ClaimAttempt>(key, (current) => {
    const decision = notifyReportSendLockDecision(current, now);
    if (decision === "replay" && current?.response) {
      return { value: { action: "replay", response: current.response } };
    }
    if (decision === "in_progress") return { value: { action: "wait" } };
    return {
      value: { action: "run" },
      next: newNotifyReportSendPending({ sessionId, contentKey, now }),
    };
  });
}

/** CAS: viens aktīvs sūtījums uz sessionId+contentKey; atkārtojums atgriež saglabāto atbildi. */
export async function acquireNotifyReportSendLock(
  sessionId: string,
  contentKey: string,
  now = Date.now(),
): Promise<NotifyReportSendLockAcquire> {
  const deadline = now + WAIT_MAX_MS;
  for (;;) {
    const attempt = await tryClaimOnce(sessionId, contentKey, now);
    if (attempt.action !== "wait") return attempt;
    if (Date.now() >= deadline) return { action: "run" };
    await sleep(WAIT_POLL_MS);
    now = Date.now();
  }
}

export async function completeNotifyReportSendLock(
  sessionId: string,
  contentKey: string,
  response: Record<string, unknown>,
  now = Date.now(),
): Promise<void> {
  const key = notifyReportSendLockDocKey(sessionId, contentKey);
  if (!isSafeNotifyReportSendLockKey(key)) return;
  await store.update(key, (current) => {
    if (!current || current.status === "done") {
      return {
        value: undefined,
        next: newNotifyReportSendDone({ sessionId, contentKey, now, response }),
      };
    }
    return {
      value: undefined,
      next: newNotifyReportSendDone({ sessionId, contentKey, now, response }),
    };
  });
}

/** Neveiksmīga sūtīšana: atbrīvo slēdzeni, lai admin var mēģināt vēlreiz. */
export async function releaseNotifyReportSendLock(sessionId: string, contentKey: string): Promise<void> {
  const key = notifyReportSendLockDocKey(sessionId, contentKey);
  if (!isSafeNotifyReportSendLockKey(key)) return;
  await store.update(key, (current) => {
    if (!current || current.status === "done") return { value: undefined };
    return { value: undefined, next: null };
  });
}