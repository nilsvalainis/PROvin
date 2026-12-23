/** Pilns ceļš ar izdomātu pasūtījumu un īstu (faila) krātuvi: AI teksts -> labojums -> sūtījums -> lēmums -> AI. */
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => true }));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: () => undefined }));

import { POST } from "@/app/api/admin/audit-knowledge/route";
import { recordAiDraftRevision } from "@/lib/admin-ai-field-revisions-store";
import { buildAggregateKnowledgeAiContext, recordAuditAggregateLearningFromDraft } from "@/lib/admin-ai-aggregate-knowledge";
import { invalidateKnowledgeItemsCache } from "@/lib/admin-audit-knowledge-items-store";
import { buildTrainingV2KnowledgeContext, learnFromSentReport } from "@/lib/admin-audit-knowledge-v2";
import { emptyOrderDraftWorkspace } from "@/lib/admin-order-draft-block-write-core";
import type { OrderDraftState } from "@/lib/admin-order-draft-types";
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";

const SID = "manual_order_1700000000000_tests";
const VIN = "WBA00000000TEST01";
let dir = "";

const blocks = (() => {
  const b = mergeSourceBlocksWithDefaults({}) as WorkspaceSourceBlocks;
  return {
    ...b,
    csdd: { ...b.csdd, makeModel: "BMW 520D", registrationNumber: "AB1234", fuelType: "Dīzelis" },
    auto_records: { ...b.auto_records, outvinReport: { vehicleInfo: { engineCode: "B47D20", model: "520d" } } },
  } as unknown as WorkspaceSourceBlocks;
})();

const AI_TEXT = "Turbīnas aktuators šim dzinējam ir ļoti uzticams mezgls.\n\nEGR dzesētājs mēdz sūkties, tāpēc jāvēro šķidruma līmenis.";
const FIXED = "Turbīnas aktuators šim dzinējam mēdz iesprūst pilsētas režīmā.";

function draft(text: string): OrderDraftState {
  return {
    orderEdits: { vin: VIN, customerName: "Paraudziņš Testiņš", licensePlate: "AB1234" },
    workspace: { ...emptyOrderDraftWorkspace(), sourceBlocks: blocks, tehniskoRiskuAnalize: text.split("\n\n").map((p) => `<p>${p}</p>`).join("") },
    clientReportReadyAt: "2026-12-23T09:00:00.000Z",
  } as unknown as OrderDraftState;
}
const sent = () => draft(`${FIXED}\n\nEGR dzesētājs mēdz sūkties, tāpēc jāvēro šķidruma līmenis.\n\nParaudziņam turbīna jāpārbauda siltā dzinējā pie servisa.`);

type Row = { id: string; claim: string; status: string; origin?: string; codeOwned?: boolean };
async function api(action: string, extra: object = {}) {
  const res = await POST(new Request("https://x.test/api", { method: "POST", body: JSON.stringify({ action, ...extra }) }));
  return { status: res.status, body: (await res.json()) as { items: Row[]; error?: string; used?: { approved: Row[] } | null } };
}
const list = async (status: string) => (await api("list", { status })).body.items.filter((i) => !i.codeOwned);
const aiContext = () => buildAggregateKnowledgeAiContext({ sourceBlocks: blocks, vin: VIN, sessionId: SID });

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "tr2flow-"));
  vi.stubEnv("ADMIN_ORDER_DRAFT_DIR", dir);
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("TRAINING_V2", "1");
  invalidateKnowledgeItemsCache();
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

async function aiWrites() {
  await recordAiDraftRevision({ sessionId: SID, field: "technical_risks", draft: { model: "x", promptVersion: "1", text: AI_TEXT, ts: "2026-12-23T08:00:00.000Z" } });
}

describe("AI apmācība no gala līdz galam", () => {
  it("labojums gaida, AI to nesaņem, līdz apstiprināts; «Atsaukt» to izņem", async () => {
    await aiWrites();
    expect(await learnFromSentReport({ sessionId: SID, draft: sent() })).toBe(1);
    const [c] = await list("candidate");
    expect(c).toMatchObject({ claim: FIXED, origin: "correction" });
    expect(await aiContext()).not.toContain(FIXED);

    expect((await api("approve", { id: c!.id })).status).toBe(200);
    expect(await aiContext()).toContain(FIXED);
    expect((await api("used", { sessionId: SID })).body.used!.approved.map((i) => i.claim)).toEqual([FIXED]);

    await api("restore", { id: c!.id });
    expect(await aiContext()).not.toContain(FIXED);
    expect(await list("candidate")).toHaveLength(1);
  });

  it("klienta vārds, VIN un numurzīme krātuvē nenonāk", async () => {
    await aiWrites();
    await learnFromSentReport({ sessionId: SID, draft: sent() });
    const { readFile } = await import("node:fs/promises");
    expect(await readFile(path.join(dir, "provin_audit_knowledge_items.json"), "utf8")).not.toMatch(/Paraudziņ|WBA0|AB1234/);
  });

  it("melnraksta saglabāšana nemāca neko - tikai sūtījums", async () => {
    await recordAuditAggregateLearningFromDraft(sent());
    expect(await list("all")).toEqual([]);
    expect((await readdir(dir)).length).toBe(0);
  });

  it("pretrunu kodam apstiprināt vai ielabot nevar", async () => {
    await aiWrites();
    await learnFromSentReport({ sessionId: SID, draft: sent() });
    const [c] = await list("candidate");
    const bad = await api("approve", { id: c!.id, claim: "Turbīnas nomaiņa maksā 900 €." });
    expect(bad.status).toBe(422);
    expect(bad.body.error).toMatch(/EUR/);
    expect(await list("candidate")).toHaveLength(1);
    expect((await api("restore", { id: "ki_owner_n57_conrod_bearings" })).status).toBe(409);
  });

  it("bojāta krātuve: AI raksta bez iemācītā, sūtījums netiek apturēts, panelis pasaka, ka nav saglabāts", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await writeFile(path.join(dir, "provin_audit_knowledge_items.json"), "{pusē");
    expect(await buildTrainingV2KnowledgeContext({ sourceBlocks: blocks, vin: VIN, sessionId: SID })).toBe("");
    expect(await learnFromSentReport({ sessionId: SID, draft: sent() })).toBe(0);
    const r = await api("approve", { id: "ki_x" });
    expect(r.status).toBe(503);
    expect(r.body.error).toMatch(/nekas nav saglabāts/);
  });

  it("vecās atskaites nolasa pa reizei un bez AI; nenosūtītās - ne", async () => {
    await writeFile(path.join(dir, `${SID}.json`), JSON.stringify(sent()));
    await writeFile(path.join(dir, "manual_order_1700000000001_testu.json"), JSON.stringify({ ...sent(), clientReportReadyAt: null }));
    const r1 = (await api("backfill")).body as unknown as { recorded: number };
    expect(r1.recorded).toBe(1);
    const n = (await list("candidate")).length;
    expect(n).toBeGreaterThan(0);
    await api("backfill");
    expect(await list("candidate")).toHaveLength(n);
  });

  it("karogs izslēgts: nekas netiek mācīts un «used» neko nelasa", async () => {
    vi.stubEnv("TRAINING_V2", "");
    expect(await learnFromSentReport({ sessionId: SID, draft: sent() })).toBe(0);
    expect((await api("used", { sessionId: SID })).body.used).toBeNull();
    expect((await api("pause", { paused: true })).status).toBe(400);
    expect(await readdir(dir)).toEqual([]);
  });
});
