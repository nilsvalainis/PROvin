import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const state: { peek: Record<string, unknown> | null; doc: Record<string, unknown> | null; key: boolean } = { peek: null, doc: null, key: true };
vi.mock("@/lib/listing-peek-store", async (o) => ({ ...(await o<object>()), getListingPeekById: vi.fn(async () => state.peek) }));
vi.mock("@/lib/quick-eval-store", async (o) => ({
  ...(await o<object>()),
  readQuickEval: vi.fn(async () => state.doc),
  updateQuickEval: vi.fn(async (_id: string, fn: (d: unknown) => unknown) => (state.doc = (await fn(state.doc)) as Record<string, unknown>)),
}));
vi.mock("@/lib/admin-ai-dispatch", async (o) => ({ ...(await o<object>()), hasAnyAdminAiProviderKey: () => state.key, adminGenerateJsonText: vi.fn(async () => '{"comment":"Apskatē pievērs uzmanību virsbūvei un bremzēm."}') }));
vi.mock("@/lib/messages/message-templates-store", async (o) => ({ ...(await o<object>()), readMessageTemplatesDoc: vi.fn(async () => null) }));

import { adminGenerateJsonText } from "@/lib/admin-ai-dispatch";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { autoQuickEvalComment } from "@/lib/quick-eval-summary-server";

const at = "2026-12-31T10:00:00Z";
const doc = (csdd: "ok" | "error", summary: object = {}) => ({
  version: 1, peekId: "p", vin: "WVWZZZ3CZJE123456", createdAt: at, updatedAt: at, summary,
  sourceBlocks: mergeSourceBlocksWithDefaults((csdd === "ok" ? { csdd: { makeModel: "VW Passat", registrationNumber: "AB1234" } } : {}) as never),
  seed: { at, parts: { csdd } },
  vinScan: { at, indicators: [] },
});
const comment = () => (state.doc?.summary as { comment?: { text: string; source: string } }).comment;

describe("komentārs pēc avotu ielases", () => {
  beforeEach(() => {
    state.peek = { id: "p", email: "a@example.test", phone: "", listingUrl: "", vin: "WVWZZZ3CZJE123456", createdAt: at, status: "in_progress" };
    state.doc = doc("ok");
    state.key = true;
    vi.mocked(adminGenerateJsonText).mockClear();
  });

  it("saglabā melnrakstu, klientam neko nesūta", async () => {
    expect(await autoQuickEvalComment("p")).toBe("saved");
    expect(comment()).toMatchObject({ source: "ai" });
    expect(comment()!.text).toContain("Apskatē pievērs uzmanību virsbūvei un bremzēm.");
    expect(state.peek).not.toHaveProperty("commentSentAt");
  });

  it("bez CSDD datiem neģenerē", async () => {
    state.doc = doc("error");
    expect(await autoQuickEvalComment("p")).toBe("skipped");
    expect(adminGenerateJsonText).not.toHaveBeenCalled();
  });

  it.each([
    ["nosūtīts", () => (state.peek!.commentSentAt = at)],
    ["noraidīts", () => (state.peek!.status = "rejected")],
    ["ir asistenta melnraksts", () => Object.assign(state.peek!, { commentDraft: "Mans teksts.", commentDraftAt: at })],
    ["ir savs teksts", () => (state.doc = doc("ok", { comment: { text: "Mans teksts.", source: "manual", at } }))],
    ["sludinājums izņemts", () => (state.doc = doc("ok", { listingRemoved: true }))],
    ["nav AI atslēgas", () => (state.key = false)],
  ])("izlaiž: %s", async (_n, prep) => {
    prep();
    expect(await autoQuickEvalComment("p")).toBe("skipped");
    expect(adminGenerateJsonText).not.toHaveBeenCalled();
  });

  it("kamēr AI raksta, operators sāka pats - viņa teksts paliek", async () => {
    vi.mocked(adminGenerateJsonText).mockImplementationOnce(async () => {
      state.doc = doc("ok", { comment: { text: "Operatora teksts.", source: "manual", at } });
      return '{"comment":"AI teksts par bremzēm."}';
    });
    await autoQuickEvalComment("p");
    expect(comment()!.text).toBe("Operatora teksts.");
  });
});
