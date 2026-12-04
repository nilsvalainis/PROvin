import "server-only";

import type { AdminOrStaffActor } from "@/lib/staff-auth";
import { getAdminOrStaffActor } from "@/lib/staff-auth";
import { getClientIpFromRequest } from "@/lib/client-ip";
import { maskEmail } from "@/lib/report-recipient-guard";
import { ENV_ADMIN_USER_ID } from "@/lib/staff-roles";
import { staffAuditMetaLooksSafe } from "@/lib/staff-audit-entry-safety";
import { appendStaffAudit } from "@/lib/staff-store";
import type { StaffAuditAction } from "@/lib/staff-types";

export function adminStaffActorUserId(actor: AdminOrStaffActor): string {
  return actor.kind === "admin" ? ENV_ADMIN_USER_ID : actor.user.id;
}

export function maskedRecipientMeta(email: string | null | undefined): Record<string, unknown> {
  const masked = maskEmail((email ?? "").trim());
  return masked ? { recipientMasked: masked } : {};
}

export async function tryAppendStaffAudit(
  entry: Parameters<typeof appendStaffAudit>[0],
  logTag: string,
): Promise<void> {
  try {
    const meta = entry.meta ?? {};
    if (!staffAuditMetaLooksSafe(meta)) {
      console.error(`[${logTag}] audit_meta_rejected`);
      return;
    }
    await appendStaffAudit(entry);
  } catch (err) {
    console.error(`[${logTag}] audit_failed`, err instanceof Error ? err.message.slice(0, 200) : "unknown");
  }
}

export async function recordAdminRouteStaffAudit(input: {
  req: Request;
  action: StaffAuditAction;
  target: string;
  meta?: Record<string, unknown>;
  logTag: string;
  actor?: AdminOrStaffActor | null;
}): Promise<void> {
  const actor = input.actor ?? (await getAdminOrStaffActor());
  if (!actor) return;
  await tryAppendStaffAudit(
    {
      userId: adminStaffActorUserId(actor),
      action: input.action,
      target: input.target,
      meta: input.meta ?? {},
      ip: getClientIpFromRequest(input.req),
      userAgent: input.req.headers.get("user-agent") ?? "",
    },
    input.logTag,
  );
}

export async function recordPartnerRouteStaffAudit(input: {
  req: Request;
  partnerId: string;
  action: StaffAuditAction;
  target: string;
  meta?: Record<string, unknown>;
  logTag: string;
}): Promise<void> {
  await recordActorStaffAudit({
    req: input.req,
    userId: input.partnerId,
    action: input.action,
    target: input.target,
    meta: input.meta,
    logTag: input.logTag,
  });
}

export async function recordActorStaffAudit(input: {
  req: Request;
  userId: string;
  action: StaffAuditAction;
  target: string;
  meta?: Record<string, unknown>;
  logTag: string;
}): Promise<void> {
  await tryAppendStaffAudit(
    {
      userId: input.userId,
      action: input.action,
      target: input.target,
      meta: input.meta ?? {},
      ip: getClientIpFromRequest(input.req),
      userAgent: input.req.headers.get("user-agent") ?? "",
    },
    input.logTag,
  );
}

export async function recordOrderDraftPhotoDeleteAudit(input: {
  req: Request;
  logTag: string;
  sessionId: string;
  kind: string;
  deletedCount: number;
  deleteAll?: boolean;
  photoId?: string;
}): Promise<void> {
  const meta: Record<string, unknown> = { kind: input.kind, deletedCount: input.deletedCount };
  if (input.deleteAll) meta.deleteAll = true;
  else if (input.photoId) meta.photoId = input.photoId;
  await recordAdminRouteStaffAudit({
    req: input.req,
    logTag: input.logTag,
    action: "order_draft_photo_deleted",
    target: input.sessionId,
    meta,
  });
}