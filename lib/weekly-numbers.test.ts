import { describe, expect, it } from "vitest";
import { buildDealerDataGroups } from "@/lib/dealer-data-groups";
import { emptyIrissPasutijums, type IrissPasutijumsRecord } from "@/lib/iriss-pasutijumi-types";
import { morningCheckLineText } from "@/lib/morning-check-line";
import type { UpsellOfferSnapshot } from "@/lib/order-upsell";
import {
  irissLastEntryMs,
  isIrissAdvanceOpen,
  isIrissSilent,
  isRigaMonday,
  parseWeeklySnapshotDoc,
  weeklyAuditUpsells,
  weeklyDealerRefunds,
  weeklyNumberLines,
  weeklyOrderNumbers,
  weeklyWindows,
  withWeeklySnapshot,
  type WeeklyNumbers,
  type WeeklyOrder,
} from "@/lib/weekly-numbers";

const NOW = Date.parse("2026-12-21T06:00:00Z"); // pirmdiena 08:00 Rīgā
const w = weeklyWindows(NOW);
const order = (id: string, iso: string, over: Partial<WeeklyOrder> = {}): WeeklyOrder => ({
  id,
  created: Date.parse(iso) / 1000,
  paid: true,
  isB2bPack: false,
  checkoutLine: "audits",
  amountTotal: 9999,
  netCents: 9999,
  fullyReversed: false,
  ...over,
});

describe("nedēļas robežas", () => {
  it("pirmdiena pēc Rīgas laika", () => {
    expect(isRigaMonday(NOW)).toBe(true);
    expect(isRigaMonday(Date.parse("2026-12-20T22:30:00Z"))).toBe(true); // Rīgā jau pirmdiena
    expect(isRigaMonday(Date.parse("2026-12-22T06:00:00Z"))).toBe(false);
  });
  it("pagājusī nedēļa pirmdiena 00:00 - pirmdiena 00:00, arī pāri pulksteņa maiņai", () => {
    expect(new Date(w.last.fromMs).toISOString()).toBe("2026-12-13T22:00:00.000Z");
    expect(w.last.toMs).toBe(Date.parse("2026-12-20T22:00:00Z"));
    expect(w.prev.toMs).toBe(w.last.fromMs);
    expect([w.mondayKey, w.prevMondayKey]).toEqual(["2026-12-21", "2026-12-14"]);
    const dst = weeklyWindows(Date.parse("2026-10-26T06:00:00Z"));
    expect(new Date(dst.last.fromMs).toISOString()).toBe("2026-10-18T21:00:00.000Z");
    expect(new Date(dst.last.toMs).toISOString()).toBe("2026-10-25T22:00:00.000Z");
  });
});

describe("skaitļi no pasūtījumiem", () => {
  const orders = [
    order("a", "2026-12-15T10:00:00Z"),
    order("b", "2026-12-16T10:00:00Z", { checkoutLine: "dealer", amountTotal: 2499, netCents: 0, fullyReversed: true }),
    order("c", "2026-12-17T10:00:00Z", { checkoutLine: "dealer", amountTotal: 2499, netCents: 2499 }),
    order("d", "2026-12-18T10:00:00Z", { checkoutLine: "dealer", amountTotal: 2499, netCents: 2499 }),
    order("demo", "2026-12-16T10:00:00Z", { isDemo: true }),
    order("pack", "2026-12-16T10:00:00Z", { isB2bPack: true, amountTotal: 50000, netCents: 50000 }),
    order("unpaid", "2026-12-16T10:00:00Z", { paid: false }),
    order("prev", "2026-12-08T10:00:00Z"),
    order("today", "2026-12-21T05:00:00Z"),
  ];
  it("skaits un neto bez demo, pakām un neapmaksātiem", () => {
    expect(weeklyOrderNumbers(orders, w.last)).toEqual({ count: 4, netCents: 9999 + 2 * 2499 });
    expect(weeklyOrderNumbers(orders, w.prev)).toEqual({ count: 1, netCents: 9999 });
  });
  it("dīlera atmaksas: Stripe pilnā atmaksa vai atmaksas ieraksts darbā", () => {
    expect(weeklyDealerRefunds(orders, new Set(["c"]), w.last)).toEqual({ refunded: 2, total: 3 });
  });
  it("piepirkumi: tikai apmaksāti auditi pēc apmaksas brīža", () => {
    const offer = (over: Partial<UpsellOfferSnapshot>): UpsellOfferSnapshot => ({
      kind: "dealer_to_audit",
      status: "paid",
      chargeCents: 7499,
      priorCents: 2499,
      targetCents: 9998,
      targetLine: "audit",
      paidAt: "2026-12-16T10:00:00Z",
      expiresAt: "",
      token: "t",
      ...over,
    });
    const offers = [offer({}), offer({ status: "open", paidAt: null }), offer({ kind: "mini_to_dealer", targetLine: "mini" }), offer({ paidAt: "2026-12-09T10:00:00Z" })];
    expect(weeklyAuditUpsells(offers, w.last)).toEqual({ count: 1, cents: 7499 });
  });
});

