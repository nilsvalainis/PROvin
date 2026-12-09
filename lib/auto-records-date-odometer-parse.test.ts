import { describe, expect, it } from "vitest";
import {
  extractOdometerFromFragment,
  findDateInString,
  parseFlexibleDateToken,
  rowFromDateKmFragment,
} from "@/lib/auto-records-date-odometer-parse";

describe("parseFlexibleDateToken", () => {
  it("konvertē ISO un slīpsvītras", () => {
    expect(parseFlexibleDateToken("2024-03-25")).toMatch(/25\.03\.2024/);
    expect(parseFlexibleDateToken("3/3/2024")).toMatch(/03\.03\.2024/);
  });
});

describe("extractOdometerFromFragment", () => {
  it("izvelk km ar atdalītājiem", () => {
    expect(extractOdometerFromFragment("Vicenza 281,122 km ServiceVisit")).toBe("281122");
  });

  it.todo("neuztver gadu kā nobraukumu - šobrīd atgriež \"202\" no \"2023\" (lib/auto-records-date-odometer-parse.ts)");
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
});