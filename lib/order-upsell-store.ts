import "server-only";

import { randomBytes } from "crypto";
import { invalidateOrderFlags } from "@/lib/admin-orders-flags-index-store";
import { isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { readOrderDraftJsonDoc, updateOrderDraftJsonDoc } from "@/lib/order-draft-json-doc";
import {
  isOrderUpsellKind,
  isUpsellToken,
  UPSELL_LINK_TTL_MS,
  type OrderUpsellKind,
  type OrderUpsellStatus,
  type OrderUpsellTargetLine,
  type UpsellOfferSnapshot,
  type UpsellQuote,
} from "@/lib/order-upsell";

const OFFER_DIR = "order_upsell";
const TOKEN_DIR = "order_upsell_tokens";

export type StoredUpsellOffer = {
  token: string;
  kind: OrderUpsellKind;
  chargeCents: number;
  priorCents: number;
  targetCents: number;
  targetLine: OrderUpsellTargetLine;
  createdAt: string;
  expiresAt: string;
  status: OrderUpsellStatus;
  paidAt?: string;
  stripeSessionId?: string;
  /** Hosted Stripe Checkout, izveidots e-pasta saitei (vēl neapmaksāts). */
  stripeCheckoutSessionId?: string;
  stripeCheckoutUrl?: string;
};

type SessionUpsellDoc = {
  parentSessionId: string;
  offers: Partial<Record<OrderUpsellKind, StoredUpsellOffer>>;
};

type TokenDoc = {
  parentSessionId: string;
  kind: OrderUpsellKind;
  token: string;
  replaced?: boolean;
};

const offerRel = (sessionId: string) => `${OFFER_DIR}/${sessionId}.json`;
const tokenRel = (token: string) => `${TOKEN_DIR}/${token}.json`;

function parseOffer(raw: unknown, kind: OrderUpsellKind): StoredUpsellOffer | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.kind !== kind || !isUpsellToken(String(o.token ?? ""))) return null;
  const status = o.status === "paid" || o.status === "manual" || o.status === "open" ? o.status : null;
  const targetLine = o.targetLine === "audit" || o.targetLine === "mini" || o.targetLine === "dealer" ? o.targetLine : null;
  const chargeCents = Number(o.chargeCents);
  const priorCents = Number(o.priorCents);
  const targetCents = Number(o.targetCents);
  if (!status || !targetLine) return null;
  if (![chargeCents, priorCents, targetCents].every((n) => Number.isFinite(n) && n >= 0)) return null;
  const createdAt = typeof o.createdAt === "string" ? o.createdAt : "";
  const expiresAt = typeof o.expiresAt === "string" ? o.expiresAt : "";
  if (!createdAt || !expiresAt) return null;
  return {
    token: String(o.token),
    kind,
    chargeCents,
    priorCents,
    targetCents,
    targetLine,
    createdAt,
    expiresAt,
    status,
    ...(typeof o.paidAt === "string" && o.paidAt ? { paidAt: o.paidAt } : {}),
    ...(typeof o.stripeSessionId === "string" && o.stripeSessionId ? { stripeSessionId: o.stripeSessionId } : {}),
    ...(typeof o.stripeCheckoutSessionId === "string" && o.stripeCheckoutSessionId
      ? { stripeCheckoutSessionId: o.stripeCheckoutSessionId }
      : {}),
    ...(typeof o.stripeCheckoutUrl === "string" && o.stripeCheckoutUrl
      ? { stripeCheckoutUrl: o.stripeCheckoutUrl }
      : {}),
  };
}

function parseDoc(raw: unknown, sessionId: string): SessionUpsellDoc {
  const empty: SessionUpsellDoc = { parentSessionId: sessionId, offers: {} };
  if (!raw || typeof raw !== "object") return empty;
  const o = raw as Record<string, unknown>;
  const offersRaw = o.offers && typeof o.offers === "object" ? (o.offers as Record<string, unknown>) : {};
  const offers: SessionUpsellDoc["offers"] = {};
  for (const kind of ["dealer_to_audit", "mini_to_dealer", "mini_to_audit"] as const) {
    const parsed = parseOffer(offersRaw[kind], kind);
    if (parsed) offers[kind] = parsed;
  }
  return { parentSessionId: sessionId, offers };
}

export function toOfferSnapshot(offer: StoredUpsellOffer): UpsellOfferSnapshot {
  return {
    kind: offer.kind,
    status: offer.status,
    chargeCents: offer.chargeCents,
    priorCents: offer.priorCents,
    targetCents: offer.targetCents,
    targetLine: offer.targetLine,
    paidAt: offer.paidAt ?? null,
    expiresAt: offer.expiresAt,
    token: offer.token,
  };
}

