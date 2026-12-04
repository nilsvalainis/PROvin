/**
 * Servera statusu pāreju observability (brīdinājumi, staff audits) bez produkta bloķēšanas.
 */
import { getClientIpFromRequest } from "@/lib/client-ip";
import type { AdminOrStaffActor } from "@/lib/staff-auth";
import { ENV_ADMIN_USER_ID } from "@/lib/staff-roles";
import { appendStaffAudit } from "@/lib/staff-store";
import {
  checkTransition,
  isKnownStatusValue,
  type StatusTransitionEntity,
} from "@/lib/status-transitions";

/** Staff audits sagaida derīgu userId; iekšējiem notikumiem bez operatora. */
export const STATUS_TRANSITION_SYSTEM_USER_ID = "status_sys";

export type StatusTransitionAuditActor = {
  userId: string;
  ip?: string;
  userAgent?: string;
};

export function staffAuditActorFromRequest(actor: AdminOrStaffActor, req: Request): StatusTransitionAuditActor {
  return {
    userId: actor.kind === "admin" ? ENV_ADMIN_USER_ID : actor.user.id,
    ip: getClientIpFromRequest(req),
    userAgent: req.headers.get("user-agent") ?? "",
  };
}

export function unknownStatusValueError(entity: StatusTransitionEntity): string {
  switch (entity) {
    case "dealer_data_job":
      return "Nederīgs dīlera darba statuss.";
    case "autoparks":
      return "Nederīgs autoparka statuss.";
    case "iriss_order_list":
      return "Nederīgs pasūtījuma saraksta statuss.";
    case "iriss_order_deal":
      return "Nederīgs darījuma posma statuss.";
    case "logistics_order":
      return "Nederīgs loģistikas pasūtījuma statuss.";
    default:
      return "Nederīgs statuss.";
  }
}

/** 400, ja vērtība nav katalogā (neattiecas uz kluso normalizāciju - to dara atsevišķi). */
export function rejectUnknownStatusInput(
  entity: StatusTransitionEntity,
  raw: unknown,
): { ok: true; value: string } | { ok: false; message: string } {
  if (raw === undefined || raw === null) return { ok: false, message: unknownStatusValueError(entity) };
  if (typeof raw !== "string") return { ok: false, message: unknownStatusValueError(entity) };
  const value = raw.trim();
  if (!value || !isKnownStatusValue(entity, value)) {
    return { ok: false, message: unknownStatusValueError(entity) };
  }
  return { ok: true, value };
}

function safeMeta(meta: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (v === undefined) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") out[k] = v;
  }
  return out;
}

export async function warnUndocumentedStatusTransition(args: {
  entity: StatusTransitionEntity;
  from: string;
  to: string;
  target: string;
  actor?: StatusTransitionAuditActor;
  extraMeta?: Record<string, unknown>;
}): Promise<void> {
  if (args.from === args.to) return;
  const check = checkTransition(args.entity, args.from, args.to);
  if (check.ok) return;
  if (!check.reason.startsWith("undocumented_transition:")) return;
  console.warn("[status-transition] undocumented", {
    entity: args.entity,
    from: args.from,
    to: args.to,
    target: args.target,
  });
  try {
    await appendStaffAudit({
      userId: args.actor?.userId ?? STATUS_TRANSITION_SYSTEM_USER_ID,
      action: "status_transition_warn",
      target: args.target,
      meta: safeMeta({
        entity: args.entity,
        from: args.from,
        to: args.to,
        reason: check.reason,
        ...args.extraMeta,
      }),
      ip: args.actor?.ip,
      userAgent: args.actor?.userAgent,
    });
  } catch (err) {
    console.error("[status-transition] audit warn failed", err instanceof Error ? err.message : err);
  }
}

export async function recordStaffStatusChange(args: {
  entity: StatusTransitionEntity;
  from: string;
  to: string;
  target: string;
  actor: StatusTransitionAuditActor;
  extraMeta?: Record<string, unknown>;
}): Promise<void> {
  if (args.from === args.to) return;
  try {
    await appendStaffAudit({
      userId: args.actor.userId,
      action: "status_changed",
      target: args.target,
      meta: safeMeta({
        entity: args.entity,
        from: args.from,
        to: args.to,
        ...args.extraMeta,
      }),
      ip: args.actor.ip,
      userAgent: args.actor.userAgent,
    });
  } catch (err) {
    console.error("[status-transition] audit change failed", err instanceof Error ? err.message : err);
  }
}

export function warnSilentListStatusNormalization(raw: unknown, target: string): void {
  if (typeof raw !== "string") return;
  const s = raw.trim().toLowerCase();
  if (!s) return;
  if (isKnownStatusValue("iriss_order_list", s)) return;
  console.warn("[status-transition] listStatus normalized to active", { target, raw: String(s).slice(0, 64) });
}

export function warnSilentDealerStatusNormalization(raw: unknown, target: string): void {
  if (typeof raw !== "string") return;
  const s = raw.trim();
  if (!s) return;
  if (isKnownStatusValue("dealer_data_job", s)) return;
  console.warn("[status-transition] dealer job status normalized to pending", { target, raw: String(s).slice(0, 64) });
}