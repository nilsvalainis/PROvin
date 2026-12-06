import { describe, expect, it } from "vitest";
import {
  extractOdometerFromFragment,
  parseFlexibleDateToken,
  rowFromDateKmFragment,
  scanAutoRecordsDateOdometerPairs,
} from "@/lib/auto-records-date-odometer-parse";
import { normalizeAutoRecordsOdometer, parseAutoRecordsPaste } from "@/lib/auto-records-paste-parse";
import { parseCarverticalOdometerLine } from "@/lib/carvertical-pdf-parse";
import { MILES_TO_KM } from "@/lib/miles-to-km";
import { parseMileageHistoryOdometerPaste } from "@/lib/mileage-history-odometer-paste-parse";
import { readOdometerKm } from "@/lib/odometer-parse";
import { sanitizePdfTextForParsing } from "@/lib/pdf-text-sanitize-for-parse";

describe("readOdometerKm", () => {
  it("neapgriež garu skaitli līdz pirmajiem trim cipariem", () => {
    expect(readOdometerKm("123456")).toBe("123456");
    expect(readOdometerKm("odometer 150000 next")).toBe("150000");
    expect(extractOdometerFromFragment("123456")).toBe("123456");
  });

  it("saliek tūkstošu atdalītājus", () => {
    expect(readOdometerKm("123 456 km")).toBe("123456");
    expect(readOdometerKm("45 000 km")).toBe("45000");
    expect(readOdometerKm("45 120 km")).toBe("45120");
    expect(readOdometerKm("145,200 km")).toBe("145200");
    expect(readOdometerKm("145.200 km")).toBe("145200");
    expect(readOdometerKm("12.500 km")).toBe("12500");
    expect(readOdometerKm("98.000 km")).toBe("98000");
    expect(readOdometerKm("125 430 km ServiceVisit")).toBe("125430");
    expect(readOdometerKm("Vicenza 281,122 km ServiceVisit")).toBe("281122");
    expect(readOdometerKm(`210${"\u00a0"}500 km`)).toBe("210500");
    expect(readOdometerKm("100km")).toBe("100");
    expect(readOdometerKm("123 km")).toBe("123");
  });

  it("gadu bez km neņem, ar km atstāj", () => {
    expect(readOdometerKm("2023")).toBe("");
    expect(readOdometerKm("2023 something")).toBe("");
    expect(readOdometerKm("1999 model year")).toBe("");
    expect(readOdometerKm("2019 rebuilt")).toBe("");
    expect(readOdometerKm("2023")).not.toBe("202");
    expect(readOdometerKm("2023 km")).toBe("2023");
    expect(readOdometerKm("1999 km")).toBe("1999");
    expect(readOdometerKm("1979")).toBe("1979");
    expect(readOdometerKm("2101")).toBe("2101");
  });

  it("datuma cipari nepielīp pie nobraukuma", () => {
    expect(readOdometerKm("2023-05-01 145000 km")).toBe("145000");
    expect(readOdometerKm("2024-01-15 - 98500")).toBe("98500");
    expect(extractOdometerFromFragment("2024-03-25 2023 note")).toBe("");
  });

  it("jūdzes nav kilometri, ja pārrēķins nav ieslēgts", () => {
    expect(readOdometerKm("85400 miles")).toBe("");
    expect(readOdometerKm("54 200 mi")).toBe("");
    expect(readOdometerKm("10000 mi")).not.toBe("10000");
  });

  it("jūdzes pārrēķina uz km", () => {
    const km = String(Math.round(10000 * MILES_TO_KM));
    expect(readOdometerKm("10000 mi", { convertMiles: true })).toBe(km);
    expect(readOdometerKm("10,000 miles", { convertMiles: true })).toBe(km);
    expect(readOdometerKm("100 jūdžes", { convertMiles: true })).toBe(
      String(Math.round(100 * MILES_TO_KM)),
    );
  });

  it("tukšs, negatīvs un pārāk liels", () => {
    expect(readOdometerKm("")).toBe("");
    expect(readOdometerKm("nav skaitļu")).toBe("");
    expect(readOdometerKm("-100 km")).toBe("");
    expect(readOdometerKm("\u2212500 km")).toBe("");
    expect(readOdometerKm("0 km")).toBe("0");
    expect(readOdometerKm("9999999 km")).toBe("9999999");
    expect(readOdometerKm("99999999 km")).toBe("");
    expect(readOdometerKm("10 000 000 km")).toBe("");
  });
});

