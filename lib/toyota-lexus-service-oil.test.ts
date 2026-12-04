import { describe, expect, it } from "vitest";
import { emptyAutoRecordsBlock } from "@/lib/admin-source-blocks";
import type { AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import { buildOilIntervalSeriesForBlock } from "@/lib/oil-change-interval-chart";
import { buildOilChangeIntervalPdfHtml, isEngineOilChangeWork } from "@/lib/oil-change-intervals";
import { extractDealerFacts } from "@/lib/admin-ai-dealer-facts";
import { buildEngineOilChangeListForPrompt } from "@/lib/engine-oil-prompt-list";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { isToyotaLexusMinorMajorService } from "@/lib/toyota-lexus-service-oil";

function blockOf(
  vin: string,
  model: string,
  fuel: string,
  works: [string, string, string][],
): AutoRecordsBlockState {
  const b = emptyAutoRecordsBlock();
  b.outvinReport = { ...(b.outvinReport as object), vehicleInfo: { vinCode: vin, model, fuel } } as never;
  b.serviceWorks = works.map(([date, odometer, w]) => ({ date, odometer, location: "Lexus", works: w }));
  return b;
}

const NOW = Date.UTC(2024, 5, 1);
const TWO: [string, string, string][] = [
  ["10.03.2023", "50000", "Mazā apkope"],
  ["10.04.2024", "64153", "Apkope Mazā apkope"],
];

describe("Toyota/Lexus Mazā/Lielā apkope = eļļas maiņa", () => {
  it("Lexus hibrīds: 2 rindas = 2 eļļas maiņas, 14 153 km / 13 mēn.", () => {
    const b = blockOf("JTHBA1D20J5000001", "Lexus NX 300h", "Petrol/Electric", TWO);
    const s = buildOilIntervalSeriesForBlock(b, { nowMs: NOW });
    expect(s.changeCount).toBe(2);
    expect(s.points[1]!.intervalKm).toBe(14153);
    expect(s.points[1]!.intervalMonths).toBe(13);
    expect(s.points.every((p) => p.scheduleBased)).toBe(true);
    const html = buildOilChangeIntervalPdfHtml(s);
    expect(html).toContain("pēc ražotāja apkopes programmas");
  });

  it("AI fakti: saraksts ar piezīmi", () => {
    const b = blockOf("JTHBA1D20J5000001", "Lexus NX 300h", "Petrol/Electric", TWO);
    const sb = mergeSourceBlocksWithDefaults({ auto_records: b } as never);
    const txt = buildEngineOilChangeListForPrompt(sb);
    expect(txt).toContain("Skaits: 2");
    expect(txt).toContain("pēc ražotāja apkopes programmas");
    const facts = extractDealerFacts({ autoRecords: b });
    expect(facts.rows.every((r) => /pēc ražotāja apkopes programmas/.test(r.worksLv))).toBe(true);
  });

  it("Toyota pēc make teksta (bez VIN) un Lielā apkope", () => {
    const b = blockOf("", "Toyota RAV4", "Hybrid", [["01.01.2023", "20000", "Lielā apkope"]]);
    expect(buildOilIntervalSeriesForBlock(b, { nowMs: NOW }).changeCount).toBe(1);
  });

  it("BEV Lexus UX 300e: nav", () => {
    const b = blockOf("JTHFZ1D20N5000001", "Lexus UX 300e", "Electric", TWO);
    expect(buildOilIntervalSeriesForBlock(b, { nowMs: NOW }).changeCount).toBe(0);
    const b2 = blockOf("JTNBA3JE90AZ00032", "Toyota bZ4X", "", TWO);
    expect(buildOilIntervalSeriesForBlock(b2, { nowMs: NOW }).changeCount).toBe(0);
    const b3 = blockOf("JTHAA1D20P5000001", "Lexus RZ 450e", "", TWO);
    expect(buildOilIntervalSeriesForBlock(b3, { nowMs: NOW }).changeCount).toBe(0);
  });

  it("BMW ar «Mazā apkope» nemainās", () => {
    const b = blockOf("WBA5R1C09LFZ00102", "BMW 320d", "Diesel", TWO);
    expect(buildOilIntervalSeriesForBlock(b, { nowMs: NOW }).changeCount).toBe(0);
  });

  it("Škoda (TMB) nav Toyota", () => {
    const b = blockOf("TMBJJ7NE0K0000001", "Skoda Octavia", "Diesel", TWO);
    expect(buildOilIntervalSeriesForBlock(b, { nowMs: NOW }).changeCount).toBe(0);
  });

  it("EN / DE / RU varianti", () => {
    for (const w of [
      "Intermediate service",
      "Full service",
      "Minor service",
      "Major service",
      "Periodic maintenance",
      "Small service",
      "Big service",
      "Kleine Inspektion",
      "Große Inspektion",
      "Малое ТО",
      "Большое ТО",
    ]) {
      expect(isToyotaLexusMinorMajorService(w), w).toBe(true);
      const b = blockOf("JTHBA1D20J5000001", "Lexus IS 300h", "Petrol/Electric", [["01.01.2023", "20000", w]]);
      const s = buildOilIntervalSeriesForBlock(b, { nowMs: NOW });
      expect(s.changeCount, w).toBe(1);
    }
    const en = blockOf("JTHBA1D20J5000001", "Lexus IS", "Hybrid", [["01.01.2023", "20000", "Minor service"]]);
    expect(en.serviceWorks[0]!.works).toBe("Minor service");
    expect(isEngineOilChangeWork("Minor service. Engine oil and oil filter change (per manufacturer service schedule)")).toBe(true);
    expect(isEngineOilChangeWork("Kleine Inspektion. Motoröl- und Ölfilterwechsel (gemäß Herstellerwartungsplan)")).toBe(true);
    expect(isEngineOilChangeWork("Малое ТО. Engine oil change, замена моторного масла и масляного фильтра (по регламенту производителя)")).toBe(true);
  });
});
