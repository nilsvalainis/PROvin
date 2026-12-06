import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type StoredBlob = { body: string; etag: string };

const blobState = vi.hoisted(() => ({
  blobs: new Map<string, StoredBlob>(),
  seq: 0,
  puts: [] as Array<{ pathname: string; allowOverwrite?: boolean; ifMatch?: string }>,
}));

vi.mock("@vercel/blob", () => ({
  get: vi.fn(async (pathname: string) => {
    const entry = blobState.blobs.get(pathname);
    if (!entry) return null;
    return {
      statusCode: 200,
      stream: new Response(entry.body).body,
      blob: { etag: entry.etag },
    };
  }),
  list: vi.fn(async ({ prefix }: { prefix: string }) => ({
    blobs: [...blobState.blobs.keys()]
      .filter((k) => k.startsWith(prefix))
      .map((pathname) => ({ pathname })),
    hasMore: false,
  })),
  put: vi.fn(async (pathname: string, body: string, opts: { allowOverwrite?: boolean; ifMatch?: string }) => {
    blobState.puts.push({ pathname, allowOverwrite: opts.allowOverwrite, ifMatch: opts.ifMatch });
    const existing = blobState.blobs.get(pathname);
    if (opts.allowOverwrite === false && existing) {
      const err = new Error("Precondition failed: blob already exists");
      err.name = "BlobPreconditionFailedError";
      throw err;
    }
    if (opts.ifMatch && (!existing || existing.etag.replace(/^W\//i, "") !== opts.ifMatch.replace(/^W\//i, ""))) {
      const err = new Error("Precondition failed: ETag mismatch");
      err.name = "BlobPreconditionFailedError";
      throw err;
    }
    blobState.seq += 1;
    const etag = `"pkd-${blobState.seq}"`;
    blobState.blobs.set(pathname, { body, etag });
    return { pathname, etag };
  }),
}));

import {
  createNextPkdCommissionInvoiceDraft,
  getPkdCommissionInvoiceDraft,
  type PkdCommissionInvoiceDraft,
} from "@/lib/pkd-commission-invoice-store";

function syntheticDraft(invoiceNumber: string, amountEur = "111.11"): PkdCommissionInvoiceDraft {
  const iso = "2026-06-01T10:00:00.000Z";
  return {
    id: invoiceNumber,
    invoiceNumber,
    invoiceDate: "01.06.2026.",
    paymentDue: "14 dienas no rēķina datuma",
    serviceDescription: "Testa rēķins ZZ999-9",
    amountEur,
    supplierName: "Testa Piegādātājs",
    supplierReg: "00000000000",
    supplierAddress: "Testa iela 1, Rīga",
    supplierBank: "Testa Banka",
    supplierSwift: "TESTLV2X",
    supplierBankAccount: "LV00TEST0000000000000",
    supplierEmail: "billing@example.com",
    supplierPhone: "+37100000000",
    recipientCompany: "Partner Test",
    recipientReg: "1234567890",
    recipientAddress: "Partnera iela 2",
    createdAt: iso,
    updatedAt: iso,
  };
}

describe("pkd-commission-invoice-store (P0-1 regresijas)", () => {
  let pkdDir: string;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T12:00:00.000Z"));
    pkdDir = await fs.mkdtemp(path.join(os.tmpdir(), "pkd-inv-test-"));
    vi.stubEnv("ADMIN_PKD_INVOICE_DIR", pkdDir);
    vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", "0");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "tok-test");
    vi.stubEnv("VERCEL", "1");
    blobState.blobs.clear();
    blobState.seq = 0;
    blobState.puts = [];
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await fs.rm(pkdDir, { recursive: true, force: true });
  });

  it("neatiestata uz PKD-2026-001, kad skaitītāja faila vēl nav, un ievēro esošos melnrakstus", async () => {
    const existing = syntheticDraft("PKD-2026-006", "222.22");
    blobState.blobs.set("admin-pkd-commission-invoices/PKD-2026-006.json", {
      body: JSON.stringify(existing),
      etag: '"orig-6"',
    });

    const created = await createNextPkdCommissionInvoiceDraft();
    expect(created.invoiceNumber).toBe("PKD-2026-007");
    const put7 = blobState.puts.find((p) => p.pathname === "admin-pkd-commission-invoices/PKD-2026-007.json");
    expect(put7?.allowOverwrite).toBe(false);

    const preserved = await getPkdCommissionInvoiceDraft("PKD-2026-006");
    expect(preserved?.amountEur).toBe("222.22");
  });

  it("tukšā 2026. gada krātuvē ievēro 2026. gada bāzi (sāk ar PKD-2026-005, nevis 001)", async () => {
    const created = await createNextPkdCommissionInvoiceDraft();
    expect(created.invoiceNumber).toBe("PKD-2026-005");
  });

  it("paralēli izsaukumi piešķir unikālus numurus bez pārrakstīšanas", async () => {
    const [a, b] = await Promise.all([
      createNextPkdCommissionInvoiceDraft(),
      createNextPkdCommissionInvoiceDraft(),
    ]);
    expect(new Set([a.invoiceNumber, b.invoiceNumber])).toEqual(new Set(["PKD-2026-005", "PKD-2026-006"]));
  });

  it("ja skaitītājs atpaliek no esoša rēķina faila, nepārraksta esošo un izveido nākamo numuru", async () => {
    blobState.blobs.set("admin-pkd-commission-invoices/_meta/pkd-commission-invoice-year-sequence.json", {
      body: JSON.stringify({ "2026": 5 }),
      etag: '"seq-stale"',
    });
    const existing6 = syntheticDraft("PKD-2026-006", "333.33");
    blobState.blobs.set("admin-pkd-commission-invoices/PKD-2026-006.json", {
      body: JSON.stringify(existing6),
      etag: '"orig-6"',
    });

    const created = await createNextPkdCommissionInvoiceDraft();
    expect(created.invoiceNumber).toBe("PKD-2026-007");

    const preserved = JSON.parse(
      blobState.blobs.get("admin-pkd-commission-invoices/PKD-2026-006.json")!.body,
    ) as PkdCommissionInvoiceDraft;
    expect(preserved.amountEur).toBe("333.33");
  });

  it("lokālā FS režīmā strādā arī tad, kad ADMIN_ORDER_DRAFT_DIR ir izslēgts", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", "0");

    const first = await createNextPkdCommissionInvoiceDraft();
    const second = await createNextPkdCommissionInvoiceDraft();
    expect(first.invoiceNumber).toBe("PKD-2026-005");
    expect(second.invoiceNumber).toBe("PKD-2026-006");
  });
});
