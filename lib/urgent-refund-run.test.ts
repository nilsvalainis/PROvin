/**
 * «Steidzami» automātiskā piemaksas atmaksa (cron): karogs, tikai piemaksa, idempotence, žurnāls.
 * Stripe un krātuve aizstāti - nauda netiek aiztikta.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin-orders", () => ({
  listAdminOrders: async () => ({ rows: [], stripeError: null }),
  adminOrderFullyReversed: (r: { paymentAdjustment?: { fullyReversed?: boolean } | null }) => r.paymentAdjustment?.fullyReversed === true,
}));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: async () => ({ sent: 0, removed: 0 }) }));
vi.mock("@/lib/stripe", () => ({ getStripe: () => ({}) }));

import { runUrgentRefunds, type UrgentRefundDeps } from "@/lib/urgent-refund-run";
import type { AdminOrderRow } from "@/lib/admin-orders";
import type { UrgentRefundRecord } from "@/lib/urgent-order-store";

const NOW = Date.parse("2026-12-05T22:30:00Z");

function row(id: string, deadlineIso: string, extra: Partial<AdminOrderRow> = {}): AdminOrderRow {
  return {
    id,
    created: Math.floor(Date.parse("2026-12-05T10:00:00Z") / 1000),
    amountTotal: 11998,
    currency: "EUR",
    paymentStatus: "paid",
    customerEmail: null,
    vin: "WBAFF41000L090020",
    checkoutLine: "premium",
    urgent: { deadlineIso, priceCents: 1999, autoRefund: true },
    ...extra,
  };
}

function makeDeps(opts: {
  rows: AdminOrderRow[];
  enabled?: boolean;
  delivered?: Record<string, string[]>;
  existingRefund?: number;
  failRefund?: boolean;
  noData?: boolean;
}) {
  const records = new Map<string, UrgentRefundRecord>();
  const refunds: { paymentIntentId: string; amountCents: number; idempotencyKey: string }[] = [];
  const deps: UrgentRefundDeps = {
    listOrders: async () => opts.rows,
    autoRefundEnabled: async () => opts.enabled ?? true,
    durable: () => true,
    deliveredAt: async (id) => opts.delivered?.[id] ?? [],
    dealerWithoutData: async () => opts.noData ?? false,
    readRecord: async (id) => records.get(id) ?? null,
    writeRecord: async (id, rec) => {
      records.set(id, rec);
      return true;
    },
    paymentIntentId: async (id) => `pi_${id}`,
    existingRefundCents: async () => opts.existingRefund ?? 0,
    createRefund: async (a) => {
      if (opts.failRefund) throw new Error("stripe down");
      refunds.push(a);
      return { id: `re_${refunds.length}` };
    },
    notify: async () => undefined,
  };
  return { deps, records, refunds };
}

describe("runUrgentRefunds", () => {
  const late = row("cs_late", "2026-12-05T22:00:00.000Z");

  it("karogs izslēgts - neko neatmaksā, tikai saskaita", async () => {
    const { deps, refunds, records } = makeDeps({ rows: [late], enabled: false });
    const r = await runUrgentRefunds(NOW, deps);
    expect(r.enabled).toBe(false);
    expect(r.wouldRefund).toEqual(["cs_late"]);
    expect(refunds).toHaveLength(0);
    expect(records.size).toBe(0);
  });

  it("nokavēts - atmaksā TIKAI piemaksu ar idempotences atslēgu, žurnālā «refunded»", async () => {
    const { deps, refunds, records } = makeDeps({ rows: [late] });
    const r = await runUrgentRefunds(NOW, deps);
    expect(r.refunded).toEqual(["cs_late"]);
    expect(refunds).toEqual([{ paymentIntentId: "pi_cs_late", amountCents: 1999, sessionId: "cs_late", idempotencyKey: "provin-urgent-refund-cs_late" }]);
    expect(records.get("cs_late")).toMatchObject({ status: "refunded", amountCents: 1999, stripeRefundId: "re_1" });
  });

  it("otrais palaidiens - otrreiz neatmaksā", async () => {
    const { deps, refunds } = makeDeps({ rows: [late] });
    await runUrgentRefunds(NOW, deps);
    const again = await runUrgentRefunds(NOW + 15 * 60_000, deps);
    expect(again.refunded).toEqual([]);
    expect(refunds).toHaveLength(1);
  });

  it("nosūtīts laikā / termiņš vēl nav / jau ir Stripe atmaksa - neaiztiek", async () => {
    const onTime = row("cs_ok", "2026-12-05T22:00:00.000Z");
    const future = row("cs_future", "2026-12-06T10:00:00.000Z");
    const { deps, refunds } = makeDeps({ rows: [onTime, future], delivered: { cs_ok: ["2026-12-05T21:50:00Z"] } });
    const r = await runUrgentRefunds(NOW, deps);
    expect(r.checked).toBe(1);
    expect(refunds).toHaveLength(0);
    const ext = makeDeps({ rows: [late], existingRefund: 2499 });
    const r2 = await runUrgentRefunds(NOW, ext.deps);
    expect(r2.refunded).toEqual([]);
    expect(ext.refunds).toHaveLength(0);
  });

  it("Stripe kļūda - žurnālā «failed», nākamais palaidiens mēģina vēlreiz ar to pašu atslēgu", async () => {
    const failing = makeDeps({ rows: [late], failRefund: true });
    const r = await runUrgentRefunds(NOW, failing.deps);
    expect(r.errors).toBe(1);
    expect(failing.records.get("cs_late")?.status).toBe("failed");
  });

  it("demo un neapmaksāti netiek skatīti", async () => {
    const { deps } = makeDeps({ rows: [row("cs_demo", "2026-12-05T22:00:00.000Z", { isDemo: true }), row("cs_x", "2026-12-05T22:00:00.000Z", { paymentStatus: "unpaid" })] });
    expect((await runUrgentRefunds(NOW, deps)).checked).toBe(0);
  });

  it("vecs pasūtījums (bez jauno noteikumu atzīmes) - nekad neatmaksā", async () => {
    const old = row("cs_old", "2026-12-05T22:00:00.000Z", { urgent: { deadlineIso: "2026-12-05T22:00:00.000Z", priceCents: 1999 } });
    const { deps, refunds } = makeDeps({ rows: [old] });
    expect((await runUrgentRefunds(NOW, deps)).checked).toBe(0);
    expect(refunds).toHaveLength(0);
  });

  it("dīlera «datu nav», strīds vai pilna atmaksa - neaiztiek", async () => {
    const noData = makeDeps({ rows: [late], noData: true });
    await runUrgentRefunds(NOW, noData.deps);
    expect(noData.refunds).toHaveLength(0);
    const adj = { tone: "dispute", clawbackCents: 11998, fullyReversed: false } as unknown as AdminOrderRow["paymentAdjustment"];
    const dispute = makeDeps({ rows: [row("cs_d", "2026-12-05T22:00:00.000Z", { paymentAdjustment: adj })] });
    await runUrgentRefunds(NOW, dispute.deps);
    expect(dispute.refunds).toHaveLength(0);
  });

  it("piemaksa samaksāta atsevišķi - atmaksā piemaksas maksājumu, ne pasūtījumu", async () => {
    const withAddon = row("cs_main", "2026-12-05T22:00:00.000Z", {
      amountTotal: 9999,
      urgent: { deadlineIso: "2026-12-05T22:00:00.000Z", priceCents: 1999, autoRefund: true, addon: { sessionId: "cs_addon", netCents: 1999 } },
    });
    const { deps, refunds, records } = makeDeps({ rows: [withAddon] });
    await runUrgentRefunds(NOW, deps);
    expect(refunds).toEqual([{ paymentIntentId: "pi_cs_addon", amountCents: 1999, sessionId: "cs_main", idempotencyKey: "provin-urgent-refund-cs_addon" }]);
    expect(records.get("cs_main")?.status).toBe("refunded");
    await runUrgentRefunds(NOW + 60_000, deps);
    expect(refunds).toHaveLength(1);
  });

  it("žurnālu nevar ierakstīt - naudu nekustina; iepriekš pārtrūkusi atmaksa tiek tikai pabeigta", async () => {
    const broken = makeDeps({ rows: [late] });
    broken.deps.writeRecord = async () => false;
    expect((await runUrgentRefunds(NOW, broken.deps)).errors).toBe(1);
    expect(broken.refunds).toHaveLength(0);

    const half = makeDeps({ rows: [late], existingRefund: 1999 });
    half.records.set("cs_late", { status: "claimed", at: "2026-12-05T22:15:00Z", amountCents: 1999, deadlineIso: "2026-12-05T22:00:00.000Z" });
    await runUrgentRefunds(NOW, half.deps);
    expect(half.refunds).toHaveLength(0);
    expect(half.records.get("cs_late")?.status).toBe("refunded");
  });
});
