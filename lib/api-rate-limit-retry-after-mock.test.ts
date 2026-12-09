import { beforeEach, describe, expect, it, vi } from "vitest";

const rateLimit = { ok: true as boolean, retryAfterSec: 42 };

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => rateLimit,
}));
vi.mock("@/lib/csdd-tech-data-counted", () => ({ fetchCsddTechDataCounted: vi.fn() }));
vi.mock("@/lib/vin-check-stats-store", () => ({ recordVinCheckEvent: vi.fn(), csddUsage: async () => ({ decoderToday: 0, monthTotal: 0 }) }));
vi.mock("@/lib/vin-memory-store", () => ({ readVinMemory: async () => null }));
vi.mock("@/lib/free-vin-details", () => ({ fetchFreeVinDetails: async () => ({ vpic: null, signals: [] }) }));
vi.mock("@/lib/vin-model-learn-store", () => ({ readLearnedTable: async () => ({}) }));

import { GET } from "@/app/api/vin-dekoders/route";

beforeEach(() => {
  rateLimit.ok = false;
  rateLimit.retryAfterSec = 42;
});

describe("429 atbildes ar Retry-After (rate limit)", () => {
  it("GET /api/vin-dekoders: rate_limited + Retry-After", async () => {
    const res = await GET(
      new Request("https://www.provin.lv/api/vin-dekoders?q=ZZ999-9&src=home", {
        headers: { "x-forwarded-for": "203.0.113.44" },
      }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("42");
    const body = (await res.json()) as { error?: string };
    expect(body.error).toBe("rate_limited");
  });
});