import { describe, expect, it } from "vitest";
import {
  hasAnyVinScanPlate,
  isValidScanPlate,
  normalizeScanPlate,
  parseVinScanPlates,
} from "@/lib/vin-scan/plates";

describe("normalizeScanPlate", () => {
  it("augšējie burti, bez atstarpēm un defisēm", () => {
    expect(normalizeScanPlate(" ab-12 ")).toBe("AB12");
    expect(normalizeScanPlate("nl-12-ab")).toBe("NL12AB");
  });
});

describe("isValidScanPlate", () => {
  it("LV robežas", () => {
    expect(isValidScanPlate("lv", "KG982")).toBe(true);
    expect(isValidScanPlate("lv", "A")).toBe(false);
    expect(isValidScanPlate("lv", "ABCD123")).toBe(false);
  });

  it("SE formāts", () => {
    expect(isValidScanPlate("se", "ABC12A")).toBe(true);
    expect(isValidScanPlate("se", "AB12")).toBe(false);
  });

  it("nederīgas zīmes", () => {
    expect(isValidScanPlate("uk", "AB!12")).toBe(false);
  });
});

describe("parseVinScanPlates / hasAnyVinScanPlate", () => {
  it("normalizē objektu un atpazīst vismaz vienu valsti", () => {
    const p = parseVinScanPlates({ lv: "kg-982", nl: "", uk: "xx" });
    expect(p.lv).toBe("KG982");
    expect(hasAnyVinScanPlate(p)).toBe(true);
    expect(hasAnyVinScanPlate(parseVinScanPlates(null))).toBe(false);
  });
});