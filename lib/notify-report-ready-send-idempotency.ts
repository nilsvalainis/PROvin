import "server-only";

import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { createJsonDocStore } from "@/lib/b2b-json-doc-store";
import {
  type NotifyReportReadySendClaim,
  notifyReportReadyAttachmentFingerprint,
  notifyReportReadySendFingerprint,
} from "@/lib/notify-report-ready-send-idempotency-core";

export { notifyReportReadyAttachmentFingerprint, notifyReportReadySendFingerprint };
export type { NotifyReportReadySendClaim };

type NotifyReportReadyClaimsDoc = { claims: Record<string, NotifyReportReadySendClaim> };

const claimsStore = createJsonDocStore<NotifyReportReadyClaimsDoc>({
  blobPrefix: "notify-report-ready-claims/",
  dirName: "notify-report-ready-claims",
  isSafeKey: isSafeOrderDraftSessionId,
  parse: (raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { claims: {} };
    const claims = (raw as NotifyReportReadyClaimsDoc).claims;
    if (!claims || typeof claims !== "object" || Array.isArray(claims)) return { claims: {} };
    return { claims };
  },
  empty: () => ({ claims: {} }),
});

export type NotifyReportReadySendBegin =
  | { status: "claimed" }
  | { status: "already_sent"; claim: NotifyReportReadySendClaim };

/** CAS: tikai pirmais izsaukums ar šo atslēgu saņem `claimed`. */
export async function tryBeginNotifyReportReadySend(
  sessionId: string,
  fingerprint: string,
  to: string,
): Promise<NotifyReportReadySendBegin> {
  if (!isSafeOrderDraftSessionId(sessionId) || !fingerprint) return { status: "claimed" };
  const begin = await claimsStore.update(sessionId, (
    doc,
  ): { value: NotifyReportReadySendBegin; next?: NotifyReportReadyClaimsDoc } => {
    const existing = doc.claims[fingerprint];
    if (existing) {
      const value: NotifyReportReadySendBegin = { status: "already_sent", claim: existing };
      return { value };
    }
    const sentAt = new Date().toISOString();
    const claim: NotifyReportReadySendClaim = { sentAt, to: to.trim() };
    const value: NotifyReportReadySendBegin = { status: "claimed" };
    return {
      value,
      next: { claims: { ...doc.claims, [fingerprint]: claim } },
    };
  });
  return begin as NotifyReportReadySendBegin;
}

/** Atbrīvo atslēgu, ja SMTP sūtīšana neizdevās (lai var mēģināt vēlreiz). */
export async function releaseNotifyReportReadySend(sessionId: string, fingerprint: string): Promise<void> {
  if (!isSafeOrderDraftSessionId(sessionId) || !fingerprint) return;
  await claimsStore.update(sessionId, (doc) => {
    if (!doc.claims[fingerprint]) return { value: undefined };
    const nextClaims = { ...doc.claims };
    delete nextClaims[fingerprint];
    return { value: undefined, next: { claims: nextClaims } };
  });
}