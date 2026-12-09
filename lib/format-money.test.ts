import { describe, expect, it } from "vitest";
import { formatMoneyEur } from "@/lib/format-money";

describe("formatMoneyEur", () => {
  it("formats whole and fractional euro amounts from cents", () => {
    expect(formatMoneyEur(9999, "EUR")).toMatch(/99[,.]99/);
    expect(formatMoneyEur(100, "EUR")).toMatch(/1[,.]00/);
    expect(formatMoneyEur(0, "EUR")).toMatch(/0[,.]00/);
  });

  it("defaults currency to EUR when missing or invalid", () => {
    expect(formatMoneyEur(500, null)).toMatch(/EUR|€/);
    expect(formatMoneyEur(500, undefined)).toMatch(/EUR|€/);
    expect(formatMoneyEur(500, "EU")).toMatch(/EUR|€/);
  });

  it("returns dash for null, undefined, non-finite, or non-number", () => {
    expect(formatMoneyEur(null, "EUR")).toBe("-");
    expect(formatMoneyEur(undefined, "EUR")).toBe("-");
    expect(formatMoneyEur(Number.NaN, "EUR")).toBe("-");
    expect(formatMoneyEur(Number.POSITIVE_INFINITY, "EUR")).toBe("-");
    // @ts-expect-error runtime guard
    expect(formatMoneyEur("99", "EUR")).toBe("-");
  });
});