import { describe, expect, it } from "vitest";
import { dealerCheckoutPrecheck } from "@/lib/dealer-data-availability";
import {
  DEALER_CONSENT_TEXT,
  dealerConsentStripeMetadata,
  dealerConsentText,
  dealerForecastClientLine,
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
    expect(dealerConsentText("lv")).toContain("Atmaksa - tikai tad, ja ierakstu nav vispār");
    expect(dealerConsentText("xx")).toBe(DEALER_CONSENT_TEXT.lv);
    for (const t of Object.values(DEALER_CONSENT_TEXT)) expect(t).not.toMatch(/[—–]/);
  });
});

describe("prognozes rinda pēc VIN", () => {
  it("Audi 2014 (2013-2016 zema) -> maz ierakstu, ar gadu", () => {
    const line = dealerForecastClientLine(dealerCheckoutPrecheck("WAUZZZ8V2EA000000", NOW), "lv");
    expect(line).toEqual({
      tone: "low",
      text: "Šai markai un gadam dīlera ierakstu parasti ir maz, bieži tikai garantijas laikā.",
    });
  });

  it("BMW (gads no VIN nav drošs) -> marka augsta, bez «gadam»", () => {
    const line = dealerForecastClientLine(dealerCheckoutPrecheck("WBA5R1C0XKFH42873", NOW), "lv");
    expect(line).toEqual({ tone: "good", text: "Šai markai parasti ir plaša dīlera servisa vēsture." });
  });

  it("Audi 2019 -> augsta ar gadu; VW 2014 EN -> low", () => {
    expect(dealerForecastClientLine(dealerCheckoutPrecheck("WAUZZZ8V2KA000000", NOW), "lv")?.text).toBe(
      "Šai markai un gadam parasti ir plaša dīlera servisa vēsture.",
    );
    expect(dealerForecastClientLine(dealerCheckoutPrecheck("WVWZZZAUZEW000000", NOW), "en")?.text).toContain("few dealer records");
  });

  it("Kia -> tikai kampaņas", () => {
    expect(dealerForecastClientLine(dealerCheckoutPrecheck("KNAZZZ00000000000", NOW), "lv")?.tone).toBe("campaign");
  });

  it("Volvo, numurzīme, nezināma marka -> nerāda", () => {
    expect(dealerForecastClientLine(dealerCheckoutPrecheck("YV1LCA4BCG1067242", NOW), "lv")).toBeNull();
    expect(dealerForecastClientLine(dealerCheckoutPrecheck("AB1234", NOW), "lv")).toBeNull();
    expect(dealerForecastClientLine(dealerCheckoutPrecheck("ZZZ00000000000000", NOW), "lv")).toBeNull();
  });
});
