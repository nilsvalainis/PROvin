import "server-only";

import type Stripe from "stripe";
import { isDealerOrderWithoutData, readOrderDeliveredAts } from "@/lib/order-delivered-at";
import { getPublicSiteOrigin } from "@/lib/site-url";
import { getStripe } from "@/lib/stripe";
import { readStripeExistingRefund } from "@/lib/stripe-existing-refund";
import { stripeCheckoutLocale } from "@/lib/stripe-session";
import {
  urgentAddonIsFaster,
  urgentAddonProduct,
  urgentAddonStripeMetadata,
  type UrgentAddonEntry,
  type UrgentAddonPending,
} from "@/lib/urgent-addon-core";
import { readUrgentAddonEntry, updateUrgentAddonEntry } from "@/lib/urgent-addon-store";
import { getUrgentAvailability } from "@/lib/urgent-availability";
import {
  acceptShownUrgentQuote,
  parseUrgentMetadata,
  urgentCheckoutExpiresAt,
  type UrgentProduct,
  type UrgentQuote,
} from "@/lib/urgent-order";
import { urgentStripeLineName } from "@/lib/urgent-order-copy";
import { isUrgentStoreDurable } from "@/lib/urgent-order-store";

/**
 * «Steidzami» piemaksa pēc apmaksas: ko rāda pateicības lapa un kā izveido piemaksas Stripe sesiju.
 * Pasūtījumu izsaucējs drīkst ņemt TIKAI no parakstītās pateicības lapas sīkdatnes, nekad no pieprasījuma.
 */

export type UrgentAddonDeps = {
  retrieve: (sessionId: string) => Promise<Stripe.Checkout.Session>;
  create: (params: Stripe.Checkout.SessionCreateParams) => Promise<Stripe.Checkout.Session>;
  expire: (sessionId: string) => Promise<unknown>;
  refundedCents: (paymentIntentId: string) => Promise<number>;
  readEntry: (parentSessionId: string) => Promise<UrgentAddonEntry>;
  updateEntry: typeof updateUrgentAddonEntry;
  deliveredAt: (sessionId: string) => Promise<string[]>;
  dealerWithoutData: (sessionId: string) => Promise<boolean>;
  quotes: (nowMs: number) => Promise<Record<UrgentProduct, UrgentQuote | null>>;
  durable: () => boolean;
  origin: () => string;
};

