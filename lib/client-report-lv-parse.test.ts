import { describe, expect, it } from "vitest";
import {
  extractRegistryStructuredFields,
  intervalRunKm,
  normalizeRoadTaxDisplay,
  parseBrakeAssPairs,
  parseTaRating0Snippet,
  stripParentheticalTail,
  type OdometerHistoryPoint,
} from "@/lib/client-report-lv-parse";

describe("stripParentheticalTail / normalizeRoadTaxDisplay", () => {
  it("removes trailing parenthetical notes from tax lines", () => {
    expect(stripParentheticalTail("237,00 EUR (aprēķināts pēc likmes)")).toBe("237,00 EUR");
    expect(normalizeRoadTaxDisplay("  120,50 EUR (info)  ")).toBe("120,50 EUR");
  });

  it("leaves lines without parentheses unchanged", () => {
    expect(normalizeRoadTaxDisplay("0,00 EUR")).toBe("0,00 EUR");
  });
});

describe("intervalRunKm", () => {
  it("computes non-negative deltas between ascending points", () => {
    const pts: OdometerHistoryPoint[] = [
      { t: 1, mileageKm: 10_000 },
      { t: 2, mileageKm: 15_500 },
      { t: 3, mileageKm: 14_000 },
    ];
    expect(intervalRunKm(pts)).toEqual([0, 5500, 0]);
  });

  it("returns single zero for one point", () => {
    expect(intervalRunKm([{ t: 1, mileageKm: 5000 }])).toEqual([0]);
  });
});

describe("extractRegistryStructuredFields", () => {
  it("reads key:value and tab-separated CSDD-style rows", () => {
    const raw = `
first_reg_date\t15.03.2018
gross_weight\t1850 kg
road_tax\t237,00 EUR (info)
plate_number\tAB1234
fuel_type\tBenzīns
`;
    const st = extractRegistryStructuredFields(raw);
    expect(st.firstReg).toBe("15.03.2018");
    expect(st.grossWeight).toBe("1850 kg");
    expect(st.roadTax).toBe("237,00 EUR (info)");
    expect(st.plateNumber).toBe("AB1234");
    expect(st.fuelType).toBe("Benzīns");
  });

  it("returns nulls for empty paste", () => {
    const st = extractRegistryStructuredFields("\n\n");
    expect(st.makeModel).toBeNull();
    expect(st.plateNumber).toBeNull();
  });
});

describe("parseBrakeAssPairs", () => {
  it("extracts two axle brake efficiency values", () => {
    const raw = "Ass 1: 78%\nAss 2: 81%";
    expect(parseBrakeAssPairs(raw)).toEqual({ ass1: "78%", ass2: "81%" });
  });

  it("returns null when pattern missing", () => {
    expect(parseBrakeAssPairs("nav datu")).toBeNull();
  });
});

describe("parseTaRating0Snippet", () => {
  it("captures rating 0 block headline", () => {
    const raw = "Pēdējā pārbaude vērtējums: 0\nBremžu sistēma darbojas.";
    expect(parseTaRating0Snippet(raw)).toMatch(/vērtējums.*0/i);
  });

  it("returns null without rating 0", () => {
    expect(parseTaRating0Snippet("Novērtējums 1\nOK")).toBeNull();
  });
});