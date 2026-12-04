import "server-only";

import type { IrissPdPatch } from "@/lib/iriss-piedavajumi";
import type { AdminOrStaffActor } from "@/lib/staff-auth";
import { recordAdminRouteStaffAudit } from "@/lib/admin-staff-audit-record";

const POST_ACTIONS_AUDITED = new Set([
  "send",
  "revert",
  "decline",
  "approve",
  "reopen",
  "cancel",
  "create-order",
  "import",
]);

/** PATCH: tikai būtiskas izmaiņas (statuss, cena, klients/pasūtījuma saite), ne katrs lauku autosave. */
export function irissPdPatchWarrantsStaffAudit(patch: IrissPdPatch): string[] {
  const ops: string[] = [];
  if (patch.status !== undefined) ops.push("status");
  if (typeof patch.price === "string") ops.push("price");
  if (
    typeof patch.purchasePrice === "string" ||
    typeof patch.logisticsCost === "string" ||
    typeof patch.prepCost === "string" ||
    typeof patch.commission === "string" ||
    patch.vatMode !== undefined
  ) {
    ops.push("pricing");
  }
  if (patch.client !== undefined) ops.push("client");
  if (typeof patch.validUntil === "string") ops.push("valid_until");
  return ops;
}

export function irissPdPostActionWarrantsStaffAudit(action: string): boolean {
  return POST_ACTIONS_AUDITED.has(action);
}

export async function recordIrissPdCreatedStaffAudit(input: {
  req: Request;
  logTag: string;
  pdId: string;
  kind: string;
  actor?: AdminOrStaffActor | null;
}): Promise<void> {
  await recordAdminRouteStaffAudit({
    req: input.req,
    logTag: input.logTag,
    action: "iriss_pd_created",
    target: input.pdId,
    meta: { kind: input.kind },
    actor: input.actor,
  });
}

export async function recordIrissPdMutationStaffAudit(input: {
  req: Request;
  logTag: string;
  pdId: string;
  op: string;
  meta?: Record<string, unknown>;
  actor?: AdminOrStaffActor | null;
}): Promise<void> {
  await recordAdminRouteStaffAudit({
    req: input.req,
    logTag: input.logTag,
    action: "iriss_pd_mutated",
    target: input.pdId,
    meta: { op: input.op, ...(input.meta ?? {}) },
    actor: input.actor,
  });
}