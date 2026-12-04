import "server-only";

import { recordAdminRouteStaffAudit } from "@/lib/admin-staff-audit-record";

/** IRISS sludinājumu admin darbības žurnāls (bez PII; `op` norāda darbību). */
export async function recordIrissListingsStaffAudit(input: {
  req: Request;
  logTag: string;
  op: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  await recordAdminRouteStaffAudit({
    req: input.req,
    logTag: input.logTag,
    action: "iriss_listing_mutated",
    target: "iriss_listings",
    meta: { op: input.op, ...(input.meta ?? {}) },
  });
}