import { describe, expect, it } from "vitest";
import {
  extractRegistryStructuredFields,
  intervalRunKm,
  normalizeRoadTaxDisplay,
  stripParentheticalTail,
} from "@/lib/client-report-lv-parse";

describe("client report LV parse utilities", () => {
  it("strips parenthetical tail from road tax", () => {
    expect(stripParentheticalTail("237,00 EUR (papildu skaidrojums)")).toBe("237,00 EUR");
    expect(normalizeRoadTaxDisplay("  100,00 EUR (x)  ")).toBe("100,00 EUR");
  });

  it("computes interval run km along sorted history", () => {
    const runs = intervalRunKm([
      { t: 1, mileageKm: 100_000 },
      { t: 2, mileageKm: 105_000 },
      { t: 3, mileageKm: 104_000 },
    ]);
    expect(runs).toEqual([0, 5000, 0]);
  });

  it("extracts structured fields from key:value paste", () => {
    const csdd = `
first_reg_date: 2015-03-10
gross_weight: 1850
road_tax: 45,00 EUR (info)
plate_number: TEST-01
`;
    const f = extractRegistryStructuredFields(csdd);
    expect(f.firstReg).toMatch(/2015/);
    expect(f.grossWeight).toBe("1850");
    expect(f.plateNumber).toMatch(/TEST/);
  });

  it.todo("extractRegistryStructuredFields: road_tax vērtībā jānoņem teksts iekavās (normalizeRoadTaxDisplay)");
});