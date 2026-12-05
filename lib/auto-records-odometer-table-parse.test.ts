import { describe, expect, it } from "vitest";
import { parseAutoRecordsOdometerTable } from "@/lib/auto-records-odometer-table-parse";

describe("parseAutoRecordsOdometerTable", () => {
  it("parses glued row without location", () => {
    const text = `
ODOMETER CHECK
Status Event date Odometer
2026-03-28-295,298 kmServiceVisit
VEHICLE INFORMATION
`;
    const rows = parseAutoRecordsOdometerTable(text);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.odometer).toBe("295298");
    expect(rows[0]!.country).toBe("");
  });

  it("parses row with city and country before km", () => {
    const text = `
ODOMETER CHECK
2025-05-15Vicenza, Italy281,122 kmServiceVisit
`;
    const rows = parseAutoRecordsOdometerTable(text);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.odometer).toBe("281122");
    expect(rows[0]!.country).toMatch(/Italy|Itālija/i);
  });

  it("parses spaced table row with dash location", () => {
    const text = `
ODOMETER CHECK
2024-01-10 - 150,000 km ServiceVisit
`;
    const rows = parseAutoRecordsOdometerTable(text);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.odometer).toBe("150000");
  });

  it("returns empty when section missing", () => {
    expect(parseAutoRecordsOdometerTable("no odometer here")).toEqual([]);
  });
});