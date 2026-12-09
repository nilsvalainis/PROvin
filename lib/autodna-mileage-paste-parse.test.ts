import { describe, expect, it } from "vitest";
import { parseAutodnaMileagePaste } from "@/lib/autodna-mileage-paste-parse";

const HEADER = "TRANSPORTLĪDZEKĻA VĒSTURE";
const TEST_VIN = "1HGCM82633A004352";

describe("parseAutodnaMileagePaste", () => {
  it("parsē datumu, km un valsti no tipiska fragmenta", () => {
    const paste = [
      HEADER,
      TEST_VIN,
      "2020",
      "15.03.2020",
      "88 300 km",
      "Latvija",
      "Regulārā apkope",
    ].join("\n");
    const rows = parseAutodnaMileagePaste(paste);
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows[0]).toMatchObject({ date: "15.03.2020", odometer: "88300" });
  });

  it("MM.YYYY kļūst par 01.MM.YYYY", () => {
    const paste = [HEADER, TEST_VIN, "06.2021", "50 000 km", "Vācija"].join("\n");
    const rows = parseAutodnaMileagePaste(paste);
    expect(rows.some((r) => r.date === "01.06.2021" && r.odometer === "50000")).toBe(true);
  });

  it("tukšs vai tikai troksnis", () => {
    expect(parseAutodnaMileagePaste("")).toEqual([]);
    expect(parseAutodnaMileagePaste("Nav vēstures")).toEqual([]);
  });
});