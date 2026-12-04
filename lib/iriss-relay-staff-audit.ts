import "server-only";

import { recordActorStaffAudit } from "@/lib/admin-staff-audit-record";

/** Bearer/Hetzner releja darbinieku audita userId (nav īsts staff konts). */
export const IRISS_RELAY_STAFF_ACTOR = {
  aivars: "iriss-aivars",
  csddRegistrs: "iriss-csddrg",
  pavadzimesSync: "iriss-pavsyn",
} as const;

export async function recordIrissRelayStaffAudit(input: {
  req: Request;
  logTag: string;
  actorId: string;
  target: string;
  op: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  await recordActorStaffAudit({
    req: input.req,
    userId: input.actorId,
    logTag: input.logTag,
    action: "iriss_relay_mutated",
    target: input.target,
    meta: { op: input.op, ...(input.meta ?? {}) },
  });
}