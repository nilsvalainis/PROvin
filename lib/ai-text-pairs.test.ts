/**
 * 29.12 (Nils, izmērāmība): AI teksts ģenerēšanas brīdī + nosūtītais teksts -> pāri; glabā pēdējos 200 pasūtījumus.
 */
import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  AI_TEXT_PAIRS_MAX_SESSIONS,
  buildAiTextPairs,
  buildGeneratedRecord,
  buildSentRecord,
  pairFieldKeyFromScope,
  pairRecordFileName,
  parsePairRecord,
  sessionsToPrune,
} from "@/lib/ai-text-pairs";

vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => h.admin }));
const h = vi.hoisted(() => ({ admin: true }));

const at = (iso: string) => new Date(iso);

describe("ai-text-pairs: ieraksti un pāri", () => {
  it("FlashMax scope -> nosūtītā snapshot lauka id", () => {
    expect(pairFieldKeyFromScope("summary")).toBe("summary");
    expect(pairFieldKeyFromScope("source_comment:auto_records")).toBe("source:auto_records");
    expect(pairFieldKeyFromScope("source_comment:auto_records:oilChangeIntervalNotes")).toBe("source:auto_records:oilChangeIntervalNotes");
    expect(pairFieldKeyFromScope("source_comment:citi_avoti:s1")).toBe("source:citi_avoti:1");
    expect(pairFieldKeyFromScope("listing_photo")).toBe("listing:photoAnalysis");
    expect(pairFieldKeyFromScope("listing_seller")).toBe("seller");
  });

  it("pāris: pēdējais ģenerētais pirms sūtīšanas pret nosūtīto; dīlera darbam AI posms (pirms Opus) uzvar", () => {
    const sid = "cs_test_pairs_1";
    const recs = [
      buildGeneratedRecord({ sessionId: sid, field: "summary", source: "flashmax", stage: "ai", text: "Pirmā versija.", now: at("2026-12-29T10:00:00Z") }),
      buildGeneratedRecord({ sessionId: sid, field: "summary", source: "flashmax", stage: "ai", text: "Otrā versija.", now: at("2026-12-29T11:00:00Z") }),
      buildGeneratedRecord({ sessionId: sid, field: "source:auto_records", source: "dealer_job", stage: "ai", text: "Gemini teksts.", now: at("2026-12-29T09:00:00Z") }),
      buildGeneratedRecord({ sessionId: sid, field: "source:auto_records", source: "dealer_job", stage: "review", text: "Pēc Opus.", now: at("2026-12-29T09:00:00Z") }),
      buildSentRecord({ sessionId: sid, reportKind: "audits", fields: { summary: "Nila versija.", "source:auto_records": "Gemini   teksts." }, now: at("2026-12-29T12:00:00Z") }),
      buildGeneratedRecord({ sessionId: sid, field: "summary", source: "flashmax", stage: "ai", text: "Pēc sūtīšanas.", now: at("2026-12-29T13:00:00Z") }),
    ].filter((r) => r != null);
    const pairs = buildAiTextPairs(recs);
    expect(pairs.find((p) => p.field === "summary")).toMatchObject({ generated: "Otrā versija.", sent: "Nila versija.", unchanged: false });
    expect(pairs.find((p) => p.field === "source:auto_records")).toMatchObject({ generated: "Gemini teksts.", unchanged: true });
  });

  it("e-pasti / tālruņi netiek glabāti; tukšs teksts - nav ieraksta; JSON atpakaļ nemainās", () => {
    const g = buildGeneratedRecord({ sessionId: "cs_x", field: "summary", source: "flashmax", stage: "ai", text: "Zvaniet 29123456 vai klients@example.lv." });
    expect(g?.text).toBe("Zvaniet [tālrunis] vai [e-pasts].");
    expect(buildGeneratedRecord({ sessionId: "cs_x", field: "summary", source: "flashmax", stage: "ai", text: "  " })).toBeNull();
    expect(buildSentRecord({ sessionId: "cs_x", reportKind: "audits", fields: { a: "" } })).toBeNull();
    expect(parsePairRecord(JSON.parse(JSON.stringify(g)))).toEqual(g);
    expect(pairRecordFileName(g!)).toMatch(/^\d{8}T\d{9}Z-gen-flashmax-ai-summary\.json$/);
  });

  it("glabā pēdējos 200 pasūtījumus", () => {
    const m = new Map<string, string>();
    for (let i = 0; i < 205; i++) m.set(`cs_${i}`, `20261229T${String(100000000 + i).padStart(9, "0")}Z`);
    const victims = sessionsToPrune(m);
    expect(AI_TEXT_PAIRS_MAX_SESSIONS).toBe(200);
    expect(victims).toHaveLength(5);
    expect(victims).toContain("cs_0");
    expect(victims).not.toContain("cs_204");
  });
});

describe("ai-text-pairs krātuve + GET maršruts (lokālā mape, bez Blob)", () => {
  let dir = "";
  const env = { ...process.env };
  beforeAll(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "ai-pairs-"));
    process.env.ADMIN_ORDER_DRAFT_DIR = dir;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.ADMIN_ORDER_DRAFT_BLOB_TOKEN;
  });
  afterAll(async () => {
    process.env = env;
    await fs.rm(dir, { recursive: true, force: true });
  });

  it("raksta, lasa, dod pārus; maršruts tikai adminam", async () => {
    const { writeAiTextPairRecord, readAiTextPairRecords } = await import("@/lib/ai-text-pairs-store");
    const sid = "cs_test_store_1";
    await writeAiTextPairRecord(buildGeneratedRecord({ sessionId: sid, field: "summary", source: "flashmax", stage: "ai", text: "AI.", now: at("2026-12-29T10:00:00Z") }));
    await writeAiTextPairRecord(buildSentRecord({ sessionId: sid, reportKind: "audits", fields: { summary: "Nils." }, now: at("2026-12-29T11:00:00Z") }));
    expect((await readAiTextPairRecords(sid)).map((r) => r.kind)).toEqual(["generated", "sent"]);
    // Nedrošs ID netiek rakstīts.
    await writeAiTextPairRecord(buildGeneratedRecord({ sessionId: "../x", field: "summary", source: "flashmax", stage: "ai", text: "x" }));
    expect(await readAiTextPairRecords("../x")).toEqual([]);

    const { GET } = await import("@/app/api/admin/ai/text-pairs/route");
    const one = await (await GET(new Request(`http://x/api/admin/ai/text-pairs?sessionId=${sid}`))).json();
    expect(one.pairs).toEqual([expect.objectContaining({ field: "summary", generated: "AI.", sent: "Nils." })]);
    const all = await (await GET(new Request("http://x/api/admin/ai/text-pairs?since=2026-12-01"))).json();
    expect(all.sessions.map((s: { sessionId: string }) => s.sessionId)).toContain(sid);
    h.admin = false;
    expect((await GET(new Request(`http://x/api/admin/ai/text-pairs?sessionId=${sid}`))).status).toBe(401);
    h.admin = true;
    expect((await GET(new Request("http://x/api/admin/ai/text-pairs?since=vakar"))).status).toBe(400);
  });
});
