import { describe, expect, it } from "vitest";
import {
  compareFiniteNumber,
  compareIsoDateTime,
  compareIsoDateTimeWithId,
  compareLocaleLv,
  compareLocaleLvNumeric,
  compareLocaleLvWithId,
  compareYmdDate,
} from "@/lib/list-sort";

describe("list-sort", () => {
  it("PG-009: ISO laiks ar id tie-breaker (vienāds ms)", () => {
    const iso = "2024-06-01T12:00:00.000Z";
    expect(compareIsoDateTimeWithId(iso, iso, "ord_b", "ord_a", "desc")).toBeGreaterThan(0);
    expect(compareIsoDateTimeWithId(iso, iso, "ord_a", "ord_b", "desc")).toBeLessThan(0);
  });

  it("salīdzina ISO pēc laika zīmoga, ne tikai virknes garuma", () => {
    expect(compareIsoDateTime("2024-12-01T00:00:00.000Z", "2024-01-15T00:00:00.000Z", "desc")).toBeLessThan(0);
  });

  it("PG-010: skaitļi 9 pirms 10", () => {
    expect(compareFiniteNumber(9, 10, "asc")).toBeLessThan(0);
    expect(compareLocaleLvNumeric("P9", "P10", "asc")).toBeLessThan(0);
  });

  it("LV alfabēts (ā, č)", () => {
    expect(compareLocaleLv("Ābols", "Zeme")).toBeLessThan(0);
    expect(compareLocaleLvWithId("Audi", "Audi", "car_b", "car_a")).toBeGreaterThan(0);
  });

  it("YMD datumi", () => {
    expect(compareYmdDate("2024-02-01", "2024-10-01", "asc")).toBeLessThan(0);
  });
});