import { describe, expect, it } from "vitest";
import { normalizeUpsellLang, upsellPageCopy } from "@/lib/order-upsell-i18n";

describe("normalizeUpsellLang", () => {
  it("keeps supported locales", () => {
    expect(normalizeUpsellLang("en")).toBe("en");
    expect(normalizeUpsellLang("DE")).toBe("de");
    expect(normalizeUpsellLang(" ru ")).toBe("ru");
  });

  it("defaults to lv", () => {
    expect(normalizeUpsellLang("fr")).toBe("lv");
    expect(normalizeUpsellLang(null)).toBe("lv");
  });
});

describe("upsellPageCopy", () => {
  it("returns pay formatter for locale", () => {
    const en = upsellPageCopy("en");
    expect(en.pay("39,99 €")).toMatch(/Pay/);
    const lv = upsellPageCopy("lv");
    expect(lv.pay("39,99 €")).toMatch(/Apmaksāt/);
  });
});