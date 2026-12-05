/**
 * Admin izmaiņu žurnāla aktors (id + redzamais vārds).
 */
import { adminActorLabel } from "@/lib/admin-auth";
import { ENV_ADMIN_USER_ID } from "@/lib/staff-roles";

export type AdminChangeActor = {
  by: string;
  actorId: string;
};

export function adminChangeActorFromEnv(): AdminChangeActor {
  return { by: adminActorLabel(), actorId: ENV_ADMIN_USER_ID };
}

export function adminChangeActorFromStaff(user: { id: string; name: string }): AdminChangeActor {
  return { by: user.name.trim().slice(0, 80) || user.id, actorId: user.id };
}

export function adminChangeActorFromLabel(by: string, actorId?: string): AdminChangeActor {
  const label = by.trim().slice(0, 80) || "operators";
  return { by: label, actorId: actorId?.trim().slice(0, 80) || ENV_ADMIN_USER_ID };
}