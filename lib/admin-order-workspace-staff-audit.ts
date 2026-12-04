import "server-only";

import { recordAdminRouteStaffAudit } from "@/lib/admin-staff-audit-record";

/** Pasūtījuma workspace admin darbības (sessionId mērķis; meta tikai op/skaitļi/statusi). */
export async function recordOrderWorkspaceStaffAudit(input: {
  req: Request;
  logTag: string;
  sessionId: string;
  op: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  await recordAdminRouteStaffAudit({
    req: input.req,
    logTag: input.logTag,
    action: "order_workspace_mutated",
    target: input.sessionId,
    meta: { op: input.op, ...(input.meta ?? {}) },
  });
}