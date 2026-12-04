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

  it("pēc ISO datuma prefiksa ņem pilnu 5-ciparu odometru", () => {
    expect(extractOdometerFromFragment("2024-01-15 - 98500")).toBe("98500");
  });

  it("gada skaitlis bez km nerada nobraukumu", () => {
    expect(extractOdometerFromFragment("2023")).toBe("");
  });

  it("atbalsta komatu un punktu tūkstošos ar km", () => {
    expect(extractOdometerFromFragment("145,200 km")).toBe("145200");
    expect(extractOdometerFromFragment("145.200 km")).toBe("145200");
  });

  it("neuzņem jūdzes kā kilometrus", () => {
    expect(extractOdometerFromFragment("85400 miles")).toBe("");
    expect(extractOdometerFromFragment("54 200 mi")).toBe("");
  });

  it("noraida pārlieku lielu nobraukumu", () => {
    expect(extractOdometerFromFragment("99999999 km")).toBe("");
    expect(extractOdometerFromFragment("9999999 km")).toBe("9999999");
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
    expect(rows[0]!.odometer).toBe("101500");
  });

  it("ar atstarpēm tūkstošos sagrābj pilnu odometru", () => {
    const rows = scanAutoRecordsDateOdometerPairs("2024-02-01 apmeklējums 101 500 km");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.odometer).toBe("101500");
    expect(rows[0]!.country).not.toMatch(/500/);
  });

  it("atbalsta komatu tūkstošos skenējumā", () => {
    const rows = scanAutoRecordsDateOdometerPairs("01.03.2024 serviss 212,360 km");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.odometer).toBe("212360");
  });

  it("neuzņem jūdzes skenējumā", () => {
    const rows = scanAutoRecordsDateOdometerPairs("2024-02-01 54000 miles");
    expect(rows).toEqual([]);
  });

  it("returns empty array when no pairs", () => {
    expect(scanAutoRecordsDateOdometerPairs("nav datu")).toEqual([]);
  });
});