import "server-only";

import { readOrderDraftJsonDoc, updateOrderDraftJsonDoc } from "@/lib/order-draft-json-doc";
import { hashClientLinkToken } from "@/lib/client-link-crypto";
import {
  isSafeBusinessLinkToken,
  newBusinessLinkRecord,
  parseBusinessLinkRecord,
  type BusinessLinkAdminInput,
  type BusinessLinkRecord,
} from "@/lib/business-link";

/** Tāda pati krātuve kā `client_links`, atsevišķa mape. Glabā tikai tokena sha256. */
const DIR = "business_links";

const rel = (hash: string) => `${DIR}/${hash}.json`;

async function writeJson(hash: string, doc: BusinessLinkRecord): Promise<boolean> {
  return updateOrderDraftJsonDoc(rel(hash), () => ({ result: true, next: doc })).catch(() => false);
}

/** `null` = nav vai nesakrīt hešs. */
function parseStored(raw: unknown, hash: string): BusinessLinkRecord | null {
  const parsed = parseBusinessLinkRecord(raw);
  return parsed && parsed.tokenHash === hash ? parsed : null;
}

type Change<R> = { result: R; next?: BusinessLinkRecord };

/**
 * Maina svaigāko ierakstu (CAS): paralēls «piesaistīt sesiju» nevar pārrakstīt «samaksāts».
 * Lasīšanas kļūda = `store_failed`, nevis `not_found`.
 */
async function updateRecord<R extends { ok: true }>(
  hash: string,
  change: (existing: BusinessLinkRecord) => Change<R | { ok: false; error: string }>,
): Promise<R | { ok: false; error: string }> {
  const h = hash.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(h)) return { ok: false, error: "not_found" };
  try {
    return await updateOrderDraftJsonDoc<R | { ok: false; error: string }>(rel(h), (raw) => {
      const existing = parseStored(raw, h);
      return existing ? change(existing) : { result: { ok: false, error: "not_found" } };
    });
  } catch (e) {
    console.error("[business-link] store failed", e instanceof Error ? e.message : e);
    return { ok: false, error: "store_failed" };
  }
}

export async function readBusinessLinkByHash(hash: string): Promise<BusinessLinkRecord | null> {
  const h = hash.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(h)) return null;
  return parseStored(await readOrderDraftJsonDoc(rel(h)), h);
}

export async function readBusinessLinkByToken(token: string): Promise<BusinessLinkRecord | null> {
  if (!isSafeBusinessLinkToken(token)) return null;
  return readBusinessLinkByHash(hashClientLinkToken(token));
}

export async function createBusinessLink(
  token: string,
  input: BusinessLinkAdminInput,
  nowMs = Date.now(),
): Promise<{ ok: true; record: BusinessLinkRecord } | { ok: false; error: string }> {
  if (!isSafeBusinessLinkToken(token)) return { ok: false, error: "invalid_token" };
  const record = newBusinessLinkRecord(hashClientLinkToken(token), input, nowMs);
  if (!(await writeJson(record.tokenHash, record))) return { ok: false, error: "store_failed" };
  return { ok: true, record };
}

/** Partnera pogas saite: ieraksts jau sagatavots (`newPartnerBusinessLinkRecord`). */
export async function storeBusinessLinkRecord(
  record: BusinessLinkRecord,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!/^[a-f0-9]{64}$/.test(record.tokenHash)) return { ok: false, error: "invalid_token" };
  if (!(await writeJson(record.tokenHash, record))) return { ok: false, error: "store_failed" };
  return { ok: true };
}

/** Atgriež iepriekšējo atvērto Stripe sesiju (ja bija), lai to varētu slēgt. */
export async function attachBusinessLinkCheckoutSession(
  hash: string,
  stripeCheckoutSessionId: string,
): Promise<{ ok: true; previousSessionId: string | null } | { ok: false; error: string }> {
  return updateRecord<{ ok: true; previousSessionId: string | null }>(hash, (existing) => {
    if (existing.status === "paid") return { result: { ok: false, error: "already_paid" } };
    const next: BusinessLinkRecord = { ...existing, lastStripeCheckoutSessionId: stripeCheckoutSessionId.trim() };
    const prev = existing.lastStripeCheckoutSessionId ?? null;
    return { result: { ok: true, previousSessionId: prev && prev !== next.lastStripeCheckoutSessionId ? prev : null }, next };
  });
}

export async function consumeBusinessLinkByHash(
  hash: string,
  stripeSessionId: string,
  nowMs = Date.now(),
): Promise<{ ok: true; record: BusinessLinkRecord; already: boolean } | { ok: false; error: string }> {
  return updateRecord<{ ok: true; record: BusinessLinkRecord; already: boolean }>(hash, (existing) => {
    if (existing.status === "paid") return { result: { ok: true, record: existing, already: true } };
    const next: BusinessLinkRecord = {
      ...existing,
      status: "paid",
      paidAt: new Date(nowMs).toISOString(),
      paidStripeSessionId: stripeSessionId.trim(),
    };
    return { result: { ok: true, record: next, already: false }, next };
  });
}
