import { beforeEach, describe, expect, it, vi } from "vitest";
import { getClientIpFromHeaders } from "@/lib/client-ip";
import type { RateLimitResult } from "@/lib/rate-limit-memory";

vi.mock("@/lib/sample-report-click-store", () => ({
  incrementSampleReportClick: async () => ({ total: 1 }),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
  }),
}));

const memoryRl = vi.fn((_key: string, _max: number, _windowMs: number): RateLimitResult => ({ ok: true }));
vi.mock("@/lib/rate-limit-memory", () => ({
  checkRateLimit: (key: string, max: number, windowMs: number) => memoryRl(key, max, windowMs),
}));

const asyncRl = vi.fn(async (): Promise<RateLimitResult> => ({ ok: true }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...args: unknown[]) => asyncRl(...(args as [])),
}));

const recordCspReport = vi.fn(async () => undefined);
vi.mock("@/lib/csp-report-store", () => ({
  recordCspReport: (...args: unknown[]) => recordCspReport(...(args as [])),
}));

const getOrBuildInvoicePdfForSession = vi.fn();
vi.mock("@/lib/invoice-storage", () => ({
  getOrBuildInvoicePdfForSession: (...args: unknown[]) => getOrBuildInvoicePdfForSession(...(args as [])),
}));

const { POST } = await import("@/app/api/sample-report-click/route");
const { POST: postCspReport } = await import("@/app/api/csp-report/route");
const { GET: getInvoiceDownload } = await import("@/app/api/invoice/download/route");

describe("rate limit uzvedība (maršruti un helperi)", () => {
  beforeEach(() => {
    asyncRl.mockReset();
    asyncRl.mockResolvedValue({ ok: true });
    recordCspReport.mockClear();
    getOrBuildInvoicePdfForSession.mockClear();
  });

  it("limits pārsniegts -> 429 ar Retry-After (sample-report-click)", async () => {
    memoryRl.mockReturnValueOnce({ ok: false, retryAfterSec: 17 });
    const res = await POST(
      new Request("https://www.provin.lv/api/sample-report-click", {
        method: "POST",
        headers: { "x-vercel-forwarded-for": "203.0.113.9" },
      }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("17");
    expect(await res.json()).toMatchObject({ ok: false, error: "rate_limited" });
    expect(memoryRl).toHaveBeenCalledWith("sample-report-click:203.0.113.9", 30, 600_000);
  });

  it("IP atslēga: Vercel malas galvenes pirms viltojama x-forwarded-for", () => {
    const h = new Headers({
      "x-forwarded-for": "198.51.100.1",
      "x-real-ip": "203.0.113.2",
      "x-vercel-forwarded-for": "203.0.113.3",
    });
    expect(getClientIpFromHeaders(h)).toBe("203.0.113.3");
    expect(getClientIpFromHeaders(new Headers({ "x-forwarded-for": "198.51.100.1", "x-real-ip": "203.0.113.2" }))).toBe(
      "203.0.113.2",
    );
  });

  it.todo(
    "P2: bez x-vercel-forwarded-for un x-real-ip tiek lietots x-forwarded-for (viltojams ārpus Vercel edge)",
  );

  it("invoice/download: limits pārsniegts -> 429 ar Retry-After, PDF netiek ģenerēts", async () => {
    asyncRl.mockResolvedValueOnce({ ok: false, retryAfterSec: 25 });
    const res = await getInvoiceDownload(
      new Request("https://www.provin.lv/api/invoice/download", {
        headers: { "x-vercel-forwarded-for": "203.0.113.44" },
      }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("25");
    expect(await res.json()).toEqual({ error: "rate_limited" });
    expect(asyncRl).toHaveBeenCalledWith("invoice-download:203.0.113.44", 30, 600_000);
    expect(getOrBuildInvoicePdfForSession).not.toHaveBeenCalled();
  });

  it("csp-report: limits pārsniegts -> 204, krātuvi neraksta", async () => {
    asyncRl.mockResolvedValueOnce({ ok: false, retryAfterSec: 9 });
    const res = await postCspReport(
      new Request("https://www.provin.lv/api/csp-report", {
        method: "POST",
        headers: {
          "content-type": "application/csp-report",
          "x-vercel-forwarded-for": "203.0.113.55",
        },
        body: JSON.stringify({
          "csp-report": {
            "violated-directive": "script-src",
            "blocked-uri": "https://evil.example/x.js",
            "document-uri": "https://www.provin.lv/lv",
          },
        }),
      }),
    );
    expect(res.status).toBe(204);
    expect(asyncRl).toHaveBeenCalledWith("csp-report:203.0.113.55", 60, 60_000);
    expect(recordCspReport).not.toHaveBeenCalled();
  });

  it("csp-report: zem limita -> 204 un ieraksts tiek saglabāts", async () => {
    const res = await postCspReport(
      new Request("https://www.provin.lv/api/csp-report", {
        method: "POST",
        headers: { "content-type": "application/csp-report" },
        body: JSON.stringify({
          "csp-report": {
            "violated-directive": "script-src-elem",
            "blocked-uri": "https://unpkg.com/x",
            "document-uri": "https://www.provin.lv/lv",
          },
        }),
      }),
    );
    expect(res.status).toBe(204);
    expect(recordCspReport).toHaveBeenCalledTimes(1);
  });

  it("lokālā atmiņa: limits pārsniegts -> retryAfterSec vismaz 1", async () => {
    const { checkRateLimit: checkRateLimitMemory } = await vi.importActual<typeof import("@/lib/rate-limit-memory")>(
      "@/lib/rate-limit-memory",
    );
    const key = `memory-rl-${Math.random()}`;
    expect(checkRateLimitMemory(key, 2, 60_000).ok).toBe(true);
    expect(checkRateLimitMemory(key, 2, 60_000).ok).toBe(true);
    const blocked = checkRateLimitMemory(key, 2, 60_000);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);
    }
  });
});