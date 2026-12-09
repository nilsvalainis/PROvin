import { describe, expect, it } from "vitest";
import {
  detectCurrencyCode,
  parseAmountBounds,
  setEcbDailyRatesForTests,
  convertAmountTextToEur,
} from "@/lib/currency-eur-convert";

describe("detectCurrencyCode", () => {
  it("finds currency tokens in amount text", () => {
    expect(detectCurrencyCode("510 000 CZK")).toBe("CZK");
    expect(detectCurrencyCode("$12,500")).toBe("USD");
    expect(detectCurrencyCode("12 500")).toBe("");
  });
});

describe("parseAmountBounds", () => {
  it("parses single amount with European grouping", () => {
    expect(parseAmountBounds("125 500,50 PLN")).toEqual({ lo: 125500.5, hi: 125500.5 });
  });

  it("parses numeric ranges", () => {
    const b = parseAmountBounds("510 000 - 520 000 CZK");
    expect(b?.lo).toBe(510_000);
    expect(b?.hi).toBe(520_000);
  });

  it("returns null without digits", () => {
    expect(parseAmountBounds("nav cenas")).toBeNull();
    expect(parseAmountBounds("")).toBeNull();
  });
});

describe("convertAmountTextToEur with ECB table", () => {
  it("converts PLN using cached ECB rate", () => {
    setEcbDailyRatesForTests({ date: "2026-10-15", rates: { PLN: 4.3 } });
    const c = convertAmountTextToEur("43 000 PLN");
    expect(c?.converted).toBe(true);
    expect(c?.display).toMatch(/10 000/);
    setEcbDailyRatesForTests(null);
  });
});