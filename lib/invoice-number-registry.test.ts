/**
 * 25.12: katru rēķina numuru piešķir tikai vienreiz. Visi pasūtījumi un numuri šeit ir izdomāti.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@vercel/blob", async () => (await import("@/lib/test-fake-blob")).fakeBlobModule);
const h = vi.hoisted(() => ({ paid: [] as Record<string, unknown>[], index: [] as { sessionId: string; invoiceNumber: string | null }[] }));
vi.mock("@/lib/admin-orders", () => ({
  listPaidCheckoutSessions: async () => h.paid,
  getCheckoutSessionDetail: async (id: string) => ({ ...h.paid.find((r) => r.id === id), customerDetailsEmail: null }),
}));
vi.mock("@/lib/admin-dashboard-draft-index", async (orig) => ({
  ...(await orig<typeof import("@/lib/admin-dashboard-draft-index")>()),
  listAllDashboardDraftIndexEntries: async () => h.index,
}));

import { invalidateAllOrderDraftCache } from "@/lib/admin-order-draft-cache";
import { upsertOrderDraftInvoiceFields } from "@/lib/admin-order-draft-store";
import { loadInvoiceNumberLine } from "@/lib/invoice-number-check";
import { getOrCreateInvoiceNumber } from "@/lib/invoice-number";
import { applyInvoiceRegistrySeed, previewInvoiceRegistrySeed, SeedExpectationError } from "@/lib/invoice-number-registry";
import { getOrBuildInvoicePdfForSession, persistPaidOrderInvoice } from "@/lib/invoice-storage";
import { fakeBlob } from "@/lib/test-fake-blob";

const D = "admin-order-drafts/";
const REG = `${D}_meta/invoice-number-registry.json`;
const COUNTER = `${D}_meta/invoice-year-sequence.json`;
const NOW = Date.parse("2026-12-20T10:00:00Z");
const DAY = 86_400;
const now = NOW / 1000;
type Reg = { seededAt: string | null; numbers: Record<string, string[]>; reserved: string[]; withoutNumber: string[] };

const draft = (id: string, invoiceNumber?: string) =>
  fakeBlob.set(`${D}${id}.json`, { sessionId: id, updatedAt: "2026-12-01T00:00:00.000Z", orderEdits: {}, workspace: null, ...(invoiceNumber ? { invoiceNumber } : {}) });
const paid = (id: string, ageDays: number, extra: Record<string, unknown> = {}) =>
  h.paid.push({ id, created: now - ageDays * DAY, paymentStatus: "paid", amountTotal: 1000, currency: "EUR", vin: null, customerEmail: "klients@example.test", fulfillment: null, ...extra });
const reg = () => fakeBlob.json<Reg>(REG);

/** Izdomāta vēsture: 0002 diviem, 0004 izlaists, `cs_t_old` apmaksāts bez numura, maka papildināšana ar IRS. */
function history(): void {
  const rows: [string, string | undefined][] = [
    ["cs_t_a", "PRV-2026-0001"], ["cs_t_b", "PRV-2026-0002"], ["cs_t_c", "PRV-2026-0002"], ["cs_t_d", "PRV-2026-0003"],
    ["cs_t_e", "PRV-2026-0005"], ["cs_t_old", undefined], ["cs_t_irs", "IRS-2026-0001"],
  ];
  for (const [id, n] of rows) {
    draft(id, n);
    paid(id, 30, id === "cs_t_irs" ? { fulfillment: "b2b_wallet_topup" } : {});
  }
  fakeBlob.set(COUNTER, { "2026": 5 });
}
const EXPECT = { duplicates: 1, gaps: 1, withoutNumber: 1 };
const indexFromDrafts = () => {
  h.index = h.paid.map((r) => ({ sessionId: r.id as string, invoiceNumber: fakeBlob.json<{ invoiceNumber?: string } | null>(`${D}${r.id as string}.json`)?.invoiceNumber ?? null }));
};

