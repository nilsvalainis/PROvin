import { describe, expect, it } from "vitest";

import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { CARFAX_EU_SUBARU_TEXT } from "@/lib/carfax-eu-subaru.fixtures";
import { applyCarfaxReportToBlock, carfaxSameOdometerReading } from "@/lib/carfax-report";
import { CARFAX_US_SUBARU_TEXT } from "@/lib/carfax-us-report-parse.fixtures";

const NOW = new Date("2026-12-02T12:00:00Z");

/** Subaru Forester (JF2SJGDC8FHZ00028 sausā ielase 02.12): EU 12 nobraukumi / 18 notikumi, ASV 13 / 21. */
describe("CARFAX EU + ASV: tas pats nobraukuma rādījums - viena rinda", () => {
  it("tolerance: tas pats datums, ±1 % vai ±200 km", () => {
    expect(carfaxSameOdometerReading("27.01.2020", "83423", "27.01.2020", "83424")).toBe(true);
    expect(carfaxSameOdometerReading("15.02.2022", "100020", "15.02.2022", "100 021")).toBe(true);
    expect(carfaxSameOdometerReading("13.05.2014", "48", "13.05.2014", "200")).toBe(true);
    expect(carfaxSameOdometerReading("13.05.2014", "48", "13.05.2014", "300")).toBe(false);
    expect(carfaxSameOdometerReading("15.02.2022", "100020", "15.02.2022", "101100")).toBe(false);
    expect(carfaxSameOdometerReading("15.02.2022", "100020", "16.02.2022", "100020")).toBe(false);
    expect(carfaxSameOdometerReading("", "100", "", "100")).toBe(false);
  });

  for (const order of [["eu", "us"], ["us", "eu"]] as const) {
    it(`ielase ${order.join(" -> ")}: dublikāti noņemti, atšķirīgie paliek`, () => {
      const text = { eu: CARFAX_EU_SUBARU_TEXT, us: CARFAX_US_SUBARU_TEXT };
      const a = applyCarfaxReportToBlock(mergeSourceBlocksWithDefaults({}).carfax, text[order[0]], { now: NOW })!;
      const b = applyCarfaxReportToBlock(a.block, text[order[1]], { now: NOW })!;
      const eu = order[0] === "eu" ? a.report : b.report;
      const us = order[0] === "us" ? a.report : b.report;
      const km = (r: typeof eu) => r.history.filter((e) => e.odometerKm).length;
      expect([km(eu), eu.history.length, km(us), us.history.length]).toEqual([12, 18, 13, 21]);

      // Nobraukums: 12 + 13 = 25 bez dedup -> 13 (12 kopīgi + ASV 09.05.2014 6 km).
      const rows = b.block.serviceHistory.filter((r) => r.odometer);
      expect(rows).toHaveLength(13);
      expect(rows.filter((r) => r.date === "27.01.2020")).toHaveLength(1);
      expect(rows.some((r) => r.date === "09.05.2014")).toBe(true);
      // Laika līnija: 18 + 21 = 39 bez dedup -> 27 (12 kopīgie rādījumi vienā rindā).
      expect(b.block.vehicleHistoryTimeline).toHaveLength(27);
      expect((b.block.vehicleHistoryTimeline ?? []).filter((r) => r.date.includes("2020") && r.odometer)).toHaveLength(1);
      // Abas atskaites saglabātas pilnas.
      expect(b.block.report?.history).toHaveLength(18);
      expect(b.block.usReport?.history).toHaveLength(21);
    });
  }
});
