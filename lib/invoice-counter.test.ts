import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const blobState = vi.hoisted(() => ({
  body: "",
  etag: "",
}));

vi.mock("@/lib/invoice-sequence-repair", () => ({
  repairPaidOrderInvoiceNumbers: async () => ({}),
}));

vi.mock("@/lib/admin-order-draft-store", () => ({
  getOrderDraftBlobConfig: () => ({ token: "tok", prefix: "admin-order-drafts/" }),
  getOrderDraftStorageDir: () => null,
}));

vi.mock("@/lib/blob-read", () => ({
  isNodeNotFoundError: () => false,
  readPrivateBlobText: vi.fn(async () => {
    if (!blobState.body) return { state: "missing" as const };
    return {
      state: "ok" as const,
      text: blobState.body,
      etag: blobState.etag,
      rawEtag: blobState.etag,
    };
  }),
}));

vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (_pathname: string, body: string, opts: { ifMatch?: string }) => {
    if (blobState.body) {
      const strong = blobState.etag.replace(/^W\//, "");
      if (opts.ifMatch && opts.ifMatch !== strong) {
        const err = new Error("precondition failed");
        err.name = "BlobPreconditionFailedError";
        throw err;
      }
    }
    blobState.body = typeof body === "string" ? body : "";
    const parsed = JSON.parse(blobState.body) as Record<string, number>;
    blobState.etag = `"seq-${parsed["2026"] ?? 0}"`;
    return { etag: blobState.etag };
  }),
}));

afterEach(() => {
  blobState.body = "";
  blobState.etag = "";
  vi.resetModules();
});

describe("nextInvoiceSequenceForYear", () => {
  it("diviem paralēliem pieprasījumiem dod divus dažādus numurus", async () => {
    const { nextInvoiceSequenceForYear } = await import("@/lib/invoice-counter");
    const [a, b] = await Promise.all([
      nextInvoiceSequenceForYear(2026),
      nextInvoiceSequenceForYear(2026),
    ]);
    expect(new Set([a, b])).toEqual(new Set([1, 2]));
  });
});