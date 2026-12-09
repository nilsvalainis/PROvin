import { describe, expect, it } from "vitest";
import { detectPdfOdometerEntryErrors } from "@/lib/pdf-odometer-entry-errors";
import type { UnifiedMileageRow } from "@/lib/unified-mileage";

function row(
  date: string,
  km: number,
  source: string,
  country: string,
  sourceOrder: number,
): UnifiedMileageRow {
  const [d, m, y] = date.split(".").map(Number);
  return {
    date,
    odometer: String(km),
    country,
    sortableTime: Date.UTC(y!, m! - 1, d!),
    sourceOrder,
    sourceLabel: source === "CSDD" ? "CSDD" : "CarVertical",
    datePrecision: "day",
  } as UnifiedMileageRow;
}

describe("detectPdfOdometerEntryErrors", () => {
  it("tukšam masīvam nav kļūdu", () => {
    expect(detectPdfOdometerEntryErrors([])).toEqual([]);
  });

  it("īsta korekcija (rollback) netiek attēlota kā ievades kļūda", () => {
    const rows = [
      row("10.03.2019", 160000, "CarVertical", "Zviedrija", 1),
      row("11.05.2020", 253760, "CarVertical", "Zviedrija", 2),
      row("28.09.2020", 181345, "CSDD", "Latvija", 3),
      row("15.09.2021", 205000, "CSDD", "Latvija", 4),
    ];
    const flagged = detectPdfOdometerEntryErrors(rows).map((e) => rows[e.index]!.sourceOrder);
    expect(flagged).not.toContain(3);
  });
});