import { describe, expect, it } from "vitest";
import { formatMoneyEur } from "@/lib/format-money";

describe("formatMoneyEur", () => {
  it("formatē centus kā EUR ar lv-LV", () => {
    const s = formatMoneyEur(3999, "EUR");
    expect(s).toMatch(/39,99/);
    expect(s).toMatch(/€|EUR/);
  });

  it("nezināma vērtība → defise", () => {
    expect(formatMoneyEur(null, "EUR")).toBe("-");
    expect(formatMoneyEur(Number.NaN, "EUR")).toBe("-");
  });

  it("noklusējuma valūta EUR", () => {
    expect(formatMoneyEur(100, null)).toMatch(/1,00/);
  });
});