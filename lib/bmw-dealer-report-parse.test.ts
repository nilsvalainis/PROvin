import { describe, expect, it } from "vitest";
import {
  bmwComponentLabelLv,
  bmwOdometerReadingKm,
  bmwOdometerToKm,
  looksLikeBmwDealerReport,
} from "@/lib/bmw-dealer-report-parse";

describe("bmwOdometerToKm", () => {
  it("prefers km segment in mi/km pair", () => {
    expect(bmwOdometerToKm("188,858 mi / 303,938 km")).toBe("303938");
  });

  it("converts miles when km missing", () => {
    const km = bmwOdometerToKm("62,137 mi");
    expect(km).toMatch(/^\d+$/);
    expect(Number(km)).toBeGreaterThan(99_000);
  });

  it("returns empty when no mi/km pair is present", () => {
    expect(bmwOdometerToKm("Remaining Distance only")).toBe("");
    expect(bmwOdometerToKm("")).toBe("");
  });

  it("bmwOdometerReadingKm rejects maintenance remaining distance lines", () => {
    expect(bmwOdometerReadingKm("6835 mi")).toBe("");
    expect(bmwOdometerToKm("6835 mi")).not.toBe("");
  });
});

describe("bmwOdometerReadingKm", () => {
  it("reads leading odometer pair only", () => {
    expect(bmwOdometerReadingKm("145,613 mi / 234,342 km")).toBe("234342");
    expect(bmwOdometerReadingKm("155,000 kmNiederlassung Berlin")).toBe("155000");
  });

  it("rejects miles-only unless allowed", () => {
    expect(bmwOdometerReadingKm("62,137 mi")).toBe("");
    expect(bmwOdometerReadingKm("62,137 mi", { allowMilesOnly: true })).toMatch(/^\d+$/);
  });
});

describe("looksLikeBmwDealerReport", () => {
  it("needs at least two BMW export markers", () => {
    const yes = `
MODEL SERIES
UPHOLSTERY CODE
Key Read History
`;
    const no = "Generic service invoice";
    expect(looksLikeBmwDealerReport(yes)).toBe(true);
    expect(looksLikeBmwDealerReport(no)).toBe(false);
  });
});

describe("bmwComponentLabelLv", () => {
  it("translates known CBS labels", () => {
    expect(bmwComponentLabelLv("Brake fluid")).toMatch(/Bremžu|šķidrums/i);
    expect(bmwComponentLabelLv("Unknown widget")).toBe("Unknown widget");
  });
});