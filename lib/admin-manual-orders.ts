import "server-only";

import fs from "fs/promises";
import path from "path";
import { get, put } from "@vercel/blob";
import {
  getOrderDraftBlobConfig,
  getOrderDraftStorageDir,
} from "@/lib/admin-order-draft-store";
import { mutateJsonDocument } from "@/lib/blob-json-cas";
import {
  isManualOrderStripePaid,
  normalizeManualOrderPaymentFields,
  type ManualOrderPaymentFields,
} from "@/lib/manual-order-payment";

/**
 * Manuālie pasūtījumi — admin panelī izveidoti ieraksti pasūtījumiem, kas neienāk
 * caur tiešsaistes formu (individuāli piedāvājumi, telefoniski u.tml.).
 * Glabājas vienā JSON indeksā tajā pašā krātuvē, kur pasūtījumu melnraksti
 * (failsistēma `.data/admin-order-drafts` un/vai Vercel Blob) — bez jauniem env.
 */

export const MANUAL_ORDER_ID_PREFIX = "manual_order_";

const MANUAL_ORDERS_INDEX_FILENAME = "manual_orders_index.json";

export type ManualOrderRecord = {
  id: string;
  /** Unix sekundes - “Laiks” (labojams). */
  created: number;
  /** Centi - “Summa” (labojama; `null` = vēl nav noteikta). */
  amountTotal: number | null;
  currency: string;
  updatedAt: string;
  /** Partnera kredīta VIN darbs - nav parasts manuālais piedāvājums. */
  partnerId?: string | null;
  companyName?: string | null;
  checkoutLine?: "business" | "dealer";
  auditPurpose?: "client" | "internal";
} & ManualOrderPaymentFields;

type ManualOrdersIndexDoc = {
  version: 1;
  updatedAt: string;
  orders: ManualOrderRecord[];
};

export function isManualOrderId(id: string): boolean {
  return typeof id === "string" && id.startsWith(MANUAL_ORDER_ID_PREFIX) && /^[a-zA-Z0-9_]+$/.test(id);
}

export function makeManualOrderId(now = new Date()): string {
  const rnd = Math.random().toString(36).slice(2, 8);
  return `${MANUAL_ORDER_ID_PREFIX}${now.getTime()}_${rnd}`;
}

function indexFilePath(dir: string): string {
  return path.join(dir, MANUAL_ORDERS_INDEX_FILENAME);
}

function normalizeRecord(raw: unknown): ManualOrderRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === "string" ? o.id : "";
  if (!isManualOrderId(id)) return null;
  const created =
    typeof o.created === "number" && Number.isFinite(o.created) ? Math.trunc(o.created) : 0;
  if (created <= 0) return null;
  const amountTotal =
    typeof o.amountTotal === "number" && Number.isFinite(o.amountTotal)
      ? Math.trunc(o.amountTotal)
      : null;
  const currency = typeof o.currency === "string" && o.currency ? o.currency.toUpperCase() : "EUR";
  const updatedAt = typeof o.updatedAt === "string" ? o.updatedAt : new Date(0).toISOString();
  const partnerId = typeof o.partnerId === "string" && o.partnerId.trim() ? o.partnerId.trim() : null;
  const companyName = typeof o.companyName === "string" && o.companyName.trim() ? o.companyName.trim() : null;
  const checkoutLine = o.checkoutLine === "business" || o.checkoutLine === "dealer" ? o.checkoutLine : undefined;
  const auditPurpose = o.auditPurpose === "client" || o.auditPurpose === "internal" ? o.auditPurpose : undefined;
  const payment = normalizeManualOrderPaymentFields({ ...o, amountTotal });
  return {
    id,
    created,
    amountTotal: payment.amountTotal,
    currency,
    updatedAt,
    ...(partnerId ? { partnerId } : {}),
    ...(companyName ? { companyName } : {}),
    ...(checkoutLine ? { checkoutLine } : {}),
    ...(auditPurpose ? { auditPurpose } : {}),
    ...(payment.paidAt ? { paidAt: payment.paidAt } : {}),
    ...(payment.paidStripeSessionId ? { paidStripeSessionId: payment.paidStripeSessionId } : {}),
    ...(payment.stripeCheckoutSessionId ? { stripeCheckoutSessionId: payment.stripeCheckoutSessionId } : {}),
    ...(payment.stripeCheckoutUrl ? { stripeCheckoutUrl: payment.stripeCheckoutUrl } : {}),
    ...(payment.serviceName ? { serviceName: payment.serviceName } : {}),
  };
}

function normalizeIndexDoc(raw: unknown): ManualOrdersIndexDoc | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.orders)) return null;
  const orders: ManualOrderRecord[] = [];
  for (const r of o.orders) {
    const rec = normalizeRecord(r);
    if (rec) orders.push(rec);
  }
  const updatedAt = typeof o.updatedAt === "string" ? o.updatedAt : new Date(0).toISOString();
  return { version: 1, updatedAt, orders };
}

