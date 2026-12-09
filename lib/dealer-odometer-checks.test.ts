import { describe, expect, it } from "vitest";
import {
  chronoDealerRows,
  findDealerOdometerDrops,
  findDealerOdometerOutliers,
  monthsSinceLastDealerRecord,
} from "@/lib/dealer-odometer-checks";

describe("chronoDealerRows", () => {
  it("kārto pēc datuma un km", () => {
    const rows = chronoDealerRows([
      { date: "01.06.2024", odometer: "60 000" },
      { date: "01.01.2024", odometer: "50 000" },
      { date: "01.01.2024", odometer: "48 000" },
    ]);
    expect(rows.map((r) => r.odometer)).toEqual(["48 000", "50 000", "60 000"]);
  });
});

describe("findDealerOdometerDrops", () => {
  const now = Date.UTC(2026, 0, 1);

  it("sīks kritums zem pielaides nav atgriezts", () => {
    const drops = findDealerOdometerDrops([
      { date: "01.01.2024", odometer: "10000" },
      { date: "01.06.2024", odometer: "9600" },
    ]);
    expect(drops).toHaveLength(0);
  });

  it("būtisks kritums ir significant", () => {
    const drops = findDealerOdometerDrops([
      { date: "01.01.2023", odometer: "80000" },
      { date: "01.01.2024", odometer: "50000" },
      { date: "01.01.2025", odometer: "52000" },
    ]);
    expect(drops.some((d) => d.severity === "significant")).toBe(true);
    void now;
  });
});

describe("findDealerOdometerOutliers", () => {
  it("atzīmē skaidru izlecēju", () => {
    const rows = [
      { date: "01.01.2022", odometer: "310000" },
      { date: "01.01.2023", odometer: "318000" },
      { date: "01.01.2024", odometer: "179979" },
      { date: "01.01.2025", odometer: "320000" },
    ];
    const outliers = findDealerOdometerOutliers(rows);
    expect(outliers.size).toBe(1);
    expect([...outliers][0]?.odometer).toBe("179979");
  });
});

describe("monthsSinceLastDealerRecord", () => {
  it("aprēķina mēnešus no pēdējā datētā ieraksta", () => {
    const ms = monthsSinceLastDealerRecord(
      [
        { date: "01.01.2024", odometer: "10000" },
        { date: "01.07.2024", odometer: "15000" },
      ],
      Date.UTC(2025, 0, 1),
    );
    expect(ms).toBeGreaterThan(5);
    expect(ms).toBeLessThan(7);
  });
});