import { describe, expect, it } from "vitest";
import { findObviousMileageOutlierIndices } from "@/lib/mileage-obvious-outliers";
import {
  buildDealerCoverMileageChartHtml,
  collectDealerCoverMileagePoints,
  filterDealerCoverPrecisePoints,
} from "@/lib/pdf-dealer-cover-mileage";
import { buildDealerServiceVisitsHtml } from "@/lib/pdf-dealer-service-visits";
import { findDealerObviousOdometerOutliers } from "@/lib/dealer-odometer-checks";
import { analyzeUnifiedMileageAnomalies, type UnifiedMileageRow } from "@/lib/unified-mileage";

/** Sintētisks gadījums (WBA0SINT0X0000001): OneAuto rinda 14.10.2019 ar 2 512 712 km starp ~32 300 km. */
const SERIES = [
  { date: "05.03.2018", odometer: "18400" },
  { date: "02.09.2019", odometer: "32100" },
  { date: "14.10.2019", odometer: "2512712" },
  { date: "20.11.2019", odometer: "32300" },
  { date: "15.10.2020", odometer: "45800" },
];

const DAY = 86_400_000;
const ms = (d: string) => {
  const [dd, mm, yy] = d.split(".").map(Number);
  return Date.UTC(yy!, mm! - 1, dd!);
};

function unifiedRows(series: { date: string; odometer: string }[]): UnifiedMileageRow[] {
  return series.map((r, i) => ({
    date: r.date,
    odometer: r.odometer,
    country: "",
    sortableTime: ms(r.date),
    sourceOrder: i,
    sourceLabel: "OFICIĀLĀ DĪLERA DATI",
  }));
}

describe("findObviousMileageOutlierIndices", () => {
  it("atzīmē rādījumu, kas > 3× abiem kaimiņiem un vēlāk netiek sasniegts", () => {
    const pts = SERIES.map((r) => ({ km: Number(r.odometer), time: ms(r.date) }));
    expect([...findObviousMileageOutlierIndices(pts)]).toEqual([2]);
  });

  it("neatzīmē, ja sērija vēlāk šo līmeni sasniedz", () => {
    const pts = [10_000, 50_000, 12_000, 60_000].map((km, i) => ({ km, time: i * 100 * DAY }));
    expect(findObviousMileageOutlierIndices(pts).size).toBe(0);
  });

  it("neatzīmē jauna auto piegādes km -> normālu pēdējo rādījumu (temps reāls)", () => {
    const pts = [
      { km: 150, time: ms("01.03.2020") },
      { km: 30_000, time: ms("01.03.2021") },
    ];
    expect(findObviousMileageOutlierIndices(pts).size).toBe(0);
  });

  it("pēdējais rādījums ar nereālu tempu (> 3× iepriekšējā) ir izlēcējs", () => {
    const pts = [
      { km: 30_000, time: ms("01.03.2020") },
      { km: 32_000, time: ms("01.06.2020") },
      { km: 2_512_712, time: ms("01.07.2020") },
    ];
    expect([...findObviousMileageOutlierIndices(pts)]).toEqual([2]);
  });

  it("neatzīmē parastu kritumu (korekcija paliek citai loģikai)", () => {
    const pts = [100_000, 120_000, 60_000, 70_000].map((km, i) => ({ km, time: i * 100 * DAY }));
    expect(findObviousMileageOutlierIndices(pts).size).toBe(0);
  });
});

describe("dīlera vāka nobraukuma grafiks", () => {
  it("izlēcējs nav līknē un Y ass nestiepjas līdz miljoniem", () => {
    const points = collectDealerCoverMileagePoints([], SERIES.map((r) => ({ ...r, country: "" })));
    const series = filterDealerCoverPrecisePoints(points);
    expect(series.precise.map((p) => p.km)).toEqual([18_400, 32_100, 32_300, 45_800]);
    expect(series.excludedCount).toBe(1);
    const html = buildDealerCoverMileageChartHtml(series, "lv");
    expect(html).not.toContain("2 512 712");
    expect(html).not.toContain(">3200<");
    expect(html).not.toContain(">2500<");
    // Y ass augša - desmitos tūkstošu, ne miljonos.
    const axis = [...html.matchAll(/class="pdf-dealer-cover-ax">(\d+(?:\.\d+)?)</g)].map((m) => Number(m[1]));
    expect(Math.max(...axis)).toBeLessThan(100);
  });
});

describe("vienotā nobraukuma analīze", () => {
  it("> 2 000 000 km izlēcējs ir datu ievades kļūda, ne kritums; nākamais rādījums nav kritums", () => {
    const a = analyzeUnifiedMileageAnomalies(unifiedRows(SERIES));
    expect(a.dataEntryErrorSourceOrders.has(2)).toBe(true);
    expect(a.chartExcludeSourceOrders.has(2)).toBe(true);
    expect(a.anomalyBySourceOrder.get(2)).toBe(false);
    expect(a.anomalyBySourceOrder.get(3)).toBe(false);
    expect([...a.anomalyBySourceOrder.values()].some(Boolean)).toBe(false);
  });

  it("izlēcējs zem 2 000 000 km, ko adatas loģika neķer, arī nav kritums", () => {
    const series = [
      { date: "01.01.2019", odometer: "10000" },
      { date: "01.06.2019", odometer: "40000" },
      { date: "01.07.2019", odometer: "12000" },
      { date: "01.01.2020", odometer: "18000" },
    ];
    const a = analyzeUnifiedMileageAnomalies(unifiedRows(series));
    expect(a.dataEntryErrorSourceOrders.has(1)).toBe(true);
    expect(a.chartExcludeSourceOrders.has(1)).toBe(true);
    expect([...a.anomalyBySourceOrder.values()].some(Boolean)).toBe(false);
  });

  it("parasta sērija bez izlēcējiem paliek neskarta", () => {
    const series = SERIES.filter((r) => r.odometer !== "2512712");
    const a = analyzeUnifiedMileageAnomalies(unifiedRows(series));
    expect(a.dataEntryErrorSourceOrders.size).toBe(0);
    expect(a.chartExcludeSourceOrders.size).toBe(0);
  });
});

describe("dīlera servisa vizīšu saraksts PDF", () => {
  const works = SERIES.map((r) => ({
    date: r.date,
    odometer: r.odometer,
    location: "Autohaus Test, Berlin",
    works: "Apkope: eļļas maiņa",
  }));

  it("ieraksts paliek (datums, darbi), bet absurdais km nav drukāts; neitrāla piezīme", () => {
    const html = buildDealerServiceVisitsHtml(works, { lang: "lv" });
    expect(html).toContain("14.10.2019");
    expect(html).not.toContain("2 512 712");
    expect(html).not.toContain("2512712");
    expect(html).toContain("Nobraukuma rādījums neatbilst pārējai secībai (visticamāk ievades kļūda) - nav rādīts");
    // Nav krituma piezīmes nākamajam ierakstam.
    expect(html).not.toContain("Nobraukums mazāks nekā iepriekšējā ierakstā");
    expect(html).not.toContain("Iespējama nobraukuma ievades kļūda");
    expect(html).not.toMatch(/[\u2013\u2014]/);
  });

  it("angliski piezīme tulkota", () => {
    const html = buildDealerServiceVisitsHtml(works, { lang: "en" });
    expect(html).toContain("most likely an entry error");
    expect(html).not.toContain("2 512 712");
  });

  it("findDealerObviousOdometerOutliers atrod tieši šo rindu", () => {
    const set = findDealerObviousOdometerOutliers(works);
    expect([...set].map((r) => r.date)).toEqual(["14.10.2019"]);
  });
});
