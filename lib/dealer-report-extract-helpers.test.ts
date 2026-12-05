import { describe, expect, it } from "vitest";
import { countryFromDealerName, dealerPartNameLv } from "@/lib/dealer-report-extract";

describe("countryFromDealerName", () => {
  it("returns empty for blank or unrecognized dealer names", () => {
    expect(countryFromDealerName("")).toBe("");
    expect(countryFromDealerName("Demo Garage Local")).toBe("");
  });

  it("detects country from common dealer name suffixes", () => {
    expect(countryFromDealerName("BMW Niederlassung München, Deutschland")).toBe("Vācija");
    expect(countryFromDealerName("Service Centrum Latvia SIA")).toBe("Latvija");
    expect(countryFromDealerName("Volvo Poland Sp. z o.o.")).toBe("Polija");
  });
});

describe("dealerPartNameLv", () => {
  it("translates known service work terms to Latvian", () => {
    expect(dealerPartNameLv("Oil filter element")).toMatch(/eļļas/i);
    expect(dealerPartNameLv("Repair kit, brake pads front")).toMatch(/bremžu/i);
  });

  it("returns trimmed original for unknown proprietary labels", () => {
    const raw = "XYZ-9999 OEM-only label";
    expect(dealerPartNameLv(raw)).toBe(raw);
  });

  it("handles empty input", () => {
    expect(dealerPartNameLv("")).toBe("");
    expect(dealerPartNameLv("   ")).toBe("");
  });
});