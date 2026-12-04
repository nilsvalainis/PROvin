import { describe, expect, it } from "vitest";
import { APP_LOCALES } from "@/i18n/locales";
import { resolveBusinessLinkLocale } from "@/lib/business-link-locale";
import lvBusinessLink from "@/messages/lv/businessLink.json";
import enBusinessLink from "@/messages/en/businessLink.json";
import deBusinessLink from "@/messages/de/businessLink.json";
import ruBusinessLink from "@/messages/ru/businessLink.json";

const copies = { lv: lvBusinessLink, en: enBusinessLink, de: deBusinessLink, ru: ruBusinessLink };

describe("resolveBusinessLinkLocale", () => {
  it("prefers query lang, then cookie, then Accept-Language, then Latvian", () => {
    expect(resolveBusinessLinkLocale(null, null, "de")).toBe("de");
    expect(resolveBusinessLinkLocale("en", null, null)).toBe("en");
    expect(resolveBusinessLinkLocale(null, "ru-RU,ru;q=0.8", null)).toBe("ru");
    expect(resolveBusinessLinkLocale(null, "en-GB,en;q=0.9", null)).toBe("en");
    expect(resolveBusinessLinkLocale(null, null, null)).toBe("lv");
    expect(resolveBusinessLinkLocale("xx", null, "en")).toBe("en");
  });
});

describe("businessLink messages", () => {
  it("has BusinessLink namespace in all locales without unicode dashes", () => {
    for (const locale of APP_LOCALES) {
      const bl = copies[locale].BusinessLink;
      expect(bl.metaTitle, locale).toBeTruthy();
      expect(bl.services.items.length, locale).toBe(5);
      const raw = JSON.stringify(bl);
      expect(raw, locale).not.toMatch(/\u2014|\u2013/);
    }
  });
});