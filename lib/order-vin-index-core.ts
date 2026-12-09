/**
 * VIN / transporta atslēga → pasūtījuma ID indekss (tīra loģika, bez I/O).
 */
import { isPartnerVinOrderMatch } from "@/lib/b2b-partner-archive-rows";
import { vehicleKey, vehicleKeys, vehicleKeysOverlap } from "@/lib/quick-eval-match";
import { normalizeVin } from "@/lib/order-field-validation";

export type VinIndexStripeOrderRef = {
  orderId: string;
  source: "stripe";
  created: number;
  isDemo?: boolean;
  checkoutLine?: string | null;
  fulfillment?: string | null;
  stripeVin?: string | null;
};

export type VinIndexManualPartnerRef = {
  orderId: string;
  source: "manual";
  created: number;
  recordPartnerId?: string | null;
  notes?: string | null;
  draftVin?: string | null;
  reportReady: boolean;
};

export type VinIndexOrderRef = VinIndexStripeOrderRef | VinIndexManualPartnerRef;

export type VinIndexPeekRef = {
  peekId: string;
  createdAt: string;
};

export type VinIndexPaidContact = {
  customerEmail: string | null;
  customerPhone: string | null;
  draftVin: string | null;
};

export type OrderVinIndexDoc = {
  version: 1;
  updatedAt: string;
  byVehicleKey: Record<string, VinIndexOrderRef[]>;
  peekByVehicleKey: Record<string, VinIndexPeekRef[]>;
  manualByVinKey: Record<string, VinIndexManualPartnerRef[]>;
  paidContact: Record<string, VinIndexPaidContact>;
};

export function emptyOrderVinIndexDoc(now = new Date()): OrderVinIndexDoc {
  return {
    version: 1,
    updatedAt: now.toISOString(),
    byVehicleKey: {},
    peekByVehicleKey: {},
    manualByVinKey: {},
    paidContact: {},
  };
}

export function vehicleKeysForVinFields(
  stripeVin: string | null | undefined,
  draftVin: string | null | undefined,
): string[] {
  return [...vehicleKeys(stripeVin, draftVin)];
}

function removeOrderFromMaps(
  doc: OrderVinIndexDoc,
  orderId: string,
): void {
  for (const key of Object.keys(doc.byVehicleKey)) {
    const next = doc.byVehicleKey[key]!.filter((r) => r.orderId !== orderId);
    if (next.length === 0) delete doc.byVehicleKey[key];
    else doc.byVehicleKey[key] = next;
  }
  for (const key of Object.keys(doc.manualByVinKey)) {
    const next = doc.manualByVinKey[key]!.filter((r) => r.orderId !== orderId);
    if (next.length === 0) delete doc.manualByVinKey[key];
    else doc.manualByVinKey[key] = next;
  }
  delete doc.paidContact[orderId];
}

function addStripeRefToVehicleKeys(doc: OrderVinIndexDoc, ref: VinIndexStripeOrderRef, keys: string[]): void {
  for (const k of keys) {
    const list = doc.byVehicleKey[k] ?? [];
    const without = list.filter((r) => r.orderId !== ref.orderId);
    without.push(ref);
    doc.byVehicleKey[k] = without;
  }
}

export function upsertStripeOrderVinIndex(
  doc: OrderVinIndexDoc,
  ref: VinIndexStripeOrderRef,
  contact: VinIndexPaidContact | null,
  keys: string[],
): OrderVinIndexDoc {
  const next = { ...doc, byVehicleKey: { ...doc.byVehicleKey }, peekByVehicleKey: { ...doc.peekByVehicleKey },
    manualByVinKey: { ...doc.manualByVinKey }, paidContact: { ...doc.paidContact } };
  removeOrderFromMaps(next, ref.orderId);
  addStripeRefToVehicleKeys(next, ref, keys);
  if (contact) next.paidContact[ref.orderId] = contact;
  next.updatedAt = new Date().toISOString();
  return next;
}