/** `null` = piepirkuma piedāvājumu nav. Lasīšanas kļūda tiek mesta (samaksāts piepirkums nav «nav piedāvājuma»). */
export async function readSessionUpsellDoc(sessionId: string): Promise<SessionUpsellDoc | null> {
  if (!isSafeOrderDraftSessionId(sessionId)) return null;
  const raw = await readOrderDraftJsonDoc(offerRel(sessionId));
  return raw ? parseDoc(raw, sessionId) : null;
}

/** Nomaina vienu piedāvājumu; citi veidi un paralēli raksti paliek. Kļūda = `store_failed`, nekas nav pārrakstīts. */
async function updateOffer(
  sessionId: string,
  kind: OrderUpsellKind,
  change: (prev: StoredUpsellOffer | undefined) => { offer: StoredUpsellOffer; write: boolean } | { error: string },
): Promise<{ ok: true; offer: StoredUpsellOffer } | { ok: false; error: string }> {
  type Result = { ok: true; offer: StoredUpsellOffer; wrote: boolean } | { ok: false; error: string };
  let res: Result;
  try {
    res = await updateOrderDraftJsonDoc<Result>(offerRel(sessionId), (raw) => {
      const doc = parseDoc(raw, sessionId);
      const out = change(doc.offers[kind]);
      if ("error" in out) return { result: { ok: false, error: out.error } };
      const result: Result = { ok: true, offer: out.offer, wrote: out.write };
      return out.write ? { result, next: { ...doc, offers: { ...doc.offers, [kind]: out.offer } } } : { result };
    });
  } catch (err) {
    console.error("[order-upsell] store failed", { sessionId, error: err instanceof Error ? err.message : String(err) });
    return { ok: false, error: "store_failed" };
  }
  if (!res.ok) return res;
  if (res.wrote) await invalidateOrderFlags(sessionId);
  return { ok: true, offer: res.offer };
}

async function writeToken(doc: TokenDoc): Promise<boolean> {
  if (!isUpsellToken(doc.token) || !isSafeOrderDraftSessionId(doc.parentSessionId)) return false;
  return updateOrderDraftJsonDoc(tokenRel(doc.token), () => ({ result: true, next: doc })).catch(() => false);
}

export async function readUpsellByToken(token: string): Promise<
  | { state: "replaced" }
  | { state: "missing" }
  | { state: "ok"; parentSessionId: string; offer: StoredUpsellOffer }
> {
  if (!isUpsellToken(token)) return { state: "missing" };
  const raw = await readOrderDraftJsonDoc(tokenRel(token));
  if (!raw || typeof raw !== "object") return { state: "missing" };
  const t = raw as Record<string, unknown>;
  const parentSessionId = typeof t.parentSessionId === "string" ? t.parentSessionId : "";
  const kindRaw = typeof t.kind === "string" ? t.kind : "";
  if (!isSafeOrderDraftSessionId(parentSessionId) || !isOrderUpsellKind(kindRaw)) return { state: "missing" };
  if (t.replaced === true) return { state: "replaced" };
  const doc = await readSessionUpsellDoc(parentSessionId);
  const offer = doc?.offers[kindRaw];
  if (!offer || offer.token !== token) return { state: "replaced" };
  return { state: "ok", parentSessionId, offer };
}

export async function openUpsellOffer(sessionId: string, quote: UpsellQuote, nowMs = Date.now()): Promise<
  | { ok: true; offer: StoredUpsellOffer }
  | { ok: false; error: string }
