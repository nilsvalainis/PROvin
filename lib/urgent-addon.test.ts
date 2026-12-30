/**
 * «Steidzami» piemaksa pēc apmaksas (Nils 30.12): kam piedāvā, Stripe sesija, dubulta maksājuma aizsardzība, webhook ieraksts.
 * Stripe un krātuve aizstāti atmiņā.
 */
import type Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/stripe", () => ({ getStripe: () => ({}) }));

import { parseUrgentAddonDoc, pruneUrgentAddonDoc, urgentAddonProduct, type UrgentAddonEntry } from "@/lib/urgent-addon-core";
import {
  createUrgentAddonCheckout,
  loadUrgentAddonView,
  recordUrgentAddonPayment,
  type UrgentAddonDeps,
} from "@/lib/urgent-addon-service";
import { URGENT_DEFAULT_SETTINGS, urgentQuote } from "@/lib/urgent-order";

const NOW = Date.parse("2026-12-05T12:10:00Z"); // 14:10 Rīgā
const DEADLINE = "2026-12-05T22:00:00.000Z";
const PARENT = "cs_live_parent";

type Sess = Record<string, unknown> & { id: string };

function world(opts: {
  parent?: Record<string, unknown>;
  meta?: Record<string, string>;
  delivered?: string[];
  refunded?: number;
  noData?: boolean;
  auditsClosed?: boolean;
} = {}) {
  const sessions = new Map<string, Sess>();
  sessions.set(PARENT, {
    id: PARENT,
    created: NOW / 1000 - 60,
    amount_total: 9999,
    payment_status: "paid",
    status: "complete",
    payment_intent: "pi_parent",
    customer_details: { email: "klients@example.test" },
    metadata: { checkout_line: "premium", vin: "WBAFF41000L090020", company_name: "SIA Tests", ...opts.meta },
    ...opts.parent,
  });
  let entry: UrgentAddonEntry = {};
  const created: Stripe.Checkout.SessionCreateParams[] = [];
  const expired: string[] = [];
  const deps: UrgentAddonDeps = {
    retrieve: async (id) => {
      const s = sessions.get(id);
      if (!s) throw new Error("missing");
      return s as unknown as Stripe.Checkout.Session;
    },
    create: async (params) => {
      created.push(params);
      const s: Sess = {
        id: `cs_addon_${created.length}`,
        url: `https://stripe.test/${created.length}`,
        status: "open",
        payment_status: "unpaid",
        metadata: params.metadata,
      };
      sessions.set(s.id, s);
      return s as unknown as Stripe.Checkout.Session;
    },
    expire: async (id) => {
      const s = sessions.get(id)!;
      if (s.status !== "open") throw new Error("not open");
      s.status = "expired";
      expired.push(id);
    },
    refundedCents: async () => opts.refunded ?? 0,
    readEntry: async () => entry,
    updateEntry: async (_p, mutate) => {
      const r = mutate(entry);
      if (r.next) entry = r.next;
      return r.value;
    },
    deliveredAt: async () => opts.delivered ?? [],
    dealerWithoutData: async () => opts.noData ?? false,
    quotes: async (nowMs) => ({
      audits: opts.auditsClosed ? null : urgentQuote("audits", nowMs, URGENT_DEFAULT_SETTINGS),
      dealer: urgentQuote("dealer", nowMs, URGENT_DEFAULT_SETTINGS),
    }),
    durable: () => true,
    origin: () => "https://www.provin.lv",
  };
  return {
    deps,
    created,
    expired,
    sessions,
    entry: () => entry,
    setEntry: (e: UrgentAddonEntry) => (entry = e),
    pay: (id: string) => Object.assign(sessions.get(id)!, { status: "complete", payment_status: "paid" }),
  };
}
const order = (w: ReturnType<typeof world>, over: Partial<{ shown: unknown; now: number }> = {}) =>
  createUrgentAddonCheckout(
    { parentSessionId: PARENT, shownDeadlineIso: "shown" in over ? over.shown : DEADLINE, locale: "lv", nowMs: over.now ?? NOW },
    w.deps,
  );
const view = (w: ReturnType<typeof world>, returned = false, nowMs = NOW) => loadUrgentAddonView(PARENT, { returned, nowMs }, w.deps);

