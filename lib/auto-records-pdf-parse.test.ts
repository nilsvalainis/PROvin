import { describe, expect, it } from "vitest";
import {
  mergeAutoRecordsServiceHistory,
  parseAutoRecordsPdfText,
} from "@/lib/auto-records-pdf-parse";
import type { AutoRecordsServiceRow } from "@/lib/auto-records-paste-parse";

const ODOMETER_PDF = `ODOMETER CHECK
2024-06-15Munich, Germany150,000 kmServiceVisit
2023-01-01 - 120,000 km Service Visit
VEHICLE INFORMATION
Make Demo`;

describe("parseAutoRecordsPdfText", () => {
  it("warns and returns empty rows when text is empty", () => {
    const r = parseAutoRecordsPdfText("   ");
    expect(r.serviceHistory).toEqual([]);
    expect(r.meta.charCount).toBe(0);
    expect(r.warnings.some((w) => /nesatur izvelkamu tekstu/i.test(w))).toBe(true);
  });

  it("uses ODOMETER CHECK table and sets checklist flags", () => {
    const r = parseAutoRecordsPdfText(ODOMETER_PDF);
    expect(r.meta.usedOdometerSection).toBe(true);
    expect(r.serviceHistory.length).toBeGreaterThanOrEqual(2);
    expect(r.suggestedPdfChecklist.mileageHistory).toBe(true);
    expect(r.suggestedPdfChecklist.mileageLine).toBe(true);
  });

  it("falls back when ODOMETER CHECK marker is absent", () => {
    const fallback = `Service history excerpt
2022-05-10 45,000 km in workshop`;
    const r = parseAutoRecordsPdfText(fallback);
    expect(r.meta.usedOdometerSection).toBe(false);
    expect(r.warnings.some((w) => /nav „ODOMETER CHECK”/i.test(w))).toBe(true);
  });
});

describe("mergeAutoRecordsServiceHistory", () => {
  const row = (date: string, odometer: string): AutoRecordsServiceRow => ({
    date,
    odometer,
    country: "",
  });

  it("merges imported rows without duplicating existing keys", () => {
    const existing = [row("01.01.2024", "10000")];
    const imported = [row("01.01.2024", "10000"), row("15.06.2024", "15000")];
    const merged = mergeAutoRecordsServiceHistory(existing, imported);
    expect(merged.filter((r) => r.odometer === "10000")).toHaveLength(1);
    expect(merged.some((r) => r.odometer === "15000")).toBe(true);
  });

  it("returns existing when both sides are empty", () => {
    expect(mergeAutoRecordsServiceHistory([], [])).toEqual([]);
  });
});