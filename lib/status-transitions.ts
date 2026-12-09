/**
 * Statusu vērtību un pāreju katalogs (2. audits solis).
 * Atspoguļo faktisko kodu uzvedību šodien, ieskaitot brīvas merge/PATCH pārejas, restore, wake, revert.
 */
import { AUTOPARKS_STATUSES, type AutoparksStatus } from "@/lib/iriss-autoparks";
import type { DealerDataJobStatus } from "@/lib/dealer-data-job-types";
import {
  IRISS_PASUTIJUMS_LIST_STATUSES,
  type IrissPasutijumsListStatus,
  isIrissPasutijumsListStatus,
} from "@/lib/iriss-pasutijumi-types";
import { IRISS_DEAL_WORKFLOW_STATUSES, type IrissDealWorkflowStatus } from "@/lib/iriss-order-overview-view";
import {
  LOGISTICS_ORDER_STATUSES,
  type LogisticsOrderStatus,
  isLogisticsOrderStatus,
} from "@/lib/iriss-logistics-types";
import { isAutoparksStatus } from "@/lib/iriss-autoparks";

const IRISS_DEAL_WORKFLOW_STATUS_IDS = IRISS_DEAL_WORKFLOW_STATUSES.map((s) => s.id);

export const DEALER_DATA_JOB_STATUSES = [
  "pending",
  "running",
  "done",
  "no_data",
  "failed",
  "retry_wait",
  "no_vin",
] as const satisfies readonly DealerDataJobStatus[];

export type StatusTransitionEntity =
  | "dealer_data_job"
  | "autoparks"
  | "iriss_order_list"
  | "iriss_order_deal"
  | "logistics_order";

export type StatusTransitionCheck = { ok: true } | { ok: false; reason: string };

function pairKey(from: string, to: string): string {
  return `${from}\t${to}`;
}

function allPairs(values: readonly string[]): string[] {
  const out: string[] = [];
  for (const from of values) {
    for (const to of values) {
      out.push(pairKey(from, to));
    }
  }
  return out;
}

/**
 * Pipeline / cron / retry faktiskās pārejas (šaurākā tabula brīdinājumiem).
 * Papildus `mergeDealerDataJobPatch` un admin PATCH var uzlikt jebkuru pāri - tas dod brīdinājumu.
 */
const DEALER_DATA_JOB_PIPELINE_EDGES: Array<[DealerDataJobStatus, DealerDataJobStatus]> = [
  ["pending", "running"],
  ["pending", "pending"],
  ["pending", "no_vin"],
  ["no_vin", "pending"],
  ["running", "running"],
  ["running", "done"],
  ["running", "no_data"],
  ["running", "failed"],
  ["running", "retry_wait"],
  ["retry_wait", "running"],
  ["retry_wait", "retry_wait"],
  ["failed", "running"],
  ["failed", "failed"],
  ["done", "running"],
  ["no_data", "running"],
  ["done", "done"],
  ["no_data", "no_data"],
];

const DEALER_DATA_JOB_TRANSITIONS = new Set(
  DEALER_DATA_JOB_PIPELINE_EDGES.map(([a, b]) => pairKey(a, b)),
);

/** Dokumentācijai: kas iespējams caur merge (pilns grafs). */
export const DEALER_DATA_JOB_MERGE_ALLOWS_ANY_PAIR = true;

/** changeAutoparksStatusV2 (expect null), restore, undo. */
const AUTOPARKS_TRANSITIONS = new Set(allPairs(AUTOPARKS_STATUSES));

const IRISS_ORDER_LIST_TRANSITIONS = new Set(allPairs(IRISS_PASUTIJUMS_LIST_STATUSES));

const IRISS_ORDER_DEAL_TRANSITIONS = new Set(allPairs(IRISS_DEAL_WORKFLOW_STATUS_IDS));

/**
 * upsertLogisticsOrder PATCH, archiveLogisticsOrder, wakeLogisticsOrder, setLogisticsOrderArchiveState.
 * Ieskaita arhīva statusus un wake atpakaļ uz pipeline.
 */
const LOGISTICS_ORDER_TRANSITIONS = new Set([
  ...allPairs(LOGISTICS_ORDER_STATUSES),
  // wake: iepriekšējais statuss var būt jebkurš aktīvais; tas jau iekļauts allPairs.
]);

const TRANSITIONS: Record<StatusTransitionEntity, Set<string>> = {
  dealer_data_job: DEALER_DATA_JOB_TRANSITIONS,
  autoparks: AUTOPARKS_TRANSITIONS,
  iriss_order_list: IRISS_ORDER_LIST_TRANSITIONS,
  iriss_order_deal: IRISS_ORDER_DEAL_TRANSITIONS,
  logistics_order: LOGISTICS_ORDER_TRANSITIONS,
};

const KNOWN_VALUES: Record<StatusTransitionEntity, readonly string[]> = {
  dealer_data_job: DEALER_DATA_JOB_STATUSES,
  autoparks: AUTOPARKS_STATUSES,
  iriss_order_list: IRISS_PASUTIJUMS_LIST_STATUSES,
  iriss_order_deal: IRISS_DEAL_WORKFLOW_STATUS_IDS,
  logistics_order: LOGISTICS_ORDER_STATUSES,
};

export function isKnownStatusValue(entity: StatusTransitionEntity, value: unknown): value is string {
  if (typeof value !== "string") return false;
  const v = value.trim();
  if (!v) return false;
  switch (entity) {
    case "dealer_data_job":
      return (DEALER_DATA_JOB_STATUSES as readonly string[]).includes(v);
    case "autoparks":
      return isAutoparksStatus(v);
    case "iriss_order_list":
      return isIrissPasutijumsListStatus(v);
    case "iriss_order_deal":
      return (IRISS_DEAL_WORKFLOW_STATUS_IDS as readonly string[]).includes(v);
    case "logistics_order":
      return isLogisticsOrderStatus(v);
    default:
      return false;
  }
}

export function knownStatusValues(entity: StatusTransitionEntity): readonly string[] {
  return KNOWN_VALUES[entity];
}

export function isAllowedStatusTransition(entity: StatusTransitionEntity, from: string, to: string): boolean {
  if (from === to) return true;
  return TRANSITIONS[entity].has(pairKey(from, to));
}

/**
 * Pārbauda, vai `from` un `to` ir zināmas vērtības un vai pāreja ir dokumentētajā tabulā.
 */
export function checkTransition(entity: StatusTransitionEntity, from: string, to: string): StatusTransitionCheck {
  const f = typeof from === "string" ? from.trim() : "";
  const t = typeof to === "string" ? to.trim() : "";
  if (!f || !t) return { ok: false, reason: "empty_status" };
  if (!isKnownStatusValue(entity, f)) return { ok: false, reason: `unknown_from:${entity}` };
  if (!isKnownStatusValue(entity, t)) return { ok: false, reason: `unknown_to:${entity}` };
  if (f === t) return { ok: true };
  if (!TRANSITIONS[entity].has(pairKey(f, t))) {
    return { ok: false, reason: `undocumented_transition:${entity}` };
  }
  return { ok: true };
}

/** Īss pārskats testiem un dokumentācijai. */
export function countDocumentedTransitions(entity: StatusTransitionEntity): number {
  return TRANSITIONS[entity].size;
}

export type { AutoparksStatus, IrissPasutijumsListStatus, IrissDealWorkflowStatus, LogisticsOrderStatus };