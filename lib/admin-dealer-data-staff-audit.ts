import "server-only";

import { recordAdminRouteStaffAudit } from "@/lib/admin-staff-audit-record";

/** Dīlera datu admin darbības (sessionId mērķis; bez satura). */
export async function recordDealerDataStaffAudit(input: {
  req: Request;
  logTag: string;
  sessionId: string;
  op: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  await recordAdminRouteStaffAudit({
    req: input.req,
    logTag: input.logTag,
    action: "dealer_data_mutated",
    target: input.sessionId,
    meta: { op: input.op, ...(input.meta ?? {}) },
  });
}