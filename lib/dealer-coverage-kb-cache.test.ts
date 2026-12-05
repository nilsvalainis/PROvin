import { describe, expect, it } from "vitest";
import { DEALER_COVERAGE_KB_READ_CACHE_MS } from "@/lib/dealer-coverage-kb-store";

describe("dealer coverage KB read cache TTL (SD-010)", () => {
  it("defaults to 60 seconds", () => {
    expect(DEALER_COVERAGE_KB_READ_CACHE_MS).toBe(60_000);
  });
});