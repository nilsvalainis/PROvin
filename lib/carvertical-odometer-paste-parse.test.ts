import { describe, expect, it } from "vitest";
import { MILES_TO_KM } from "@/lib/miles-to-km";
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

  it("parses MM.YYYY with country between date and mileage", () => {
    const withCountry = `Odometra rādījumu ieraksti
03.2024. Latvija 210 500 km`;
    const rows = parseCarverticalOdometerPaste(withCountry);
    expect(rows).toEqual([
      { date: "01.03.2024", odometer: "210500", country: "Latvija" },
    ]);
  });

  it("parses multi-word country names and thousand separators", () => {
    const paste = `Odometra rādījumu ieraksti
05.2019. Bosnija un Hercegovina 123,456 km`;
    const rows = parseCarverticalOdometerPaste(paste);
    expect(rows[0]).toEqual({
      date: "01.05.2019",
      odometer: "123456",
      country: "Bosnija un Hercegovina",
    });
  });

  it("normalizes EN and RU country labels to Latvian display names", () => {
    const en = parseCarverticalOdometerPaste(`Odometra rādījumu ieraksti
04.2022. Germany 50 000 km`);
    expect(en[0]?.country).toBe("Vācija");

    const ru = parseCarverticalOdometerPaste(`Odometra rādījumu ieraksti
07.2021. Латвия 88 200 km`);
    expect(ru[0]?.country).toBe("Latvija");
  });

  it("converts miles to km in paste lines", () => {
    const miles = 10_000;
    const rows = parseCarverticalOdometerPaste(`Odometra rādījumu ieraksti
11.2017. United States ${miles.toLocaleString("en-US")} mi`);
    expect(rows[0]?.odometer).toBe(String(Math.round(miles * MILES_TO_KM)));
    expect(rows[0]?.country).toBe("ASV");
  });

  it("keeps DD.MM.YYYY lines without country unchanged", () => {
    const rows = parseCarverticalOdometerPaste(`Odometra rādījumu ieraksti
15.06.2020. 142 300 km`);
    expect(rows[0]).toEqual({
      date: "15.06.2020",
      odometer: "142300",
      country: "",
    });
  });
});