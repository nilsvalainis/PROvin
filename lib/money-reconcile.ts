/**
 * Naudas saskaņošana (reizi dienā, tikai lasa): Stripe pret pasūtījumiem.
 * 1) apmaksāts Stripe, bet pasūtījums nav izveidots / apstrādāts;
 * 2) pilnībā atmaksāts Stripe, bet pasūtījums stāv kā atvērts;
 * 3) «Steidzami» termiņš nokavēts un piemaksa nav atmaksāta.
 * Tīrs modulis; I/O - lib/money-reconcile-load.ts.
 */
import { isAdminOrderInactive } from "@/lib/admin-audit-deadline";
import { adminOrderHref, morningCarLabel, type MorningCheckLine, type MorningCheckLink } from "@/lib/morning-check-line";
import { stripeClawbackCents, type StripePaymentAdjustment } from "@/lib/stripe-payment-adjustments";

/** Apmaksu apstrādā webhook; svaigas sesijas vēl nav kļūda. */
export const PAID_GRACE_MS = 60 * 60 * 1000;

export type ReconcilePaidSession = {
  id: string;
  createdMs: number;
  /** Pasūtījums, kuram maksājums pieder (piepirkumam un manuālajam - esošais pasūtījums). */
  orderId: string;
  vin: string | null;
};

export type ReconcileOrder = {
  id: string;
  makeModel: string | null;
  vin: string | null;
  auditComplete: boolean;
  /** «Izpildīts» apzināti noņemts - atmaksāts pasūtījums tad ir atvērts ar nolūku (#1921). */
  reopened: boolean;
  isB2bPack: boolean;
  fullyReversed: boolean;
};

export type ReconcileRefund = {
  paymentIntentId: string;
  /** Stripe: maksājums atmaksāts pilnībā. */
  full: boolean;
};

/** Sesijas, kurām jāpārbauda apstrādes atzīme: vecākas par stundu un bez rēķina pasūtījuma indeksā. */
export function paidSessionsToVerify(
  sessions: readonly ReconcilePaidSession[],
  hasInvoice: (orderId: string) => boolean,
  nowMs: number,
): ReconcilePaidSession[] {
  return sessions.filter((s) => nowMs - s.createdMs >= PAID_GRACE_MS && !(s.id === s.orderId && hasInvoice(s.id)));
}

/**
 * Pilnās atmaksas, par kurām mūsu atmaksu ieraksts neko nezina (Stripe paziņojums nav saņemts). Zināmās jau dara
 * pasūtījumu neaktīvu, tāpēc «stāv kā atvērts» var būt tikai šīs.
 */
export function refundsMissingLocally(
  refunds: readonly ReconcileRefund[],
  adjustments: Iterable<StripePaymentAdjustment>,
): string[] {
  const known = new Set<string>();
  for (const a of adjustments) {
    if (a.paymentIntentId && a.amountCents > 0 && stripeClawbackCents(a) >= a.amountCents) known.add(a.paymentIntentId);
  }
  return [...new Set(refunds.filter((r) => r.full && r.paymentIntentId && !known.has(r.paymentIntentId)).map((r) => r.paymentIntentId))];
}

/** Vai atmaksāts pasūtījums stāv kā atvērts. Apzināti no jauna atvērts nav kļūda. */
export function isRefundedButOpen(order: ReconcileOrder | undefined): boolean {
  return Boolean(order && !order.reopened && !isAdminOrderInactive(order));
}

export type MoneyFindings = {
  /** Pasūtījumu id. */
  paidWithoutOrder: { orderId: string; vin: string | null }[];
  refundedButOpen: string[];
  urgentNotRefunded: string[];
};

/** Viena rinda e-pastam vai `null`, ja viss sakrīt. */
export function moneyReconcileLine(f: MoneyFindings, orders: ReadonlyMap<string, ReconcileOrder>): MorningCheckLine | null {
  const link = (id: string, vin: string | null = null): MorningCheckLink => ({
    label: morningCarLabel(orders.get(id) ?? { vin }),
    href: adminOrderHref(id),
  });
  const parts = [
    { text: "apmaksāts, bet pasūtījums nav izveidots līdz galam", links: f.paidWithoutOrder.map((x) => link(x.orderId, x.vin)) },
    { text: "atmaksāts, bet stāv kā atvērts", links: f.refundedButOpen.map((id) => link(id)) },
    { text: "«Steidzami» nokavēts, piemaksa nav atmaksāta", links: f.urgentNotRefunded.map((id) => link(id)) },
  ].filter((p) => p.links.length > 0);
  if (parts.length === 0) return null;
  return { label: "Naudas saskaņošana", parts: parts.map((p) => ({ ...p, text: `${p.text} (${p.links.length})` })) };
}
