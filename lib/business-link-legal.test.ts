import { afterEach, describe, expect, it, vi } from "vitest";
import {
  businessLinkLegalHrefs,
  businessLinkLegalHrefsFromDocument,
  businessLinkLegalLinks,
  businessLinkLocaleFromCookieHeader,
  resolveBusinessLinkLocale,
} from "@/lib/business-link-legal";

describe("businessLinkLegalHrefs", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("izmanto clientLinkLegalHrefs valodai", () => {
    expect(resolveBusinessLinkLocale("de")).toBe("de");
    expect(resolveBusinessLinkLocale("xx")).toBe("lv");
    expect(businessLinkLegalHrefs("en")).toEqual({
      terms: "/en/lietosanas-noteikumi",
      privacy: "/en/privatuma-politika",
    });
  });

  it("servera Cookie un klienta sīkdatne dod vienādas saites ne-LV lietotājam", () => {
    const header = "other=1; provin-b2b-locale=en; theme=light";
    const fromServer = businessLinkLegalLinks(businessLinkLocaleFromCookieHeader(header));
    vi.stubGlobal("document", { cookie: header });
    expect(businessLinkLegalHrefsFromDocument()).toEqual(fromServer);
    expect(fromServer).toEqual({
      terms: "/en/lietosanas-noteikumi",
      privacy: "/en/privatuma-politika",
      locale: "en",
    });
  });

  it("bez sīkdatnes vai ar nederīgu vērtību paliek lv", () => {
    expect(businessLinkLocaleFromCookieHeader(null)).toBe("lv");
    expect(businessLinkLocaleFromCookieHeader("provin-b2b-locale=nope")).toBe("lv");
    expect(businessLinkLegalLinks(null).locale).toBe("lv");
    expect(businessLinkLegalLinks("ru").terms).toBe("/ru/lietosanas-noteikumi");
  });
});