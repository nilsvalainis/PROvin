/**
 * VIN indeksa šķembas (tīra loģika): viens JSON uz transporta atslēgu.
 */
import {
  type OrderVinIndexDoc,
  type VinIndexManualPartnerRef,
  type VinIndexOrderRef,
  type VinIndexPaidContact,
  type VinIndexPeekRef,
} from "@/lib/order-vin-index-core";
import { vehicleKey } from "@/lib/quick-eval-match";

export const ORDER_VIN_INDEX_SUBDIR = "order-vin-index";

export type OrderVinIndexVehicleShard = {
  version: 1;
  vehicleKey: string;
  updatedAt: string;
  orders: VinIndexOrderRef[];
  peeks: VinIndexPeekRef[];
  manuals: VinIndexManualPartnerRef[];
};

export type OrderVinIndexOrderPlacement = {
  version: 1;
  orderId: string;
  vehicleKeys: string[];
  updatedAt: string;
};

export type OrderVinIndexPeekPlacement = {
  version: 1;
  peekId: string;
  vehicleKeys: string[];
  updatedAt: string;
};

export function storageSegment(raw: string): string {
  const s = raw.trim();
  if (!s) return "_";
  return s.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function vehicleShardRelPath(vehicleKeyRaw: string): string {
  const key = vehicleKey(vehicleKeyRaw) || vehicleKeyRaw.trim();
  return `${ORDER_VIN_INDEX_SUBDIR}/vehicle/${storageSegment(key)}.json`;
}

export function paidContactRelPath(orderId: string): string {
  return `${ORDER_VIN_INDEX_SUBDIR}/paid-contact/${storageSegment(orderId)}.json`;
}

export function orderPlacementRelPath(orderId: string): string {
  return `${ORDER_VIN_INDEX_SUBDIR}/placement/order/${storageSegment(orderId)}.json`;
}

export function peekPlacementRelPath(peekId: string): string {
  return `${ORDER_VIN_INDEX_SUBDIR}/placement/peek/${storageSegment(peekId)}.json`;
}

export function emptyVehicleShard(vehicleKeyRaw: string, now = new Date()): OrderVinIndexVehicleShard {
  const vk = vehicleKey(vehicleKeyRaw) || vehicleKeyRaw.trim();
  return {
    version: 1,
    vehicleKey: vk,
    updatedAt: now.toISOString(),
    orders: [],
    peeks: [],
    manuals: [],
  };
}

export function normalizeVehicleShard(raw: unknown): OrderVinIndexVehicleShard | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.version !== 1) return null;
  const vehicleKeyVal =
    typeof o.vehicleKey === "string" && o.vehicleKey.trim() ? vehicleKey(o.vehicleKey) || o.vehicleKey.trim() : "";
  if (!vehicleKeyVal) return null;
  const updatedAt = typeof o.updatedAt === "string" ? o.updatedAt : new Date(0).toISOString();
  const orders: VinIndexOrderRef[] = [];
  const peeks: VinIndexPeekRef[] = [];
  const manuals: VinIndexManualPartnerRef[] = [];
  if (Array.isArray(o.orders)) {
    for (const item of o.orders) {
      const ref = normalizeShardOrderRef(item);
      if (ref) orders.push(ref);
    }
  }
  if (Array.isArray(o.peeks)) {
    for (const item of o.peeks) {
      if (!item || typeof item !== "object") continue;
      const p = item as Record<string, unknown>;
      const peekId = typeof p.peekId === "string" ? p.peekId : "";
      const createdAt = typeof p.createdAt === "string" ? p.createdAt : "";
      if (peekId) peeks.push({ peekId, createdAt });
    }
  }
  if (Array.isArray(o.manuals)) {
    for (const item of o.manuals) {
      const ref = normalizeShardManualRef(item);
      if (ref) manuals.push(ref);
    }
  }
  return { version: 1, vehicleKey: vehicleKeyVal, updatedAt, orders, peeks, manuals };
}

function normalizeShardOrderRef(raw: unknown): VinIndexOrderRef | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const orderId = typeof o.orderId === "string" ? o.orderId : "";
  const created = typeof o.created === "number" && Number.isFinite(o.created) ? o.created : 0;
  if (!orderId || created <= 0) return null;
  if (o.source === "manual") return normalizeShardManualRef(raw);
  if (o.source !== "stripe") return null;
  return {
    orderId,
    source: "stripe",
    created,
    isDemo: o.isDemo === true,
    checkoutLine: typeof o.checkoutLine === "string" ? o.checkoutLine : null,
    fulfillment: typeof o.fulfillment === "string" ? o.fulfillment : null,
    stripeVin: typeof o.stripeVin === "string" ? o.stripeVin : null,
  };
}

function normalizeShardManualRef(raw: unknown): VinIndexManualPartnerRef | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const orderId = typeof o.orderId === "string" ? o.orderId : "";
  const created = typeof o.created === "number" && Number.isFinite(o.created) ? o.created : 0;
  if (!orderId || created <= 0) return null;
  return {
    orderId,
    source: "manual",
    created,
    recordPartnerId: typeof o.recordPartnerId === "string" ? o.recordPartnerId : null,
    notes: typeof o.notes === "string" ? o.notes : null,
    draftVin: typeof o.draftVin === "string" ? o.draftVin : null,
    reportReady: o.reportReady === true,
  };
}

/** Idempotents: tas pats orderId / peekId aizstāj iepriekšējo ierakstu. */
export function upsertOrderRefInShard(shard: OrderVinIndexVehicleShard, ref: VinIndexOrderRef): OrderVinIndexVehicleShard {
  const orders = [...shard.orders.filter((r) => r.orderId !== ref.orderId), ref];
  return { ...shard, orders, updatedAt: new Date().toISOString() };
}