function defaultDeps(): UrgentAddonDeps {
  return {
    retrieve: (id) => getStripe().checkout.sessions.retrieve(id, undefined, { timeout: 8_000 }),
    create: (params) => getStripe().checkout.sessions.create(params),
    expire: (id) => getStripe().checkout.sessions.expire(id),
    refundedCents: async (pi) => (await readStripeExistingRefund(getStripe(), pi))?.amountRefundedCents ?? 0,
    readEntry: readUrgentAddonEntry,
    updateEntry: updateUrgentAddonEntry,
    deliveredAt: readOrderDeliveredAts,
    dealerWithoutData: isDealerOrderWithoutData,
    quotes: async (nowMs) => (await getUrgentAvailability({ fresh: true, nowMs })).quotes,
    durable: isUrgentStoreDurable,
    origin: () =>
      (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim()
        ? getPublicSiteOrigin()
        : process.env.VERCEL_URL
          ? `https://${process.env.VERCEL_URL}`
          : "http://localhost:3000",
  };
}

export type UrgentAddonView =
  | { kind: "offer"; product: UrgentProduct; quote: UrgentQuote; parentCreated: number }
  | { kind: "done"; product: UrgentProduct; deadlineIso: string }
  | { kind: "pending" };

type Checked =
  | { ok: true; parent: Stripe.Checkout.Session; product: UrgentProduct; entry: UrgentAddonEntry }
  | { ok: false };

function paymentIntentId(s: Stripe.Checkout.Session): string | null {
  const pi = s.payment_intent;
  return typeof pi === "string" ? pi : (pi?.id ?? null);
}

async function loadParent(parentSessionId: string, deps: UrgentAddonDeps): Promise<Checked> {
  const [parent, entry] = await Promise.all([deps.retrieve(parentSessionId), deps.readEntry(parentSessionId)]);
  const product = urgentAddonProduct(parent);
  return product ? { ok: true, parent, product, entry } : { ok: false };
}

/** Pasūtījums vēl jāizpilda: nav nosūtīts, nav atmaksāts, dīleris nav atbildējis «datu nav». */
async function stillOpen(parent: Stripe.Checkout.Session, product: UrgentProduct, deps: UrgentAddonDeps): Promise<boolean> {
  const pi = paymentIntentId(parent);
  const [delivered, refunded, withoutData] = await Promise.all([
    deps.deliveredAt(parent.id),
    pi ? deps.refundedCents(pi) : Promise.resolve(0),
    product === "dealer" ? deps.dealerWithoutData(parent.id) : Promise.resolve(false),
  ]);
  return delivered.length === 0 && refunded === 0 && !withoutData;
}

/** `returned` - klients tikko atgriezās no piemaksas Stripe lapas (webhook var vēl nebūt pienācis). `null` - neko nerāda. */
export async function loadUrgentAddonView(
  parentSessionId: string,
  opts: { returned?: boolean; nowMs?: number } = {},
  deps: UrgentAddonDeps = defaultDeps(),
): Promise<UrgentAddonView | null> {
  const nowMs = opts.nowMs ?? Date.now();
  const c = await loadParent(parentSessionId, deps);
  if (!c.ok) return null;
  const { parent, product, entry } = c;
  if (entry.paid) return { kind: "done", product, deadlineIso: entry.paid.deadlineIso };
  if (opts.returned && entry.pending) {
    const s = await deps.retrieve(entry.pending.sessionId);
    if (s.payment_status === "paid") return { kind: "done", product, deadlineIso: entry.pending.deadlineIso };
    if (s.status === "complete") return { kind: "pending" };
  }
  if (!deps.durable()) return null;
  const quote = (await deps.quotes(nowMs))[product];
  if (!quote || !urgentAddonIsFaster(product, parent.created, quote.deadlineIso)) return null;
  return (await stillOpen(parent, product, deps)) ? { kind: "offer", product, quote, parentCreated: parent.created } : null;
}

export type UrgentAddonCheckoutResult =
  | { ok: true; url: string }
  | { ok: false; reason: "not_eligible" | "already_paid" | "unavailable" }
  | { ok: false; reason: "changed"; quote: UrgentQuote };

/** Vecā neapmaksātā sesija aizverama? `paid` - klients to jau samaksājis (citā cilnē). */
async function closePending(p: UrgentAddonPending, deps: UrgentAddonDeps): Promise<"closed" | "paid"> {
  try {
    await deps.expire(p.sessionId);
    return "closed";
  } catch {
    // Jau beigusies vai pabeigta.
    return (await deps.retrieve(p.sessionId)).status === "complete" ? "paid" : "closed";
  }
}

/** Sesiju, kurai palikušas mazāk par 2 minūtēm, vairs neatver. */
const PENDING_MIN_LEFT_MS = 2 * 60 * 1000;

function reusable(p: UrgentAddonPending | undefined, quote: UrgentQuote, nowMs: number): boolean {
  return Boolean(
    p &&
      p.expiresAtMs - nowMs > PENDING_MIN_LEFT_MS &&
      p.priceCents === quote.priceCents &&
      acceptShownUrgentQuote(quote, p.deadlineIso),
  );
}

export async function createUrgentAddonCheckout(
  args: { parentSessionId: string; shownDeadlineIso: unknown; locale: string; nowMs?: number },
  deps: UrgentAddonDeps = defaultDeps(),
): Promise<UrgentAddonCheckoutResult> {
  const { parentSessionId, locale } = args;
  const nowMs = args.nowMs ?? Date.now();
  if (!deps.durable()) return { ok: false, reason: "unavailable" };
  const c = await loadParent(parentSessionId, deps);
  if (!c.ok) return { ok: false, reason: "not_eligible" };
  const { parent, product, entry } = c;
  if (entry.paid) return { ok: false, reason: "already_paid" };
  if (!(await stillOpen(parent, product, deps))) return { ok: false, reason: "not_eligible" };
  const fresh = (await deps.quotes(nowMs))[product];
  if (!fresh || !urgentAddonIsFaster(product, parent.created, fresh.deadlineIso)) return { ok: false, reason: "unavailable" };
  const quote = acceptShownUrgentQuote(fresh, args.shownDeadlineIso);
  if (!quote) return { ok: false, reason: "changed", quote: fresh };

  if (entry.pending) {
    if (reusable(entry.pending, fresh, nowMs)) {
      const s = await deps.retrieve(entry.pending.sessionId);
      if (s.status === "open") return { ok: true, url: entry.pending.url };
      if (s.status === "complete") return { ok: false, reason: "already_paid" };
    } else if ((await closePending(entry.pending, deps)) === "paid") {
      return { ok: false, reason: "already_paid" };
    }
  }

  const expiresAt = urgentCheckoutExpiresAt(nowMs);
  const email = parent.customer_details?.email ?? parent.customer_email ?? null;
  const thanks = `${deps.origin()}/${locale}/paldies`;
  const session = await deps.create({
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: "eur",
          product_data: { name: urgentStripeLineName(quote.deadlineIso, nowMs, locale) },
          unit_amount: quote.priceCents,
        },
        quantity: 1,
      },
    ],
    success_url: `${thanks}?steidzami=1`,
    cancel_url: thanks,
    expires_at: expiresAt,
    ...(email ? { customer_email: email } : {}),
    metadata: urgentAddonStripeMetadata(parentSessionId, parent.metadata, quote),
    locale: stripeCheckoutLocale(locale),
  });
  if (!session.url) throw new Error("urgent_addon_session_url_missing");

  const mine: UrgentAddonPending = {
    sessionId: session.id,
    url: session.url,
    deadlineIso: quote.deadlineIso,
    priceCents: quote.priceCents,
    expiresAtMs: expiresAt * 1000,
  };
  // Divas cilnes vienlaikus: paliek tikai viena atvērta sesija, lai nevar samaksāt divreiz.
  const winner = await deps
    .updateEntry<UrgentAddonPending | "paid">(parentSessionId, (cur) => {
      if (cur.paid) return { value: "paid" };
      if (cur.pending && cur.pending.sessionId !== entry.pending?.sessionId) return { value: cur.pending };
      return { value: mine, next: { pending: mine } };
    })
    .catch(async (e: unknown) => {
      await deps.expire(session.id).catch(() => undefined);
      throw e;
    });
  if (winner === "paid" || winner.sessionId !== mine.sessionId) {
    await deps.expire(session.id).catch(() => undefined);
    return winner === "paid" ? { ok: false, reason: "already_paid" } : { ok: true, url: winner.url };
  }
  return { ok: true, url: mine.url };
}

