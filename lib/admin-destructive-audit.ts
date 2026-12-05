/**
 * Destruktīvo darbību ieraksts centrālajā personāla audita žurnālā (`appendStaffAudit`).
 * Tikai identifikatori un skaitļi - bez e-pasta, paroles hash vai pilniem ievades laukiem.
 */
import "server-only";

import type { AdminOrStaffActor } from "@/lib/staff-auth";
import { ENV_ADMIN_USER_ID } from "@/lib/staff-roles";
import { appendStaffAudit } from "@/lib/staff-store";

export type AdminDestructiveDeletionInput = {
  actor?: AdminOrStaffActor | null;
  kind: string;
  recordId: string;
  deleteMode?: "hard" | "soft";
  meta?: Record<string, string | number | boolean>;
};

function userIdFromActor(actor: AdminOrStaffActor | null | undefined): string {
  if (!actor) return ENV_ADMIN_USER_ID;
  return actor.kind === "admin" ? ENV_ADMIN_USER_ID : actor.user.id;
}

function sanitizeMeta(meta: Record<string, string | number | boolean>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    const k = key.trim().slice(0, 64);
    if (!k) continue;
    if (typeof value === "string") out[k] = value.trim().slice(0, 500);
    else out[k] = value;
  }
  return out;
}

export async function recordAdminDestructiveDeletion(input: AdminDestructiveDeletionInput): Promise<void> {
  const kind = input.kind.trim().slice(0, 64);
  const recordId = input.recordId.trim().slice(0, 120);
  if (!kind || !recordId) return;
  const meta: Record<string, unknown> = {
    kind,
    recordId,
    deleteMode: input.deleteMode ?? "hard",
    ...(input.meta ? sanitizeMeta(input.meta) : {}),
  };
  try {
    await appendStaffAudit({
      userId: userIdFromActor(input.actor),
      action: "resource_deleted",
      target: `${kind}:${recordId}`.slice(0, 200),
      meta,
      ip: "system",
      userAgent: "destructive-api",
    });
  } catch (err) {
    console.error("[admin-destructive-audit] failed", kind, recordId, err instanceof Error ? err.message : err);
  }
}

/** PRO pasūtījuma foto DELETE maršruti (session vai cits pasūtījuma atslēga). */
export async function recordProOrderPhotoDeletion(input: {
  route: string;
  orderKey: string;
  deletedCount: number;
  photoId?: string;
}): Promise<void> {
  const route = input.route.trim().slice(0, 48);
  const orderKey = input.orderKey.trim().slice(0, 120);
  if (!route || !orderKey || input.deletedCount < 1) return;
  await recordAdminDestructiveDeletion({
    kind: "pro-order-photo",
    recordId: orderKey,
    meta: {
      route,
      deletedCount: input.deletedCount,
      ...(input.photoId?.trim() ? { photoId: input.photoId.trim().slice(0, 80) } : {}),
    },
  });
}