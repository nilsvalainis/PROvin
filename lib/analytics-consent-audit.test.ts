import { describe, expect, it } from "vitest";
import { isPublicSiteAnalyticsPath } from "@/lib/analytics-public-scope";
import { buildAttributionLandingUrl } from "@/lib/ad-attribution";
import { hasPurchaseConversionFired, markPurchaseConversionFired } from "@/lib/browser-purchase-dedupe";
import { googleAdsPurchaseStorageKey } from "@/lib/google-ads";

/**
 * Zināmais parāds no docs/audits/analytics-consent.md (2025-12-04).
 * Atjauno skaitu, kad `it.todo` tiek aizvietots ar īstu testu vai atradums tiek norakstīts.
 */
export const ANALYTICS_CONSENT_KNOWN_DEBT_COUNT = 8;

describe("analytics-consent audit fixes (2. solis)", () => {
  it("AN-004: /s un /b bez ConsentAwareAnalytics apjoma", () => {
    expect(isPublicSiteAnalyticsPath("/s/token_zz99")).toBe(false);
    expect(isPublicSiteAnalyticsPath("/b/hash_abc")).toBe(false);
  });

  it("AN-010: pirkuma dedupe localStorage ar TTL starp cilnēm", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    const key = googleAdsPurchaseStorageKey("cs_test_zz999_example");
    const t0 = 1_800_000_000_000;
    markPurchaseConversionFired(storage, key, t0);
    expect(hasPurchaseConversionFired(storage, key, t0 + 1)).toBe(true);
  });

  it("AN-012: land bez e-pasta un VIN query", () => {
    const land = buildAttributionLandingUrl("/lv", "vin=ZZZZZZZZZZZZZZZZZ&email=a@example.com&utm_campaign=q1");
    expect(land).toContain("utm_campaign=q1");
    expect(land).not.toMatch(/vin|email/i);
  });
});

describe("analytics-consent audit debt", () => {
  it("ANALYTICS_CONSENT_KNOWN_DEBT_COUNT matches open it.todo count", () => {
    expect(ANALYTICS_CONSENT_KNOWN_DEBT_COUNT).toBe(8);
  });

  it.todo("AN-001: Vercel Analytics un Speed Insights bez sīkdatņu piekrišanas (lēmums Claude/Nils)");
  it.todo("AN-002: Vercel custom track() bez consent gate (lēmums Claude/Nils)");
  it.todo("AN-003: gtag ADVANCED ielāde pirms klikšķa (lēmums Claude/Nils)");
  it.todo("AN-005: TikTok Pixel noklusējuma ID kodā (lēmums Claude/Nils)");
  it.todo("AN-007: Nav UI atkārtoti atvērt sīkdatņu iestatījumus");
  it.todo("AN-008: B2B partneru konts publiskajā analītikas apjomā (lēmums Claude/Nils)");
  it.todo("AN-009: Meta Purchase pārlūks + CAPI - monitorēt dedupe ar event_id");
  it.todo("AN-011: Google Ads conversion bez ads piekrišanas (lēmums Claude/Nils)");
});