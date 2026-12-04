import { describe, expect, it } from "vitest";
import { formatEurFromCents, parseEuroTextToCents } from "@/lib/money-eur";

describe("money-eur", () => {
  it("formats cents like legacy order-upsell helper", () => {
    expect(formatEurFromCents(9999)).toBe("99,99 €");
    expect(formatEurFromCents(-1250)).toBe("-12,50 €");
  });

  it("parses euro text with optional bounds", () => {
    expect(parseEuroTextToCents("79,99 €")).toBe(7999);
    expect(parseEuroTextToCents("", { minCents: 100 })).toBeNull();
    expect(parseEuroTextToCents("0,50", { minCents: 100 })).toBe("invalid");
    expect(parseEuroTextToCents("abc")).toBe("invalid");
  });
});