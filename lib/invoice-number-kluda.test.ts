import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** 23.12: skaitītāja / melnraksta kļūda nedrīkst dot klusu rezerves numuru, kura PDF paliek kešā. */
vi.mock("@vercel/blob", async () => (await import("@/lib/test-fake-blob")).fakeBlobModule);
const h = vi.hoisted(() => ({ fulfillment: null as string | null }));
vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: async (id: string) => ({
    id, created: 1_781_000_000, amountTotal: 7999, currency: "EUR", paymentStatus: "paid", fulfillment: h.fulfillment,
    customerEmail: "klients@example.test", customerDetailsEmail: null, vin: null,
  }),
  listPaidCheckoutSessions: async () => [],
}));

import { fakeBlob } from "@/lib/test-fake-blob";
import { invalidateOrderDraftCache } from "@/lib/admin-order-draft-cache";
import { buildInvoicePdfBytes, readInvoicePdfNumber } from "@/lib/invoice-pdf";
import { getOrBuildInvoicePdfForSession } from "@/lib/invoice-storage";
import { toInvoiceOrderPayload } from "@/lib/generate-invoice-html";

const SID = "cs_test_a1B2c3";
const DRAFT = `admin-order-drafts/${SID}.json`;
const PDF = `admin-order-drafts/invoices/${SID}.pdf`;
const ORDER = { id: SID, created: 1_781_000_000, amountTotal: 7999, currency: "EUR", customerEmail: null, customerDetailsEmail: null, vin: null };
const pdf = (n: string) => buildInvoicePdfBytes(toInvoiceOrderPayload(ORDER, n));

beforeEach(() => {
  fakeBlob.reset();
  // Pasūtījums ir svaigs: vecam bez numura lejupielāde jaunu nepiešķir (sk. invoice-number-registry.test.ts).
  vi.useFakeTimers({ toFake: ["Date"], now: 1_781_000_600_000 });
  fakeBlob.set("admin-order-drafts/_meta/invoice-year-sequence.json", {});
  h.fulfillment = null;
  invalidateOrderDraftCache(SID);
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test-token");
  vi.stubEnv("ADMIN_ORDER_DRAFT_BLOB_PREFIX", "admin-order-drafts");
  vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", "off");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe.each([
  { kind: "PRV", fulfillment: null, counter: "invoice-year-sequence.json" },
  { kind: "IRS", fulfillment: "b2b_wallet_topup", counter: "b2b-topup-invoice-year-sequence.json" },
])("$kind rēķins", ({ kind, fulfillment, counter }) => {
  it("skaitītāja kļūda tiek mesta, PDF netiek kešots; nākamais mēģinājums dod īsto numuru", async () => {
    h.fulfillment = fulfillment;
    const file = `admin-order-drafts/_meta/${counter}`;
    fakeBlob.set(file, { "2026": 41 });
    fakeBlob.failReads.add(file);
    await expect(getOrBuildInvoicePdfForSession(SID)).rejects.toThrow();
    expect(fakeBlob.paths()).not.toContain(PDF);
    fakeBlob.failReads.clear();
    invalidateOrderDraftCache(SID);
    const built = await getOrBuildInvoicePdfForSession(SID);
    expect(built?.invoiceNumber).toBe(`${kind}-2026-0042`);
    expect(await readInvoicePdfNumber(built!.bytes)).toBe(`${kind}-2026-0042`);
  }, 30_000);
});

describe("rēķina PDF kešs", () => {
  it("melnraksta raksta kļūda tiek mesta", async () => {
    fakeBlob.beforePut = { pathname: DRAFT, run: () => { throw new Error("503 Service Unavailable"); } };
    await expect(getOrBuildInvoicePdfForSession(SID)).rejects.toThrow(/invoice_number_store_failed/);
    expect(fakeBlob.paths()).not.toContain(PDF);
  });

  it("vecs rezerves PDF netiek atdots, kad numuru piešķir tikai tagad", async () => {
    fakeBlob.set(PDF, await pdf("PRV-2026-7777"));
    const built = await getOrBuildInvoicePdfForSession(SID);
    expect(built?.invoiceNumber).toBe("PRV-2026-0001");
    expect(await readInvoicePdfNumber(built!.bytes)).toBe("PRV-2026-0001");
  });

  it("kešots PDF ar citu numuru nekā melnrakstā tiek pārģenerēts, ar to pašu - atdots", async () => {
    fakeBlob.set(DRAFT, { sessionId: SID, updatedAt: "2026-12-23T10:00:00.000Z", orderEdits: {}, workspace: null, invoiceNumber: "PRV-2026-0100" });
    fakeBlob.set(PDF, await pdf("PRV-2026-7777"));
    const built = await getOrBuildInvoicePdfForSession(SID);
    expect(await readInvoicePdfNumber(built!.bytes)).toBe("PRV-2026-0100");
    const again = await getOrBuildInvoicePdfForSession(SID);
    expect(Buffer.from(again!.bytes).equals(Buffer.from(built!.bytes))).toBe(true);
  });

  it("paralēli webhook un lejupielāde dod vienu numuru", async () => {
    const { assignOrderDraftInvoiceNumber } = await import("@/lib/admin-order-draft-store");
    expect(await assignOrderDraftInvoiceNumber(SID, "PRV-2026-0005")).toBe("PRV-2026-0005");
    expect(await assignOrderDraftInvoiceNumber(SID, "PRV-2026-0006")).toBe("PRV-2026-0005");
  });
});
