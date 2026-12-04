import { describe, expect, it } from "vitest";
import {
  extractOdometerFromFragment,
  findDateInString,
  isAutoRecordsYearFalsePositive,
  parseFlexibleDateToken,
  rowFromDateKmFragment,
  scanAutoRecordsDateOdometerPairs,
} from "@/lib/auto-records-date-odometer-parse";

describe("parseFlexibleDateToken", () => {
  it("konvertē ISO un slīpsvītras", () => {
    expect(parseFlexibleDateToken("2024-03-25")).toMatch(/25\.03\.2024/);
    expect(parseFlexibleDateToken("3/3/2024")).toMatch(/03\.03\.2024/);
  });
});

describe("isAutoRecordsYearFalsePositive", () => {
  it("atzīst 19xx/20xx bez km", () => {
    expect(isAutoRecordsYearFalsePositive("2023", false)).toBe(true);
    expect(isAutoRecordsYearFalsePositive("2023", true)).toBe(false);
    expect(isAutoRecordsYearFalsePositive("150000", false)).toBe(false);
  });
});

describe("extractOdometerFromFragment", () => {
  it("izvelk km ar atdalītājiem", () => {
    expect(extractOdometerFromFragment("Vicenza 281,122 km ServiceVisit")).toBe("281122");
  });

  it("neuztver gadu bez km vienības", () => {
    expect(extractOdometerFromFragment("2023 something")).toBe("");
    expect(extractOdometerFromFragment("1999 model year")).toBe("");
    expect(extractOdometerFromFragment("2019 rebuilt")).toBe("");
  });

  it("neapgriež garākus skaitļus līdz prefiksam", () => {
    expect(extractOdometerFromFragment("123456")).toBe("123456");
    expect(extractOdometerFromFragment("odometer 150000 next")).toBe("150000");
  });

  it("atstāj km ar atstarpi un komatu", () => {
    expect(extractOdometerFromFragment("123 456 km")).toBe("123456");
    expect(extractOdometerFromFragment("45 000 km")).toBe("45000");
    expect(extractOdometerFromFragment("100km")).toBe("100");
  });

  it("ļauj zemu nobraukumu, ja ir km vienība", () => {
    expect(extractOdometerFromFragment("2023 km")).toBe("2023");
    expect(extractOdometerFromFragment("123 km")).toBe("123");
  });

  it("pēc ISO datuma prefiksa noraida gadu bez km", () => {
    expect(extractOdometerFromFragment("2024-03-25 2023 note")).toBe("");
    expect(extractOdometerFromFragment("45 120 km")).toBe("45120");
  });

  it("atgriež tukšu, ja nav km signāla", () => {
    expect(extractOdometerFromFragment("nav skaitļu")).toBe("");
    expect(extractOdometerFromFragment("")).toBe("");
  });
});

describe("findDateInString", () => {
  it("atrodate tokenu virknē", () => {
    expect(findDateInString("ievads 2024-03-25 beigas")).toMatch(/25\.03\.2024/);
  });
});

describe("rowFromDateKmFragment", () => {
  it("saliek rindu no datuma un konteksta", () => {
    const row = rowFromDateKmFragment("2024-03-25", "45 000 km");
    expect(row).toMatchObject({ odometer: "45000" });
    expect(row?.date).toMatch(/25\.03\.2024/);
  });

  it("neveido rindu, ja kontekstā tikai gads", () => {
    expect(rowFromDateKmFragment("2024-03-25", "2023 something")).toBeNull();
  });
});

describe("scanAutoRecordsDateOdometerPairs", () => {
  it("neizdomā nobraukumu no gada vārda kontekstā", () => {
    const text = "2024-03-25 Vicenza 2023 something";
    const rows = scanAutoRecordsDateOdometerPairs(text);
    expect(rows.some((r) => r.odometer === "202" || r.odometer === "2023")).toBe(false);
  });
});