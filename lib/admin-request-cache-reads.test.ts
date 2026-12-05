import fs from "fs/promises";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

const FULL_ENTRY = {
  customerEmail: null,
  customerName: null,
  customerPhone: null,
  invoicePdfUrl: null,
  invoiceNumber: null,
  clientReportReadyAt: null,
  makeModel: "BMW",
  auditCompletedAt: null,
  vin: "WBA123",
  notes: "n",
  vinScan: null,
};

describe("admin request-level cache reads", () => {
  it("listPaidCheckoutSessions: divi izsaukumi — viens apmaksāto indeksa lasījums", async () => {
    vi.resetModules();
    let paidIndexReads = 0;

    vi.doMock("@/lib/admin-stripe-paid-index", () => ({
      readStripePaidIndex: async () => {
        paidIndexReads++;
        return {
          updatedAt: new Date().toISOString(),
          rows: [{ id: "cs_test", created: 1, paymentStatus: "paid", fulfillment: null }],
        };
      },
      shouldRefreshStripePaidIndexSync: () => false,
      shouldRefreshStripePaidIndexInBackground: () => false,
      mergePaidIndexAfterStripeRefresh: (a: unknown[]) => a,
      writeStripePaidIndex: async () => undefined,
      upsertStripePaidIndexRow: async () => undefined,
    }));

    vi.doMock("@/lib/admin-stripe-cache", async (importOriginal) => {
      const orig = await importOriginal<typeof import("@/lib/admin-stripe-cache")>();
      return { ...orig, getCachedCheckoutSessionDetail: async () => null };
    });

    vi.doMock("@/lib/admin-manual-orders", () => ({
      listManualOrders: async () => [],
      getManualOrder: async () => null,
      isManualOrderId: () => false,
    }));

    vi.doMock("@/lib/stripe-payment-adjustments-store", () => ({
      readStripePaymentAdjustments: async () => ({ bySession: {} }),
    }));

    const { listPaidCheckoutSessions } = await import("@/lib/admin-orders");
    await listPaidCheckoutSessions();
    await listPaidCheckoutSessions();
    expect(paidIndexReads).toBe(1);
  });

  it("readOrderDraftSummaries: divi izsaukumi — viens dashboard indeksa JSON lasījums", async () => {
    vi.resetModules();
    const dir = path.join("/tmp", `provin-draft-cache-test-${process.pid}`);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(
      path.join(dir, "admin-dashboard-draft-index.json"),
      JSON.stringify({
        version: 1,
        updatedAt: new Date(0).toISOString(),
        entries: { a: FULL_ENTRY, b: FULL_ENTRY },
      }),
      "utf8",
    );

    vi.doMock("@/lib/admin-order-draft-store", () => ({
      getOrderDraftBlobConfig: () => null,
      getOrderDraftStorageDir: () => dir,
    }));

    const readFileSpy = vi.spyOn(fs, "readFile");
    const indexPath = path.join(dir, "admin-dashboard-draft-index.json");
    const indexReads = () =>
      readFileSpy.mock.calls.filter((c) => String(c[0]) === indexPath).length;

    const { readOrderDraftSummaries } = await import("@/lib/admin-order-draft-summaries");
    await Promise.all([readOrderDraftSummaries(["a"]), readOrderDraftSummaries(["b"])]);
    expect(indexReads()).toBe(1);

    readFileSpy.mockRestore();
  });

  it("listListingPeeks: divi izsaukumi — viens peek indeksa lasījums", async () => {
    vi.resetModules();
    const relDir = path.join(".data", "listing-peeks");
    const fp = path.join(process.cwd(), relDir, "index.json");
    await fs.mkdir(path.dirname(fp), { recursive: true });
    await fs.writeFile(
      fp,
      JSON.stringify({
        version: 1,
        updatedAt: new Date(0).toISOString(),
        entries: [{ id: "p1", email: "a@b.lv", phone: "26123456", listingUrl: "https://example.com/a", createdAt: new Date().toISOString(), status: "new", source: "listing_peek" }],
      }),
      "utf8",
    );

    const readFileSpy = vi.spyOn(fs, "readFile");
    const peekReads = () => readFileSpy.mock.calls.filter((c) => String(c[0]).endsWith("listing-peeks/index.json")).length;

    const { listListingPeeks } = await import("@/lib/listing-peek-store");
    await Promise.all([listListingPeeks(10), listListingPeeks(50)]);
    expect(peekReads()).toBe(1);

    readFileSpy.mockRestore();
  });
});