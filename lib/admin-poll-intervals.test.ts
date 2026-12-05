import { describe, expect, it } from "vitest";
import { ADMIN_BG_JOBS_POLL_MS, ADMIN_SOURCE_AUTO_POLL_MS } from "@/lib/admin-poll-intervals";

describe("admin poll intervals", () => {
  it("bg jobs poll is slower than former 5s default", () => {
    expect(ADMIN_BG_JOBS_POLL_MS).toBeGreaterThanOrEqual(8_000);
  });

  it("source auto poll aligns with bg jobs", () => {
    expect(ADMIN_SOURCE_AUTO_POLL_MS).toBe(ADMIN_BG_JOBS_POLL_MS);
  });
});