beforeEach(() => {
  fakeBlob.reset();
  h.paid = [];
  h.index = [];
  invalidateAllOrderDraftCache();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test-token");
  vi.stubEnv("ADMIN_ORDER_DRAFT_BLOB_PREFIX", "admin-order-drafts");
  vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", "off");
  for (const m of ["error", "warn", "info"] as const) vi.spyOn(console, m).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("piešķiršana", () => {
  it("vienlaicīgi pasūtījumi saņem dažādus numurus bez caurumiem; viens pasūtījums - vienu", async () => {
    fakeBlob.set(COUNTER, { "2026": 7 });
    const got = await Promise.all(["cs_t_1", "cs_t_2", "cs_t_1", "cs_t_3"].map((id) => getOrCreateInvoiceNumber(id, now)));
    expect(got[0]).toBe(got[2]);
    expect([...new Set(got)].sort()).toEqual(["PRV-2026-0008", "PRV-2026-0009", "PRV-2026-0010"]);
    expect(fakeBlob.json(COUNTER)).toMatchObject({ "2026": 10 });
  });

  it("skaitītājs atkāpies atpakaļ: reģistrs vecu numuru vairs nedod", async () => {
    fakeBlob.set(COUNTER, { "2026": 7 });
    expect(await getOrCreateInvoiceNumber("cs_t_1", now)).toBe("PRV-2026-0008");
    fakeBlob.set(COUNTER, { "2026": 2 });
    expect(await getOrCreateInvoiceNumber("cs_t_2", now)).toBe("PRV-2026-0009");
  });

  it("numurs melnrakstā pazudis: atgriež to pašu, arī vecam pasūtījumam", async () => {
    fakeBlob.set(COUNTER, { "2026": 7 });
    const first = await getOrCreateInvoiceNumber("cs_t_1", now);
    draft("cs_t_1");
    invalidateAllOrderDraftCache();
    vi.setSystemTime(NOW + 60 * DAY * 1000);
    expect(await getOrCreateInvoiceNumber("cs_t_1", now)).toBe(first);
    expect(fakeBlob.json<{ invoiceNumber: string }>(`${D}cs_t_1.json`).invoiceNumber).toBe(first);
  });

  it.each([["reģistrs", REG], ["skaitītājs", COUNTER]])("%s nav nolasāms: kļūda, numura nav, nekas nav ierakstīts", async (_n, file) => {
    fakeBlob.set(COUNTER, { "2026": 7 });
    fakeBlob.set(REG, { v: 1, seededAt: null, numbers: {}, reserved: [], withoutNumber: [] });
    const before = fakeBlob.text(REG);
    fakeBlob.failReads.add(file);
    await expect(getOrCreateInvoiceNumber("cs_t_1", now)).rejects.toThrow();
    expect(fakeBlob.text(REG)).toBe(before);
    expect(fakeBlob.paths()).not.toContain(`${D}cs_t_1.json`);
  }, 20_000);

  it("bojāts reģistrs vai pazudis skaitītājs nav «sākam no 1»", async () => {
    await expect(getOrCreateInvoiceNumber("cs_t_1", now)).rejects.toThrow(/counter_missing/);
    fakeBlob.set(COUNTER, { "2026": 7 });
    fakeBlob.set(REG, { kaut: "kas" });
    await expect(getOrCreateInvoiceNumber("cs_t_1", now)).rejects.toThrow(/invoice_registry_shape/);
  });

  it("piešķirtu numuru melnrakstā nevar pārrakstīt", async () => {
    draft("cs_t_1", "PRV-2026-0003");
    expect(await upsertOrderDraftInvoiceFields("cs_t_1", { invoiceNumber: "PRV-2026-0004" })).toEqual({ ok: false, error: "invoice_number_locked" });
    expect((await upsertOrderDraftInvoiceFields("cs_t_1", { invoiceNumber: "PRV-2026-0003" })).ok).toBe(true);
  });

  it("gada maiņa: 01.01.2027 Rīgā sākas ar 0001, 2026. gada pasūtījums turpina 2026. sēriju", async () => {
    history();
    await applyInvoiceRegistrySeed(EXPECT);
    vi.setSystemTime(Date.parse("2027-01-01T08:00:00Z"));
    const at = (iso: string) => Date.parse(iso) / 1000;
    expect(await getOrCreateInvoiceNumber("cs_t_y1", at("2026-12-31T21:59:00Z"))).toBe("PRV-2026-0006");
    expect(await getOrCreateInvoiceNumber("cs_t_y2", at("2026-12-31T22:01:00Z"))).toBe("PRV-2027-0001");
    expect(await getOrCreateInvoiceNumber("cs_t_y3", at("2027-01-01T07:00:00Z"))).toBe("PRV-2027-0002");
    expect(await getOrCreateInvoiceNumber("cs_t_y4", at("2026-12-31T20:00:00Z"))).toBe("PRV-2026-0007");
    expect(fakeBlob.json(COUNTER)).toMatchObject({ "2026": 7, "2027": 2 });
  });
});

describe("vecs apmaksāts pasūtījums bez numura", () => {
  it("lejupielāde jaunu nepiešķir ne pirms, ne pēc aizpildes; krātuvē nekas nemainās", async () => {
    history();
    await expect(getOrBuildInvoicePdfForSession("cs_t_old")).rejects.toThrow(/too_old/);
    await applyInvoiceRegistrySeed(EXPECT);
    const before = fakeBlob.paths().map((p) => [p, fakeBlob.text(p)]);
    await expect(getOrBuildInvoicePdfForSession("cs_t_old")).rejects.toThrow(/known_without_number/);
    await expect(persistPaidOrderInvoice("cs_t_old")).rejects.toThrow(/known_without_number/);
    expect(fakeBlob.paths().map((p) => [p, fakeBlob.text(p)])).toEqual(before);
  });

  it("vēlu apmaksāts pasūtījums (webhook) numuru saņem", async () => {
    history();
    paid("cs_t_late", 10);
    expect((await persistPaidOrderInvoice("cs_t_late"))?.invoiceNumber).toBe("PRV-2026-0006");
  }, 30_000);
});

describe("vēsturiskā aizpilde", () => {
  it("izmēģinājums neko neraksta; aizpilde patur dublikātu abiem, rezervē caurumu un neskar melnrakstus", async () => {
    history();
    const drafts = () => fakeBlob.paths().filter((p) => !p.includes("_meta/")).map((p) => [p, fakeBlob.text(p)]);
    const before = drafts();
    expect(await previewInvoiceRegistrySeed()).toMatchObject({ firstRun: true, duplicates: ["PRV-2026-0002"], gaps: ["PRV-2026-0004"], withoutNumber: 1, conflicts: [] });
    expect(fakeBlob.paths()).not.toContain(REG);

    await applyInvoiceRegistrySeed(EXPECT);
    expect(reg()).toMatchObject({ reserved: ["PRV-2026-0004"], withoutNumber: ["cs_t_old"] });
    expect(reg().numbers["PRV-2026-0002"]!.sort()).toEqual(["cs_t_b", "cs_t_c"]);
    expect(Object.keys(reg().numbers).some((n) => n.startsWith("IRS"))).toBe(false);
    expect(drafts()).toEqual(before);
    expect(await getOrCreateInvoiceNumber("cs_t_b", now)).toBe("PRV-2026-0002");
    expect(await getOrCreateInvoiceNumber("cs_t_new", now)).toBe("PRV-2026-0006");
  });

  it("atkārtota palaišana neko nemaina un jaunu dublikātu par zināmu nepadara", async () => {
    history();
    await applyInvoiceRegistrySeed(EXPECT);
    const first = fakeBlob.text(REG);
    expect((await applyInvoiceRegistrySeed(EXPECT)).changed).toBe(false);
    expect(fakeBlob.text(REG)).toBe(first);

    draft("cs_t_x", "PRV-2026-0003");
    expect(await applyInvoiceRegistrySeed(EXPECT)).toMatchObject({ conflicts: ["PRV-2026-0003"], changed: false });
    expect(reg().numbers["PRV-2026-0003"]).toEqual(["cs_t_d"]);
  });

  it("numurs, kas piešķirts pirms aizpildes, paliek; skaitļu nesakritība vai nenolasāms melnraksts neko neraksta", async () => {
    history();
    expect(await getOrCreateInvoiceNumber("cs_t_new", now)).toBe("PRV-2026-0006");
    paid("cs_t_new", 0);
    const before = fakeBlob.text(REG);
    await expect(applyInvoiceRegistrySeed({ ...EXPECT, duplicates: 0 })).rejects.toBeInstanceOf(SeedExpectationError);
    fakeBlob.failReads.add(`${D}cs_t_d.json`);
    await expect(applyInvoiceRegistrySeed(EXPECT)).rejects.toThrow(/429/);
    fakeBlob.failReads.clear();
    expect(fakeBlob.text(REG)).toBe(before);
    await applyInvoiceRegistrySeed(EXPECT);
    expect(reg().numbers["PRV-2026-0006"]).toEqual(["cs_t_new"]);
  });

  it("numurs virs skaitītāja aptur aizpildi", async () => {
    history();
    draft("cs_t_hash", "PRV-2026-9000");
    await expect(previewInvoiceRegistrySeed()).rejects.toThrow(/number_above_counter/);
  });
});

describe("dienas pārbaude", () => {
  const line = () => loadInvoiceNumberLine(new Map(), NOW);
  const text = async () => (await line())?.parts.map((p) => p.text).join("; ") ?? null;

  it("pirms aizpildes atgādina; pēc tās par zināmo klusē", async () => {
    history();
    indexFromDrafts();
    expect(await text()).toBe("reģistra pirmā aizpilde vēl nav palaista");
    await applyInvoiceRegistrySeed(EXPECT);
    expect(await line()).toBeNull();
  });

  it("ziņo jaunu dublikātu, caurumu un apmaksātu bez numura; svaigu apmaksu un IRS neskaita", async () => {
    history();
    await applyInvoiceRegistrySeed(EXPECT);
    draft("cs_t_dup", "PRV-2026-0005");
    paid("cs_t_dup", 1);
    draft("cs_t_gap", "PRV-2026-0007");
    paid("cs_t_gap", 1);
    draft("cs_t_none");
    paid("cs_t_none", 1, { vin: "TESTVIN0000123456" });
    paid("cs_t_fresh", 0.01);
    paid("cs_t_irs2", 1, { fulfillment: "b2b_wallet_topup" });
    indexFromDrafts();
    expect(await text()).toBe(
      "viens numurs vairākiem pasūtījumiem (1): PRV-2026-0005; izlaists numurs (1): PRV-2026-0006; apmaksāts, bet bez rēķina numura (1)",
    );
    expect((await line())?.parts.at(-1)?.links).toEqual([{ label: "VIN ...123456", href: "/admin/orders/cs_t_none" }]);
  });

  it("atpalicis indekss nav viltus trauksme; tukšs avots ir kļūda", async () => {
    history();
    await applyInvoiceRegistrySeed(EXPECT);
    indexFromDrafts();
    draft("cs_t_lag", "PRV-2026-0006");
    paid("cs_t_lag", 1);
    h.index.push({ sessionId: "cs_t_lag", invoiceNumber: null });
    expect(await line()).toBeNull();
    h.index = [];
    await expect(line()).rejects.toThrow(/empty_source/);
  });
});