export function removeOrderIdFromShard(shard: OrderVinIndexVehicleShard, orderId: string): OrderVinIndexVehicleShard {
  const orders = shard.orders.filter((r) => r.orderId !== orderId);
  const manuals = shard.manuals.filter((r) => r.orderId !== orderId);
  const empty = orders.length === 0 && shard.peeks.length === 0 && manuals.length === 0;
  if (empty) return { ...shard, orders, manuals, updatedAt: shard.updatedAt };
  return { ...shard, orders, manuals, updatedAt: new Date().toISOString() };
}

export function upsertPeekInShard(shard: OrderVinIndexVehicleShard, ref: VinIndexPeekRef): OrderVinIndexVehicleShard {
  const peeks = [...shard.peeks.filter((r) => r.peekId !== ref.peekId), ref];
  return { ...shard, peeks, updatedAt: new Date().toISOString() };
}

export function removePeekFromShard(shard: OrderVinIndexVehicleShard, peekId: string): OrderVinIndexVehicleShard {
  const peeks = shard.peeks.filter((r) => r.peekId !== peekId);
  return { ...shard, peeks, updatedAt: new Date().toISOString() };
}

export function upsertManualInShard(shard: OrderVinIndexVehicleShard, ref: VinIndexManualPartnerRef): OrderVinIndexVehicleShard {
  const manuals = [...shard.manuals.filter((r) => r.orderId !== ref.orderId), ref];
  return { ...shard, manuals, updatedAt: new Date().toISOString() };
}

export function shardIsEmpty(shard: OrderVinIndexVehicleShard): boolean {
  return shard.orders.length === 0 && shard.peeks.length === 0 && shard.manuals.length === 0;
}

export function mergeVehicleShardsIntoDoc(
  shards: OrderVinIndexVehicleShard[],
  paidContact: Record<string, VinIndexPaidContact>,
): OrderVinIndexDoc {
  const byVehicleKey: OrderVinIndexDoc["byVehicleKey"] = {};
  const peekByVehicleKey: OrderVinIndexDoc["peekByVehicleKey"] = {};
  const manualByVinKey: OrderVinIndexDoc["manualByVinKey"] = {};
  let updatedAt = new Date(0).toISOString();
  for (const shard of shards) {
    if (Date.parse(shard.updatedAt) > Date.parse(updatedAt)) updatedAt = shard.updatedAt;
    const vk = shard.vehicleKey;
    if (shard.orders.length) {
      const existing = byVehicleKey[vk] ?? [];
      const byId = new Map(existing.map((r) => [r.orderId, r]));
      for (const r of shard.orders) byId.set(r.orderId, r);
      byVehicleKey[vk] = [...byId.values()];
    }
    if (shard.peeks.length) {
      const existing = peekByVehicleKey[vk] ?? [];
      const byId = new Map(existing.map((r) => [r.peekId, r]));
      for (const r of shard.peeks) byId.set(r.peekId, r);
      peekByVehicleKey[vk] = [...byId.values()];
    }
    if (shard.manuals.length) {
      const existing = manualByVinKey[vk] ?? [];
      const byId = new Map(existing.map((r) => [r.orderId, r]));
      for (const r of shard.manuals) byId.set(r.orderId, r);
      manualByVinKey[vk] = [...byId.values()];
    }
  }
  return {
    version: 1,
    updatedAt: updatedAt === new Date(0).toISOString() ? new Date().toISOString() : updatedAt,
    byVehicleKey,
    peekByVehicleKey,
    manualByVinKey,
    paidContact,
  };
}

export function normalizeOrderPlacement(raw: unknown): OrderVinIndexOrderPlacement | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.version !== 1) return null;
  const orderId = typeof o.orderId === "string" ? o.orderId : "";
  if (!orderId) return null;
  const vehicleKeys = Array.isArray(o.vehicleKeys)
    ? o.vehicleKeys.map((k) => (typeof k === "string" ? vehicleKey(k) || k.trim() : "")).filter(Boolean)
    : [];
  const updatedAt = typeof o.updatedAt === "string" ? o.updatedAt : new Date(0).toISOString();
  return { version: 1, orderId, vehicleKeys, updatedAt };
}

export function normalizePeekPlacement(raw: unknown): OrderVinIndexPeekPlacement | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.version !== 1) return null;
  const peekId = typeof o.peekId === "string" ? o.peekId : "";
  if (!peekId) return null;
  const vehicleKeys = Array.isArray(o.vehicleKeys)
    ? o.vehicleKeys.map((k) => (typeof k === "string" ? vehicleKey(k) || k.trim() : "")).filter(Boolean)
    : [];
  const updatedAt = typeof o.updatedAt === "string" ? o.updatedAt : new Date(0).toISOString();
  return { version: 1, peekId, vehicleKeys, updatedAt };
}

export function normalizePaidContactShard(raw: unknown): VinIndexPaidContact | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.version === 1 && o.contact && typeof o.contact === "object") {
    const c = o.contact as Record<string, unknown>;
    return {
      customerEmail: typeof c.customerEmail === "string" ? c.customerEmail : null,
      customerPhone: typeof c.customerPhone === "string" ? c.customerPhone : null,
      draftVin: typeof c.draftVin === "string" ? c.draftVin : null,
    };
  }
  return {
    customerEmail: typeof o.customerEmail === "string" ? o.customerEmail : null,
    customerPhone: typeof o.customerPhone === "string" ? o.customerPhone : null,
    draftVin: typeof o.draftVin === "string" ? o.draftVin : null,
  };
}

export function serializePaidContact(orderId: string, contact: VinIndexPaidContact): string {
  return JSON.stringify({
    version: 1,
    orderId,
    updatedAt: new Date().toISOString(),
    contact,
  });
}