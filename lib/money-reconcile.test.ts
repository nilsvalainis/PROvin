import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin-orders", () => ({
  listAdminOrders: async () => ({ rows: [], stripeError: null }),
  adminOrderFullyReversed: (r: { paymentAdjustment?: { fullyReversed?: boolean } | null }) => r.paymentAdjustment?.fullyReversed === true,
}));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: async () => ({ sent: 0, removed: 0 }) }));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => {
    throw new Error("Stripe testā nedrīkst izsaukt");
  },
}));

import type { AdminOrderRow } from "@/lib/admin-orders";
import { moneyReconcileLine, type ReconcileOrder } from "@/lib/money-reconcile";
import { findMoneyMismatches, type MoneyReconcileDeps } from "@/lib/money-reconcile-load";
import { morningCheckLineText } from "@/lib/morning-check-line";
import type { StripePaymentAdjustment } from "@/lib/stripe-payment-adjustments";
import { findMissedUrgentRefunds } from "@/lib/urgent-refund-run";

const NOW = Date.parse("2026-12-23T06:00:00Z");
const HOUR = 60 * 60 * 1000;

const order = (id: string, over: Partial<ReconcileOrder> = {}): ReconcileOrder => ({
  id,
  makeModel: "Testa Auto",
  vin: null,
  auditComplete: false,
  reopened: false,
  isB2bPack: false,
  fullyReversed: false,
  ...over,
});
const session = (id: string, over: Partial<{ createdMs: number; orderId: string; vin: string | null }> = {}) => ({
  id,
  createdMs: NOW - 5 * HOUR,
  orderId: id,
  vin: null,
  ...over,
});
const adjustment = (paymentIntentId: string, refundedCents: number): StripePaymentAdjustment => ({
  sessionId: "cs_x",
  chargeId: "ch_x",
  paymentIntentId,
  amountCents: 2499,
  refundedCents,
  stripeEventCreated: 0,
  updatedAt: "",
});

function run(over: Partial<MoneyReconcileDeps>, orders: ReconcileOrder[] = [], invoiced: string[] = []) {
  const deps: MoneyReconcileDeps = {
    paidSessions: async () => [],
    refunds: async () => [],
    adjustments: async () => [],
    fulfilled: async () => true,
    sessionIdByPaymentIntent: async (pi) => pi.replace("pi_", "cs_"),
    missedUrgent: async () => [],
    ...over,
  };
  return findMoneyMismatches(
    { rows: [], orders: new Map(orders.map((o) => [o.id, o])), hasInvoice: (id) => invoiced.includes(id) },
    NOW,
    deps,
  );
}

describe("apmaksāts, bet pasūtījuma nav", () => {
  it("rāda tikai neapstrādātos; ar rēķinu atzīmi vispār nelasa", async () => {
    const fulfilled = vi.fn(async (id: string) => id !== "cs_lost");
    const r = await run(
      { paidSessions: async () => [session("cs_ok"), session("cs_done"), session("cs_lost"), session("cs_new", { createdMs: NOW - HOUR / 2 })], fulfilled },
      [],
      ["cs_ok"],
    );
    expect(r.paidWithoutOrder.map((x) => x.orderId)).toEqual(["cs_lost"]);
    expect(fulfilled.mock.calls.map(([id]) => id)).toEqual(["cs_done", "cs_lost"]);
  });

  it("neieskaitīts piepirkums ved uz esošo pasūtījumu, arī ja tam ir rēķins", async () => {
    const r = await run({ paidSessions: async () => [session("cs_up", { orderId: "cs_parent" })], fulfilled: async () => false }, [], ["cs_parent"]);
    expect(r.paidWithoutOrder.map((x) => x.orderId)).toEqual(["cs_parent"]);
  });
});

