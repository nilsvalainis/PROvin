import "server-only";

import type Stripe from "stripe";

import type { AdminOrderRow } from "@/lib/admin-orders";
import { manualOrderIdFromStripeMetadata } from "@/lib/manual-order-payment";
import { mapWithConcurrency } from "@/lib/map-with-concurrency";
import {
  isRefundedButOpen,
  paidSessionsToVerify,
  refundsMissingLocally,
  type MoneyFindings,
  type ReconcileOrder,
  type ReconcilePaidSession,
  type ReconcileRefund,
} from "@/lib/money-reconcile";
import { isOrderUpsellFulfillment } from "@/lib/order-upsell";
import { getStripe } from "@/lib/stripe";
import type { StripePaymentAdjustment } from "@/lib/stripe-payment-adjustments";
import { readStripePaymentAdjustments } from "@/lib/stripe-payment-adjustments-store";
import { getOrderFieldsFromSession } from "@/lib/stripe-session";
import { isStripeSessionFulfilled } from "@/lib/stripe-webhook-dedupe-store";
import { findMissedUrgentRefunds } from "@/lib/urgent-refund-run";

const DAY_MS = 24 * 60 * 60 * 1000;
const PAID_LOOKBACK_MS = 7 * DAY_MS;
const REFUND_LOOKBACK_MS = 30 * DAY_MS;
const PAGE = 100;
const MAX_PAGES = 3;
const STRIPE_TIMEOUT_MS = 12_000;
/** Nezināma atmaksa ir retums; katrai vajag vienu Stripe pieprasījumu. */
const MAX_REFUND_LOOKUPS = 10;

export type MoneyReconcileDeps = {
  paidSessions: (sinceMs: number) => Promise<ReconcilePaidSession[]>;
  refunds: (sinceMs: number) => Promise<ReconcileRefund[]>;
  adjustments: () => Promise<StripePaymentAdjustment[]>;
  /** Vai webhook šo apmaksu ir pilnībā apstrādājis. Kļūda tiek mesta. */
  fulfilled: (sessionId: string) => Promise<boolean>;
  sessionIdByPaymentIntent: (paymentIntentId: string) => Promise<string | null>;
  missedUrgent: (rows: readonly AdminOrderRow[], nowMs: number) => Promise<string[]>;
};

function toPaidSession(s: Stripe.Checkout.Session): ReconcilePaidSession | null {
  if (s.payment_status !== "paid") return null;
  const parent = isOrderUpsellFulfillment(s.metadata?.fulfillment, s.metadata?.upgrade_of)
    ? s.metadata?.upgrade_of?.trim() || s.metadata?.order_id?.trim()
    : manualOrderIdFromStripeMetadata(s.metadata);
  return { id: s.id, createdMs: s.created * 1000, orderId: parent || s.id, vin: getOrderFieldsFromSession(s).vin };
}

/** Līdz 3 lapām pa 100; ja ar to nepietiek, met kļūdu - daļēja pārbaude nedrīkst izskatīties pēc «viss kārtībā». */
async function listPages<T extends { id: string }>(
  page: (startingAfter: string | undefined) => Promise<{ data: T[]; has_more: boolean }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < MAX_PAGES; i++) {
    const res = await page(out.at(-1)?.id);
    out.push(...res.data);
    if (!res.has_more || res.data.length === 0) return out;
  }
  throw new Error("stripe_too_many_pages");
}

function defaultDeps(): MoneyReconcileDeps {
  const opts = { timeout: STRIPE_TIMEOUT_MS };
  const since = (ms: number) => ({ gte: Math.floor(ms / 1000) });
  return {
    paidSessions: async (sinceMs) => {
      const all = await listPages((starting_after) =>
        getStripe().checkout.sessions.list({ limit: PAGE, status: "complete", created: since(sinceMs), starting_after }, opts),
      );
      return all.flatMap((s) => toPaidSession(s) ?? []);
    },
    refunds: async (sinceMs) => {
      const all = await listPages((starting_after) =>
        getStripe().refunds.list({ limit: PAGE, created: since(sinceMs), expand: ["data.charge"], starting_after }, opts),
      );
      return all
        .filter((r) => r.status !== "failed" && r.status !== "canceled")
        .map((r) => ({
          paymentIntentId: (typeof r.payment_intent === "string" ? r.payment_intent : r.payment_intent?.id) ?? "",
          full: typeof r.charge === "object" && r.charge?.refunded === true,
        }));
    },
    adjustments: async () => Object.values((await readStripePaymentAdjustments()).bySession),
    fulfilled: isStripeSessionFulfilled,
    sessionIdByPaymentIntent: async (payment_intent) =>
      (await getStripe().checkout.sessions.list({ payment_intent, limit: 1 }, opts)).data[0]?.id ?? null,
    missedUrgent: findMissedUrgentRefunds,
  };
}

/** Tikai lasa: neko neatmaksā, neraksta un nesūta. */
export async function findMoneyMismatches(
  input: {
    rows: readonly AdminOrderRow[];
    orders: ReadonlyMap<string, ReconcileOrder>;
    /** Vai pasūtījumam indeksā ir rēķins (tad webhook to noteikti ir apstrādājis). */
    hasInvoice: (orderId: string) => boolean;
  },
  nowMs = Date.now(),
  deps: MoneyReconcileDeps = defaultDeps(),
): Promise<MoneyFindings> {
  const [sessions, refunds, adjustments, urgentNotRefunded] = await Promise.all([
    deps.paidSessions(nowMs - PAID_LOOKBACK_MS),
    deps.refunds(nowMs - REFUND_LOOKBACK_MS),
    deps.adjustments(),
    deps.missedUrgent(input.rows, nowMs),
  ]);

  const suspects = paidSessionsToVerify(sessions, input.hasInvoice, nowMs);
  const fulfilled = await mapWithConcurrency(suspects, 8, (s) => deps.fulfilled(s.id));

  const unknown = refundsMissingLocally(refunds, adjustments);
  if (unknown.length > MAX_REFUND_LOOKUPS) {
    console.warn("[money-reconcile] refund lookups capped", { unknown: unknown.length });
  }
  const refundedIds = await mapWithConcurrency(unknown.slice(0, MAX_REFUND_LOOKUPS), 4, deps.sessionIdByPaymentIntent);

  return {
    paidWithoutOrder: suspects.filter((_, i) => !fulfilled[i]).map((s) => ({ orderId: s.orderId, vin: s.vin })),
    refundedButOpen: refundedIds.filter((id): id is string => Boolean(id && isRefundedButOpen(input.orders.get(id)))),
    urgentNotRefunded,
  };
}
