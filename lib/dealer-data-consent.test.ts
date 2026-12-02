import { describe, expect, it } from "vitest";
import {
  DEALER_CONSENT_TEXT,
  dealerConsentStripeMetadata,
  dealerConsentText,
  isDealerConsentGiven,
} from "@/lib/dealer-data-consent";

const NOW = new Date("2026-12-02T10:00:00Z");

describe("dīlera piekrišana", () => {
  it("tikai 1 / \"1\" / true skaitās kā piekrišana", () => {
    for (const v of [1, "1", true]) expect(isDealerConsentGiven(v)).toBe(true);
    for (const v of [undefined, null, 0, "0", false, "true", "jā", {}]) expect(isDealerConsentGiven(v)).toBe(false);
  });

  it("metadata: versija un ISO laiks", () => {
    expect(dealerConsentStripeMetadata(NOW)).toEqual({ dealer_consent: "v1", dealer_consent_at: "2026-12-02T10:00:00.000Z" });
  });

  it("teksts visās valodās, bez garās domuzīmes; nezināma valoda -> LV", () => {
    expect(dealerConsentText("lv")).toContain("Ja neatradīsim nevienu ierakstu - atgriezīsim naudu");
    expect(dealerConsentText("xx")).toBe(DEALER_CONSENT_TEXT.lv);
    for (const t of Object.values(DEALER_CONSENT_TEXT)) expect(t).not.toMatch(/[—–]/);
  });
});