describe("AUTO RECORDS datums un skenēšana", () => {
  it("nederīgu datuma tekstu neatstāj", () => {
    expect(parseFlexibleDateToken("nav datuma")).toBe("");
    expect(parseFlexibleDateToken("2024-03-25")).toBe("25.03.2024");
    expect(parseFlexibleDateToken("03.2024")).toBe("01.03.2024");
  });

  it("gads vienā kontekstā neveido rindu un neapgriežas līdz 202", () => {
    expect(rowFromDateKmFragment("2024-03-25", "2023 something")).toBeNull();
    const rows = scanAutoRecordsDateOdometerPairs("2024-03-25 Vicenza 2023 something");
    expect(rows.some((r) => r.odometer === "202" || r.odometer === "2023")).toBe(false);
  });

  it("skenē pilnu nobraukumu, nevis prefiksu", () => {
    const plain = scanAutoRecordsDateOdometerPairs("2024-02-01 101500");
    expect(plain[0]?.odometer).toBe("101500");

    const spaced = scanAutoRecordsDateOdometerPairs("2024-02-01 apmeklējums 101 500 km");
    expect(spaced[0]?.odometer).toBe("101500");
    expect(spaced[0]?.country ?? "").not.toMatch(/500/);

    const comma = scanAutoRecordsDateOdometerPairs("01.03.2024 serviss 212,360 km");
    expect(comma[0]?.odometer).toBe("212360");

    const pair = scanAutoRecordsDateOdometerPairs(
      "2020-01-10 xx 50.000 km yy 2021-03-11 zz 88.300 km",
    );
    expect(pair.map((r) => r.odometer)).toEqual(["50000", "88300"]);
    expect(scanAutoRecordsDateOdometerPairs("2024-02-01 54000 miles")).toEqual([]);
  });

  it("iekopēta tabula patur 6 km un 123456 km", () => {
    const rows = parseAutoRecordsPaste(
      [
        "ODOMETER CHECK",
        "2024-02-01 - 123456 km ServiceVisit",
        "2017-12-13 Riga, Latvia 6 km ServiceVisit",
      ].join("\n"),
    );
    expect(rows.find((r) => r.date === "01.02.2024")?.odometer).toBe("123456");
    expect(rows.find((r) => r.date === "13.12.2017")?.odometer).toBe("6");
    expect(rows.find((r) => r.date === "13.12.2017")?.country).toBe("Latvija");
    expect(normalizeAutoRecordsOdometer("50,137 km")).toBe("50137");
    expect(normalizeAutoRecordsOdometer("12.500")).toBe("12500");
  });
});

describe("CarVertical un Mileage history", () => {
  it("valsts starp datumu un km, jūdzes uz km", () => {
    const lv = parseCarverticalOdometerLine("03.2024. Latvija 210 500 km");
    expect(lv).toMatchObject({ date: "01.03.2024", odometer: "210500", country: "Latvija" });

    const ba = parseCarverticalOdometerLine("05.2019. Bosnija un Hercegovina 123,456 km");
    expect(ba?.odometer).toBe("123456");
    expect(ba?.country).toBe("Bosnija un Hercegovina");

    const de = parseCarverticalOdometerLine("10.06.2018. Germany 100 km");
    expect(de?.country).toBe("Vācija");
    expect(de?.odometer).toBe("100");

    const ru = parseCarverticalOdometerLine("15.06.2020. Латвия 1000 km");
    expect(ru?.country).toBe("Latvija");

    const us = parseCarverticalOdometerLine("10.06.2018. United States 10000 mi");
    expect(us?.country).toBe("ASV");
    expect(us?.odometer).toBe(String(Math.round(10000 * MILES_TO_KM)));

    const plain = parseCarverticalOdometerLine("15.06.2020. 142 300 km");
    expect(plain).toMatchObject({ date: "15.06.2020", odometer: "142300", country: "" });
  });

  it("Mileage history pieņem punktu tūkstošos un 0 km", () => {
    const rows = parseMileageHistoryOdometerPaste(
      ["Inspection", "98.000 km", "2020-05-01", "Registry", "0 km", "2016-12-29"].join("\n"),
    );
    expect(rows.find((r) => r.date === "01.05.2020")?.odometer).toBe("98000");
    expect(rows.find((r) => r.date === "29.12.2016")?.odometer).toBe("0");
  });
});

describe("PDF teksta tīrīšana pirms parsēšanas", () => {
  it("neiegriež atstarpi garā nobraukuma vidū", () => {
    expect(sanitizePdfTextForParsing("Riga123456km")).toBe("Riga 123456km");
    expect(sanitizePdfTextForParsing("Riga123456km")).not.toContain("123 456");
  });
});
