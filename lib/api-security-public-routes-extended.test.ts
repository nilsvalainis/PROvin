/**
 * Publiskie maršruti: validācija, rate limit mock, bez tīkla un bez PII.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ ok: true, retryAfterSec: 0 })),
}));
vi.mock("@/lib/rate-limit-memory", () => ({
  checkRateLimit: vi.fn(() => ({ ok: true, retryAfterSec: 0 })),
}));
vi.mock("@/lib/blog/posts", () => ({
  getBlogPost: vi.fn(async (slug: string) => (slug === "tests-post" ? { slug } : null)),
  normalizeBlogSlug: (s: string) => s.trim().toLowerCase(),
}));
vi.mock("@/lib/blog/view-store", () => ({ incrementBlogView: vi.fn(async () => undefined) }));
vi.mock("@/lib/admin-ad-visit-store", () => ({ incrementAdVisit: vi.fn(async () => undefined) }));
vi.mock("@/lib/csp-report-store", () => ({ recordCspReport: vi.fn(async () => undefined) }));
vi.mock("@/lib/vin-check-stats-store", () => ({ recordVinCheckEvent: vi.fn(async () => undefined) }));
vi.mock("@/lib/provin-select-flags", () => ({ isProvinSelectPublic: () => false }));
vi.mock("@/lib/csdd-tech-data-counted", () => ({
  fetchCsddTechDataCounted: vi.fn(async () => ({ found: false })),
}));
vi.mock("@/lib/operator-order-auth", () => ({
  operatorOrderConfigured: vi.fn(() => true),
  verifyOperatorOrderKey: vi.fn((key: string) => key === "test-operator-key-32chars-minimum!!"),
}));
vi.mock("@/lib/create-operator-order", () => ({
  createOperatorOrderWithFields: vi.fn(async () => ({ ok: true as const, orderId: "ord_op_test_1" })),
}));
vi.mock("@/lib/order-dropbox", () => ({ ensureOrderDropboxFolderSafe: vi.fn() }));
vi.mock("@/lib/order-plate-vin-resolve", () => ({
  resolveOrderVinFromPlate: vi.fn(async () => ({ effectiveVin: "WBAFF41030L065449", reason: "already_vin" })),
}));
vi.mock("@/lib/order-vin-scan-run", () => ({ runOrderFreeVinScan: vi.fn(async () => undefined) }));
vi.mock("@/lib/client-link-store", () => ({ readClientLinkByToken: vi.fn(), attachClientLinkCheckoutSession: vi.fn() }));

const VIN = "WBAFF41030L065449";
let ipSeq = 0;

function nextIp(): string {
  ipSeq += 1;
  return `198.51.100.${ipSeq}`;
}

function jsonReq(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": nextIp() },
    body: JSON.stringify(body),
  });
}

describe("publiskie maršruti", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("OPERATOR_ORDER_SECRET", "test-operator-key-32chars-minimum!!");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("GET /api/ad-visit - 405", async () => {
    const { GET } = await import("@/app/api/ad-visit/route");
    const res = await GET();
    expect(res.status).toBe(405);
  });

  it("POST /api/ad-visit: nederīgs JSON - 400", async () => {
    const { POST } = await import("@/app/api/ad-visit/route");
    const res = await POST(
      new Request("http://localhost/api/ad-visit", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": nextIp() },
        body: "x",
      }),
    );
    expect(res.status).toBe(400);
  });

  it("POST /api/blog-views: trūkst slug - 400", async () => {
    const { POST } = await import("@/app/api/blog-views/route");
    const res = await POST(jsonReq("/api/blog-views", {}));
    expect(res.status).toBe(400);
  });

  it("POST /api/blog-views: nezināms ieraksts - 404", async () => {
    const { POST } = await import("@/app/api/blog-views/route");
    const res = await POST(jsonReq("/api/blog-views", { slug: "missing-post" }));
    expect(res.status).toBe(404);
  });

  it("POST /api/csp-report: tukšs body - 204", async () => {
    const { POST } = await import("@/app/api/csp-report/route");
    const res = await POST(
      new Request("http://localhost/api/csp-report", { method: "POST", body: "" }),
    );
    expect(res.status).toBe(204);
  });

  it("POST /api/vin-dekoders/event: nederīgs cta - 204", async () => {
    const { POST } = await import("@/app/api/vin-dekoders/event/route");
    const res = await POST(jsonReq("/api/vin-dekoders/event", { cta: "unknown", src: "direct" }));
    expect(res.status).toBe(204);
  });

  it("POST /api/provin-select-consultation: izslēgts - 404", async () => {
    const { POST } = await import("@/app/api/provin-select-consultation/route");
    const res = await POST(jsonReq("/api/provin-select-consultation", { name: "Test User", email: "a@b.c" }));
    expect(res.status).toBe(404);
  });

  it("POST /api/operator-order: nepareiza atslēga - 401", async () => {
    const { POST } = await import("@/app/api/operator-order/route");
    const res = await POST(
      jsonReq("/api/operator-order", {
        operatorKey: "wrong",
        vin: VIN,
        email: "tests@example.com",
        phone: "37120000000",
      }),
    );
    expect(res.status).toBe(401);
  });

  it("POST /api/operator-order: īss VIN - 400", async () => {
    const { POST } = await import("@/app/api/operator-order/route");
    const res = await POST(
      jsonReq("/api/operator-order", {
        operatorKey: "test-operator-key-32chars-minimum!!",
        vin: "SHORT",
        email: "tests@example.com",
        phone: "37120000000",
      }),
    );
    expect(res.status).toBe(400);
  });

  it("POST /api/client-link/checkout: nederīgs token - 404", async () => {
    const { POST } = await import("@/app/api/client-link/checkout/route");
    const res = await POST(
      jsonReq("/api/client-link/checkout", { token: "bad", email: "tests@example.com", vin: VIN }),
    );
    expect(res.status).toBe(404);
  });
});