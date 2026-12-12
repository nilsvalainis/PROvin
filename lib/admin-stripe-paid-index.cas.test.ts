import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminOrderRow } from "@/lib/admin-orders";

vi.mock("server-only", () => ({}));

type StoredBlob = { body: string; etag: string };

const state = vi.hoisted(() => ({
  blobs: new Map<string, StoredBlob>(),
  seq: 0,
  injectConcurrentWebhookOnFirstPut: null as null | (() => void),
}));

vi.mock("@vercel/blob", () => ({
  get: vi.fn(async (pathname: string) => {
    const entry = state.blobs.get(pathname);
    if (!entry) return null;
    return {
      statusCode: 200,
      stream: new Response(entry.body).body,
      blob: { etag: entry.etag },
    };
  }),
  put: vi.fn(async (pathname: string, body: string, opts: { allowOverwrite?: boolean; ifMatch?: string }) => {
    if (state.injectConcurrentWebhookOnFirstPut) {
      const hook = state.injectConcurrentWebhookOnFirstPut;
      state.injectConcurrentWebhookOnFirstPut = null;
      hook();
    }
    const existing = state.blobs.get(pathname);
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
    state.seq += 1;
    const etag = `"idx-${state.seq}"`;
    state.blobs.set(pathname, { body, etag });
    return { pathname, etag };
  }),
}));

vi.mock("@/lib/admin-order-draft-store", () => ({
  getOrderDraftBlobConfig: () => ({ token: "tok-test", prefix: "admin-order-drafts/" }),
  getOrderDraftStorageDir: () => null,
}));

vi.mock("@/lib/admin-stripe-cache", () => ({
  invalidateStripePaidListCache: vi.fn(),
}));

import { mergeAndWriteStripePaidIndex, readStripePaidIndex } from "@/lib/admin-stripe-paid-index";

function row(id: string, created: number): AdminOrderRow {
  return {
    id,
    created,
    amountTotal: 3999,
    currency: "EUR",
    paymentStatus: "paid",
    customerEmail: "buyer@example.com",
    vin: "ZZ999-9",
  };
}

describe("mergeAndWriteStripePaidIndex (CC-004 / P1-4)", () => {
  beforeEach(() => {
    state.blobs.clear();
    state.seq = 0;
    state.injectConcurrentWebhookOnFirstPut = null;
  });

  it("CAS atkārtojumā saglabā jaunu webhook ierakstu, kas ienāca Stripe atsvaidzināšanas vidū", async () => {
    const nowUnix = 1_800_000_000;
    const key = "admin-order-drafts/admin-stripe-paid-index.json";
    state.blobs.set(key, {
      body: JSON.stringify({
        version: 1,
        updatedAt: new Date(nowUnix * 1000).toISOString(),
        rows: [row("cs_old", nowUnix - 3600)],
      }),
      etag: '"idx-0"',
    });

    // Simulējam webhook upsert tieši pirms refresh pirmā put() mēģinājuma.
    state.injectConcurrentWebhookOnFirstPut = () => {
      state.blobs.set(key, {
        body: JSON.stringify({
          version: 1,
          updatedAt: new Date((nowUnix + 1) * 1000).toISOString(),
          rows: [row("cs_webhook_new", nowUnix - 5), row("cs_old", nowUnix - 3600)],
        }),
        etag: '"idx-webhook"',
      });
    };

    const merged = await mergeAndWriteStripePaidIndex([row("cs_old", nowUnix - 3600)], nowUnix);
    expect(merged.map((r) => r.id)).toEqual(["cs_webhook_new", "cs_old"]);

    const persisted = await readStripePaidIndex();
    expect(persisted?.rows.map((r) => r.id)).toEqual(["cs_webhook_new", "cs_old"]);
  });
});
