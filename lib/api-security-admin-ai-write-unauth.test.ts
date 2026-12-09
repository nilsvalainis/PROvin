/**
 * Admin AI maršruti: bez sesijas 401, nederīgs JSON 400.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ hasSession: false }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (auth.hasSession ? { email: "admin@test.local" } : null)),
}));
vi.mock("@/lib/admin-ai-demo-guard", () => ({ assertAiAllowedForSession: vi.fn() }));
vi.mock("@/lib/admin-ai-dispatch", () => ({ hasAnyAdminAiProviderKey: () => true, dispatchAdminAi: vi.fn() }));
vi.mock("@/lib/admin-ai", () => ({ getAnthropicApiKeyFromEnv: () => "test-anthropic-key" }));
vi.mock("@/lib/admin-ai-route-response", () => ({
  nextJsonWithAiUsage: (_req: Request, data: unknown) => Response.json(data),
  nextJsonBodyWithAiUsage: (_req: Request, data: unknown) => Response.json(data),
  withAiUsageOnJsonResponse: (_req: Request, res: Response) => res,
}));
vi.mock("@/lib/admin-ai-listing-peek", () => ({ generateListingPeekCommentWithAi: vi.fn(async () => ({ comment: "tests" })) }));
vi.mock("@/lib/quick-eval-service", () => ({ quickEvalAiContextForPeek: vi.fn(async () => null) }));
vi.mock("@/lib/flash-max-final-review-server", () => ({ runFlashMaxFinalReview: vi.fn() }));
vi.mock("@/lib/flash-max-review-evidence", () => ({
  buildFlashMaxReviewOtherComments: () => "",
  buildFlashMaxReviewSourceEvidence: () => "",
}));
vi.mock("@/lib/flash-max-final-review", () => ({ clipFlashMaxReviewFields: () => ({}) }));
vi.mock("@/lib/ai-request-budget", () => ({ AI_ROUTE_BUDGET_MS: 1000, createAiRequestBudget: () => ({}) }));
vi.mock("@/lib/admin-ai-source-comment", () => ({ generateSourceCommentWithAi: vi.fn(), isAiSourceCommentBlockKey: () => true }));
vi.mock("@/lib/admin-ai-api-body", () => ({ mergeSourceBlocksFromBody: (b: unknown) => b }));
vi.mock("@/lib/admin-source-comment-blocks", () => ({
  isAiSourceCommentTargetField: () => true,
  sourceBlockCommentsPlainForAi: () => "",
}));
vi.mock("@/lib/admin-rich-comment-html", () => ({ adminRichHtmlToPlainText: (s: string) => s }));

const SESSION = "cs_test_session_ai_01";

type AiRoute = { label: string; importPath: string; body?: unknown };

const AI_ROUTES: AiRoute[] = [
  { label: "flashmax-final-review", importPath: "@/app/api/admin/ai/flashmax-final-review/route", body: { sessionId: SESSION } },
  { label: "incidents-summary", importPath: "@/app/api/admin/ai/incidents-summary/route", body: { sessionId: SESSION } },
  { label: "inspection-recommendations", importPath: "@/app/api/admin/ai/inspection-recommendations/route", body: { sessionId: SESSION } },
  { label: "listing-field-comment", importPath: "@/app/api/admin/ai/listing-field-comment/route", body: { sessionId: SESSION } },
  { label: "listing-peek-comment", importPath: "@/app/api/admin/ai/listing-peek-comment/route", body: { sessionId: SESSION } },
  { label: "mileage-comment", importPath: "@/app/api/admin/ai/mileage-comment/route", body: { sessionId: SESSION } },
  { label: "oneauto-translate", importPath: "@/app/api/admin/ai/oneauto-translate/route", body: { sessionId: SESSION } },
  { label: "price-analysis", importPath: "@/app/api/admin/ai/price-analysis/route", body: { sessionId: SESSION } },
  { label: "seller-analysis", importPath: "@/app/api/admin/ai/seller-analysis/route", body: { sessionId: SESSION } },
  { label: "source-comment", importPath: "@/app/api/admin/ai/source-comment/route", body: { sessionId: SESSION, blockKey: "csdd" } },
  { label: "sources-comparison", importPath: "@/app/api/admin/ai/sources-comparison/route", body: { sessionId: SESSION } },
  { label: "summary-analysis", importPath: "@/app/api/admin/ai/summary-analysis/route", body: { sessionId: SESSION } },
  { label: "technical-risk-analysis", importPath: "@/app/api/admin/ai/technical-risk-analysis/route", body: { sessionId: SESSION } },
  { label: "tirgus-market", importPath: "@/app/api/admin/ai/tirgus-market/route", body: { sessionId: SESSION } },
];

beforeEach(() => {
  auth.hasSession = false;
});

describe.each(AI_ROUTES)("$label bez sesijas", ({ importPath, body }) => {
  it("POST - 401", async () => {
    const { POST } = await import(importPath);
    const res = await POST(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body ?? {}),
      }),
    );
    expect(res.status).toBe(401);
  }, 25_000);
});

describe.each(AI_ROUTES.slice(0, 3))("$label invalid JSON", ({ importPath }) => {
  it("POST - 400", async () => {
    auth.hasSession = true;
    const { POST } = await import(importPath);
    const res = await POST(
      new Request("http://localhost/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "not-json",
      }),
    );
    expect(res.status).toBe(400);
    auth.hasSession = false;
  }, 25_000);
});