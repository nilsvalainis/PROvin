import "server-only";

import type { AdminOrStaffActor } from "@/lib/staff-auth";
import { recordAdminRouteStaffAudit } from "@/lib/admin-staff-audit-record";

/** IRISS pasūtījuma admin darbības (bez PII; `op` norāda darbību). */
export async function recordIrissPasutijumiStaffAudit(input: {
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
    action: "iriss_pasutijumi_mutated",
    target: input.orderId,
    meta: { op: input.op, ...(input.meta ?? {}) },
    actor: input.actor,
  });
}