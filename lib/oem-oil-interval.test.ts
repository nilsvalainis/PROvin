import { describe, expect, it } from "vitest";
import {
  formatOemOilCaption,
  oilRatioTone,
} from "@/lib/oem-oil-interval";

describe("oilRatioTone", () => {
  it("is green at or under OEM and red above, without orange or a 5% buffer", () => {
    expect(oilRatioTone(29_800, 30_000)).toBe("ok");
    expect(oilRatioTone(30_000, 30_000)).toBe("ok");
    expect(oilRatioTone(31_500, 30_000)).toBe("stretch");
    expect(oilRatioTone(22_000, 15_000)).toBe("stretch");
    expect(oilRatioTone(29_800, null)).toBe("neutral");
  });
});

describe("formatOemOilCaption", () => {
  it("names a fixed or variable interval without claiming a breach", () => {
    expect(formatOemOilCaption({ km: 15_000, kmMin: null, months: 12 })).toBe(
      "Ražotāja intervāls: 15 000 km / 12 mēn.",
    );
    expect(formatOemOilCaption({ km: 25_000, kmMin: 10_000, months: 12 })).toBe(
      "Ražotāja intervāls mainīgs: 10 000 līdz 25 000 km / 12 mēn.",
    );
    expect(formatOemOilCaption({ km: 15_000, kmMin: null, months: 12 })).not.toContain("\u2014");
  });
});
