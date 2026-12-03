import { describe, expect, it } from "vitest";
import { getHomeV6HeroCopy, heroV6OptionIds } from "@/lib/home-hero-v6-copy";

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

describe("home v6 copy", () => {
  it("has the same structure and no long dashes in every locale", () => {
    const lv = getHomeV6HeroCopy("lv");
    for (const locale of ["en", "ru", "de"]) {
      const c = getHomeV6HeroCopy(locale);
      expect(c.coverage.cards).toHaveLength(lv.coverage.cards.length);
      expect(c.promises.items).toHaveLength(lv.promises.items.length);
      expect(Object.keys(c.options).sort()).toEqual(Object.keys(lv.options).sort());
      for (const s of strings(c)) {
        expect(s.trim().length).toBeGreaterThan(0);
        expect(s).not.toMatch(/[–—]/);
      }
    }
    expect(strings(lv).every((s) => !/[–—]/.test(s))).toBe(true);
  });

  it("dealer card D1 has exactly two short content lines in every locale (Nils 02.12)", () => {
    expect(getHomeV6HeroCopy("lv").dealerFeatures).toEqual([
      "Servisa apmeklējumi ar nobraukumu",
      "Reģistrētās eļļas maiņas, remonti, atsaukumi",
    ]);
    for (const locale of ["lv", "en", "ru", "de"]) {
      const f = getHomeV6HeroCopy(locale).dealerFeatures;
      expect(f).toHaveLength(2);
      for (const s of f) {
        expect(s.length).toBeLessThanOrEqual(46);
        expect(s).not.toMatch(/24 h|AutoDNA|CarVertical|CARFAX/i);
      }
    }
  });

  it("audit row: popular badge + short sub without source count in every locale (Nils 03.12)", () => {
    expect(getHomeV6HeroCopy("lv").popularBadge).toBe("Populārākais");
    expect(getHomeV6HeroCopy("lv").options.audits?.sub).toBe("Visi avoti, analīze un konsultācija");
    for (const locale of ["lv", "en", "ru", "de"]) {
      const c = getHomeV6HeroCopy(locale);
      expect(c.popularBadge.length).toBeGreaterThan(3);
      expect(c.options.audits?.sub).not.toMatch(/\d/);
    }
  });

  it("falls back to Latvian for unknown locales", () => {
    expect(getHomeV6HeroCopy("xx").freeCheck.title).toBe("Bezmaksas VIN koda pārbaude");
  });
});

describe("heroV6OptionIds", () => {
  it("shows AUDITS and dealer data by default", () => {
    expect(heroV6OptionIds("audits")).toEqual(["audits", "dealer"]);
    expect(heroV6OptionIds("dealer")).toEqual(["audits", "dealer"]);
  });

  it("does not show MINI while it is hidden from the public site", () => {
    expect(heroV6OptionIds("mini")).toEqual(["audits", "dealer"]);
    expect(heroV6OptionIds("audits", "mini")).toEqual(["audits", "dealer"]);
  });

  it("never adds a hidden service", () => {
    expect(heroV6OptionIds("koreaUsa")).toEqual(["audits", "dealer"]);
  });
});
