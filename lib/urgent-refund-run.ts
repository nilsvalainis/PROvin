import "server-only";

import { adminOrderFullyReversed, listAdminOrders, type AdminOrderRow, type AdminOrderUrgent } from "@/lib/admin-orders";
import { sendAdminPush } from "@/lib/admin-push";
import { mapWithConcurrency } from "@/lib/map-with-concurrency";
import { isDealerOrderWithoutData, readOrderDeliveredAts } from "@/lib/order-delivered-at";
import { getStripe } from "@/lib/stripe";
import { readStripeExistingRefund } from "@/lib/stripe-existing-refund";
import {
  readUrgentRefundRecord,
  readUrgentSettings,
  writeUrgentRefundRecord,
  isUrgentStoreDurable,
  type UrgentRefundRecord,
} from "@/lib/urgent-order-store";
import {
  decideUrgentRefund,
  URGENT_REFUND_LOOKBACK_MS,
  urgentRefundIdempotencyKey,
} from "@/lib/urgent-order";
import { formatUrgentEur } from "@/lib/urgent-order-copy";

/**
 * «Steidzami» automātiskā piemaksas atmaksa. Palaiž esošais cron `admin-audit-sla-warning` (ik 15 min).
 *
 * Ja pasūtījums līdz klientam rādītajam termiņam nav nosūtīts (atskaites sūtījums, dīlera/audita sūtījuma atzīme
 * vai «Izpildīts»), atmaksā TIKAI piemaksu. Neatmaksā: pasūtījumus bez `urgentTerms` atzīmes (pirms 30.12.2026
 * noteikumiem), jau atmaksātus, ar strīdu, un dīlera «datu nav» (tur Nils atmaksā visu summu).
 *
 * Dubultatmaksas aizsardzība:
 * 1) žurnāls `urgent_refund/{id}.json`: bez izdevušās «claimed» rindas naudu nekustina, «refunded» vairs neaiztiek;
 * 2) Stripe pārbaude - ja maksājumam jau ir jebkāda atmaksa, neko nedara;
 * 3) Stripe idempotences atslēga `provin-urgent-refund-{maksājuma sesija}`.
 *
 * Slēdzis: admin «Pasūtījumi» -> «Steidzami» -> «Automātiskā atmaksa». Izslēgtā stāvoklī tikai saskaita kandidātus.
 */

export type UrgentRefundDeps = {
  listOrders: () => Promise<AdminOrderRow[]>;
  autoRefundEnabled: () => Promise<boolean>;
  durable: () => boolean;
  deliveredAt: (sessionId: string) => Promise<string[]>;
  /** Dīlera ielase atbildēja «datu nav» / «nav VIN» - to atmaksā Nils pilnā apmērā. */
  dealerWithoutData: (sessionId: string) => Promise<boolean>;
  readRecord: (sessionId: string) => Promise<UrgentRefundRecord | null>;
  writeRecord: (sessionId: string, rec: UrgentRefundRecord) => Promise<boolean>;
  paymentIntentId: (sessionId: string) => Promise<string | null>;
  existingRefundCents: (paymentIntentId: string) => Promise<number>;
  createRefund: (args: { paymentIntentId: string; amountCents: number; sessionId: string; idempotencyKey: string }) => Promise<{ id: string }>;
  notify: (row: AdminOrderRow, amountCents: number) => Promise<void>;
};

export type UrgentRefundRunResult = {
  ok: true;
  enabled: boolean;
  checked: number;
  refunded: string[];
  wouldRefund: string[];
  skipped: number;
  errors: number;
};

