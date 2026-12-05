import { describe, expect, it } from "vitest";
import { formatDealerGapMonths } from "@/lib/dealer-gap-format";

describe("formatDealerGapMonths", () => {
  it("LV: mēneši un gadi ar pareizu locījumu", () => {
    expect(formatDealerGapMonths(1, "lv")).toBe("1 mēnesis");
    expect(formatDealerGapMonths(2, "lv")).toBe("2 mēneši");
    expect(formatDealerGapMonths(21, "lv")).toBe("21 mēnesis");
    expect(formatDealerGapMonths(24, "lv")).toBe("2 gadi");
    expect(formatDealerGapMonths(27, "lv")).toBe("2 gadi 3 mēneši");
  });

  it("negatīvu un nederīgu noapaļo uz 0", () => {
    expect(formatDealerGapMonths(-5, "lv")).toBe("0 mēneši");
    expect(formatDealerGapMonths(11.6, "lv")).toBe("12 mēneši");
  });

  it("EN un RU pamata forma", () => {
    expect(formatDealerGapMonths(1, "en")).toBe("1 month");
    expect(formatDealerGapMonths(3, "en")).toBe("3 months");
    expect(formatDealerGapMonths(5, "ru")).toBe("5 месяцев");
  });
});