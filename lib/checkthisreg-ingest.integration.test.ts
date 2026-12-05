/**
 * CheckThisReg: PDF chunk saglabāšana krātuvē (mock Blob, bez CheckThisReg tīkla).
 */
import { createHash } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, Uint8Array>();

vi.mock("@/lib/carvertical-auto-store", () => ({
  readVendorAutoRaw: async (rel: string) => store.get(rel) ?? null,
  writeVendorAutoRaw: async (rel: string, body: string | Uint8Array) => {
    store.set(rel, typeof body === "string" ? new TextEncoder().encode(body) : body);
    return { ok: true };
  },
}));
vi.mock("@vercel/blob", () => ({ del: async () => undefined }));

const { receiveCtrDocumentChunk } = await import("@/lib/checkthisreg-ingest");

function miniPdf(): { bytes: Uint8Array; md5: string } {
  const bytes = new TextEncoder().encode(`%PDF-1.4\n${"x".repeat(120)}`);
  const md5 = createHash("md5").update(bytes).digest("hex");
  return { bytes, md5 };
}

describe("receiveCtrDocumentChunk (integrācija)", () => {
  beforeEach(() => store.clear());

  it("saglabā derīgu PDF un atgriež document_saved", async () => {
    const { bytes, md5 } = miniPdf();
    const res = await receiveCtrDocumentChunk({
      ctrOrderId: "token_1_TESTID",
      md5,
      fileName: "a.pdf",
      bytes,
      index: 0,
      count: 1,
    });
    expect(res).toMatchObject({ status: "document_saved", md5 });
    expect(store.size).toBe(1);
  });

  it("md5 nesakrīt -> md5_mismatch", async () => {
    const { bytes } = miniPdf();
    const res = await receiveCtrDocumentChunk({
      ctrOrderId: "token_1_TESTID",
      md5: "b".repeat(32),
      fileName: "a.pdf",
      bytes,
      index: 0,
      count: 1,
    });
    expect(res).toMatchObject({ status: "md5_mismatch" });
  });
});