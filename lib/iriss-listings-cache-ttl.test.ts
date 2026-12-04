import { afterEach, describe, expect, it, vi } from "vitest";

describe("IRISS listings read cache default TTL (SD-009)", () => {
  afterEach(() => {
    delete process.env.IRISS_LISTINGS_READ_CACHE_TTL_MS;
    vi.resetModules();
  });

  it("is 15 seconds when env unset", async () => {
    delete process.env.IRISS_LISTINGS_READ_CACHE_TTL_MS;
    vi.resetModules();
    const { IRISS_LISTINGS_READ_CACHE_TTL_MS } = await import("@/lib/iriss-listings-aggregate-store");
    expect(IRISS_LISTINGS_READ_CACHE_TTL_MS).toBe(15_000);
  });
});