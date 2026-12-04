import { describe, expect, it } from "vitest";
import { isFutureLvDate } from "@/lib/mileage-future-date";

describe("isFutureLvDate", () => {
  const fixedNow = new Date(Date.UTC(2026, 5, 15, 12, 0, 0)); // 15.06.2026

  it("returns false for past and today", () => {
    expect(isFutureLvDate("01.01.2020", fixedNow)).toBe(false);
    expect(isFutureLvDate("15.06.2026", fixedNow)).toBe(false);
  });

  it("returns true for dates beyond now plus one day slack", () => {
    expect(isFutureLvDate("20.08.2026", fixedNow)).toBe(true);
    expect(isFutureLvDate("08.2027", fixedNow)).toBe(true); // month-only → day 1
  });

  it("returns false for invalid or empty input", () => {
    expect(isFutureLvDate("", fixedNow)).toBe(false);
    expect(isFutureLvDate("not-a-date", fixedNow)).toBe(false);
    expect(isFutureLvDate("32.13.2025", fixedNow)).toBe(false);
  });
});