describe("atmaksāts, bet stāv kā atvērts", () => {
  const refunds = async () => [{ paymentIntentId: "pi_a", full: true }];
  it("atmaksa, par ko mums nav ieraksta, un pasūtījums ir aktīvs", async () => {
    expect((await run({ refunds }, [order("cs_a")])).refundedButOpen).toEqual(["cs_a"]);
  });
  it("apzināti no jauna atvērts, izpildīts vai nezināms nav kļūda", async () => {
    expect((await run({ refunds }, [order("cs_a", { reopened: true })])).refundedButOpen).toEqual([]);
    expect((await run({ refunds }, [order("cs_a", { auditComplete: true })])).refundedButOpen).toEqual([]);
    expect((await run({ refunds }, [])).refundedButOpen).toEqual([]);
  });
  it("jau pierakstītu un daļēju atmaksu Stripe vairs nevaicā", async () => {
    const sessionIdByPaymentIntent = vi.fn(async () => "cs_a");
    await run({ refunds, adjustments: async () => [adjustment("pi_a", 2499)], sessionIdByPaymentIntent }, [order("cs_a")]);
    await run({ refunds: async () => [{ paymentIntentId: "pi_a", full: false }], sessionIdByPaymentIntent }, [order("cs_a")]);
    expect(sessionIdByPaymentIntent).not.toHaveBeenCalled();
  });
});

describe("«Steidzami» nokavēts bez piemaksas atmaksas", () => {
  const row = (id: string, hoursLate: number, over: Partial<AdminOrderRow> = {}): AdminOrderRow => ({
    id,
    created: 1,
    amountTotal: 11998,
    currency: "EUR",
    paymentStatus: "paid",
    customerEmail: null,
    vin: null,
    urgent: { deadlineIso: new Date(NOW - hoursLate * HOUR).toISOString(), priceCents: 1999 },
    ...over,
  });
  const clawback = (clawbackCents: number, fullyReversed = false) => ({
    paymentAdjustment: { label: "", tone: "refund" as const, clawbackCents, invoiceNeedsCreditNote: false, fullyReversed },
  });
  const deps = (over: Partial<Parameters<typeof findMissedUrgentRefunds>[2] & object> = {}) => ({
    readRecord: async () => null,
    deliveredAt: async () => [] as string[],
    paymentIntentId: async (id: string) => `pi_${id}`,
    existingRefundCents: async () => 0,
    ...over,
  });

  it("atrod nokavētu arī pēc automātikas 7 dienām; tikko nokavētu, nākotnes un atmaksātu - nē", async () => {
    const rows = [
      row("cs_late", 5),
      row("cs_old", 24 * 10),
      row("cs_ancient", 24 * 31),
      row("cs_just", 0.5),
      row("cs_future", -3),
      row("cs_partial", 5, clawback(1999)),
      row("cs_full", 5, clawback(11998, true)),
      row("cs_normal", 5, { urgent: null }),
    ];
    expect(await findMissedUrgentRefunds(rows, NOW, deps())).toEqual(["cs_late", "cs_old"]);
  });
  it("laikā nosūtīts, žurnālā atmaksāts vai Stripe jau atmaksāts - nav kļūda", async () => {
    const rows = [row("cs_late", 5)];
    const onTime = new Date(NOW - 6 * HOUR).toISOString();
    expect(await findMissedUrgentRefunds(rows, NOW, deps({ deliveredAt: async () => [onTime] }))).toEqual([]);
    expect(await findMissedUrgentRefunds(rows, NOW, deps({ existingRefundCents: async () => 1999 }))).toEqual([]);
    expect(
      await findMissedUrgentRefunds(rows, NOW, deps({ readRecord: async () => ({ status: "refunded", at: "", amountCents: 1999, deadlineIso: "" }) })),
    ).toEqual([]);
  });
  it("lasīšanas kļūda nav «viss kārtībā»", async () => {
    await expect(findMissedUrgentRefunds([row("cs_late", 5)], NOW, deps({ deliveredAt: async () => Promise.reject(new Error("blob")) }))).rejects.toThrow("blob");
  });
});

describe("moneyReconcileLine", () => {
  it("viss sakrīt -> rindas nav", () => {
    expect(moneyReconcileLine({ paidWithoutOrder: [], refundedButOpen: [], urgentNotRefunded: [] }, new Map())).toBeNull();
  });
  it("viena rinda ar auto un pasūtījuma saiti", () => {
    const line = moneyReconcileLine(
      { paidWithoutOrder: [{ orderId: "cs_1", vin: "TESTVIN0000123456" }], refundedButOpen: ["cs_2"], urgentNotRefunded: [] },
      new Map([["cs_2", order("cs_2")]]),
    )!;
    expect(morningCheckLineText(line, "https://example.com")).toBe(
      "Naudas saskaņošana: apmaksāts, bet pasūtījums nav izveidots līdz galam (1): VIN ...123456 (https://example.com/admin/orders/cs_1); atmaksāts, bet stāv kā atvērts (1): Testa Auto (https://example.com/admin/orders/cs_2)",
    );
  });
});
