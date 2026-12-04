import "server-only";

import { recordAdminRouteStaffAudit } from "@/lib/admin-staff-audit-record";

/** CSDD tehnisko datu vaicājums (target = VIN vai numura zīme; bez atbildes teksta). */
export async function recordCsddTechStaffAudit(input: {
  req: Request;
  logTag: string;
  queryId: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  await recordAdminRouteStaffAudit({
    req: input.req,
    logTag: input.logTag,
    action: "dealer_data_mutated",
    target: input.queryId,
    meta: { op: "csdd_tech_lookup", ...(input.meta ?? {}) },
  });
}