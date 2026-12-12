import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type StoredBlob = { body: string; etag: string };
type PutRecord = { pathname: string; allowOverwrite?: boolean; ifMatch?: string };

const blobState = vi.hoisted(() => ({
  blobs: new Map<string, StoredBlob>(),
  seq: 0,
  puts: [] as PutRecord[],
  createConflicts: new Map<string, number>(),
}));

vi.mock("@vercel/blob", () => ({
  BlobNotFoundError: class BlobNotFoundError extends Error {
    constructor(message = "not found") {
      super(message);
      this.name = "BlobNotFoundError";
    }
  },
  get: vi.fn(async (pathname: string) => {
    const entry = blobState.blobs.get(pathname);
    if (!entry) return null;
    return {
      statusCode: 200,
      stream: new Response(entry.body).body,
      blob: { etag: entry.etag },
    };
  }),
  put: vi.fn(async (pathname: string, body: string, opts: { allowOverwrite?: boolean; ifMatch?: string }) => {
    blobState.puts.push({ pathname, allowOverwrite: opts.allowOverwrite, ifMatch: opts.ifMatch });
    const existing = blobState.blobs.get(pathname);
    if (opts.allowOverwrite === false && existing) {
      blobState.createConflicts.set(pathname, (blobState.createConflicts.get(pathname) ?? 0) + 1);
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
    const etag = `"v-${blobState.seq}"`;
    blobState.blobs.set(pathname, { body, etag });
    return { pathname, etag };
  }),
  del: vi.fn(async (pathname: string) => {
    blobState.blobs.delete(pathname);
  }),
  list: vi.fn(async () => ({ blobs: [], hasMore: false })),
}));

vi.mock("@/lib/admin-order-draft-store", () => ({
  getOrderDraftBlobConfig: () => ({ token: "tok-test", prefix: "admin-order-drafts/" }),
  getOrderDraftStorageDir: () => null,
  isSafeOrderDraftSessionId: (id: string) => /^[A-Za-z0-9_-]{3,80}$/.test(id),
  readOrderDraft: vi.fn(async () => ({
    workspace: {
      sourceBlocks: {
        csdd: { makeModel: "AUDI A6", registry: { data: { make: "AUDI", year: "2018" } } },
      },
    },
  })),
}));

import { createBgJobInStore } from "@/lib/admin-bg-jobs-core";
import { adminBgJobStore } from "@/lib/admin-bg-jobs-store";
import { updateAuctionArchiveOffer } from "@/lib/auction-archive-offer-store";
import type { AuctionArchiveOfferDoc } from "@/lib/auction-archive-offer";
import { createJsonDocStore } from "@/lib/b2b-json-doc-store";
import { updateB2bCreditWallet } from "@/lib/b2b-partner-credit-store";
import { updateCsddPaidAutoJob } from "@/lib/csdd-paid-auto-store";
import { recordDealerCoverageForSession } from "@/lib/dealer-coverage-store";
import { claimDealerDataJobRun } from "@/lib/dealer-data-job-store";
import { mutateLogisticsJsonFile } from "@/lib/iriss-logistics-store";
import { recordDealerSendOnServer } from "@/lib/order-client-marks-store";

function expectCreateIfAbsentRace(pathname: string): void {
  const putsForKey = blobState.puts.filter((p) => p.pathname === pathname);
  expect(putsForKey.length).toBeGreaterThanOrEqual(2);
  expect(putsForKey[0]?.allowOverwrite).toBe(false);
  expect(putsForKey[0]?.ifMatch).toBeUndefined();
  expect(putsForKey[1]?.allowOverwrite).toBe(false);
  expect(putsForKey[1]?.ifMatch).toBeUndefined();
  expect(blobState.createConflicts.get(pathname) ?? 0).toBeGreaterThanOrEqual(1);
  expect(putsForKey.some((p) => p.allowOverwrite === true && !p.ifMatch)).toBe(false);
}

describe("putBlobBodyIfMatch create-if-absent (seen: true) visos 9 izsaucējos", () => {
  beforeEach(() => {
    blobState.blobs.clear();
    blobState.seq = 0;
    blobState.puts = [];
    blobState.createConflicts.clear();
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "tok-test");
    vi.stubEnv("ADMIN_ORDER_DRAFT_BLOB_PREFIX", "admin-order-drafts/");
    vi.stubEnv("ADMIN_IRISS_LOGISTICS_DIR", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("1. lib/iriss-logistics-store.ts: pirmā rakstīšana lieto allowOverwrite: false un paralēlie CAS saglabā abus ierakstus", async () => {
    const mutate = (tag: string) =>
      mutateLogisticsJsonFile<string[]>("test-create-if-absent.json", (cur) => {
        const list = Array.isArray((cur as { items?: unknown } | null)?.items)
          ? ((cur as { items: string[] }).items)
          : [];
        const next = [...list, tag];
        return { next: { items: next }, result: next };
      });

    await Promise.all([mutate("a"), mutate("b")]);

    const key = "iriss-logistics/test-create-if-absent.json";
    expectCreateIfAbsentRace(key);
    const saved = JSON.parse(blobState.blobs.get(key)!.body) as { items: string[] };
    expect(new Set(saved.items)).toEqual(new Set(["a", "b"]));
  });

  it("2. lib/dealer-data-job-store.ts: paralēli pirmie claimDealerDataJobRun lieto allowOverwrite: false un uzvar tikai viens", async () => {
    const [a, b] = await Promise.all([
      claimDealerDataJobRun({ sessionId: "cs_dj_1", vin: "ZZ999-9", runId: "run_1", trigger: "cron" }),
      claimDealerDataJobRun({ sessionId: "cs_dj_1", vin: "ZZ999-9", runId: "run_2", trigger: "webhook" }),
    ]);

    const key = "admin-order-drafts/dealer-data-jobs/cs_dj_1.json";
    expectCreateIfAbsentRace(key);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    const saved = JSON.parse(blobState.blobs.get(key)!.body) as { attempts: number };
    expect(saved.attempts).toBe(1);
  });

  it("3. lib/dealer-coverage-store.ts: paralēli pirmie ieraksti lieto allowOverwrite: false un abi tiek pieskaitīti", async () => {
    const [a, b] = await Promise.all([
      recordDealerCoverageForSession({ sessionId: "cs_cov_1", source: "oneauto", hasData: true, vin: "" }),
      recordDealerCoverageForSession({ sessionId: "cs_cov_2", source: "oneauto", hasData: false, vin: "" }),
    ]);

    const key = "admin-order-drafts/dealer_coverage/aggregate.json";
    expectCreateIfAbsentRace(key);
    expect(a).toBe(true);
    expect(b).toBe(true);
    const saved = JSON.parse(blobState.blobs.get(key)!.body) as { counts: Record<string, [number, number]> };
    expect(saved.counts["Audi|all|oneauto"]).toEqual([1, 2]);
  });

  it("4. lib/csdd-paid-auto-store.ts: paralēli pirmie updateCsddPaidAutoJob lieto allowOverwrite: false un otrais nepārraksta pirmo", async () => {
    const createdAt = "2026-12-04T10:00:00.000Z";
    const [a, b] = await Promise.all([
      updateCsddPaidAutoJob("cs_csdd_1", (cur) => {
        if (cur) return null;
        return {
          sessionId: "cs_csdd_1",
          plate: "ZZ999-9",
          state: "queued",
          createdAt,
          updatedAt: createdAt,
          attempts: 1,
        };
      }),
      updateCsddPaidAutoJob("cs_csdd_1", (cur) => {
        if (cur) return null;
        return {
          sessionId: "cs_csdd_1",
          plate: "ZZ999-9",
          state: "queued",
          createdAt,
          updatedAt: createdAt,
          attempts: 2,
        };
      }),
    ]);

    const key = "admin-order-drafts/csdd_paid_auto/cs_csdd_1.json";
    expectCreateIfAbsentRace(key);
    expect([a.changed, b.changed].filter(Boolean)).toHaveLength(1);
    const saved = JSON.parse(blobState.blobs.get(key)!.body) as { plate: string };
    expect(saved.plate).toBe("ZZ999-9");
  });

  it("5. lib/b2b-partner-credit-store.ts: paralēli pirmie updateB2bCreditWallet lieto allowOverwrite: false un saglabā abas partijas", async () => {
    const partnerId = "ptr_0123456789abcdef";
    const nowIso = "2026-12-04T10:00:00.000Z";
    const expiresIso = "2027-03-04T10:00:00.000Z";
    await Promise.all([
      updateB2bCreditWallet(partnerId, (w) => ({
        wallet: {
          ...w,
          updatedAt: nowIso,
          lots: [...w.lots, { id: "lot_1", sku: "business", remaining: 5, purchasedAt: nowIso, expiresAt: expiresIso }],
        },
        value: true,
      })),
      updateB2bCreditWallet(partnerId, (w) => ({
        wallet: {
          ...w,
          updatedAt: nowIso,
          lots: [...w.lots, { id: "lot_2", sku: "dealer", remaining: 3, purchasedAt: nowIso, expiresAt: expiresIso }],
        },
        value: true,
      })),
    ]);

    const key = `b2b-partner-credits/${partnerId}.json`;
    expectCreateIfAbsentRace(key);
    const saved = JSON.parse(blobState.blobs.get(key)!.body) as { lots: Array<{ id: string; remaining: number }> };
    expect(new Set(saved.lots.map((l) => l.id))).toEqual(new Set(["lot_1", "lot_2"]));
    expect(saved.lots.reduce((sum, l) => sum + l.remaining, 0)).toBe(8);
  });

  it("6. lib/b2b-json-doc-store.ts: paralēli pirmie update lieto allowOverwrite: false un saglabā abus ierakstus", async () => {
    const docStore = createJsonDocStore<{ tags: string[] }>({
      blobPrefix: "b2b-test-docs/",
      dirName: "b2b-test-docs",
      isSafeKey: (k) => /^[a-z0-9_-]{1,40}$/.test(k),
      parse: (raw) => {
        const obj = raw as { tags?: unknown };
        return { tags: Array.isArray(obj.tags) ? obj.tags.filter((x): x is string => typeof x === "string") : [] };
      },
      empty: () => ({ tags: [] }),
    });

    await Promise.all([
      docStore.update("doc_1", (cur) => ({ next: { tags: [...cur.tags, "t1"] }, value: "t1" })),
      docStore.update("doc_1", (cur) => ({ next: { tags: [...cur.tags, "t2"] }, value: "t2" })),
    ]);

    const key = "b2b-test-docs/doc_1.json";
    expectCreateIfAbsentRace(key);
    const saved = JSON.parse(blobState.blobs.get(key)!.body) as { tags: string[] };
    expect(new Set(saved.tags)).toEqual(new Set(["t1", "t2"]));
  });

  it("7. lib/order-client-marks-store.ts: paralēli pirmie sūtījumi lieto allowOverwrite: false un saglabā abus", async () => {
    const at = "2026-12-04T10:00:00.000Z";
    await Promise.all([
      recordDealerSendOnServer("cs_ocm_1", { at, channel: "email", situation: "ready", offer: false, review: false }),
      recordDealerSendOnServer("cs_ocm_1", { at, channel: "whatsapp", situation: "ready", offer: false, review: true }),
    ]);

    const key = "admin-order-drafts/client_marks/cs_ocm_1.json";
    expectCreateIfAbsentRace(key);
    const saved = JSON.parse(blobState.blobs.get(key)!.body) as { dealerSends: unknown[] };
    expect(saved.dealerSends).toHaveLength(2);
  });

  it("8. lib/auction-archive-offer-store.ts: paralēli pirmie updateAuctionArchiveOffer lieto allowOverwrite: false un otrais redz pirmo", async () => {
    const baseDoc = (tokenHash: string): AuctionArchiveOfferDoc => ({
      sessionId: "cs_aao_1",
      status: "pending",
      tokenHash,
      createdAt: "2026-12-04T10:00:00.000Z",
      expiresAt: "2027-01-03T10:00:00.000Z",
      locale: "lv",
      channel: "email",
      paidCents: 2499,
      summary: { vin: "ZZ999-9", title: "Test Auto", auctions: [], photoCount: 0, manualSources: [] },
      photos: [],
      photosMissing: 0,
      previewIds: [],
      marks: [],
      history: [],
    });

    const [a, b] = await Promise.all([
      updateAuctionArchiveOffer("cs_aao_1", (cur) => {
        if (cur) return { result: "already_exists" as const };
        return { next: baseDoc("a".repeat(64)), result: "created" as const };
      }),
      updateAuctionArchiveOffer("cs_aao_1", (cur) => {
        if (cur) return { result: "already_exists" as const };
        return { next: baseDoc("b".repeat(64)), result: "created" as const };
      }),
    ]);

    const key = "admin-order-drafts/auction_archive_offers/cs_aao_1.json";
    expectCreateIfAbsentRace(key);
    expect([a, b].sort()).toEqual(["already_exists", "created"]);
  });

  it("9. lib/admin-bg-jobs-store.ts: paralēli pirmie createBgJobInStore lieto allowOverwrite: false un saglabā abus fona darbus", async () => {
    const nowMs = Date.parse("2026-12-04T10:00:00.000Z");
    const [a, b] = await Promise.all([
      createBgJobInStore(adminBgJobStore, "cs_bg_1", {
        id: "job_1",
        type: "test_task_a",
        label: "Darbs 1",
        input: { email: "ops@example.com", plate: "ZZ999-9" },
        contentKey: "key_1",
        maxAttempts: 2,
        allowRepeat: true,
        nowMs,
      }),
      createBgJobInStore(adminBgJobStore, "cs_bg_1", {
        id: "job_2",
        type: "test_task_b",
        label: "Darbs 2",
        input: { email: "ops@example.com", plate: "ZZ999-9" },
        contentKey: "key_2",
        maxAttempts: 2,
        allowRepeat: true,
        nowMs,
      }),
    ]);

    const key = "admin-order-drafts/admin-bg-jobs/cs_bg_1.json";
    expectCreateIfAbsentRace(key);
    expect(a.kind).toBe("created");
    expect(b.kind).toBe("created");
    const saved = JSON.parse(blobState.blobs.get(key)!.body) as { jobs: Array<{ id: string }> };
    expect(new Set(saved.jobs.map((j) => j.id))).toEqual(new Set(["job_1", "job_2"]));
  });
});
