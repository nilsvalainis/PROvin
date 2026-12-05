import { describe, expect, it } from "vitest";
import { parseAutoRecordsOdometerTable } from "@/lib/auto-records-odometer-table-parse";

const SAMPLE = `
ODOMETER CHECK
Status Event date Location Odometer reading
2025-05-15 Vicenza, Italy 281,122 km ServiceVisit
2024-03-25 - 120,000 km ServiceVisit
2026-03-28-295,298 kmServiceVisit
Vehicle information
`;

describe("parseAutoRecordsOdometerTable", () => {
  it("parsē trīs rindas pēc ODOMETER CHECK", () => {
    const rows = parseAutoRecordsOdometerTable(SAMPLE);
    expect(rows.length).toBe(3);
    expect(rows[0]?.odometer).toBe("295298");
    expect(rows.some((r) => r.odometer === "281122")).toBe(true);
  });

  it("bez sadaļas atgriež tukšu masīvu", () => {
    expect(parseAutoRecordsOdometerTable("nav šeit")).toEqual([]);
  });
});