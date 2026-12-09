import { describe, expect, it, beforeEach } from "vitest";

import {
  countryName,
  humanizeToken,
  isI18nKey,
  isUntranslatedSlug,
  normKey,
  resetThecarapiUntranslated,
  thecarapiUntranslated,
  translateEquipment,
  translateZone,
} from "@/lib/thecarapi-i18n-lv";

describe("thecarapi-i18n-lv", () => {
  beforeEach(() => {
    resetThecarapiUntranslated();
  });

  it("normKey normalizē atslēgas", () => {
    expect(normKey("Alloy-Wheels!")).toBe("alloywheels");
    expect(normKey("")).toBe("");
  });

  it("humanizeToken atgriež lasāmu tekstu", () => {
    expect(humanizeToken("global.equipment.satellite_navigation")).not.toMatch(/^global\./);
    expect(humanizeToken("")).toBe("");
  });

  it("translateZone un countryName", () => {
    expect(translateZone("left-side")).toBe("Kreisā puse");
    expect(translateZone("")).toBe("");
    expect(countryName("DE")).toContain("Vācij");
    expect(countryName("ZZ")).toBe("ZZ");
  });

  it("translateEquipment zināmi aprīkojuma nosaukumi", () => {
    const lv = translateEquipment("Navigation system");
    expect(lv.length).toBeGreaterThan(0);
    expect(lv).not.toBe("Navigation system");
  });

  it("isI18nKey un isUntranslatedSlug", () => {
    expect(isI18nKey("global.foo.bar")).toBe(true);
    expect(isI18nKey("plain text")).toBe(false);
    expect(isUntranslatedSlug("damage-type-quick-highlight")).toBe(true);
    expect(isUntranslatedSlug("abc")).toBe(false);
  });

  it("thecarapiUntranslated sākas tukšs pēc reset", () => {
    expect(thecarapiUntranslated()).toEqual([]);
  });
});