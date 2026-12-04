import { describe, expect, it } from "vitest";

/**
 * Zināmais parāds no docs/audits/analytics-consent.md (2025-12-04).
 * Atjauno skaitu, kad `it.todo` tiek aizvietots ar īstu testu vai atradums tiek norakstīts.
 */
export const ANALYTICS_CONSENT_KNOWN_DEBT_COUNT = 12;

describe("analytics-consent audit debt", () => {
  it("ANALYTICS_CONSENT_KNOWN_DEBT_COUNT matches open it.todo count", () => {
    expect(ANALYTICS_CONSENT_KNOWN_DEBT_COUNT).toBe(12);
  });

  it.todo("AN-001: Vercel Analytics un Speed Insights bez sīkdatņu piekrišanas (ConsentAwareAnalytics)");
  it.todo("AN-002: Vercel custom track() bez consent gate (blog, risk guide, sample report)");
  it.todo("AN-003: gtag ADVANCED ielāde pirms klikšķa - politikas atbilstība dokumentēta");
  it.todo("AN-004: /s un /b izkārtojumi bez CookieConsent un consentModeDefaults, bet ar analītiku");
  it.todo("AN-005: TikTok Pixel noklusējuma ID kodā, ja nav env");
  it.todo("AN-006: TikTok ttq.grantConsent / revokeConsent nav saistīts ar joslu");
  it.todo("AN-007: Nav UI atkārtoti atvērt sīkdatņu iestatījumus");
  it.todo("AN-008: B2B partneru konts iekļauts publiskajā analītikas apjomā");
  it.todo("AN-009: Meta Purchase pārlūks + CAPI - monitorēt dedupe ar event_id");
  it.todo("AN-010: Pirkuma konversijas dedupe tikai sessionStorage (jauna cilne)");
  it.todo("AN-011: Google Ads conversion šauj bez ads piekrišanas (Consent Mode cookieless)");
  it.todo("AN-012: attr land saglabā pilnu query - sensitīvu parametru risks");
});