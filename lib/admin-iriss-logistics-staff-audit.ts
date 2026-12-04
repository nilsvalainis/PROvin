import "server-only";

import type { AdminOrStaffActor } from "@/lib/staff-auth";
import { recordAdminRouteStaffAudit } from "@/lib/admin-staff-audit-record";

export async function recordIrissLogisticsStaffAudit(input: {
  req: Request;
  logTag: string;
  orderId: string;
  op: string;
  meta?: Record<string, unknown>;
  actor?: AdminOrStaffActor | null;
}): Promise<void> {
  await recordAdminRouteStaffAudit({
    req: input.req,
    logTag: input.logTag,
    action: "iriss_logistics_mutated",
    target: input.orderId,
    meta: { op: input.op, ...(input.meta ?? {}) },
    actor: input.actor,
  });
}