describe("kam piedāvā", () => {
  const base = { created: 1, amount_total: 9999, payment_status: "paid" };
  it("tikai privāts apmaksāts audits vai dīlera dati bez «Steidzami»", () => {
    const p = (metadata: Record<string, string>, o = {}) => urgentAddonProduct({ ...base, metadata, ...o });
    expect(p({ checkout_line: "premium" })).toBe("audits");
    expect(p({ checkout_line: "dealer" }, { amount_total: 1999 })).toBe("dealer");
    expect(p({ checkout_line: "premium", urgent: "1" })).toBeNull();
    expect(p({ checkout_line: "premium" }, { payment_status: "unpaid" })).toBeNull();
    expect(p({ checkout_line: "mini" }, { amount_total: 3999 })).toBeNull();
  });
  it("B2B un PROVIN Business - nekad", () => {
    for (const m of [
      { checkout_line: "dealer", partner_id: "ptr_0123456789abcdef" },
      { checkout_line: "premium", partner_ref: "x" },
      { checkout_line: "business" },
      { checkout_line: "business", fulfillment: "business_link" },
      { checkout_line: "dealer", fulfillment: "b2b_pack" },
      { checkout_line: "premium", fulfillment: "b2b_wallet_topup" },
      { checkout_line: "premium", fulfillment: "manual_order" },
      { checkout_line: "premium", upgrade_of: "cs_x" },
    ] as Record<string, string>[]) {
      expect(urgentAddonProduct({ ...base, amount_total: 1999, metadata: m }), JSON.stringify(m)).toBeNull();
    }
  });
  it("lapa: piedāvājums ar termiņu no šī brīža", async () => {
    expect(await view(world())).toMatchObject({ kind: "offer", product: "audits", quote: { deadlineIso: DEADLINE, priceCents: 1999 } });
  });
  it("nosūtīts, atmaksāts, «datu nav», limits pilns - nepiedāvā un neļauj apmaksāt", async () => {
    const dealer = { parent: { amount_total: 1999 }, meta: { checkout_line: "dealer" } };
    for (const w of [world({ delivered: ["2026-12-05T12:00:00Z"] }), world({ refunded: 100 }), world({ ...dealer, noData: true }), world({ auditsClosed: true })]) {
      expect(await view(w)).toBeNull();
      expect((await order(w, { shown: DEADLINE })).ok).toBe(false);
      expect(w.created).toHaveLength(0);
    }
  });
  it("vecs pasūtījums, kur steidzamais vairs nav ātrāks, un dīlera dati naktī - nepiedāvā", async () => {
    expect(await view(world({ parent: { created: NOW / 1000 - 71 * 3600 } }))).toBeNull();
    const dealer = world({ parent: { amount_total: 1999 }, meta: { checkout_line: "dealer" } });
    expect(await view(dealer, false, Date.parse("2026-12-05T20:30:00Z"))).toBeNull();
  });
});

