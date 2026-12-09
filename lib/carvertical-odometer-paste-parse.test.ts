import { describe, expect, it } from "vitest";
import { parseCarverticalOdometerPaste } from "@/lib/carvertical-odometer-paste-parse";

const PASTE = `Odometra rādījumu ieraksti
12.2024. 165 000 km
06.2018. 80 000 km
01.2020. 12 km`;

describe("parseCarverticalOdometerPaste", () => {
  it("returns empty array for empty or non-odometer paste", () => {
    expect(parseCarverticalOdometerPaste("")).toEqual([]);
    expect(parseCarverticalOdometerPaste("Tikai kopsavilkums bez km")).toEqual([]);
  });

  it("normalizes MM.YYYY to DD.MM.YYYY and strips grouped odometer digits", () => {
    const rows = parseCarverticalOdometerPaste(PASTE);
    expect(rows.length).toBeGreaterThanOrEqual(3);
    expect(rows.some((r) => r.date === "01.12.2024" && r.odometer === "165000")).toBe(true);
    expect(rows.some((r) => r.date === "01.06.2018" && r.odometer === "80000")).toBe(true);
    expect(rows.some((r) => r.date === "01.01.2020" && r.odometer === "12")).toBe(true);
  });

  it("leaves country empty when paste lines omit structured country field", () => {
    const rows = parseCarverticalOdometerPaste(PASTE);
    expect(rows.every((r) => r.country === "")).toBe(true);
  });

  it("sorts newest reading first", () => {
    const rows = parseCarverticalOdometerPaste(PASTE);
    expect(rows[0]?.date).toBe("01.12.2024");
  });

  it("does not parse km when country text sits between date and mileage", () => {
    const withCountry = `Odometra rādījumu ieraksti
03.2024. Latvija 210 500 km`;
    const rows = parseCarverticalOdometerPaste(withCountry);
    expect(rows).toEqual([]);
  });
});