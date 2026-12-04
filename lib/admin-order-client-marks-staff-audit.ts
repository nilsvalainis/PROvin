import "server-only";

import { recordAdminRouteStaffAudit } from "@/lib/admin-staff-audit-record";

const READ_ONLY_OPS = new Set(["review_queue", "review_scores"]);

export function orderClientMarksPostWarrantsStaffAudit(action: string): boolean {
  return Boolean(action) && !READ_ONLY_OPS.has(action);
}

export async function recordOrderClientMarksStaffAudit(input: {
  req: Request;
  logTag: string;
  sessionId: string;
  op: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  await recordAdminRouteStaffAudit({
    req: input.req,
    logTag: input.logTag,
    action: "order_client_marks_mutated",
    target: input.sessionId,
    meta: { op: input.op, ...(input.meta ?? {}) },
  });
}