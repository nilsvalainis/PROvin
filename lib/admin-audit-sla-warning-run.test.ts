import { beforeEach, describe, expect, it, vi } from "vitest";

const NOW = Date.parse("2026-12-22T12:20:00Z");
const H = 3600;
const sec = (hoursAgo: number) => Math.floor(NOW / 1000) - hoursAgo * H;

const h = vi.hoisted(() => ({
  rows: [] as Record<string, unknown>[],
  index: null as { entries: Record<string, { complete: boolean; color: null; upsell: unknown[] }> } | null,
  done: new Map<string, boolean>(),
  upsell: new Map<string, unknown[]>(),
  sourceReads: [] as string[],
  notified: [] as string[],
}));

vi.mock("@/lib/admin-orders", () => ({
  listAdminOrders: async () => ({ rows: h.rows, stripeError: null }),
  adminOrderFullyReversed: () => false,
}));
vi.mock("@/lib/admin-orders-flags-index-store", () => ({ readOrderFlagsIndex: async () => h.index }));
vi.mock("@/lib/admin-audit-complete-store", () => ({
  getAuditDeadlineStateMap: async (ids: string[]) => {
    h.sourceReads.push(...ids);
    return new Map(ids.map((id) => [id, { complete: h.done.get(id) ?? false, reopened: false }]));
  },
}));
vi.mock("@/lib/order-upsell-store", () => ({
  readUpsellDisplayOffers: async (ids: string[]) => new Map(ids.map((id) => [id, h.upsell.get(id) ?? []])),
}));
vi.mock("@/lib/admin-audit-sla-warning-store", () => ({
  isAuditSlaWarningStoreDurable: () => true,
  readAuditSlaWarningMap: async () => new Map(),
  markAuditSlaWarned: async () => ({ ok: true }),
}));
vi.mock("@/lib/notify", () => ({
  notifyAdminAuditSlaWarning: async (a: { sessionId: string }) => {
    h.notified.push(a.sessionId);
    return { email: true, telegram: false };
  },
}));

import { runAdminAuditSlaWarnings } from "@/lib/admin-audit-sla-warning-run";

const order = (id: string, hoursAgo: number) => ({
  id,
  created: sec(hoursAgo),
  amountTotal: 9999,
  currency: "EUR",
  paymentStatus: "paid",
  customerEmail: null,
  vin: null,
  checkoutLine: "audit",
});
const flag = (upsell: unknown[] = []) => ({ complete: true, color: null, upsell });
const paidUpsell = (hoursAgo: number) => ({
  kind: "dealer_to_audit",
  status: "paid",
  chargeCents: 7500,
  priorCents: 2499,
  targetCents: 9999,
  targetLine: "audit",
  paidAt: new Date(sec(hoursAgo) * 1000).toISOString(),
  expiresAt: "2027-01-01T00:00:00Z",
  token: "t",
});

describe("termiņa brīdinājumu cron (ik 15 min)", () => {
  beforeEach(() => {
    Object.assign(h, { rows: [], index: { entries: {} }, done: new Map(), upsell: new Map(), sourceReads: [], notified: [] });
  });

  it("brīdina 3 h pirms termiņa un nelasa simtiem vecu pasūtījumu failus", async () => {
    h.rows = [order("cs_urgent", 46), order("cs_fresh", 5), ...Array.from({ length: 300 }, (_, i) => order(`cs_old_${i}`, 200 + i))];
    h.index = { entries: Object.fromEntries(h.rows.map((r) => [r.id as string, flag()])) };
    const out = await runAdminAuditSlaWarnings(NOW);
    expect(h.notified).toEqual(["cs_urgent"]);
    expect(out.sent).toBe(1);
    expect(h.sourceReads.sort()).toEqual(["cs_fresh", "cs_urgent"]);
  });

  it("vecs pasūtījums ar nesen apmaksātu piepirkumu joprojām saņem brīdinājumu", async () => {
    h.rows = [order("cs_upsold", 900)];
    h.index = { entries: { cs_upsold: flag([paidUpsell(46)]) } };
    h.upsell.set("cs_upsold", [paidUpsell(46)]);
    await runAdminAuditSlaWarnings(NOW);
    expect(h.notified).toEqual(["cs_upsold"]);
  });

  it("indekss saka «izpildīts», bet avots ne - uzticas avotam", async () => {
    h.rows = [order("cs_a", 46), order("cs_b", 46)];
    h.index = { entries: { cs_a: flag(), cs_b: flag() } };
    h.done.set("cs_b", true);
    await runAdminAuditSlaWarnings(NOW);
    expect(h.notified).toEqual(["cs_a"]);
  });

  it("bez indeksa vai bez ieraksta lasa avotu, kā līdz šim", async () => {
    h.rows = [order("cs_upsold", 900), order("cs_old", 900)];
    h.upsell.set("cs_upsold", [paidUpsell(46)]);
    h.index = null;
    await runAdminAuditSlaWarnings(NOW);
    expect(h.notified).toEqual(["cs_upsold"]);
    expect(h.sourceReads.sort()).toEqual(["cs_old", "cs_upsold"]);
  });
});

it("reizi 2 stundās termiņus pārbauda pilnībā no avota (indeksā ieraksts var būt pazudis)", async () => {
  const { isFullSlaCheckRun } = await import("@/lib/admin-audit-sla-warning-run");
  const runs = Array.from({ length: 96 }, (_, i) => isFullSlaCheckRun(Date.UTC(2026, 11, 23, 0, i * 15 + 1)));
  expect(runs.filter(Boolean)).toHaveLength(12);
});
