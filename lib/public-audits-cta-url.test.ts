import { afterEach, describe, expect, it, vi } from "vitest";

describe("publicAuditsPlanCtaUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("normalizē apex env uz www un pievieno noklusējuma locale ar plan=audits", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://provin.lv");
    vi.resetModules();
    const { publicAuditsPlanCtaUrl } = await import("@/lib/public-audits-cta-url");
    expect(publicAuditsPlanCtaUrl()).toBe("https://www.provin.lv/lv?plan=audits");
    expect(publicAuditsPlanCtaUrl("en")).toBe("https://www.provin.lv/en?plan=audits");
  });

  it("bez env un ar localhost/127.0.0.1 neatgriež lokālo hostu, arī iesaldētās konstantes", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.resetModules();
    const url = await import("@/lib/public-audits-cta-url");
    expect(url.publicAuditsPlanCtaUrl()).toBe("https://www.provin.lv/lv?plan=audits");
    expect(url.publicAuditsPlanCtaUrl("de")).toBe("https://www.provin.lv/de?plan=audits");
    const blocks = await import("@/lib/messages/shared-blocks");
    const send = await import("@/lib/dealer-send-message");
    expect(blocks.DEALER_NO_DATA_AUDIT_CTA_URL).toBe("https://www.provin.lv/lv?plan=audits");
    expect(send.DEALER_SEND_AUDITS_URL).toBe("https://www.provin.lv/lv?plan=audits");
    expect(send.DEALER_SEND_AUDITS_URL).not.toMatch(/localhost|127\.0\.0\.1/);

    for (const raw of ["http://localhost:3000", "http://127.0.0.1:3000", "http://[::1]:3000"]) {
      vi.stubEnv("NEXT_PUBLIC_SITE_URL", raw);
      vi.resetModules();
      const again = await import("@/lib/public-audits-cta-url");
      expect(again.publicAuditsPlanCtaUrl()).toBe("https://www.provin.lv/lv?plan=audits");
      const frozen = await import("@/lib/dealer-send-message");
      expect(frozen.DEALER_SEND_AUDITS_URL).toBe("https://www.provin.lv/lv?plan=audits");
    }
  });

  it("cits hosts paliek, lai priekšskatījums nemainās uz www", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://preview.example.com");
    vi.resetModules();
    const { publicAuditsPlanCtaUrl } = await import("@/lib/public-audits-cta-url");
    expect(publicAuditsPlanCtaUrl()).toBe("https://preview.example.com/lv?plan=audits");
  });
});