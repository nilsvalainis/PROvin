import { afterEach, describe, expect, it, vi } from "vitest";

describe("publicAuditsPlanCtaUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("normalizē apex env uz www un pievieno noklusējuma locale ar plan=audits", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://provin.lv");
    const { publicAuditsPlanCtaUrl } = await import("@/lib/public-audits-cta-url");
    expect(publicAuditsPlanCtaUrl()).toBe("https://www.provin.lv/lv?plan=audits");
    expect(publicAuditsPlanCtaUrl("en")).toBe("https://www.provin.lv/en?plan=audits");
  });
});