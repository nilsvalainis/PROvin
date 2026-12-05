import { describe, expect, it } from "vitest";
import { formatDealerGapMonths } from "@/lib/dealer-gap-format";

describe("formatDealerGapMonths", () => {
  it("formats short gaps in Latvian with correct plural", () => {
    expect(formatDealerGapMonths(0, "lv")).toBe("0 mēneši");
    expect(formatDealerGapMonths(1, "lv")).toBe("1 mēnesis");
    expect(formatDealerGapMonths(2, "lv")).toBe("2 mēneši");
    expect(formatDealerGapMonths(11, "lv")).toBe("11 mēneši");
    expect(formatDealerGapMonths(21, "lv")).toBe("21 mēnesis");
  });

  it("splits 24+ months into years and remainder in Latvian", () => {
    expect(formatDealerGapMonths(24, "lv")).toBe("2 gadi");
    expect(formatDealerGapMonths(27, "lv")).toBe("2 gadi 3 mēneši");
    expect(formatDealerGapMonths(36, "lv")).toBe("3 gadi");
  });

  it("supports English, German, and Russian plural rules", () => {
    expect(formatDealerGapMonths(1, "en")).toBe("1 month");
    expect(formatDealerGapMonths(2, "en")).toBe("2 months");
    expect(formatDealerGapMonths(1, "de")).toBe("1 Monat");
    expect(formatDealerGapMonths(2, "de")).toBe("2 Monate");
    expect(formatDealerGapMonths(5, "ru")).toBe("5 месяцев");
    expect(formatDealerGapMonths(22, "ru")).toBe("22 месяца");
  });

  it("rounds negative input to zero months", () => {
    expect(formatDealerGapMonths(-3, "lv")).toBe("0 mēneši");
    expect(formatDealerGapMonths(14.6, "lv")).toBe("15 mēneši");
  });
});