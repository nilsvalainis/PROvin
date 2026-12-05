import { describe, expect, it } from "vitest";
import { isFutureLvDate } from "@/lib/mileage-future-date";

const NOW = new Date("2026-06-15T12:00:00Z");

describe("isFutureLvDate", () => {
  it("nākotnes datums (ar +1 dienas buferi)", () => {
    expect(isFutureLvDate("20.06.2026", NOW)).toBe(true);
  });

  it("atbalsta MM.YYYY (mēneša precizitāte, diena = 1)", () => {
    expect(isFutureLvDate("05.2027", NOW)).toBe(true);
    expect(isFutureLvDate("07.2026", NOW)).toBe(true);
    expect(isFutureLvDate("06.2026", NOW)).toBe(false);
    expect(isFutureLvDate("01.2020", NOW)).toBe(false);
  });

  it("pagātne un šodiena nav nākotne", () => {
    expect(isFutureLvDate("01.01.2020", NOW)).toBe(false);
    expect(isFutureLvDate("15.06.2026", NOW)).toBe(false);
  });

  it("nederīgs formāts", () => {
    expect(isFutureLvDate("", NOW)).toBe(false);
    expect(isFutureLvDate("2026-06-20", NOW)).toBe(false);
  });
});