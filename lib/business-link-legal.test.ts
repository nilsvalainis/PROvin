import { describe, expect, it } from "vitest";
import { businessLinkLegalHrefs, resolveBusinessLinkLocale } from "@/lib/business-link-legal";

describe("businessLinkLegalHrefs", () => {
  it("izmanto clientLinkLegalHrefs valodai", () => {
    expect(resolveBusinessLinkLocale("de")).toBe("de");
    expect(resolveBusinessLinkLocale("xx")).toBe("lv");
    expect(businessLinkLegalHrefs("en")).toEqual({
      terms: "/en/lietosanas-noteikumi",
      privacy: "/en/privatuma-politika",
    });
  });
});