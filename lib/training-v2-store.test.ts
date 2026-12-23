import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KnowledgeItem } from "@/lib/admin-audit-knowledge-items-types";

const blob = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), del: vi.fn(), list: vi.fn(), head: vi.fn() }));
vi.mock("@vercel/blob", () => blob);

import {
  invalidateKnowledgeItemsCache,
  listKnowledgeItemsFromStore,
  reviewKnowledgeItem,
  saveCandidateKnowledgeItems,
} from "@/lib/admin-audit-knowledge-items-store";

let dir = "";
const T = "2026-12-23T08:00:00.000Z";

function cand(claim: string, session: string, id = `ki_${session}`): KnowledgeItem {
  return {
    id,
    aggregate: "B47D20",
    claim,
    status: "candidate",
    sources: [{ type: "report", ref: session }],
    fromOrders: [session],
    seenCount: 1,
    createdAt: T,
    updatedAt: T,
    history: [{ at: T, action: "create", claim }],
  };
}
const CLAIM = "Turbīnas aktuators šim dzinējam mēdz iesprūst, ja auto brauc tikai īsus gabalus.";

beforeEach(async () => {
  vi.clearAllMocks();
  dir = await mkdtemp(path.join(os.tmpdir(), "tr2-"));
  vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", dir);
  vi.stubEnv("VERCEL", "");
  invalidateKnowledgeItemsCache();
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

describe("zināšanu krātuve", () => {
  it("dzēsts ieraksts neatgriežas, kad to pašu atskaiti nolasa vēlreiz", async () => {
    const [a] = await saveCandidateKnowledgeItems([cand(CLAIM, "cs_test_a1")]);
    await reviewKnowledgeItem(a!.id, "delete", { by: "admin" });
    await saveCandidateKnowledgeItems([cand(CLAIM, "cs_test_a1", "ki_new")]);
    expect((await listKnowledgeItemsFromStore("candidate")).map((i) => i.claim)).toEqual([]);
  });

  it("izlabots ieraksts nerada veco teikumu no jauna", async () => {
    const [a] = await saveCandidateKnowledgeItems([cand(CLAIM, "cs_test_a1")]);
    await reviewKnowledgeItem(a!.id, "approve", { by: "admin", claim: "Turbīnas aktuators mēdz iesprūst pilsētas režīmā." });
    await saveCandidateKnowledgeItems([cand(CLAIM, "cs_test_b2", "ki_new")]);
    expect(await listKnowledgeItemsFromStore("candidate")).toEqual([]);
  });

  it("tā pati atskaite skaitās vienreiz, cik reižu to nesaglabātu", async () => {
    await saveCandidateKnowledgeItems([cand(CLAIM, "cs_test_a1")]);
    await saveCandidateKnowledgeItems([cand(CLAIM, "cs_test_a1", "ki_2")]);
    const [i] = await saveCandidateKnowledgeItems([cand(CLAIM, "cs_test_a1", "ki_3")]);
    expect(i!.seenCount).toBe(1);
  });

  it("bojāts fails nekļūst par tukšu bāzi - raksts apstājas, dati paliek", async () => {
    const fp = path.join(dir, "provin_audit_knowledge_items.json");
    await writeFile(fp, '{"version":1,"items":{"ki_x":{"id":"ki_');
    await expect(saveCandidateKnowledgeItems([cand(CLAIM, "cs_test_a1")])).rejects.toThrow();
    expect(await readFile(fp, "utf8")).toContain("ki_x");
  });

  it("Blob lasīšanas kļūda: neko nepārraksta", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_fake_fake");
    vi.stubEnv("ADMIN_ORDER_DRAFT_BLOB_PREFIX", "test-drafts/");
    blob.get.mockRejectedValue(new Error("Vercel Blob: 503"));
    await expect(saveCandidateKnowledgeItems([cand(CLAIM, "cs_test_a1")])).rejects.toThrow();
    expect(blob.put).not.toHaveBeenCalled();
  });

  it("ja lēmumu neizdodas saglabāt, tas nav «apstiprināts»", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_fake_fake");
    vi.stubEnv("ADMIN_ORDER_DRAFT_BLOB_PREFIX", "test-drafts/");
    vi.stubEnv("VERCEL", "1");
    const doc = { version: 1, updatedAt: T, items: { ki_a: cand(CLAIM, "cs_test_a1", "ki_a") } };
    blob.get.mockImplementation(async () => ({ statusCode: 200, stream: new Response(JSON.stringify(doc)).body, blob: { etag: '"e1"' } }));
    blob.put.mockRejectedValue(new Error("Vercel Blob: 500"));
    await expect(reviewKnowledgeItem("ki_a", "approve", { by: "admin" })).rejects.toThrow();
  });

  it("divi lēmumi vienlaikus: abi paliek", async () => {
    await saveCandidateKnowledgeItems([cand(CLAIM, "cs_test_a1", "ki_a"), cand("EGR dzesētājs šim dzinējam mēdz sūkties un prasa pārbaudi.", "cs_test_a1", "ki_b")]);
    await Promise.all([reviewKnowledgeItem("ki_a", "approve", {}), reviewKnowledgeItem("ki_b", "reject", { reason: "nav taisnība" })]);
    invalidateKnowledgeItemsCache();
    expect((await listKnowledgeItemsFromStore("approved")).map((i) => i.id)).toContain("ki_a");
    expect((await listKnowledgeItemsFromStore("rejected")).map((i) => i.id)).toEqual(["ki_b"]);
  });
});
