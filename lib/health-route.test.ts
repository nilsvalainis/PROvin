import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ ok: true, retryAfterSec: 0 })),
}));

import { GET } from "@/app/api/health/route";

describe("/api/health", () => {
  it("GET 200 ar no-store", async () => {
    const res = await GET(new Request("https://www.provin.lv/api/health", { headers: { "x-forwarded-for": "203.0.113.1" } }));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = (await res.json()) as { ok: boolean; commitSha: string; laiks: string };
    expect(body.ok).toBe(true);
    expect(body.commitSha).toBeTruthy();
    expect(body.laiks).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});