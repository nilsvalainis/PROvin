import "server-only";

import { readOrderDraftJsonDoc, updateOrderDraftJsonDoc } from "@/lib/order-draft-json-doc";
import { hashClientLinkToken } from "@/lib/client-link-crypto";
import {
  applyAdminInputToRecord,
  isSafeClientLinkToken,
  parseClientLinkRecord,
  type ClientLinkAdminInput,
  type ClientLinkRecord,
} from "@/lib/client-link";

const DIR = "client_links";

const rel = (hash: string) => `${DIR}/${hash}.json`;

async function writeJson(hash: string, doc: ClientLinkRecord): Promise<boolean> {
  return updateOrderDraftJsonDoc(rel(hash), () => ({ result: true, next: doc })).catch(() => false);
}

/** `null` = nav vai nesakrīt hešs. */
function parseStored(raw: unknown, hash: string): ClientLinkRecord | null {
  const parsed = parseClientLinkRecord(raw);
  return parsed && parsed.tokenHash === hash ? parsed : null;
}

type Change<R> = { result: R; next?: ClientLinkRecord };

/**
 * Maina svaigāko ierakstu (CAS): paralēls «piesaistīt sesiju» nevar pārrakstīt «samaksāts».
 * Lasīšanas kļūda = `store_failed`, nevis `not_found`.
 */
async function updateRecord<R extends { ok: true }>(
  hash: string,
  change: (existing: ClientLinkRecord) => Change<R | { ok: false; error: string }>,
): Promise<R | { ok: false; error: string }> {
  const h = hash.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(h)) return { ok: false, error: "not_found" };
  try {
    return await updateOrderDraftJsonDoc<R | { ok: false; error: string }>(rel(h), (raw) => {
      const existing = parseStored(raw, h);
      return existing ? change(existing) : { result: { ok: false, error: "not_found" } };
    });
  } catch (e) {
    console.error("[client-link] store failed", e instanceof Error ? e.message : e);
    return { ok: false, error: "store_failed" };
  }
}

export async function readClientLinkByHash(hash: string): Promise<ClientLinkRecord | null> {
  const h = hash.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(h)) return null;
  return parseStored(await readOrderDraftJsonDoc(rel(h)), h);
}

export async function readClientLinkByToken(token: string): Promise<ClientLinkRecord | null> {
  if (!isSafeClientLinkToken(token)) return null;
  return readClientLinkByHash(hashClientLinkToken(token));
}

export async function createClientLink(
  token: string,
  input: ClientLinkAdminInput,
  nowMs = Date.now(),
  siblingHash?: string,
): Promise<{ ok: true; record: ClientLinkRecord } | { ok: false; error: string }> {
  if (!isSafeClientLinkToken(token)) return { ok: false, error: "invalid_token" };
  const tokenHash = hashClientLinkToken(token);
  const createdAt = new Date(nowMs).toISOString();
  const record: ClientLinkRecord = {
    tokenHash,
    createdAt,
    expiresAt: new Date(nowMs + input.validityHours * 60 * 60 * 1000).toISOString(),
    status: "open",
    productName: input.productName,
    amountCents: input.amountCents,
    recipientChannel: input.recipientChannel,
    recipient: input.recipient,
    prefillVin: input.prefillVin,
    prefillListingUrl: input.prefillListingUrl,
    require: input.require,
    ...(input.lang && input.lang !== "lv" ? { lang: input.lang } : {}),
    ...(input.product === "dealer" ? { product: "dealer" as const } : {}),
    ...(siblingHash ? { siblingHash } : {}),
  };
  const saved = await writeJson(tokenHash, record);
  if (!saved) return { ok: false, error: "store_failed" };
  return { ok: true, record };
}

export async function updateClientLink(
  hash: string,
  input: ClientLinkAdminInput,
): Promise<{ ok: true; record: ClientLinkRecord } | { ok: false; error: string }> {
  return updateRecord<{ ok: true; record: ClientLinkRecord }>(hash, (existing) => {
    if (existing.status === "paid") return { result: { ok: false, error: "already_paid" } };
    const next = applyAdminInputToRecord(existing, input);
    return { result: { ok: true, record: next }, next };
  });
}

/** «Viens vai otrs»: otra saite kļūst nederīga (samaksātu neaiztiek). Atgriež tās atvērto Stripe sesiju. */
export async function closeClientLinkByHash(
  hash: string,
  nowMs = Date.now(),
): Promise<{ ok: true; openSessionId: string | null } | { ok: false; error: string }> {
  return updateRecord<{ ok: true; openSessionId: string | null }>(hash, (existing) => {
    if (existing.status === "paid") return { result: { ok: false, error: "already_paid" } };
    return {
      result: { ok: true, openSessionId: existing.lastStripeCheckoutSessionId ?? null },
      next: { ...existing, expiresAt: new Date(nowMs).toISOString() },
    };
  });
}

export async function attachClientLinkCheckoutSession(
  hash: string,
  stripeCheckoutSessionId: string,
): Promise<{ ok: true; record: ClientLinkRecord } | { ok: false; error: string }> {
  return updateRecord<{ ok: true; record: ClientLinkRecord }>(hash, (existing) => {
    if (existing.status === "paid") return { result: { ok: false, error: "already_paid" } };
    const next: ClientLinkRecord = { ...existing, lastStripeCheckoutSessionId: stripeCheckoutSessionId.trim() };
    return { result: { ok: true, record: next }, next };
  });
}

export async function consumeClientLinkByHash(
  hash: string,
  stripeSessionId: string,
  nowMs = Date.now(),
): Promise<{ ok: true; record: ClientLinkRecord; already: boolean } | { ok: false; error: string }> {
  return updateRecord<{ ok: true; record: ClientLinkRecord; already: boolean }>(hash, (existing) => {
    if (existing.status === "paid") return { result: { ok: true, record: existing, already: true } };
    const next: ClientLinkRecord = {
      ...existing,
      status: "paid",
      paidAt: new Date(nowMs).toISOString(),
      paidStripeSessionId: stripeSessionId.trim(),
    };
    return { result: { ok: true, record: next, already: false }, next };
  });
}
