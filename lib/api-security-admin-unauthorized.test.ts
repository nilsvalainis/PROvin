/**
 * Admin API: bez sesijas jāatgriež 401 (vai 403), pirms smagas loģikas.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ hasSession: false }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-auth", () => ({
  getAdminSession: vi.fn(async () => (auth.hasSession ? { email: "admin@test.local" } : null)),
  getAdminOrStaffActor: vi.fn(async () => (auth.hasSession ? { kind: "admin" as const } : null)),
}));

vi.mock("@/lib/admin-manual-orders", () => ({
  createManualOrder: vi.fn(),
  deleteManualOrder: vi.fn(),
  updateManualOrder: vi.fn(),
}));
vi.mock("@/lib/admin-bg-jobs-store", () => ({ isAdminBgJobsEnabled: () => false, adminBgJobStore: {} }));
vi.mock("@/lib/admin-bg-jobs-server", () => ({
  runAdminBgJob: vi.fn(),
  reconcileStaleAdminBgJobs: vi.fn(),
  bgJobHandler: vi.fn(),
  BG_JOB_MAX_ATTEMPTS: 3,
}));
vi.mock("@/lib/admin-ai-polish-lv", () => ({
  getGroqApiKeyFromEnv: () => "test-key",
  analyzeListingPasteForSalesContextWithGroq: vi.fn(),
}));
vi.mock("@/lib/admin-unpaid-orders", () => ({
  listPendingUnpaidOrdersPayload: vi.fn(async () => ({ orders: [], stripeError: null })),
  listUnpaidAdminOrders: vi.fn(async () => ({ rows: [], stripeError: null })),
  stripeCheckoutSessionDashboardUrl: () => "",
}));

describe("admin API bez sesijas", () => {
  beforeEach(() => {
    auth.hasSession = false;
  });

  it(
    "POST /api/admin/manual-orders - 401",
    async () => {
      const { POST } = await import("@/app/api/admin/manual-orders/route");
      const res = await POST(
        new Request("http://localhost/api/admin/manual-orders", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "create", vin: "WBAFF41030L065449" }),
        }),
      );
      expect(res.status).toBe(401);
    },
    25_000,
  );

  it("GET /api/admin/bg-jobs - 401", async () => {
    const { GET } = await import("@/app/api/admin/bg-jobs/route");
    const res = await GET(new Request("http://localhost/api/admin/bg-jobs"));
    expect(res.status).toBe(401);
  });

  it("POST /api/ai/analyze - 401", async () => {
    const { POST } = await import("@/app/api/ai/analyze/route");
    const res = await POST(
      new Request("http://localhost/api/ai/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: "sludinājuma teksts" }),
      }),
    );
    expect(res.status).toBe(401);
  });

  it("GET /api/admin/unpaid-orders - 401", async () => {
    const { GET } = await import("@/app/api/admin/unpaid-orders/route");
    const res = await GET(new Request("http://localhost/api/admin/unpaid-orders"));
    expect(res.status).toBe(401);
  });

  it("GET /api/admin/badges - 401", async () => {
    const { GET } = await import("@/app/api/admin/badges/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("GET /api/admin/blog-posts - 401", async () => {
    const { GET } = await import("@/app/api/admin/blog-posts/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("GET /api/admin/quick-evals - 401", async () => {
    const { GET } = await import("@/app/api/admin/quick-evals/route");
    const res = await GET(new Request("http://localhost/api/admin/quick-evals"));
    expect(res.status).toBe(401);
  });

  it("POST /api/admin/quick-evals - 401", async () => {
    const { POST } = await import("@/app/api/admin/quick-evals/route");
    const res = await POST(
      new Request("http://localhost/api/admin/quick-evals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "seed", peekId: "peek_test" }),
      }),
    );
    expect(res.status).toBe(401);
  });

  it("POST /api/admin/unpaid-orders/[sessionId]/hide - 401", async () => {
    const { POST } = await import("@/app/api/admin/unpaid-orders/[sessionId]/hide/route");
    const res = await POST(new Request("http://localhost/x", { method: "POST" }), {
      params: Promise.resolve({ sessionId: "cs_test_session_1" }),
    });
    expect(res.status).toBe(401);
  });

  it("POST /api/admin/ai/fact-check - 401", async () => {
    const { POST } = await import("@/app/api/admin/ai/fact-check/route");
    const res = await POST(
      new Request("http://localhost/api/admin/ai/fact-check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: "tests" }),
      }),
    );
    expect(res.status).toBe(401);
  });
});