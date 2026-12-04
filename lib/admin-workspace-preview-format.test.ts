import { describe, expect, it } from "vitest";
import {
  extractKmCandidates,
  extractVinsFromText,
  stripListingFluff,
  tryTirgusHistoryGridLine,
} from "@/lib/admin-workspace-preview-format";

/** Izdomāts 17-zīmju VIN (ne reāls auto). */
const VIN_FAKE = "1M8TEST0000000001";

describe("stripListingFluff", () => {
  it("removes known ss.com promo lines and keeps substance", () => {
    const raw = ["Sludinājuma cena 12 500 EUR", "Autorizējies, lai redzētu vēsturi", "BMW 520d"].join("\n");
    expect(stripListingFluff(raw)).toBe(["Sludinājuma cena 12 500 EUR", "BMW 520d"].join("\n"));
  });

  it("returns empty string when only fluff remains", () => {
    expect(stripListingFluff("Autorizējies\nSaņemt paziņojumus līdzīgiem")).toBe("");
  });
});

describe("tryTirgusHistoryGridLine", () => {
  it("parses date, EUR, and km into tab-separated cells", () => {
    expect(tryTirgusHistoryGridLine("12.03.2024. 12 500 EUR 145 000 km.")).toBe(
      "12.03.2024.\t12 500 EUR\t145 000 km",
    );
  });

  it("returns null for lines without date or price pattern", () => {
    expect(tryTirgusHistoryGridLine("Nav datu")).toBeNull();
    expect(tryTirgusHistoryGridLine("12.03.2024. tikai teksts")).toBeNull();
    expect(tryTirgusHistoryGridLine("")).toBeNull();
  });
});

describe("extractVinsFromText", () => {
  it("finds unique VINs case-insensitively", () => {
    const text = `Auto ${VIN_FAKE} un atkārtoti ${VIN_FAKE.toLowerCase()}`;
    expect(extractVinsFromText(text)).toEqual([VIN_FAKE]);
  });

  it("returns empty array when no valid-length tokens", () => {
    expect(extractVinsFromText("nav VIN šeit")).toEqual([]);
    expect(extractVinsFromText("")).toEqual([]);
  });
});

describe("extractKmCandidates", () => {
  it("collects km values with spaced thousands and odometer labels", () => {
    const kms = extractKmCandidates("Nobraukums 125 400 km, odometra rādījums: 126001");
    expect(kms).toContain(125_400);
    expect(kms).toContain(126_001);
  });

  it("ignores values outside plausible odometer range", () => {
    expect(extractKmCandidates("500 km")).toEqual([]);
    expect(extractKmCandidates("")).toEqual([]);
  });
});