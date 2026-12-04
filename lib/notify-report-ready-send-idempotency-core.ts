import { createHash } from "node:crypto";

export type NotifyReportReadySendClaim = { sentAt: string; to: string };

export function notifyReportReadyAttachmentFingerprint(
  attachments: readonly { filename: string; content: Buffer | Uint8Array }[],
): string {
  const parts = attachments
    .map((a) => `${a.filename.trim()}:${a.content.byteLength}`)
    .sort()
    .join("|");
  return createHash("sha256").update(parts).digest("hex").slice(0, 24);
}

/** Identisks dubults POST (tajā pašā versijā un saturā) - viena atslēga. */
export function notifyReportReadySendFingerprint(args: {
  sessionId: string;
  to: string;
  expectedVersion: number;
  serverPdfPathname: string;
  contentKey: string;
  attachmentFingerprint: string;
}): string {
  const payload = [
    args.sessionId,
    `v${args.expectedVersion}`,
    args.to.trim().toLowerCase(),
    args.serverPdfPathname.trim(),
    args.contentKey,
    args.attachmentFingerprint,
  ].join("\0");
  return createHash("sha256").update(payload).digest("hex").slice(0, 40);
}