> {
  if (!isSafeOrderDraftSessionId(sessionId)) return { ok: false, error: "invalid_session" };
  const existing = await readSessionUpsellDoc(sessionId).catch(() => "failed" as const);
  if (existing === "failed") return { ok: false, error: "store_failed" };
  const prev = existing?.offers[quote.kind];
  if (prev && (prev.status === "paid" || prev.status === "manual")) {
    return { ok: false, error: "already_settled" };
  }
  const nowIso = new Date(nowMs).toISOString();
  const reuse = prev && prev.status === "open" && Date.parse(prev.expiresAt) > nowMs ? prev.token : randomBytes(16).toString("hex");
  const reuseOpen = Boolean(prev && prev.status === "open" && reuse === prev.token);
  /** Atvērtu Stripe sesiju drīkst izmantot atkārtoti tikai ar to pašu summu (piem. 80,00 -> 79,99 maiņa 02.12). */
  const reuseStripe = reuseOpen && prev?.chargeCents === quote.chargeCents;
  const offer: StoredUpsellOffer = {
    token: reuse,
    kind: quote.kind,
    chargeCents: quote.chargeCents,
    priorCents: quote.priorCents,
    targetCents: quote.targetCents,
    targetLine: quote.targetLine,
    createdAt: prev && reuse === prev.token ? prev.createdAt : nowIso,
    expiresAt: new Date(nowMs + UPSELL_LINK_TTL_MS).toISOString(),
    status: "open",
    ...(reuseStripe && prev?.stripeCheckoutSessionId
      ? { stripeCheckoutSessionId: prev.stripeCheckoutSessionId }
      : {}),
    ...(reuseStripe && prev?.stripeCheckoutUrl ? { stripeCheckoutUrl: prev.stripeCheckoutUrl } : {}),
  };
  if (prev && prev.token !== offer.token) {
    const marked = await writeToken({
      parentSessionId: sessionId,
      kind: quote.kind,
      token: prev.token,
      replaced: true,
    });
    if (!marked) return { ok: false, error: "store_failed" };
  }
  const tokenOk = await writeToken({ parentSessionId: sessionId, kind: quote.kind, token: offer.token });
  if (!tokenOk) return { ok: false, error: "store_failed" };
  return updateOffer(sessionId, quote.kind, (cur) =>
    // Pa to laiku samaksāts - atvērts piedāvājums to nedrīkst pārrakstīt.
    cur && (cur.status === "paid" || cur.status === "manual") ? { error: "already_settled" } : { offer, write: true },
  );
}

export async function attachUpsellStripeCheckout(args: {
  sessionId: string;
  kind: OrderUpsellKind;
  stripeCheckoutSessionId: string;
  stripeCheckoutUrl: string;
}): Promise<{ ok: true; offer: StoredUpsellOffer } | { ok: false; error: string }> {
  if (!isSafeOrderDraftSessionId(args.sessionId)) return { ok: false, error: "invalid_session" };
  return updateOffer(args.sessionId, args.kind, (prev) => {
    if (!prev || prev.status !== "open") return { error: "missing_offer" };
    return {
      offer: {
        ...prev,
        stripeCheckoutSessionId: args.stripeCheckoutSessionId.trim(),
        stripeCheckoutUrl: args.stripeCheckoutUrl.trim(),
      },
      write: true,
    };
  });
}

export async function settleUpsellOffer(args: {
  sessionId: string;
  kind: OrderUpsellKind;
  status: "paid" | "manual";
  stripeSessionId?: string;
  paidAt?: string;
}): Promise<{ ok: true; offer: StoredUpsellOffer } | { ok: false; error: string }> {
  if (!isSafeOrderDraftSessionId(args.sessionId)) return { ok: false, error: "invalid_session" };
  const paidAt = args.paidAt ?? new Date().toISOString();
  return updateOffer(args.sessionId, args.kind, (prev) => {
    if (!prev) return { error: "missing_offer" };
    if (prev.status === "paid" || prev.status === "manual") {
      const same = Boolean(prev.stripeSessionId) && args.stripeSessionId === prev.stripeSessionId;
      return same ? { offer: prev, write: false } : { error: "already_settled" };
    }
    return {
      offer: { ...prev, status: args.status, paidAt, ...(args.stripeSessionId ? { stripeSessionId: args.stripeSessionId } : {}) },
      write: true,
    };
  });
}

export async function readUpsellDisplayOffers(sessionIds: string[]): Promise<Map<string, UpsellOfferSnapshot[]>> {
  const out = new Map<string, UpsellOfferSnapshot[]>();
  const ids = sessionIds.filter(isSafeOrderDraftSessionId);
  await Promise.all(
    ids.map(async (id) => {
      // Saraksts simtiem pasūtījumu: viena neizdevusies lasīšana nenogāž lapu (rakstīšanas ceļi šo nelieto).
      const doc = await readSessionUpsellDoc(id).catch((err) => {
        console.warn("[order-upsell] display read failed", { sessionId: id, error: err instanceof Error ? err.message : String(err) });
        return null;
      });
      const offers = doc ? Object.values(doc.offers).filter((o): o is StoredUpsellOffer => Boolean(o)).map(toOfferSnapshot) : [];
      out.set(id, offers);
    }),
  );
  return out;
}