function defaultDeps(): UrgentRefundDeps {
  return {
    listOrders: async () => (await listAdminOrders()).rows,
    autoRefundEnabled: async () => (await readUrgentSettings({ fresh: true })).autoRefund,
    durable: isUrgentStoreDurable,
    // Lasīšanas kļūda tiek mesta - tad pasūtījums šajā reizē tiek izlaists (errors).
    deliveredAt: readOrderDeliveredAts,
    dealerWithoutData: isDealerOrderWithoutData,
    readRecord: readUrgentRefundRecord,
    writeRecord: writeUrgentRefundRecord,
    paymentIntentId: async (sessionId) => {
      const s = await getStripe().checkout.sessions.retrieve(sessionId);
      const pi = s.payment_intent;
      return typeof pi === "string" ? pi : pi?.id ?? null;
    },
    existingRefundCents: async (pi) => (await readStripeExistingRefund(getStripe(), pi))?.amountRefundedCents ?? 0,
    createRefund: async ({ paymentIntentId, amountCents, sessionId, idempotencyKey }) => {
      const r = await getStripe().refunds.create(
        {
          payment_intent: paymentIntentId,
          amount: amountCents,
          reason: "requested_by_customer",
          metadata: { provin_reason: "urgent_deadline_missed", provin_session: sessionId },
        },
        { idempotencyKey },
      );
      return { id: r.id };
    },
    notify: async (row, amountCents) => {
      await sendAdminPush({
        title: "Steidzami: piemaksa atmaksāta",
        body: `${row.vin ? `VIN ${row.vin.slice(-6)} · ` : ""}+${formatUrgentEur(amountCents, "lv")} atmaksāti automātiski`,
        url: `/admin/orders/${encodeURIComponent(row.id)}`,
        tag: `urgent-refund-${row.id}`,
        audience: "pro",
      }).catch(() => undefined);
    },
  };
}

export async function runUrgentRefunds(nowMs = Date.now(), deps: UrgentRefundDeps = defaultDeps()): Promise<UrgentRefundRunResult> {
  const enabled = await deps.autoRefundEnabled();
  const rows = (await deps.listOrders()).filter(
    (r): r is AdminOrderRow & { urgent: AdminOrderUrgent } =>
      r.urgent?.autoRefund === true && !r.isDemo && r.paymentStatus === "paid" && Date.parse(r.urgent!.deadlineIso) < nowMs,
  );
  const out: UrgentRefundRunResult = { ok: true, enabled, checked: rows.length, refunded: [], wouldRefund: [], skipped: 0, errors: 0 };

  for (const row of rows) {
    const { urgent } = row;
    /** Piemaksa pēc pasūtījuma ir savs maksājums - atmaksā to, nevis pamata pasūtījumu. */
    const payingSessionId = urgent.addon?.sessionId ?? row.id;
    try {
      const rec = await deps.readRecord(row.id);
      const decision = decideUrgentRefund({
        urgent,
        nowMs,
        deliveredAtIsos: rec?.status === "refunded" ? [] : await deps.deliveredAt(row.id),
        alreadyRecorded: rec?.status === "refunded",
        fullyReversed: adminOrderFullyReversed(row) || row.paymentAdjustment?.tone === "dispute",
      });
      if (decision.kind !== "refund" || (await deps.dealerWithoutData(row.id))) {
        out.skipped++;
        continue;
      }
      if (!enabled) {
        out.wouldRefund.push(row.id);
        continue;
      }
      if (!deps.durable()) {
        // Bez žurnāla nevar garantēt «vienreiz» - neatmaksā.
        out.skipped++;
        continue;
      }
      const pi = await deps.paymentIntentId(payingSessionId);
      if (!pi) {
        out.errors++;
        continue;
      }
      const base = { amountCents: decision.amountCents, deadlineIso: urgent.deadlineIso };
      const existingCents = await deps.existingRefundCents(pi);
      if (existingCents > 0) {
        if (rec && existingCents === decision.amountCents) {
          // Iepriekšējā reizē nauda aizgāja, bet «refunded» neierakstījās - tikai pabeidz ierakstu.
          await deps.writeRecord(row.id, { ...base, status: "refunded", at: new Date(nowMs).toISOString() });
        }
        // Jau ir atmaksa (piem. dīlera «nav datu» pilna atmaksa vai manuāla) - otrreiz neaiztiek.
        console.warn("[urgent-refund] existing refund on payment, skip", { sessionId: row.id });
        out.skipped++;
        continue;
      }
      if (!(await deps.writeRecord(row.id, { ...base, status: "claimed", at: new Date(nowMs).toISOString() }))) {
        out.errors++;
        continue;
      }
      try {
        const refund = await deps.createRefund({
          paymentIntentId: pi,
          amountCents: decision.amountCents,
          sessionId: row.id,
          idempotencyKey: urgentRefundIdempotencyKey(payingSessionId),
        });
        await deps.writeRecord(row.id, { ...base, status: "refunded", at: new Date().toISOString(), stripeRefundId: refund.id });
        console.info("[urgent-refund] refunded", { sessionId: row.id, amountCents: decision.amountCents, refundId: refund.id });
        out.refunded.push(row.id);
        await deps.notify(row, decision.amountCents);
      } catch (e) {
        const msg = e instanceof Error ? e.message.slice(0, 300) : "unknown";
        await deps.writeRecord(row.id, { ...base, status: "failed", at: new Date().toISOString(), error: msg });
        console.error("[urgent-refund] stripe refund failed", { sessionId: row.id, error: msg });
        out.errors++;
      }
    } catch (e) {
      console.error("[urgent-refund] order failed", row.id, e instanceof Error ? e.message.slice(0, 200) : e);
      out.errors++;
    }
  }
  return out;
}