export function upsertManualPartnerVinIndex(
  doc: OrderVinIndexDoc,
  ref: VinIndexManualPartnerRef,
  keys: string[],
): OrderVinIndexDoc {
  const next = { ...doc, byVehicleKey: { ...doc.byVehicleKey }, manualByVinKey: { ...doc.manualByVinKey },
    peekByVehicleKey: { ...doc.peekByVehicleKey }, paidContact: { ...doc.paidContact } };
  removeOrderFromMaps(next, ref.orderId);
  const vinKey = normalizeVin(ref.draftVin ?? "");
  if (vinKey) {
    const list = next.manualByVinKey[vinKey] ?? [];
    next.manualByVinKey[vinKey] = [...list.filter((r) => r.orderId !== ref.orderId), ref];
  }
  for (const k of keys) {
    const list = next.byVehicleKey[k] ?? [];
    next.byVehicleKey[k] = [...list.filter((r) => r.orderId !== ref.orderId), ref];
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

export function removeOrderFromVinIndex(doc: OrderVinIndexDoc, orderId: string): OrderVinIndexDoc {
  const next = { ...doc, byVehicleKey: { ...doc.byVehicleKey }, manualByVinKey: { ...doc.manualByVinKey },
    peekByVehicleKey: { ...doc.peekByVehicleKey }, paidContact: { ...doc.paidContact } };
  removeOrderFromMaps(next, orderId);
  next.updatedAt = new Date().toISOString();
  return next;
}

export function removePeekFromVinIndex(doc: OrderVinIndexDoc, peekId: string): OrderVinIndexDoc {
  const next = { ...doc, peekByVehicleKey: { ...doc.peekByVehicleKey } };
  for (const key of Object.keys(next.peekByVehicleKey)) {
    const filtered = next.peekByVehicleKey[key]!.filter((r) => r.peekId !== peekId);
    if (filtered.length === 0) delete next.peekByVehicleKey[key];
    else next.peekByVehicleKey[key] = filtered;
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

export function upsertPeekVinIndex(
  doc: OrderVinIndexDoc,
  ref: VinIndexPeekRef,
  vinOrPlate: string | null | undefined,
): OrderVinIndexDoc {
  const cleared = removePeekFromVinIndex(doc, ref.peekId);
  const next = { ...cleared, peekByVehicleKey: { ...cleared.peekByVehicleKey } };
  const keys = vehicleKeys(vinOrPlate);
  for (const k of keys) {
    const list = next.peekByVehicleKey[k] ?? [];
    next.peekByVehicleKey[k] = [...list.filter((r) => r.peekId !== ref.peekId), ref];
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

/** Kandidātu Stripe pasūtījumu ID pēc transporta atslēgām. */
export function lookupStripeOrderIdsForVehicleKeys(
  doc: OrderVinIndexDoc,
  keys: Set<string>,
): Set<string> {
  const out = new Set<string>();
  if (keys.size === 0) return out;
  for (const [vk, refs] of Object.entries(doc.byVehicleKey)) {
    if (!keys.has(vk)) continue;
    for (const r of refs) {
      if (r.source === "stripe") out.add(r.orderId);
    }
  }
  return out;
}

export function lookupPeekIdsForVehicleKeys(doc: OrderVinIndexDoc, keys: Set<string>): Set<string> {
  const out = new Set<string>();
  if (keys.size === 0) return out;
  for (const [vk, refs] of Object.entries(doc.peekByVehicleKey)) {
    if (!keys.has(vk)) continue;
    for (const r of refs) out.add(r.peekId);
  }
  return out;
}

export function vinIndexHasAnyDataForVehicleKeys(doc: OrderVinIndexDoc, keys: Set<string>): boolean {
  if (keys.size === 0) return false;
  for (const k of keys) {
    if (doc.byVehicleKey[k]?.length) return true;
    if (doc.peekByVehicleKey[k]?.length) return true;
  }
  return false;
}

/** Pilnā skenēšanas simulācija: vai pasūtījums sakrīt ar atslēgām. */
export function stripeOrderMatchesVehicleKeys(
  keys: Set<string>,
  stripeVin: string | null | undefined,
  draftVin: string | null | undefined,
): boolean {
  return vehicleKeysOverlap(keys, vehicleKeys(stripeVin, draftVin));
}

export function peekMatchesVehicleKeys(keys: Set<string>, peekVin: string | null | undefined): boolean {
  return vehicleKeysOverlap(keys, vehicleKeys(peekVin));
}

export function filterStripeOrdersByVehicleKeys<T extends { id: string; vin?: string | null; isDemo?: boolean; checkoutLine?: string | null }>(
  keys: Set<string>,
  paid: T[],
  draftVinById: Map<string, string | null | undefined>,
  excludeSessionId?: string,
): T[] {
  return paid.filter((row) => {
    if (row.isDemo || row.id === excludeSessionId || row.checkoutLine === "provin_select") return false;
    return stripeOrderMatchesVehicleKeys(keys, row.vin, draftVinById.get(row.id));
  });
}

export function filterPeeksByVehicleKeys<T extends { id: string; vin?: string }>(
  keys: Set<string>,
  peeks: T[],
  excludePeekId?: string,
): T[] {
  return peeks.filter((p) => p.id !== excludePeekId && peekMatchesVehicleKeys(keys, p.vin));
}

export type PartnerVinHit = { id: string; created: number; reportReady: boolean };

export function partnerVinHitsFromManualRefs(args: {
  partnerId: string;
  vins: readonly string[];
  refsByVinKey: Record<string, VinIndexManualPartnerRef[]>;
}): Map<string, PartnerVinHit> {
  const partnerId = args.partnerId.trim();
  const wanted = new Set(args.vins.map((vin) => normalizeVin(vin)).filter(Boolean));
  const map = new Map<string, PartnerVinHit>();
  if (!partnerId || wanted.size === 0) return map;

  const hitsByVin = new Map<string, PartnerVinHit[]>();
  for (const vinKey of wanted) {
    const refs = args.refsByVinKey[vinKey] ?? [];
    for (const ref of refs) {
      if (
        !isPartnerVinOrderMatch({
          partnerId,
          vin: vinKey,
          notes: ref.notes,
          recordPartnerId: ref.recordPartnerId,
          draftVin: ref.draftVin,
        })
      ) {
        continue;
      }
      const list = hitsByVin.get(vinKey) ?? [];
      list.push({ id: ref.orderId, created: ref.created, reportReady: ref.reportReady });
      hitsByVin.set(vinKey, list);
    }
  }
  for (const [vin, hits] of hitsByVin) {
    if (hits.length === 0) continue;
    const latest = hits.reduce((best, row) => (row.created > best.created ? row : best));
    map.set(vin, latest);
  }
  return map;
}

/** Backfill: partnera manual refs no indeksa struktūras. */
export function simulateFullManualPartnerScan(args: {
  partnerId: string;
  vins: readonly string[];
  manuals: Array<{ id: string; created: number; partnerId?: string | null }>;
  drafts: Map<string, { vin?: string | null; notes?: string | null; clientReportReadyAt?: string | null }>;
}): Map<string, PartnerVinHit> {
  const wanted = new Set(args.vins.map((vin) => normalizeVin(vin)).filter(Boolean));
  const hitsByVin = new Map<string, PartnerVinHit[]>();
  for (const rec of args.manuals) {
    const draft = args.drafts.get(rec.id);
    const draftVin = normalizeVin(draft?.vin ?? "");
    if (!wanted.has(draftVin)) continue;
    if (
      !isPartnerVinOrderMatch({
        partnerId: args.partnerId,
        vin: draftVin,
        notes: draft?.notes,
        recordPartnerId: rec.partnerId,
        draftVin: draft?.vin,
      })
    ) {
      continue;
    }
    const list = hitsByVin.get(draftVin) ?? [];
    list.push({
      id: rec.id,
      created: rec.created,
      reportReady: Boolean(draft?.clientReportReadyAt?.trim()),
    });
    hitsByVin.set(draftVin, list);
  }
  return partnerVinHitsFromManualRefs({
    partnerId: args.partnerId,
    vins: args.vins,
    refsByVinKey: Object.fromEntries(
      [...hitsByVin.entries()].map(([vinKey, hits]) => [
        vinKey,
        hits.map((h) => {
          const draft = args.drafts.get(h.id);
          const rec = args.manuals.find((m) => m.id === h.id);
          return {
            orderId: h.id,
            source: "manual" as const,
            created: h.created,
            recordPartnerId: rec?.partnerId ?? null,
            notes: draft?.notes ?? null,
            draftVin: draft?.vin ?? null,
            reportReady: h.reportReady,
          };
        }),
      ]),
    ),
  });
}

export function normalizeOrderVinIndexDoc(raw: unknown): OrderVinIndexDoc | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.version !== 1) return null;
  const updatedAt = typeof o.updatedAt === "string" ? o.updatedAt : new Date(0).toISOString();
  const byVehicleKey: Record<string, VinIndexOrderRef[]> = {};
  const peekByVehicleKey: Record<string, VinIndexPeekRef[]> = {};
  const manualByVinKey: Record<string, VinIndexManualPartnerRef[]> = {};
  const paidContact: Record<string, VinIndexPaidContact> = {};

  if (o.byVehicleKey && typeof o.byVehicleKey === "object") {
    for (const [k, val] of Object.entries(o.byVehicleKey as Record<string, unknown>)) {
      if (!Array.isArray(val)) continue;
      const refs: VinIndexOrderRef[] = [];
      for (const item of val) {
        const ref = normalizeOrderRef(item);
        if (ref) refs.push(ref);
      }
      if (refs.length) byVehicleKey[vehicleKey(k) || k] = refs;
    }
  }

  if (o.peekByVehicleKey && typeof o.peekByVehicleKey === "object") {
    for (const [k, val] of Object.entries(o.peekByVehicleKey as Record<string, unknown>)) {
      if (!Array.isArray(val)) continue;
      const refs: VinIndexPeekRef[] = [];
      for (const item of val) {
        if (!item || typeof item !== "object") continue;
        const p = item as Record<string, unknown>;
        const peekId = typeof p.peekId === "string" ? p.peekId : "";
        const createdAt = typeof p.createdAt === "string" ? p.createdAt : "";
        if (peekId) refs.push({ peekId, createdAt });
      }
      if (refs.length) peekByVehicleKey[vehicleKey(k) || k] = refs;
    }
  }

  if (o.manualByVinKey && typeof o.manualByVinKey === "object") {
    for (const [k, val] of Object.entries(o.manualByVinKey as Record<string, unknown>)) {
      if (!Array.isArray(val)) continue;
      const refs: VinIndexManualPartnerRef[] = [];
      for (const item of val) {
        const ref = normalizeManualRef(item);
        if (ref) refs.push(ref);
      }
      if (refs.length) manualByVinKey[normalizeVin(k)] = refs;
    }
  }

  if (o.paidContact && typeof o.paidContact === "object") {
    for (const [id, val] of Object.entries(o.paidContact as Record<string, unknown>)) {
      if (!val || typeof val !== "object") continue;
      const c = val as Record<string, unknown>;
      paidContact[id] = {
        customerEmail: typeof c.customerEmail === "string" ? c.customerEmail : null,
        customerPhone: typeof c.customerPhone === "string" ? c.customerPhone : null,
        draftVin: typeof c.draftVin === "string" ? c.draftVin : null,
      };
    }
  }

  return { version: 1, updatedAt, byVehicleKey, peekByVehicleKey, manualByVinKey, paidContact };
}

function normalizeOrderRef(raw: unknown): VinIndexOrderRef | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const orderId = typeof o.orderId === "string" ? o.orderId : "";
  const created = typeof o.created === "number" && Number.isFinite(o.created) ? o.created : 0;
  if (!orderId || created <= 0) return null;
  if (o.source === "manual") return normalizeManualRef(raw);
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

function normalizeManualRef(raw: unknown): VinIndexManualPartnerRef | null {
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