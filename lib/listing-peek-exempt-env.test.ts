import { afterEach, describe, expect, it, vi } from "vitest";
import { isListingPeekRateLimitExempt } from "@/lib/listing-peek-store";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("listing peek limita izņēmumi no env (repo publisks)", () => {
  it("bez env - neviens nav izņēmums", () => {
    vi.stubEnv("LISTING_PEEK_OWNER_EMAILS", "");
    vi.stubEnv("LISTING_PEEK_OWNER_PHONES", "");
    expect(isListingPeekRateLimitExempt("operators@example.com", "+371 20000001")).toBe(false);
    expect(isListingPeekRateLimitExempt("", "")).toBe(false);
  });

  it("e-pasts un tālrunis no komatiem atdalīta saraksta, normalizēti", () => {
    vi.stubEnv("LISTING_PEEK_OWNER_EMAILS", "operators@example.com, otrs@example.lv");
    vi.stubEnv("LISTING_PEEK_OWNER_PHONES", "20000001;+371 20000002");
    expect(isListingPeekRateLimitExempt(" Operators@Example.com ", "")).toBe(true);
    expect(isListingPeekRateLimitExempt("otrs@example.lv", "")).toBe(true);
    expect(isListingPeekRateLimitExempt("cits@example.com", "+371 20 000 001")).toBe(true);
    expect(isListingPeekRateLimitExempt("cits@example.com", "20000002")).toBe(true);
    expect(isListingPeekRateLimitExempt("cits@example.com", "20000003")).toBe(false);
  });
});
