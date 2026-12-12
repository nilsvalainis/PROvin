import { describe, expect, it } from "vitest";

import {
  analyzeUnifiedMileageAnomalies,
  collectUnifiedMileageRows,
  findSameDaySourceEntryErrors,
  formatMileageRowDateLabel,
  mergeUnifiedMileageRowsByOdometer,
  parseCitiAvotiMileageFromComments,
  parseOdometerKm,
  selectNewestVerifiedMileageRow,
  sortMileageChronological,
  type UnifiedMileageRow,
} from "@/lib/unified-mileage";
import {
  CSDD_MILEAGE_COUNTRY_UNKNOWN_LABEL,
  emptyCitiAvotiSection,
} from "@/lib/admin-source-blocks";

function row(partial: Partial<UnifiedMileageRow> & Pick<UnifiedMileageRow, "date" | "odometer" | "sourceLabel">): UnifiedMileageRow {
  return {
    country: "Latvija",
    sourceOrder: 0,
    sortableTime: partial.sortableTime ?? Date.UTC(2020, 0, 15),
    ...partial,
  };
}

describe("unified-mileage non-null drošība (uzvedība nemainās)", () => {
  it("formatMileageRowDateLabel: mēneša precizitāte no 01.MM.GGGG", () => {
    expect(
      formatMileageRowDateLabel({ date: "01.04.2026", datePrecision: "month" }),
    ).toBe("04.2026");
    expect(
      formatMileageRowDateLabel({ date: "1.12.2013", datePrecision: "month" }),
    ).toBe("12.2013");
    expect(
      formatMileageRowDateLabel({ date: "15.04.2026", datePrecision: "day" }),
    ).toBe("15.04.2026");
  });

  it("selectNewestVerifiedMileageRow: tukšs masīvs un CSDD prioritāte", () => {
    expect(selectNewestVerifiedMileageRow([])).toBeNull();
    const rows = [
      row({ date: "01.06.2020", odometer: "120000", sourceLabel: "AutoDNA", sourceOrder: 1 }),
      row({ date: "15.06.2020", odometer: "120050", sourceLabel: "CSDD", sourceOrder: 2 }),
    ];
    const picked = selectNewestVerifiedMileageRow(rows);
    expect(picked?.sourceLabel).toBe("CSDD");
    expect(picked?.odometer).toBe("120050");
  });

  it("sortMileageChronological: vairāki rādījumi vienā mēnesī ar mēneša precizitāti", () => {
    const sorted = sortMileageChronological([
      row({
        date: "01.12.2013",
        odometer: "90000",
        sourceLabel: "CarVertical",
        datePrecision: "month",
        sortableTime: Date.UTC(2013, 11, 1),
        sourceOrder: 0,
      }),
      row({
        date: "02.12.2013",
        odometer: "95000",
        sourceLabel: "DEALER",
        sortableTime: Date.UTC(2013, 11, 2),
        sourceOrder: 1,
      }),
    ]);
    expect(sorted.map((r) => r.odometer)).toEqual(["90000", "95000"]);
  });

  it("mergeUnifiedMileageRowsByOdometer: identisks km divos avotos", () => {
    const merged = mergeUnifiedMileageRowsByOdometer([
      row({ date: "2020-06-01", odometer: "120000", sourceLabel: "CSDD", sourceOrder: 0 }),
      row({ date: "2020-07-01", odometer: "120000", sourceLabel: "AutoDNA", sourceOrder: 1 }),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.sourceLabels).toEqual(expect.arrayContaining(["CSDD", "AutoDNA"]));
  });

  it("findSameDaySourceEntryErrors: pēdējais pāris, atšķiras vienā ciparā", () => {
    const rows = [
      row({ date: "10.03.2017", odometer: "76120", sourceLabel: "DEALER", sourceOrder: 0, sortableTime: Date.UTC(2017, 2, 10) }),
      row({ date: "16.03.2018", odometer: "90044", sourceLabel: "DEALER", sourceOrder: 1, sortableTime: Date.UTC(2018, 2, 16) }),
      row({ date: "16.03.2018", odometer: "60044", sourceLabel: "DEALER", sourceOrder: 2, sortableTime: Date.UTC(2018, 2, 16) }),
    ];
    const sorted = sortMileageChronological(rows);
    const ptList = sorted.map((r) => ({
      sourceOrder: r.sourceOrder,
      km: parseOdometerKm(r.odometer) ?? 0,
      time: r.sortableTime,
      row: r,
    }));
    expect([...findSameDaySourceEntryErrors(ptList)]).toEqual([2]);
  });

  it("analyzeUnifiedMileageAnomalies: viena rinda bez kaimiņiem nemest kļūdu", () => {
    const rows = [
      row({ date: "01.01.2020", odometer: "150000", sourceLabel: "CSDD", sourceOrder: 0 }),
    ];
    expect(() => analyzeUnifiedMileageAnomalies(rows)).not.toThrow();
    const { anomalyBySourceOrder } = analyzeUnifiedMileageAnomalies(rows);
    expect(anomalyBySourceOrder.get(0)).toBe(false);
  });

  it("parseOdometerKm: īss / tukšs teksts atgriež null, ne TypeError", () => {
    expect(parseOdometerKm("")).toBeNull();
    expect(parseOdometerKm("50")).toBeNull();
    expect(parseOdometerKm("12 345")).toBe(12345);
  });

  it("parseCitiAvotiMileageFromComments: saglabā rindas ar tukšu vai izlaistu valsti (pipe, tab, kv)", () => {
    const raw = [
      "NOBRAUKUMA VĒSTURE",
      "Datums | Odometrs | Valsts",
      "15.04.2024 | 120 000 km |",
      "15.05.2024 | 125 000 km | Latvija",
      "15.06.2024\t130 000 km\t",
      "Datums: 15.07.2024, odometrs: 135 000 km, valsts: ",
      "Datums: 15.08.2024, odometrs: 140 000 km",
      "Datums: 15.09.2024, odometrs: 145 000 km, valsts: Vācija",
      "Nav datums | 150 000 km | ",
      "15.10.2024 | bez cipariem | ",
    ].join("\n");

    expect(parseCitiAvotiMileageFromComments(raw)).toEqual([
      { date: "15.04.2024", odometer: "120 000 km", country: "" },
      { date: "15.05.2024", odometer: "125 000 km", country: "Latvija" },
      { date: "15.06.2024", odometer: "130 000 km", country: "" },
      { date: "15.07.2024", odometer: "135 000 km", country: "" },
      { date: "15.08.2024", odometer: "140 000 km", country: "" },
      { date: "15.09.2024", odometer: "145 000 km", country: "Vācija" },
    ]);
  });

  it("collectUnifiedMileageRows: citi_avoti rinda bez valsts neizkrīt un saņem nezināmas valsts etiķeti", () => {
    const rows = collectUnifiedMileageRows({
      citiAvotiBlock: {
        sections: [
          {
            ...emptyCitiAvotiSection(),
            label: "Cits avots",
            comments: "15.04.2024 | 120 000 km |\n15.05.2024 | 125 000 km | Latvija",
          },
        ],
      },
    });

    expect(rows.map((r) => ({ date: r.date, odometer: r.odometer, country: r.country }))).toEqual([
      { date: "15.04.2024", odometer: "120000", country: CSDD_MILEAGE_COUNTRY_UNKNOWN_LABEL },
      { date: "15.05.2024", odometer: "125000", country: "Latvija" },
    ]);
  });
});