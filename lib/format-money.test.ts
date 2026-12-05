import { describe, expect, it } from "vitest";
import { formatMoneyEur } from "@/lib/format-money";

describe("formatMoneyEur", () => {
  it("formats whole and fractional EUR from cents", () => {
    const eur = formatMoneyEur(3999, "EUR");
    expect(eur).toMatch(/39[,.]99/);
    expect(eur).toMatch(/€|EUR/);
  });

  it("returns dash for null, undefined, NaN and non-finite", () => {
    expect(formatMoneyEur(null, "EUR")).toBe("-");
    expect(formatMoneyEur(undefined, "EUR")).toBe("-");
    expect(formatMoneyEur(Number.NaN, "EUR")).toBe("-");
    expect(formatMoneyEur(Number.POSITIVE_INFINITY, "EUR")).toBe("-");
  });

  it("defaults invalid currency to EUR", () => {
    expect(formatMoneyEur(100, "")).toMatch(/€|EUR/);
    expect(formatMoneyEur(100, "EURO")).toMatch(/€|EUR/);
  });

  it("rounds negative cents without throwing", () => {
    const out = formatMoneyEur(-50, "EUR");
    expect(out).not.toBe("-");
    expect(out).toMatch(/-/);
  });
});