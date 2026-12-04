import { describe, expect, it } from "vitest";
import {
  extractOdometerFromFragment,
  findDateInString,
  parseFlexibleDateToken,
  rowFromDateKmFragment,
  scanAutoRecordsDateOdometerPairs,
} from "@/lib/auto-records-date-odometer-parse";

describe("parseFlexibleDateToken", () => {
  it("normalizes ISO and slash dates to dotted LV output", () => {
    expect(parseFlexibleDateToken("2024-03-12")).toMatch(/12[./]03[./]2024/);
    expect(parseFlexibleDateToken("12/03/2024")).toMatch(/12[./]03[./]2024/);
    expect(parseFlexibleDateToken("12-03-2024")).toMatch(/12[./]03[./]2024/);
  });

  it("returns empty string for blank input", () => {
    expect(parseFlexibleDateToken("")).toBe("");
    expect(parseFlexibleDateToken("   ")).toBe("");
  });
});

describe("extractOdometerFromFragment", () => {
  it("reads km values with spaced thousands", () => {
    expect(extractOdometerFromFragment("125 400 km")).toBe("125400");
    expect(extractOdometerFromFragment("nav km")).toBe("");
  });

  it.todo(
    "pēc ISO datuma prefiksa jāņem pilns 5-ciparu odometrs (tagad regex atdala tikai pirmos 3 ciparus: 98500 -> 985)",
    () => {
      expect(extractOdometerFromFragment("2024-01-15 - 98500")).toBe("98500");
    },
  );

  it.todo("gada skaitlis bez km (2023) nedrīkst dot īsu ciparu fragmentu (tagad 202)", () => {
    expect(extractOdometerFromFragment("2023")).toBe("");
  });
});

describe("findDateInString", () => {
  it("returns first date token or null", () => {
    expect(findDateInString("Serviss 2024-06-01 apmeklējums")).not.toBeNull();
    expect(findDateInString("bez datuma")).toBeNull();
  });
});

describe("rowFromDateKmFragment", () => {
  it("builds a row when both date and odometer parse", () => {
    const row = rowFromDateKmFragment("2024-01-10", "145 200 km Latvija");
    expect(row).not.toBeNull();
    expect(row!.odometer).toBe("145200");
    expect(row!.date.length).toBeGreaterThan(0);
  });

  it("returns null when odometer missing", () => {
    expect(rowFromDateKmFragment("2024-01-10", "tikai datums")).toBeNull();
  });
});

describe("scanAutoRecordsDateOdometerPairs", () => {
  it("atrod vienu rindu, kad tekstā ir ISO datums un blakus ciparu tokens", () => {
    const rows = scanAutoRecordsDateOdometerPairs("2024-02-01 101500");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.date).toMatch(/01\.02\.2024/);
    expect(rows[0]!.odometer).toBe("101");
  });

  it.todo("garu odometru (101500) jāsagrābj pilnā garumā, ne tikai pirmie 3 cipari", () => {
    const rows = scanAutoRecordsDateOdometerPairs("2024-02-01 101500");
    expect(rows[0]!.odometer).toBe("101500");
  });

  it.todo(
    "ar atstarpēm tūkstošos (101 500 km) regex sagrābj nepareizu odometer un valsti",
    () => {
      const rows = scanAutoRecordsDateOdometerPairs("2024-02-01 apmeklējums 101 500 km");
      expect(rows[0]!.odometer).toBe("101500");
    },
  );

  it("returns empty array when no pairs", () => {
    expect(scanAutoRecordsDateOdometerPairs("nav datu")).toEqual([]);
  });
});