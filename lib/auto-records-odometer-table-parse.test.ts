import { describe, expect, it } from "vitest";
import { parseAutoRecordsOdometerTable } from "@/lib/auto-records-odometer-table-parse";

const SECTION = `ODOMETER CHECK
Status Event date Location Odometer Event type
2026-03-28-295,298 kmServiceVisit
2025-05-15Vicenza, Italy281,122 kmServiceVisit
2024-01-10 Berlin, Germany 125,000 km Service Visit
2023-06-01 - 98,500 km
VEHICLE INFORMATION
VIN WW0ZZZ3CZWE000001`;

describe("parseAutoRecordsOdometerTable", () => {
  it("returns empty when ODOMETER CHECK section is missing", () => {
    expect(parseAutoRecordsOdometerTable("Only unrelated PDF text")).toEqual([]);
  });

  it("returns empty for empty or whitespace input", () => {
    expect(parseAutoRecordsOdometerTable("")).toEqual([]);
    expect(parseAutoRecordsOdometerTable("   \n\n  ")).toEqual([]);
  });

  it("parses glued PDF lines without location and with city or country", () => {
    const rows = parseAutoRecordsOdometerTable(SECTION);
    expect(rows).toHaveLength(4);

    const newest = rows.find((r) => r.odometer === "295298");
    expect(newest?.date).toBe("28.03.2026");
    expect(newest?.country).toBe("");

    const italy = rows.find((r) => r.odometer === "281122");
    expect(italy?.date).toBe("15.05.2025");
    expect(italy?.country).toBe("Itālija");

    const germany = rows.find((r) => r.odometer === "125000");
    expect(germany?.date).toBe("10.01.2024");
    expect(germany?.country).toBe("Vācija");

    const dashLoc = rows.find((r) => r.odometer === "98500");
    expect(dashLoc?.date).toBe("01.06.2023");
    expect(dashLoc?.country).toBe("");
  });

  it("sorts newest date first and skips header row", () => {
    const rows = parseAutoRecordsOdometerTable(SECTION);
    expect(rows[0]?.date).toBe("28.03.2026");
    expect(rows[rows.length - 1]?.date).toBe("01.06.2023");
  });

  it("deduplicates identical date, odometer and country", () => {
    const dup = `ODOMETER CHECK
2024-03-25 50,000 km Service Visit
2024-03-25 50,000 km Service Visit`;
    expect(parseAutoRecordsOdometerTable(dup)).toHaveLength(1);
  });

  it("stops before VEHICLE INFORMATION and ignores junk lines", () => {
    const text = `ODOMETER CHECK
not-a-date line
2022-12-31 10,000 km Service Visit
VEHICLE INFORMATION
2020-01-01 1 km Service Visit`;
    const rows = parseAutoRecordsOdometerTable(text);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.odometer).toBe("10000");
  });
});