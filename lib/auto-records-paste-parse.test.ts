import { describe, expect, it } from "vitest";
import {
  extractCountryFromLocation,
  formatAutoRecordsDateForOutput,
  formatSourceDatePreservingMonth,
  isMonthPrecisionDate,
  looksLikeOfficialDealerServiceNarrative,
  normalizeAutoRecordsOdometer,
  parseOfficialDealerServiceNarrativePaste,
  sanitizeMileageCountryField,
  sortAutoRecordsDescending,
  type AutoRecordsServiceRow,
} from "@/lib/auto-records-paste-parse";

describe("normalizeAutoRecordsOdometer", () => {
  it("removes km label, commas, and spaces", () => {
    expect(normalizeAutoRecordsOdometer("125,430 km")).toBe("125430");
    expect(normalizeAutoRecordsOdometer("1 234 567")).toBe("1234567");
  });

  it("returns empty for non-numeric input", () => {
    expect(normalizeAutoRecordsOdometer("")).toBe("");
    expect(normalizeAutoRecordsOdometer("km only")).toBe("");
  });
});

describe("formatAutoRecordsDateForOutput", () => {
  it("converts ISO to DD.MM.YYYY", () => {
    expect(formatAutoRecordsDateForOutput("2023-01-06")).toBe("06.01.2023");
  });

  it("pads month-year to 01.MM.YYYY", () => {
    expect(formatAutoRecordsDateForOutput("07.2026")).toBe("01.07.2026");
    expect(formatAutoRecordsDateForOutput("2026-07")).toBe("01.07.2026");
  });

  it("maps day 00 to 01", () => {
    expect(formatAutoRecordsDateForOutput("00.03.2020")).toBe("01.03.2020");
  });

  it("returns empty for blank input", () => {
    expect(formatAutoRecordsDateForOutput("")).toBe("");
    expect(formatAutoRecordsDateForOutput("   ")).toBe("");
  });
});

describe("formatSourceDatePreservingMonth", () => {
  it("keeps MM.YYYY without inventing a day", () => {
    expect(formatSourceDatePreservingMonth("7.2026")).toBe("07.2026");
    expect(formatSourceDatePreservingMonth("2026-03")).toBe("03.2026");
  });

  it("falls back to full date formatting for day precision", () => {
    expect(formatSourceDatePreservingMonth("2023-05-11")).toBe("11.05.2023");
  });
});

describe("isMonthPrecisionDate", () => {
  it("detects month-only tokens", () => {
    expect(isMonthPrecisionDate("03.2024")).toBe(true);
    expect(isMonthPrecisionDate("2024-03")).toBe(true);
    expect(isMonthPrecisionDate("15.03.2024")).toBe(false);
  });
});

describe("extractCountryFromLocation", () => {
  it("uses last word after comma", () => {
    expect(extractCountryFromLocation("Vicenza, Italy")).toBe("Itālija");
    expect(extractCountryFromLocation("Marupe, Latvia")).toBe("Latvija");
  });

  it("ignores placeholders and pure numbers", () => {
    expect(extractCountryFromLocation("-")).toBe("");
    expect(extractCountryFromLocation("12345")).toBe("");
    expect(extractCountryFromLocation("")).toBe("");
  });
});

describe("sanitizeMileageCountryField", () => {
  it("rejects digit-only country cells", () => {
    expect(sanitizeMileageCountryField("50137")).toBe("");
    expect(sanitizeMileageCountryField("—")).toBe("");
  });

  it("normalizes known country names to LV", () => {
    expect(sanitizeMileageCountryField("Germany")).toBe("Vācija");
  });
});

describe("sortAutoRecordsDescending", () => {
  it("orders newest date first, then higher odometer", () => {
    const rows: AutoRecordsServiceRow[] = [
      { date: "01.01.2020", odometer: "10000", country: "" },
      { date: "01.06.2021", odometer: "20000", country: "" },
      { date: "01.06.2021", odometer: "25000", country: "" },
    ];
    const sorted = sortAutoRecordsDescending(rows);
    expect(sorted.map((r) => r.odometer)).toEqual(["25000", "20000", "10000"]);
  });
});

describe("official dealer service narrative paste", () => {
  it("detects narrative layout", () => {
    const sample = "02.2026. (278 484 km | Vācija): Veikta regulārā apkope.";
    expect(looksLikeOfficialDealerServiceNarrative(sample)).toBe(true);
    expect(looksLikeOfficialDealerServiceNarrative("random text")).toBe(false);
  });

  it("parses month, km, and country without description", () => {
    const rows = parseOfficialDealerServiceNarrativePaste(`
02.2026. (278 484 km | Vācija): Veikta regulārā apkope;
11.2024. (210 000 km | Latvija): CT;
`);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.date).toBe("01.02.2026");
    expect(rows[0]?.odometer).toBe("278484");
    expect(rows[0]?.country).toBe("Vācija");
    expect(rows[1]?.odometer).toBe("210000");
  });

  it("skips lines that look like years mistaken for odometer", () => {
    const rows = parseOfficialDealerServiceNarrativePaste("02.2020. (2020 km | Test): apkope");
    expect(rows).toHaveLength(0);
  });
});