/** Webhook: piemaksu pieraksta pasūtījumam. `duplicate` - šim pasūtījumam jau ir cita apmaksāta piemaksa. */
export async function recordUrgentAddonPayment(
  session: Pick<Stripe.Checkout.Session, "id" | "metadata" | "amount_total">,
  nowMs = Date.now(),
  update: typeof updateUrgentAddonEntry = updateUrgentAddonEntry,
): Promise<{ parentSessionId: string; result: "recorded" | "duplicate"; deadlineIso: string; priceCents: number }> {
  const parentSessionId = session.metadata?.upgrade_of?.trim() ?? "";
  const info = parseUrgentMetadata(session.metadata);
  if (!parentSessionId.startsWith("cs_") || !info) throw new Error("urgent_addon_metadata_missing");
  const priceCents = session.amount_total ?? info.priceCents;
  const result = await update<"recorded" | "duplicate">(parentSessionId, (cur) => {
    if (cur.paid) return { value: cur.paid.sessionId === session.id ? "recorded" : "duplicate" };
    return {
      value: "recorded",
      next: { paid: { sessionId: session.id, deadlineIso: info.deadlineIso, priceCents, paidAt: new Date(nowMs).toISOString() } },
    };
  });
  return { parentSessionId, result, deadlineIso: info.deadlineIso, priceCents };
}
