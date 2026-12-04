/**
 * Tipisku API maršrutu kļūdu atbildes: JSON, HTTP statuss, bez HTML. Stripe/CSDD/AI netiek saukti.
 */
import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const memoryRate = { ok: true as boolean, retryAfterSec: 17 };
const asyncRate = { ok: true as boolean, retryAfterSec: 21 };

vi.mock("@/lib/rate-limit-memory", () => ({
  checkRateLimit: () => memoryRate,
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => asyncRate,
}));
vi.mock("@/lib/admin-ad-visit-store", () => ({
  incrementAdVisit: async () => undefined,
}));

vi.mock("next-intl/middleware", () => ({ default: () => () => NextResponse.next() }));

import { POST as adVisitPost } from "@/app/api/ad-visit/route";
import { POST as b2bBootstrapPost } from "@/app/api/b2b-demo/bootstrap/route";
import { POST as copilotPost } from "@/app/api/admin/copilot/route";
import middleware from "../middleware";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: vi.fn(async () => true) }));
vi.mock("@/lib/admin-ai", () => ({ getAnthropicApiKeyFromEnv: () => "test-key" }));
vi.mock("@/lib/admin-ai-demo-guard", () => ({ assertAiAllowedForSession: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/admin-copilot-ai", () => ({
  COPILOT_HISTORY_TURNS: 20,
  buildCopilotContextText: vi.fn(() => ""),
  runOrderCopilotAi: vi.fn(),
}));
vi.mock("@/lib/admin-copilot-agent", () => ({ runCopilotSmartAgent: vi.fn() }));
vi.mock("@/lib/admin-copilot-budget", () => ({
  readCopilotBudgetStatus: vi.fn(async () => null),
  addCopilotSpend: vi.fn(async () => null),
}));
vi.mock("@/lib/admin-copilot-chat-store", () => ({
  appendCopilotChatMessages: vi.fn(async () => true),
  clearCopilotChat: vi.fn(async () => true),
  isCopilotChatStoreEnabled: () => false,
  readCopilotChat: vi.fn(async () => null),
}));
vi.mock("@/lib/admin-costs-persist", () => ({ persistAiCostRecords: vi.fn() }));
vi.mock("@/lib/b2b-demo-seed", () => ({ bootstrapFirstB2bDemoTenant: vi.fn(async () => undefined) }));
vi.mock("@/lib/b2b-demo-auth", () => ({ loginB2bDemoUser: vi.fn(async () => ({ ok: true })) }));

const ADMIN_SECRET = "test-admin-secret-0123456789";

function adminApiReq(path: string): NextRequest {
  return new NextRequest(new URL(`https://www.provin.lv${path}`), { headers: { host: "www.provin.lv" } });
}

describe("API kļūdu atbildes (mock)", () => {
  beforeEach(() => {
    memoryRate.ok = true;
    memoryRate.retryAfterSec = 17;
    asyncRate.ok = true;
    asyncRate.retryAfterSec = 21;
    vi.stubEnv("ADMIN_SECRET", ADMIN_SECRET);
  });

  it("POST /api/ad-visit: 429 ir JSON un Retry-After", async () => {
    memoryRate.ok = false;
    const res = await adVisitPost(
      new Request("http://localhost/api/ad-visit", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
        body: JSON.stringify({ channel: "google", campaign: "test", term: "" }),
      }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("17");
    expect(res.headers.get("content-type")).toMatch(/application\/json/i);
    await expect(res.json()).resolves.toEqual(expect.objectContaining({ ok: false }));
  });

  it("POST /api/ad-visit: nederīgs JSON -> 400 application/json, ne HTML", async () => {
    const res = await adVisitPost(
      new Request("http://localhost/api/ad-visit", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10" },
        body: "{",
      }),
    );
    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toMatch(/application\/json/i);
    expect(await res.text()).not.toMatch(/<html/i);
  });

  it("POST /api/b2b-demo/bootstrap: 429 atgriež { error: string }", async () => {
    asyncRate.ok = false;
    const res = await b2bBootstrapPost(
      new Request("http://localhost/api/b2b-demo/bootstrap", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.11" },
        body: JSON.stringify({}),
      }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("21");
    const body = (await res.json()) as { error?: string };
    expect(typeof body.error).toBe("string");
    expect(body.error!.length).toBeGreaterThan(3);
  });

  it("POST /api/admin/copilot: tukša ziņa -> 400 ar error lauku", async () => {
    const res = await copilotPost(
      new Request("http://localhost/api/admin/copilot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId: "cs_test_zz999", message: "   ", sourceBlocks: {} }),
      }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: string };
    expect(typeof body.error).toBe("string");
  });

  it("middleware: /api/admin/* bez sesijas -> 401 JSON", async () => {
    const res = await middleware(adminApiReq("/api/admin/badges"));
    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toMatch(/application\/json/i);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });
});