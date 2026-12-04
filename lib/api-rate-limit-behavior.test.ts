import { describe, expect, it, vi } from "vitest";
import { getClientIpFromHeaders } from "@/lib/client-ip";
import type { RateLimitResult } from "@/lib/rate-limit-memory";

vi.mock("@/lib/sample-report-click-store", () => ({
  incrementSampleReportClick: async () => ({ total: 1 }),
}));

const memoryRl = vi.fn((_key: string, _max: number, _windowMs: number): RateLimitResult => ({ ok: true }));
vi.mock("@/lib/rate-limit-memory", () => ({
  checkRateLimit: (key: string, max: number, windowMs: number) => memoryRl(key, max, windowMs),
}));

const { POST } = await import("@/app/api/sample-report-click/route");

describe("rate limit uzvedība (maršruti un helperi)", () => {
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