async function readIndexFromFilesystem(dir: string): Promise<ManualOrdersIndexDoc | null> {
  try {
    const raw = await fs.readFile(indexFilePath(dir), "utf8");
    return normalizeIndexDoc(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

async function readIndexFromBlob(blob: { token: string; prefix: string }): Promise<ManualOrdersIndexDoc | null> {
  try {
    const res = await get(`${blob.prefix}${MANUAL_ORDERS_INDEX_FILENAME}`, {
      access: "private",
      token: blob.token,
      useCache: false,
    });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const text = await new Response(res.stream).text();
    return normalizeIndexDoc(JSON.parse(text) as unknown);
  } catch {
    return null;
  }
}

function pickNewerIndex(
  a: ManualOrdersIndexDoc | null,
  b: ManualOrdersIndexDoc | null,
): ManualOrdersIndexDoc | null {
  if (!a) return b;
  if (!b) return a;
  const aTs = Date.parse(a.updatedAt);
  const bTs = Date.parse(b.updatedAt);
  return (Number.isFinite(bTs) ? bTs : 0) >= (Number.isFinite(aTs) ? aTs : 0) ? b : a;
}

async function readManualOrdersIndex(): Promise<ManualOrdersIndexDoc> {
  const dir = getOrderDraftStorageDir();
  const blob = getOrderDraftBlobConfig();
  const fromFs = dir ? await readIndexFromFilesystem(dir) : null;
  const fromBlob = blob ? await readIndexFromBlob(blob) : null;
  return (
    pickNewerIndex(fromFs, fromBlob) ?? { version: 1, updatedAt: new Date(0).toISOString(), orders: [] }
  );
}

function manualIndexPaths(): {
  blobPathname: string | null;
  token: string | null;
  filesystemPath: string | null;
} {
  const dir = getOrderDraftStorageDir();
  const blob = getOrderDraftBlobConfig();
  return {
    blobPathname: blob ? `${blob.prefix}${MANUAL_ORDERS_INDEX_FILENAME}` : null,
    token: blob?.token ?? null,
    filesystemPath: dir ? indexFilePath(dir) : null,
  };
}

function emptyManualOrdersIndex(): ManualOrdersIndexDoc {
  return { version: 1, updatedAt: new Date(0).toISOString(), orders: [] };
}

async function mutateManualOrdersIndex<R>(
  mutate: (doc: ManualOrdersIndexDoc) => { next: ManualOrdersIndexDoc; result: R } | { result: R },
): Promise<{ ok: true; value: R } | { ok: false; error: string }> {
  const paths = manualIndexPaths();
  if (!paths.token && !paths.filesystemPath) return { ok: false, error: "store_disabled" };
  if (process.env.VERCEL === "1" && !paths.token) return { ok: false, error: "store_not_durable" };
  try {
    const value = await mutateJsonDocument<ManualOrdersIndexDoc, R>({
      blobPathname: paths.blobPathname,
      token: paths.token,
      filesystemPath: paths.filesystemPath,
      empty: emptyManualOrdersIndex,
      parse: (t) => normalizeIndexDoc(JSON.parse(t) as unknown) ?? emptyManualOrdersIndex(),
      serialize: (doc) => JSON.stringify(doc),
      mutate,
    });
    return { ok: true, value };
  } catch {
    return { ok: false, error: "write_failed:fs_and_blob" };
  }
}

export async function listManualOrders(): Promise<ManualOrderRecord[]> {
  const idx = await readManualOrdersIndex();
  return [...idx.orders].sort((a, b) => b.created - a.created);
}

export async function getManualOrder(id: string): Promise<ManualOrderRecord | null> {
  if (!isManualOrderId(id)) return null;
  const idx = await readManualOrdersIndex();
  return idx.orders.find((o) => o.id === id) ?? null;
}

export async function createManualOrder(
  init: {
    created?: number;
    amountTotal?: number | null;
    partnerId?: string | null;
    companyName?: string | null;
    checkoutLine?: "business" | "dealer";
    auditPurpose?: "client" | "internal";
  } = {},
): Promise<{ ok: true; record: ManualOrderRecord } | { ok: false; error: string }> {
  const now = new Date();
  const partnerId = typeof init.partnerId === "string" && init.partnerId.trim() ? init.partnerId.trim() : null;
  const companyName = typeof init.companyName === "string" && init.companyName.trim() ? init.companyName.trim() : null;
  const record: ManualOrderRecord = {
    id: makeManualOrderId(now),
    created:
      typeof init.created === "number" && Number.isFinite(init.created) && init.created > 0
        ? Math.trunc(init.created)
        : Math.floor(now.getTime() / 1000),
    amountTotal:
      typeof init.amountTotal === "number" && Number.isFinite(init.amountTotal)
        ? Math.trunc(init.amountTotal)
        : null,
    currency: "EUR",
    updatedAt: now.toISOString(),
    ...(partnerId ? { partnerId } : {}),
    ...(companyName ? { companyName } : {}),
    ...(init.checkoutLine === "business" || init.checkoutLine === "dealer"
      ? { checkoutLine: init.checkoutLine }
      : {}),
    ...(init.auditPurpose === "client" || init.auditPurpose === "internal"
      ? { auditPurpose: init.auditPurpose }
      : {}),
  };
  const res = await mutateManualOrdersIndex((idx) => ({
    next: {
      version: 1,
      updatedAt: now.toISOString(),
      orders: [record, ...idx.orders],
    },
    result: record,
  }));
  if (!res.ok) return res;
  return { ok: true, record: res.value };
}

export type ManualOrderWritePatch = {
  created?: number;
  amountTotal?: number | null;
  paidAt?: string | null;
  paidStripeSessionId?: string | null;
  stripeCheckoutSessionId?: string | null;
  stripeCheckoutUrl?: string | null;
  serviceName?: string | null;
};

function applyOptionalText(
  next: ManualOrderRecord,
  key: "paidAt" | "paidStripeSessionId" | "stripeCheckoutSessionId" | "stripeCheckoutUrl" | "serviceName",
  value: string | null | undefined,
) {
  if (value === undefined) return;
  if (value && value.trim()) {
    next[key] = value.trim();
    return;
  }
  delete next[key];
}

export async function updateManualOrder(
  id: string,
  patch: ManualOrderWritePatch,
): Promise<{ ok: true; record: ManualOrderRecord } | { ok: false; error: string }> {
  if (!isManualOrderId(id)) return { ok: false, error: "invalid_id" };
  type PatchResult = { ok: true; record: ManualOrderRecord } | { ok: false; error: string };
  const res = await mutateManualOrdersIndex<PatchResult>((idx) => {
    const existing = idx.orders.find((o) => o.id === id);
    if (!existing) return { result: { ok: false, error: "not_found" } };

    const next: ManualOrderRecord = { ...existing, updatedAt: new Date().toISOString() };
    if (patch.created !== undefined) {
      if (!Number.isFinite(patch.created) || patch.created <= 0) {
        return { result: { ok: false, error: "invalid_created" } };
      }
      next.created = Math.trunc(patch.created);
    }
    if (patch.amountTotal !== undefined) {
      if (patch.amountTotal === null) {
        next.amountTotal = null;
      } else if (Number.isFinite(patch.amountTotal) && patch.amountTotal >= 0) {
        next.amountTotal = Math.trunc(patch.amountTotal);
      } else {
        return { result: { ok: false, error: "invalid_amount" } };
      }
    }
    applyOptionalText(next, "paidAt", patch.paidAt);
    applyOptionalText(next, "paidStripeSessionId", patch.paidStripeSessionId);
    applyOptionalText(next, "stripeCheckoutSessionId", patch.stripeCheckoutSessionId);
    applyOptionalText(next, "stripeCheckoutUrl", patch.stripeCheckoutUrl);
    applyOptionalText(next, "serviceName", patch.serviceName);

    return {
      next: {
        version: 1,
        updatedAt: next.updatedAt,
        orders: idx.orders.map((o) => (o.id === id ? next : o)),
      },
      result: { ok: true, record: next },
    };
  });
  if (!res.ok) return res;
  return res.value;
}

export function isPartnerCreditManualOrder(rec: Pick<ManualOrderRecord, "partnerId" | "companyName">): boolean {
  return Boolean((rec.partnerId ?? "").trim() || (rec.companyName ?? "").trim());
}

export function manualOrderListPaymentStatus(
  rec: Pick<ManualOrderRecord, "partnerId" | "companyName" | "paidAt" | "paidStripeSessionId">,
): "paid" | "unpaid" {
  return isPartnerCreditManualOrder(rec) || isManualOrderStripePaid(rec) ? "paid" : "unpaid";
}

export async function deleteManualOrder(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isManualOrderId(id)) return { ok: false, error: "invalid_id" };
  const res = await mutateManualOrdersIndex<{ ok: true } | { ok: false; error: string }>((idx) => {
    if (!idx.orders.some((o) => o.id === id)) return { result: { ok: false, error: "not_found" } };
    return {
      next: {
        version: 1,
        updatedAt: new Date().toISOString(),
        orders: idx.orders.filter((o) => o.id !== id),
      },
      result: { ok: true },
    };
  });
  if (!res.ok) return { ok: false, error: res.error };
  return res.value;
}
