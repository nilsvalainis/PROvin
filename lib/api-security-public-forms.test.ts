import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/blog/posts", () => ({
  getBlogPost: vi.fn(async (slug: string) => (slug === "tests-post" ? { slug } : null)),
}));
vi.mock("@/lib/blog/comment-store", () => ({
  listPublicBlogComments: vi.fn(async () => []),
  appendBlogComment: vi.fn(async (x: unknown) => ({ id: "c1", ...(x as object) })),
}));
vi.mock("@/lib/sample-report-click-store", () => ({
  incrementSampleReportClick: vi.fn(async () => ({ total: 1 })),
}));
vi.mock("@/lib/listing-peek-store", () => ({
  createListingPeek: vi.fn(),
  isListingPeekRateLimitExempt: () => false,
}));
vi.mock("@/lib/quick-eval-auto", () => ({ runQuickEvalAuto: vi.fn() }));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: vi.fn() }));
vi.mock("@/lib/email/send-transactional", () => ({
  isSmtpConfigured: () => false,
  sendListingPeekLeadEmail: vi.fn(),
}));

describe("publiskās formas: validācija", () => {
  let ip = 0;
  function nextIp() {
    ip += 1;
    return `198.51.100.${ip}`;
  }

  it("POST /api/blog-comments: nezināms posts - 404", async () => {
    const { POST } = await import("@/app/api/blog-comments/route");
    const res = await POST(
      new Request("http://localhost/api/blog-comments", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": nextIp() },
        body: JSON.stringify({ slug: "missing", authorName: "Test User", body: "Hello" }),
      }),
    );
    expect(res.status).toBe(404);
  });

  it("POST /api/blog-comments: īss komentārs - 400", async () => {
    const { POST } = await import("@/app/api/blog-comments/route");
    const res = await POST(
      new Request("http://localhost/api/blog-comments", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": nextIp() },
        body: JSON.stringify({ slug: "tests-post", authorName: "Test User", body: "x" }),
      }),
    );
    expect(res.status).toBe(400);
  });

  it("POST /api/sample-report-click: darbojas bez PII (mock store)", async () => {
    const { POST } = await import("@/app/api/sample-report-click/route");
    const res = await POST(
      new Request("http://localhost/api/sample-report-click", {
        method: "POST",
        headers: { "x-forwarded-for": nextIp() },
      }),
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok?: boolean };
    expect(json.ok).toBe(true);
  });

  it("POST /api/listing-peek: nepareizs JSON - 400", async () => {
    const { POST } = await import("@/app/api/listing-peek/route");
    const res = await POST(
      new Request("http://localhost/api/listing-peek", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": nextIp() },
        body: "not-json",
      }),
    );
    expect(res.status).toBe(400);
  });
});

describe("POST /api/operator-order (konfigurācija)", () => {
  it("maršruts pārbauda operatorOrderConfigured pirms rate limit un POST", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync("app/api/operator-order/route.ts", "utf8");
    expect(src).toMatch(/operatorOrderConfigured\(\)/);
    expect(src.indexOf("operatorOrderConfigured")).toBeLessThan(src.indexOf("checkRateLimit"));
    const { operatorOrderConfigured } = await import("@/lib/operator-order-auth");
    const prev = process.env.OPERATOR_ORDER_SECRET;
    process.env.OPERATOR_ORDER_SECRET = "";
    expect(operatorOrderConfigured()).toBe(false);
    if (prev !== undefined) process.env.OPERATOR_ORDER_SECRET = prev;
    else delete process.env.OPERATOR_ORDER_SECRET;
  });
});