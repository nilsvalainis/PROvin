import { describe, expect, it } from "vitest";
import {
  extractOdometerFromFragment,
  findDateInString,
  parseFlexibleDateToken,
  rowFromDateKmFragment,
  scanAutoRecordsDateOdometerPairs,
} from "@/lib/auto-records-date-odometer-parse";

describe("parseFlexibleDateToken", () => {
  it("normalizē ISO, slīpsvītras un defises uz DD.MM.YYYY", () => {
    expect(parseFlexibleDateToken("2024-03-15")).toBe("15.03.2024");
    expect(parseFlexibleDateToken("15/03/2024")).toBe("15.03.2024");
    expect(parseFlexibleDateToken("15-03-2024")).toBe("15.03.2024");
  });

  it("tukša ievade", () => {
    expect(parseFlexibleDateToken("")).toBe("");
  });

  it("brīvs teksts «nav datuma» nedrīkst iziet kā datums", () => {
    expect(parseFlexibleDateToken("nav datuma")).toBe("");
  });
});

describe("extractOdometerFromFragment", () => {
  it("atpazīst km ar atdalītājiem un ServiceVisit", () => {
    expect(extractOdometerFromFragment("125 430 km ServiceVisit")).toBe("125430");
    expect(extractOdometerFromFragment("12.500 km")).toBe("12500");
  });

  it("pēc ISO datuma noņemšanas atpazīst 145000 km, nevis 1145000", () => {
    expect(extractOdometerFromFragment("2023-05-01 145000 km")).toBe("145000");
  });

  it("vienīgais «2023» nedrīkst atgriezt «202» kā km", () => {
    expect(extractOdometerFromFragment("2023")).toBe("");
  });

  it("ignorē fragmentu bez km", () => {
    expect(extractOdometerFromFragment("tikai teksts")).toBe("");
  });

  it("robežgadījumi: atstarpes, punkti, komati un tukša virkne", () => {
    expect(extractOdometerFromFragment("145 000 km")).toBe("145000");
    expect(extractOdometerFromFragment("145.000 km")).toBe("145000");
    expect(extractOdometerFromFragment("145,000 km")).toBe("145000");
    expect(extractOdometerFromFragment("")).toBe("");
  });
});

describe("findDateInString", () => {
  it("atrod pirmo datuma tokenu tekstā", () => {
    expect(findDateInString("Serviss 01.02.2020 pie 120000 km")).toBe("01.02.2020");
    expect(findDateInString("bez datuma")).toBeNull();
  });
});

describe("rowFromDateKmFragment / scanAutoRecordsDateOdometerPairs", () => {
  it("izveido rindu tikai ar abiem laukiem", () => {
    const row = rowFromDateKmFragment("2021-06-01", "88300 km Latvija");
    expect(row).toMatchObject({ date: "01.06.2021", odometer: "88300" });
    expect(rowFromDateKmFragment("01.06.2021", "bez km")).toBeNull();
  });

  it("skenē vairākus pārus un dublikātus izlaiž", () => {
    const text = "2020-01-10 xx 50.000 km yy 2021-03-11 zz 88.300 km";
    const rows = scanAutoRecordsDateOdometerPairs(text);
    expect(rows.length).toBe(2);
    expect(rows[0]!.odometer).toBe("50000");
    expect(rows[1]!.odometer).toBe("88300");
  });
});