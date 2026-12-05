/**
 * Admin / CTR JSON ķermeņa griesti (413, bez reāla tīkla vai maksas API).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  REQUEST_BODY_LIMIT_ADMIN_MANUAL_ORDER_JSON_BYTES,
  REQUEST_BODY_LIMIT_ADMIN_ORDER_DRAFT_PATCH_BYTES,
  REQUEST_BODY_LIMIT_AI_ANALYZE_JSON_BYTES,
  REQUEST_BODY_LIMIT_CTR_INGEST_JSON_BYTES,
} from "@/lib/read-request-body-limited";

const CTR_TOKEN = "c".repeat(32);

vi.mock("@/lib/admin-ai-polish-lv", () => ({
  getGroqApiKeyFromEnv: () => "sk-test",
  analyzeListingPasteForSalesContextWithGroq: async () => "analīze ok",
}));
vi.mock("@/lib/checkthisreg-ingest", () => ({
  receiveCtrDocumentChunk: vi.fn(async () => ({ status: "ok" })),
  finalizeCtrIngest: vi.fn(async () => ({ status: "ok" })),
  retryCtrPending: vi.fn(async () => ({ status: "ok" })),
}));

describe("admin un CTR JSON limits (413)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("ai/analyze: pārāk liels JSON", async () => {
    vi.doMock("@/lib/admin-auth", () => ({ getAdminSession: async () => true }));
    const { POST } = await import("@/app/api/ai/analyze/route");
    const fat = "x".repeat(REQUEST_BODY_LIMIT_AI_ANALYZE_JSON_BYTES + 100);
    const res = await POST(
      new Request("http://localhost/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: fat }),
      }),
    );
    expect(res.status).toBe(413);
  });

  it("ai/analyze: zem griesta apstrādā (mock Groq)", async () => {
    vi.doMock("@/lib/admin-auth", () => ({ getAdminSession: async () => true }));
    const { POST } = await import("@/app/api/ai/analyze/route");
    const res = await POST(
      new Request("http://localhost/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Sludinājuma teksts ZZ999-9" }),
      }),
    );
    expect(res.status).toBe(200);
  });

  it("order-draft PATCH: pārāk liels JSON", async () => {
    vi.doMock("@/lib/admin-auth", () => ({ getAdminSession: async () => true }));
    vi.doMock("@/lib/admin-order-draft-store", () => ({
      readOrderDraft: async () => null,
      patchOrderDraft: async () => ({ ok: true, updatedAt: "", workspaceRevision: 0 }),
    }));
    const { PATCH } = await import("@/app/api/admin/order-draft/route");
    const oversize = REQUEST_BODY_LIMIT_ADMIN_ORDER_DRAFT_PATCH_BYTES + 10_000;
    const res = await PATCH(
      new Request("http://localhost/api/admin/order-draft", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": String(oversize),
        },
        body: "{}",
      }),
    );
    expect(res.status).toBe(413);
  });

  it("manual-orders POST: pārāk liels JSON", async () => {
    vi.doMock("@/lib/admin-auth", () => ({ getAdminSession: async () => true }));
    const { POST } = await import("@/app/api/admin/manual-orders/route");
    const res = await POST(
      new Request("http://localhost/api/admin/manual-orders", {
        method: "POST",
        headers: {
          "Content-Length": String(REQUEST_BODY_LIMIT_ADMIN_MANUAL_ORDER_JSON_BYTES + 1),
        },
        body: "{}",
      }),
    );
    expect(res.status).toBe(413);
  });

  it("ctr/ingest: pārāk liels JSON pirms chunk apstrādes", async () => {
    vi.stubEnv("CTR_INGEST_TOKEN", CTR_TOKEN);
    const { receiveCtrDocumentChunk } = await import("@/lib/checkthisreg-ingest");
    const chunkSpy = vi.mocked(receiveCtrDocumentChunk);
    chunkSpy.mockClear();
    const { POST } = await import("@/app/api/ctr/ingest/route");
    const res = await POST(
      new Request("http://localhost/api/ctr/ingest", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${CTR_TOKEN}`,
          "Content-Length": String(REQUEST_BODY_LIMIT_CTR_INGEST_JSON_BYTES + 1),
        },
        body: "{}",
      }),
    );
    expect(res.status).toBe(413);
    expect(chunkSpy).not.toHaveBeenCalled();
  });
});