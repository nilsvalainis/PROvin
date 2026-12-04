import { describe, expect, it } from "vitest";
import { isFutureLvDate } from "@/lib/mileage-future-date";

describe("isFutureLvDate", () => {
  const now = new Date(Date.UTC(2026, 5, 15, 12, 0, 0));

  it("atpazīst nākotnes datumu ar dienu", () => {
    expect(isFutureLvDate("20.07.2026", now)).toBe(true);
  });

  it("atpazīst nākotnes datumu bez dienas kā mēneša sākumu", () => {
    expect(isFutureLvDate("08.2027", now)).toBe(true);
  });

  it("pagātnes un šodienas datums nav nākotne", () => {
    expect(isFutureLvDate("01.01.2020", now)).toBe(false);
    expect(isFutureLvDate("15.06.2026", now)).toBe(false);
  });

  it("nekorekts formāts → false", () => {
    expect(isFutureLvDate("2026-06-15", now)).toBe(false);
    expect(isFutureLvDate("", now)).toBe(false);
  });
});