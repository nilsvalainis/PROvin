/**
 * e) `PATCH /api/admin/order-draft`: avota bloka lauku notīra ar `null`; izlaists lauks un "" veco vērtību atstāj
 * (kā līdz šim), bet par "" atbilde to skaidri pasaka.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const blobs = new Map<string, string>();
vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (pathname: string, body: string) => {
    blobs.set(pathname, body);
    return { pathname, etag: `"${blobs.size}-${body.length}"` };
  }),
  list: vi.fn(async ({ prefix }: { prefix: string }) => ({
    blobs: [...blobs.entries()].filter(([k]) => k.startsWith(prefix)).map(([pathname, b]) => ({ pathname, size: b.length, uploadedAt: new Date() })),
    hasMore: false,
  })),
  del: vi.fn(async () => undefined),
  get: vi.fn(async (pathname: string) => {
    const body = blobs.get(pathname);
    return body === undefined ? null : { statusCode: 200, stream: new Response(body).body, blob: { etag: `"${body.length}"` } };
  }),
}));
vi.mock("next/server", async (orig) => ({ ...((await orig()) as object), after: () => undefined }));
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => ({ ok: true }) }));
vi.mock("@/lib/admin-stripe-cache", () => ({ getStripeCheckoutSessionMeta: async () => ({ checkoutLine: "audit" }) }));
vi.mock("@/lib/admin-orders", () => ({ getCheckoutSessionDetail: async () => null }));
vi.mock("@/lib/admin-dashboard-draft-index", () => ({
  dashboardDraftEntryFromOrderEdits: () => ({}),
  upsertDashboardDraftIndexEntry: async () => undefined,
}));
vi.mock("@/lib/admin-ai-historical-context", () => ({ invalidateHistoricalReportsIndexCache: () => undefined }));
vi.mock("@/lib/admin-ai-order-context", () => ({ invalidateAiOrderContextCache: () => undefined }));
vi.mock("@/lib/admin-ai-aggregate-knowledge", () => ({
  recordAuditAggregateLearningFromDraft: async () => undefined,
  invalidateAuditLearningsCache: () => undefined,
}));

import { PATCH } from "@/app/api/admin/order-draft/route";
import { invalidateOrderDraftCache } from "@/lib/admin-order-draft-cache";
import { listOrderDraftRevisions, patchOrderDraft, readOrderDraftUncached } from "@/lib/admin-order-draft-store";
import { resetBlobRevisionThrottleForTests } from "@/lib/admin-order-draft-revisions-blob";
import type { OrderDraftWorkspaceBody } from "@/lib/admin-order-draft-types";
import { mergePdfVisibility } from "@/lib/pdf-visibility";
import { createDefaultSourceBlocks, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";

const SID = "cs_test_api_null_clear";

async function api(workspace: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const res = await PATCH(
    new Request("http://localhost/api/admin/order-draft", { method: "PATCH", body: JSON.stringify({ sessionId: SID, workspace, ...extra }) }),
  );
  invalidateOrderDraftCache(SID);
  const d = await readOrderDraftUncached(SID);
  return { status: res.status, json: (await res.json()) as Record<string, unknown>, ws: d!.workspace!, blocks: d!.workspace!.sourceBlocks as WorkspaceSourceBlocks };
}

beforeEach(async () => {
  blobs.clear();
  resetBlobRevisionThrottleForTests();
  invalidateOrderDraftCache(SID);
  vi.stubEnv("ADMIN_ORDER_DRAFT_BLOB_PREFIX", "admin-order-drafts/");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_test_fake");
  vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", "off");
  vi.stubEnv("VERCEL", "");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  const blocks = createDefaultSourceBlocks();
  blocks.csdd = { ...blocks.csdd, makeModel: "AUDI A4", comments: "CSDD komentārs" };
  blocks.autodna = { ...blocks.autodna, comments: "AutoDNA komentārs" };
  await patchOrderDraft(SID, {
    workspace: { sourceBlocks: blocks, iriss: "Kopsavilkums", apskatesPlāns: "", tehniskoRiskuAnalize: "Riski", cenasAtbilstiba: "", previewConfirmed: false } as OrderDraftWorkspaceBody,
  });
});

describe("avota bloka lauks caur API", () => {
  it("null notīra tikai šo lauku; pārējie lauki, bloki un teksti paliek; vecā versija atjaunojama", async () => {
    const r = await api({ sourceBlocks: { csdd: { comments: null } } });
    expect(r.status).toBe(200);
    expect(r.blocks.csdd).toMatchObject({ comments: "", makeModel: "AUDI A4" });
    expect(r.blocks.autodna.comments).toBe("AutoDNA komentārs");
    expect(r.ws).toMatchObject({ iriss: "Kopsavilkums", tehniskoRiskuAnalize: "Riski" });
    expect((await listOrderDraftRevisions(SID, 10)).length).toBe(1);
  });

  it("pilns bloks ar null un citu labojumu + revīzija: abi stājas spēkā", async () => {
    const cur = (await readOrderDraftUncached(SID))!.workspace!.sourceBlocks as WorkspaceSourceBlocks;
    const r = await api({ sourceBlocks: { ...cur, csdd: { ...cur.csdd, comments: null, makeModel: "AUDI A6" } } }, { expectedWorkspaceRevision: 1 });
    expect(r.status).toBe(200);
    expect(r.blocks.csdd).toMatchObject({ comments: "", makeModel: "AUDI A6" });
  });

  it("daļējs PATCH neatiestata saglabātos PDF iestatījumus", async () => {
    const cur = (await readOrderDraftUncached(SID))!.workspace!;
    const vis = mergePdfVisibility(undefined);
    const key = Object.keys(vis).find((k) => typeof vis[k as keyof typeof vis] === "boolean") as keyof typeof vis;
    await api({ ...cur, pdfVisibility: { ...vis, [key]: !vis[key] } });
    const r = await api({ sourceBlocks: { csdd: { comments: null } } });
    expect(r.ws.pdfVisibility![key]).toBe(!vis[key]);
  });

  it("null notīra arī kopsavilkuma tekstu ar revīziju", async () => {
    const r = await api({ sourceBlocks: {}, iriss: null }, { expectedWorkspaceRevision: 1 });
    expect(r.ws).toMatchObject({ iriss: "", tehniskoRiskuAnalize: "Riski" });
  });

  it("\"\" un izlaists lauks: saderīgi ar iepriekšējo - vērtība paliek, atbilde nosauc nenotīrīto", async () => {
    const empty = await api({ sourceBlocks: { autodna: { comments: "" } } });
    expect(empty.blocks.autodna.comments).toBe("AutoDNA komentārs");
    expect(empty.json.notCleared).toEqual(["autodna.comments"]);
    const omitted = await api({ sourceBlocks: { autodna: {} } });
    expect(omitted.blocks.autodna.comments).toBe("AutoDNA komentārs");
    expect(omitted.json.notCleared).toBeUndefined();
  });

  it("null nezināmam laukam vai blokam neko nemaina", async () => {
    const r = await api({ sourceBlocks: { csdd: { nezinams: null }, nav_tada: { comments: null } } });
    expect(r.status).toBe(200);
    expect(r.blocks.csdd.comments).toBe("CSDD komentārs");
  });
});