describe("IRISS klusums pēc avansa", () => {
  const rec = (over: Partial<IrissPasutijumsRecord>): IrissPasutijumsRecord => ({
    ...emptyIrissPasutijums("00000000-0000-4000-8000-000000000001", "2026-10-01T10:00:00.000Z"),
    createdAt: "2026-10-01T10:00:00.000Z",
    advance: { amount: "500", paidAt: "2026-11-01", method: "transfer", invoiceNo: "" },
    ...over,
  });
  const silent = (r: IrissPasutijumsRecord) => isIrissSilent(irissLastEntryMs(r, NOW), NOW);
  it("14+ dienas bez zvana, ziņas, statusa vai datētas piezīmes", () => {
    expect(silent(rec({}))).toBe(true);
    expect(silent(rec({ communicationEvents: [{ id: "1", at: "2026-12-15T10:00:00Z", kind: "call", title: "Zvans" }] }))).toBe(false);
    expect(silent(rec({ communicationEvents: [{ id: "1", at: "2026-12-01T10:00:00Z", kind: "call", title: "Zvans" }] }))).toBe(true);
    expect(silent(rec({ notes: "18.12 14:05 Klients domā" }))).toBe(false);
    expect(silent(rec({ notes: "28.12 14:05 Pērnā gada piezīme" }))).toBe(true);
  });
  it("pabeigtus, atceltus un bez avansa neskaita", () => {
    expect(isIrissAdvanceOpen({ advancePaidAt: "2026-11-01" }, "reserved")).toBe(true);
    expect(isIrissAdvanceOpen({ advancePaidAt: "2026-11-01" }, "sold")).toBe(false);
    expect(isIrissAdvanceOpen({ advancePaidAt: "2026-11-01" }, "inactive")).toBe(false);
    expect(isIrissAdvanceOpen({ advancePaidAt: "" }, "reserved")).toBe(false);
  });
});

describe("rindas", () => {
  const numbers: WeeklyNumbers = {
    orders: { last: { count: 4, netCents: 14997 }, prev: { count: 1, netCents: 9999 } },
    dealer: { last: { refunded: 2, total: 3 }, prev: { refunded: 0, total: 0 } },
    groups: buildDealerDataGroups([{ at: "2026-12-10T00:00:00Z", make: "Ford", year: 2015, r: "none" }], NOW),
    upsells: { last: { count: 1, cents: 7499 }, prev: { count: 0, cents: 0 } },
    iriss: { cars: [{ label: "Testa Auto", href: "/admin/iriss/pasutijumi/x" }], prev: null },
    peeks: { open: 3, prev: 5 },
    cars: { incomplete: 2, checked: 9, prev: 2 },
  };
  it("6 rindas ar salīdzinājumu; bez vecā skaitļa to pasaka", () => {
    const text = weeklyNumberLines(numbers).map((l) => morningCheckLineText(l, "https://example.com"));
    expect(text).toEqual([
      "Pasūtījumi: 4, neto pēc atmaksām 149,97 € (iepriekš 1, 99,99 €)",
      "Dīlera datu atmaksas: 2 no 3, 67 % (iepriekš nav pasūtījumu); 90 dienās datu visbiežāk nav Ford 2013-2016 (1 no 1)",
      "Auditu piepirkumi: 1, 74,99 € (iepriekš 0, 0,00 €)",
      "IRISS klienti ar avansu bez ieraksta 14+ dienas: 1 (iepriekš nav datu): Testa Auto (https://example.com/admin/iriss/pasutijumi/x)",
      "Ātrie vērtējumi bez atbildes: 3 (iepriekš 5)",
      "Autoparka auto ar nepilniem datiem: 2 no 9 (iepriekš 2)",
    ]);
  });
  it("nenolasīts skaitlis nav 0", () => {
    const text = weeklyNumberLines({ orders: null, dealer: null, groups: null, upsells: null, iriss: null, peeks: null, cars: null });
    expect(text).toHaveLength(6);
    for (const l of text) expect(morningCheckLineText(l, "")).toContain("neizdevās nolasīt");
  });
  it("momentuzņēmumi: patur 12 nedēļas, atkārtota palaišana pārraksta to pašu", () => {
    let doc = parseWeeklySnapshotDoc({ weeks: { "2026-12-14": { irissSilent: 1, openPeeks: "x", incompleteCars: 3 }, bad: {} } });
    expect(doc.weeks).toEqual({ "2026-12-14": { irissSilent: 1, openPeeks: null, incompleteCars: 3 } });
    const snap = { irissSilent: 0, openPeeks: 0, incompleteCars: 0 };
    for (let i = 10; i < 25; i++) doc = withWeeklySnapshot(doc, `2027-01-${i}`, snap);
    doc = withWeeklySnapshot(doc, "2027-01-24", snap);
    expect(Object.keys(doc.weeks)).toHaveLength(12);
    expect(doc.weeks["2026-12-14"]).toBeUndefined();
  });
});
