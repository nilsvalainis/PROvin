import { describe, expect, it } from "vitest";
import { parseAutoRecordsOdometerTable } from "@/lib/auto-records-odometer-table-parse";

const HEADER = `ODOMETER CHECK
Status Event Date Event Location Odometer Reading Event Detail`;

describe("parseAutoRecordsOdometerTable", () => {
  it("izvelk pilnu nobraukumu bez komatu atdalītāja", () => {
    const text = `${HEADER}
2024-06-15 Test City, Latvia 123456 km ServiceVisit`;
    const rows = parseAutoRecordsOdometerTable(text);
    expect(rows.some((r) => r.odometer === "123456")).toBe(true);
  });

  it("izvelk ar komatu un bez atstarpēm", () => {
    const text = `${HEADER}
2024-06-15-50,137 kmServiceVisit`;
    const rows = parseAutoRecordsOdometerTable(text);
    expect(rows[0]?.odometer).toBe("50137");
  });
});