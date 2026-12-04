import { describe, expect, it } from "vitest";
import { auditPublicMetaLengths, collectPublicMetaEntries, duplicateTitleGroups } from "@/lib/seo-messages-audit";
import { PUBLIC_LOCALES } from "@/i18n/locales";
import { PUBLIC_META_BUNDLES } from "@/lib/seo-messages-audit";

describe("seo messages audit", () => {
  it("loads title and description for every indexable bundle in all locales", () => {
    const entries = collectPublicMetaEntries();
    expect(entries.length).toBe(PUBLIC_LOCALES.length * PUBLIC_META_BUNDLES.length);
    for (const e of entries) {
      expect(e.title.length, `${e.locale}/${e.key} title`).toBeGreaterThan(0);
      expect(e.description.length, `${e.locale}/${e.key} description`).toBeGreaterThan(0);
    }
  });

  it("reports meta length outliers without failing the build (informational)", () => {
    const issues = auditPublicMetaLengths();
    expect(Array.isArray(issues)).toBe(true);
  });

  it("has no exact duplicate titles across different page keys", () => {
    const dups = duplicateTitleGroups().filter((g) => {
      const pages = new Set(g.keys.map((k) => k.split("/")[1]));
      return pages.size > 1;
    });
    expect(dups).toEqual([]);
  });
});