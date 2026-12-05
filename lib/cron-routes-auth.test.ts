import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

vi.mock("server-only", () => ({}));

vi.mock("@/lib/csdd-paid-auto", () => ({
  runCsddPaidAutoSweep: vi.fn(async () => ({ processed: 0 })),
}));
vi.mock("@/lib/csdd-paid-auto-logic", () => ({
  csddPaidAutoEnabled: vi.fn(() => false),
}));
vi.mock("@/lib/quick-eval-service", () => ({
  cleanupExpiredQuickEvals: vi.fn(async () => ({ deleted: 0 })),
}));
vi.mock("@/lib/marketplace/store", () => ({
  purgeExpiredMarketplaceListings: vi.fn(async () => ({ removed: 0 })),
}));

const TEST_CRON_SECRET = "test-cron-secret-value";

function cronUrl(path: string) {
  return `http://test.local${path}`;
}

describe("cron route Authorization: Bearer", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", TEST_CRON_SECRET);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    { name: "quick-eval-cleanup", path: "/api/cron/quick-eval-cleanup", importPath: "@/app/api/cron/quick-eval-cleanup/route" },
    { name: "csdd-paid-auto", path: "/api/cron/csdd-paid-auto", importPath: "@/app/api/cron/csdd-paid-auto/route" },
    { name: "iriss-marketplace-ttl", path: "/api/cron/iriss-marketplace-ttl", importPath: "@/app/api/cron/iriss-marketplace-ttl/route" },
  ] as const)("$name atgriež 401 bez Authorization", async ({ path, importPath }) => {
    const { GET } = await import(importPath);
    const res = await GET(new Request(cronUrl(path)));
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "missing_authorization" });
  });

  it.each([
    { name: "quick-eval-cleanup", path: "/api/cron/quick-eval-cleanup", importPath: "@/app/api/cron/quick-eval-cleanup/route" },
    { name: "csdd-paid-auto", path: "/api/cron/csdd-paid-auto", importPath: "@/app/api/cron/csdd-paid-auto/route" },
    { name: "iriss-marketplace-ttl", path: "/api/cron/iriss-marketplace-ttl", importPath: "@/app/api/cron/iriss-marketplace-ttl/route" },
  ] as const)("$name atgriež 403 ar nepareizu Bearer", async ({ path, importPath }) => {
    const { GET } = await import(importPath);
    const res = await GET(
      new Request(cronUrl(path), { headers: { authorization: "Bearer wrong-secret" } }),
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: "forbidden" });
  });

  it.each([
    { name: "quick-eval-cleanup", path: "/api/cron/quick-eval-cleanup", importPath: "@/app/api/cron/quick-eval-cleanup/route" },
    { name: "csdd-paid-auto", path: "/api/cron/csdd-paid-auto", importPath: "@/app/api/cron/csdd-paid-auto/route" },
    { name: "iriss-marketplace-ttl", path: "/api/cron/iriss-marketplace-ttl", importPath: "@/app/api/cron/iriss-marketplace-ttl/route" },
  ] as const)("$name pieņem Vercel CRON_SECRET", async ({ path, importPath }) => {
    const { GET } = await import(importPath);
    const res = await GET(
      new Request(cronUrl(path), { headers: { authorization: `Bearer ${TEST_CRON_SECRET}` } }),
    );
    expect(res.status).toBe(200);
  });
});

describe("vercel.json cron ceļi un handleri", () => {
  it("katram vercel.json cron ir app/api/cron route", async () => {
    const { readFileSync, existsSync } = await import("node:fs");
    const path = await import("node:path");
    const vercel = JSON.parse(readFileSync(path.join(process.cwd(), "vercel.json"), "utf8")) as {
      crons: Array<{ path: string; schedule: string }>;
    };
    const missing: string[] = [];
    for (const job of vercel.crons) {
      const rel = `app${job.path}/route.ts`;
      if (!existsSync(path.join(process.cwd(), rel))) missing.push(job.path);
    }
    expect(missing).toEqual([]);
  });
});