/** Cik ilgi pēc termiņa neatmaksātu piemaksu rāda rīta e-pastā (automātika to dara tikai 7 dienas). */
const MISSED_REPORT_MS = 30 * 24 * 60 * 60 * 1000;
/** Automātika strādā ik 15 min - tikko nokavētu vēl nerāda. */
const MISSED_GRACE_MS = 60 * 60 * 1000;

/**
 * Naudas saskaņošanai: pasūtījumi, kam «Steidzami» termiņš nokavēts, bet piemaksa nav atmaksāta (arī tad, ja
 * automātiskā atmaksa izslēgta). Tie paši noteikumi, kas automātikai, bet TIKAI lasa. Lasīšanas kļūda tiek mesta.
 */
export async function findMissedUrgentRefunds(
  rows: readonly AdminOrderRow[],
  nowMs = Date.now(),
  deps: Pick<UrgentRefundDeps, "readRecord" | "deliveredAt" | "paymentIntentId" | "existingRefundCents"> = defaultDeps(),
): Promise<string[]> {
  const missed = await mapWithConcurrency(rows, 6, async (row) => {
    if (!row.urgent || row.isDemo || row.paymentStatus !== "paid" || adminOrderFullyReversed(row)) return false;
    const deadline = Date.parse(row.urgent.deadlineIso);
    const lateMs = nowMs - deadline;
    if (!(lateMs >= MISSED_GRACE_MS && lateMs <= MISSED_REPORT_MS)) return false;
    // Jau zināma atmaksa vismaz piemaksas apmērā - papildu lasījumi nav vajadzīgi.
    if ((row.paymentAdjustment?.clawbackCents ?? 0) >= row.urgent.priceCents) return false;
    const alreadyRecorded = (await deps.readRecord(row.id))?.status === "refunded";
    const decision = decideUrgentRefund({
      urgent: row.urgent,
      // Automātikas 7 dienu robeža uz pārskatu neattiecas.
      nowMs: Math.min(nowMs, deadline + URGENT_REFUND_LOOKBACK_MS),
      deliveredAtIsos: alreadyRecorded ? [] : await deps.deliveredAt(row.id),
      alreadyRecorded,
    });
    if (decision.kind !== "refund") return false;
    const pi = await deps.paymentIntentId(row.urgent.addon?.sessionId ?? row.id);
    return !(pi && (await deps.existingRefundCents(pi)) >= row.urgent.priceCents);
  });
  return rows.filter((_, i) => missed[i]).map((r) => r.id);
}
