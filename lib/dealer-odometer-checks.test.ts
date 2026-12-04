import { describe, expect, it } from "vitest";
import {
  chronoDealerRows,
  DEALER_ODOMETER_DROP_TOLERANCE_KM,
  findDealerOdometerDrops,
  findDealerOdometerOutliers,
  monthsSinceLastDealerRecord,
} from "@/lib/dealer-odometer-checks";

describe("chronoDealerRows", () => {
  it("sorts by date ascending then km ascending", () => {
    const rows = [
      { date: "01.06.2021", odometer: "20000" },
      { date: "01.01.2021", odometer: "15000" },
      { date: "01.06.2021", odometer: "18000" },
    ];
    const sorted = chronoDealerRows(rows);
    expect(sorted.map((r) => r.odometer)).toEqual(["15000", "18000", "20000"]);
  });
});

describe("findDealerOdometerDrops", () => {
  const NOW = Date.UTC(2026, 0, 15);

  it("ignores drops within tolerance", () => {
    const rows = [
      { date: "01.01.2020", odometer: "10000" },
      { date: "01.06.2020", odometer: String(10000 - DEALER_ODOMETER_DROP_TOLERANCE_KM) },
    ];
    expect(findDealerOdometerDrops(rows)).toHaveLength(0);
  });

  it("flags sustained rollback as significant when sequence does not recover", () => {
    const rows = [
      { date: "01.01.2020", odometer: "100000" },
      { date: "01.06.2020", odometer: "50000" },
      { date: "01.12.2020", odometer: "99000" },
    ];
    const drops = findDealerOdometerDrops(rows);
    expect(drops.some((d) => d.severity === "significant")).toBe(true);
  });

  it("skips future-dated rows", () => {
    const rows = [
      { date: "01.01.2020", odometer: "10000" },
      { date: "01.01.2035", odometer: "5000" },
    ];
    expect(findDealerOdometerDrops(rows)).toHaveLength(0);
    expect(monthsSinceLastDealerRecord(rows, NOW)).toBeGreaterThan(0);
  });
});

describe("findDealerOdometerOutliers", () => {
  it("marks isolated spike as outlier", () => {
    const rows = [
      { date: "01.01.2018", odometer: "80000" },
      { date: "01.06.2018", odometer: "82000" },
      { date: "01.01.2019", odometer: "180000" },
      { date: "01.06.2019", odometer: "85000" },
      { date: "01.01.2020", odometer: "87000" },
    ];
    const outliers = findDealerOdometerOutliers(rows);
    expect(outliers.size).toBeGreaterThanOrEqual(1);
    expect([...outliers].some((r) => r.odometer === "180000")).toBe(true);
  });

  it("returns empty set for fewer than three readings", () => {
    expect(findDealerOdometerOutliers([{ date: "01.01.2020", odometer: "1000" }])).toEqual(new Set());
  });
});