describe("piemaksas Stripe sesija", () => {
  it("viena rinda, piesaistīta pasūtījumam, īss derīgums, atpakaļ uz pateicības lapu", async () => {
    const w = world();
    expect(await order(w)).toEqual({ ok: true, url: "https://stripe.test/1" });
    const p = w.created[0]!;
    expect(p.line_items).toEqual([
      { price_data: { currency: "eur", product_data: { name: "Steidzami - šodien līdz 24:00" }, unit_amount: 1999 }, quantity: 1 },
    ]);
    expect(p.metadata).toMatchObject({
      fulfillment: "urgent_addon",
      upgrade_of: PARENT,
      checkout_line: "premium",
      urgent: "1",
      urgentTerms: "2",
      urgentDeadlineIso: DEADLINE,
      company_name: "SIA Tests",
    });
    expect(p.customer_email).toBe("klients@example.test");
    expect(p.success_url).toBe("https://www.provin.lv/lv/paldies?steidzami=1");
    expect(p.expires_at! * 1000 - NOW).toBe(31 * 60_000);
  });
  it("otrs klikšķis atver to pašu sesiju", async () => {
    const w = world();
    await order(w);
    expect(await order(w)).toEqual({ ok: true, url: "https://stripe.test/1" });
    expect(w.created).toHaveLength(1);
  });
  it("divas cilnes vienlaikus - atvērta paliek tikai viena sesija", async () => {
    const w = world();
    const stale = { ...w.deps, readEntry: async () => ({}) };
    const [a, b] = [await order(w), await createUrgentAddonCheckout({ parentSessionId: PARENT, shownDeadlineIso: DEADLINE, locale: "lv", nowMs: NOW }, stale)];
    expect(b).toEqual(a);
    expect(w.expired).toEqual(["cs_addon_2"]);
  });
  it("termiņš mainījies pēc 18:00 - rāda jauno; pēc apstiprinājuma vecā sesija aizvērta", async () => {
    const w = world();
    await order(w);
    const later = Date.parse("2026-12-05T16:05:00Z");
    const r = await order(w, { now: later });
    expect(r).toMatchObject({ ok: false, reason: "changed", quote: { deadlineIso: "2026-12-06T16:05:00.000Z" } });
    expect(await order(w, { now: later, shown: "2026-12-06T16:05:00.000Z" })).toEqual({ ok: true, url: "https://stripe.test/2" });
    expect(w.expired).toEqual(["cs_addon_1"]);
  });
  it("jau samaksāts - otrreiz nevar (arī pirms webhook)", async () => {
    const w = world();
    await order(w);
    w.pay("cs_addon_1");
    expect(await order(w)).toEqual({ ok: false, reason: "already_paid" });
    expect(await view(w, true)).toEqual({ kind: "done", product: "audits", deadlineIso: DEADLINE });
    w.setEntry({ paid: { sessionId: "cs_addon_1", deadlineIso: DEADLINE, priceCents: 1999, paidAt: "x" } });
    expect(await order(w)).toEqual({ ok: false, reason: "already_paid" });
    expect(await view(w)).toMatchObject({ kind: "done" });
    expect(w.created).toHaveLength(1);
  });
  it("krātuve nav pieejama - neko nepiedāvā un nepārdod", async () => {
    const w = world();
    const deps = { ...w.deps, durable: () => false };
    expect(await loadUrgentAddonView(PARENT, { nowMs: NOW }, deps)).toBeNull();
    expect((await createUrgentAddonCheckout({ parentSessionId: PARENT, shownDeadlineIso: DEADLINE, locale: "lv", nowMs: NOW }, deps)).ok).toBe(false);
  });
});

describe("webhook ieraksts", () => {
  it("termiņš no piemaksas; atkārtots webhook - tas pats; cita piemaksa - dublikāts", async () => {
    const w = world();
    await order(w);
    const s = w.sessions.get("cs_addon_1")! as unknown as Stripe.Checkout.Session;
    const paid = { id: s.id, metadata: s.metadata, amount_total: 1999 };
    const rec = () => recordUrgentAddonPayment(paid, NOW, w.deps.updateEntry);
    expect(await rec()).toEqual({ parentSessionId: PARENT, result: "recorded", deadlineIso: DEADLINE, priceCents: 1999 });
    expect((await rec()).result).toBe("recorded");
    expect((await recordUrgentAddonPayment({ ...paid, id: "cs_other" }, NOW, w.deps.updateEntry)).result).toBe("duplicate");
    expect(w.entry().paid?.sessionId).toBe("cs_addon_1");
  });
  it("bez piesaistes pasūtījumam - kļūda, nevis klusums", async () => {
    await expect(recordUrgentAddonPayment({ id: "cs_1", metadata: { urgent: "1" }, amount_total: 1999 }, NOW, world().deps.updateEntry)).rejects.toThrow();
  });
});

describe("dokuments", () => {
  it("bojāts - kļūda; vecas neapmaksātās iztīra, apmaksātās paliek", () => {
    expect(parseUrgentAddonDoc(null)).toEqual({ v: 1, orders: {} });
    expect(() => parseUrgentAddonDoc({ v: 1, orders: { a: { paid: {} } } })).toThrow();
    const paid = { sessionId: "cs_1", deadlineIso: DEADLINE, priceCents: 349, paidAt: DEADLINE };
    const pending = { sessionId: "cs_2", url: "u", deadlineIso: DEADLINE, priceCents: 349, expiresAtMs: NOW };
    const doc = { v: 1 as const, orders: { a: { paid }, b: { pending } } };
    expect(pruneUrgentAddonDoc(parseUrgentAddonDoc(doc), NOW + 1000)).toEqual(doc);
    expect(Object.keys(pruneUrgentAddonDoc(doc, NOW + 25 * 3600_000).orders)).toEqual(["a"]);
  });
});
