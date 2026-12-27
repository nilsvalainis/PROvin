import "server-only";

import { jsonDocShapeError } from "@/lib/json-doc-cas";
import { orderDraftHasInput } from "@/lib/manual-order-blank";
import { orderDraftJsonTarget, readOrderDraftJsonDoc, updateOrderDraftJsonDoc } from "@/lib/order-draft-json-doc";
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
  /** Izveidots ar «+», vēl nekas nav ievadīts: sarakstos nerāda (Nila lēmums 25.12). Ieraksts paliek, neko nedzēš. */
  blank?: true;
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
    ...(o.blank === true ? { blank: true as const } : {}),
  };
}

/** `null` = indeksa vēl nav. Dokuments bez `orders` masīva ir bojāts, nevis tukšs. */
function parseIndexDoc(raw: unknown | null): ManualOrdersIndexDoc {
  if (raw === null) return { version: 1, updatedAt: new Date(0).toISOString(), orders: [] };
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.orders)) throw jsonDocShapeError("manual_orders");
  const orders: ManualOrderRecord[] = [];
  for (const r of o.orders) {
    const rec = normalizeRecord(r);
    if (rec) orders.push(rec);
  }
  const updatedAt = typeof o.updatedAt === "string" ? o.updatedAt : new Date(0).toISOString();
  return { version: 1, updatedAt, orders };
}

async function readManualOrdersIndex(): Promise<ManualOrdersIndexDoc> {
  return parseIndexDoc(await readOrderDraftJsonDoc(MANUAL_ORDERS_INDEX_FILENAME));
}

/** Viens fails visiem manuālajiem pasūtījumiem: CAS raksts; lasīšanas kļūda = `write_failed`, nekas netiek pārrakstīts. */
async function updateManualOrdersIndex<R extends { ok: boolean }>(
  mutate: (orders: ManualOrderRecord[]) => { result: R; orders?: ManualOrderRecord[] },
): Promise<R | { ok: false; error: string }> {
  if (!orderDraftJsonTarget(MANUAL_ORDERS_INDEX_FILENAME)) {
    return { ok: false, error: process.env.VERCEL === "1" ? "store_not_durable" : "store_disabled" };
  }
  try {
    return await updateOrderDraftJsonDoc<R>(MANUAL_ORDERS_INDEX_FILENAME, (raw) => {
      const { result, orders } = mutate(parseIndexDoc(raw).orders);
      return orders
        ? { result, next: { version: 1, updatedAt: new Date().toISOString(), orders } satisfies ManualOrdersIndexDoc }
        : { result };
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    console.error("[manual-orders] index write failed", detail);
    return { ok: false, error: `write_failed:${detail}` };
  }
}

/** Ilgāk par šo tukšam ierakstam melnrakstu vairs nepārbauda (karodziņu noņem pie pirmās ievades). */
const BLANK_RECHECK_MS = 30 * 86_400_000;

/**
 * Tukšs «+» pasūtījums sarakstā neparādās. Karodziņu noņem pirmā ievade; ja tas nav izdevies, saturu atrod te -
 * pasūtījums ar datiem (vai ar nenolasāmu melnrakstu) vienmēr ir redzams.
 */
async function isHiddenBlank(rec: ManualOrderRecord): Promise<boolean> {
  if (!rec.blank) return false;
  if (Date.now() - Date.parse(rec.updatedAt) > BLANK_RECHECK_MS) return true;
  try {
    const { readOrderDraftUncached } = await import("@/lib/admin-order-draft-store");
    if (!orderDraftHasInput(await readOrderDraftUncached(rec.id))) return true;
  } catch {
    return false;
  }
  await markManualOrderStarted(rec.id);
  return false;
}

export async function listManualOrders(): Promise<ManualOrderRecord[]> {
  const idx = await readManualOrdersIndex();
  const hidden = await Promise.all(idx.orders.map(isHiddenBlank));
  return idx.orders.filter((_, i) => !hidden[i]).sort((a, b) => b.created - a.created);
}

/** Šajā instancē jau pārbaudītie: katra saglabāšana nedrīkst lasīt indeksu no jauna. */
const startedIds = new Set<string>();

/** Pirmā ievade: pasūtījums kļūst redzams sarakstos. Kļūda saglabāšanu neaptur (sk. `isHiddenBlank`). */
export async function markManualOrderStarted(id: string): Promise<void> {
  if (!isManualOrderId(id) || startedIds.has(id)) return;
  const res = await updateManualOrdersIndex<{ ok: boolean }>((orders) => {
    const rec = orders.find((o) => o.id === id);
    if (!rec?.blank) return { result: { ok: true } };
    const { blank: _blank, ...rest } = rec;
    return { result: { ok: true }, orders: orders.map((o) => (o.id === id ? { ...rest, updatedAt: new Date().toISOString() } : o)) };
  });
  if (res.ok) startedIds.add(id);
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
    /** Tikai «+» poga: sarakstos parādās pēc pirmās ievades. */
    blank?: boolean;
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
    ...(init.blank ? { blank: true as const } : {}),
  };
  return updateManualOrdersIndex<{ ok: true; record: ManualOrderRecord }>((orders) => ({
    result: { ok: true, record },
    orders: [record, ...orders.filter((o) => o.id !== record.id)],
  }));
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
  return updateManualOrdersIndex<Awaited<ReturnType<typeof updateManualOrder>>>((orders) => {
    const existing = orders.find((o) => o.id === id);
    if (!existing) return { result: { ok: false, error: "not_found" } };
    const patched = patchManualOrderRecord(existing, patch);
    return patched.ok ? { result: patched, orders: orders.map((o) => (o.id === id ? patched.record : o)) } : { result: patched };
  });
}

function patchManualOrderRecord(
  existing: ManualOrderRecord,
  patch: ManualOrderWritePatch,
): { ok: true; record: ManualOrderRecord } | { ok: false; error: string } {
  const next: ManualOrderRecord = { ...existing, updatedAt: new Date().toISOString() };
  delete next.blank;
  if (patch.created !== undefined) {
    if (!Number.isFinite(patch.created) || patch.created <= 0) {
      return { ok: false, error: "invalid_created" };
    }
    next.created = Math.trunc(patch.created);
  }
  if (patch.amountTotal !== undefined) {
    if (patch.amountTotal === null) {
      next.amountTotal = null;
    } else if (Number.isFinite(patch.amountTotal) && patch.amountTotal >= 0) {
      next.amountTotal = Math.trunc(patch.amountTotal);
    } else {
      return { ok: false, error: "invalid_amount" };
    }
  }
  applyOptionalText(next, "paidAt", patch.paidAt);
  applyOptionalText(next, "paidStripeSessionId", patch.paidStripeSessionId);
  applyOptionalText(next, "stripeCheckoutSessionId", patch.stripeCheckoutSessionId);
  applyOptionalText(next, "stripeCheckoutUrl", patch.stripeCheckoutUrl);
  applyOptionalText(next, "serviceName", patch.serviceName);

  return { ok: true, record: next };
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
  return updateManualOrdersIndex<{ ok: true } | { ok: false; error: string }>((orders) =>
    orders.some((o) => o.id === id)
      ? { result: { ok: true }, orders: orders.filter((o) => o.id !== id) }
      : { result: { ok: false, error: "not_found" } },
  );
}
