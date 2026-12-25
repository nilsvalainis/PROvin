import { describe, expect, it } from "vitest";
import {
  buildOilChangeIntervalPdfHtml,
  buildOilChangeIntervalSeries,
  collectEngineOilChangeRows,
  classifyOilIntervalKind,
  isEngineOilChangeWork,
  PDF_OIL_OVER_HEX,
  PDF_OIL_OVER_TEXT_HEX,
} from "@/lib/oil-change-intervals";
import { oilChangeIntervalPdfBlockCss } from "@/lib/oil-change-interval-pdf-styles";
import type { AutoRecordsServiceWorkRow } from "@/lib/auto-records-service-works";

function row(
  date: string,
  odometer: string,
  works: string,
): AutoRecordsServiceWorkRow {
  return { date, odometer, location: "BMW Bonn", works };
}

describe("isEngineOilChangeWork", () => {
  it("counts engine oil and skips gearbox or axle oil", () => {
    expect(isEngineOilChangeWork("Regulārā apkope: eļļas maiņa, filtri")).toBe(true);
    expect(isEngineOilChangeWork("Engine oil change")).toBe(true);
    expect(isEngineOilChangeWork("Kārbas eļļas maiņa")).toBe(false);
    expect(isEngineOilChangeWork("Haldex eļļas maiņa")).toBe(false);
    expect(isEngineOilChangeWork("Eļļas maiņa un kārbas eļļas maiņa")).toBe(true);
  });

  it("recognises dealer product names, viscosity grades, and oil filters", () => {
    expect(isEngineOilChangeWork("Dzinēja eļļa.")).toBe(true);
    expect(isEngineOilChangeWork("BMW MOTORÖL 0W30 LONGL.")).toBe(true);
    expect(isEngineOilChangeWork("BMW dzinēja eļļa LL04 5W30 (83212405948)")).toBe(true);
    expect(isEngineOilChangeWork("Motoreļļa SAE 5W-30 Longlife-04 (83210398509)")).toBe(true);
    expect(isEngineOilChangeWork("Motoroil 0W-20")).toBe(true);
    expect(isEngineOilChangeWork("0W20")).toBe(true);
    expect(isEngineOilChangeWork("5W-30")).toBe(true);
    expect(isEngineOilChangeWork("Eļļas filtra elementu komplekts (11428507683)")).toBe(true);
    expect(isEngineOilChangeWork("Oil filter")).toBe(true);
    expect(isEngineOilChangeWork("BMW TwinPower Turbo LL-19FE 0W-30 (83215A65BF8)")).toBe(true);
    expect(isEngineOilChangeWork("Motoreļļa 0W-30 1000ml (99990000167)")).toBe(true);
  });

  it("does not treat generic visits or other fluids as engine oil", () => {
    expect(isEngineOilChangeWork("Serviss")).toBe(false);
    expect(isEngineOilChangeWork("Regulārā apkope")).toBe(false);
    expect(isEngineOilChangeWork("75W-90")).toBe(false);
    expect(isEngineOilChangeWork("Getriebeöl")).toBe(false);
    expect(isEngineOilChangeWork("ATF Dexron")).toBe(false);
    expect(isEngineOilChangeWork("Bremžu šķidrums DOT4 LV")).toBe(false);
    expect(isEngineOilChangeWork("Zema viskozitāte (83130443026)")).toBe(false);
    expect(isEngineOilChangeWork("Degvielas filtra kasetne")).toBe(false);
  });
});

describe("classifyOilIntervalKind", () => {
  const audiOem = { km: 30_000, kmMin: null, months: 24 };

  it("treats a jump past 2x the interval as a data gap", () => {
    expect(classifyOilIntervalKind(65_000, 10, [15_000, 16_000], audiOem)).toBe("gap");
    expect(classifyOilIntervalKind(8_000, 50, [15_000], audiOem)).toBe("gap");
    expect(classifyOilIntervalKind(65_000, 10, [15_000, 16_000])).toBe("gap");
    expect(classifyOilIntervalKind(8_000, 50, [15_000])).toBe("gap");
  });

  it("keeps a recorded-to-recorded step over OEM as observed, not missing data", () => {
    expect(classifyOilIntervalKind(34_786, 10, [34_786, 33_733], audiOem)).toBe("observed");
    expect(classifyOilIntervalKind(33_733, 16, [34_786, 33_733], audiOem)).toBe("observed");
    expect(classifyOilIntervalKind(39_100, 34, [15_000, 16_000], audiOem)).toBe("observed");
    expect(classifyOilIntervalKind(8_000, 30, [15_000], audiOem)).toBe("observed");
  });

  it("keeps two similar long-life dealer steps in the observed pool", () => {
    expect(classifyOilIntervalKind(29_800, 23, [29_800, 28_200])).toBe("observed");
    expect(classifyOilIntervalKind(28_200, 22, [29_800, 28_200])).toBe("observed");
  });

  it("drops a relative outlier against a tight dealer median when OEM is unknown", () => {
    expect(classifyOilIntervalKind(29_500, 18, [15_000, 16_000, 29_500])).toBe("gap");
  });
});

describe("buildOilChangeIntervalSeries", () => {
  const rows = [
    row("03.04.2016", "31400", "Eļļas maiņa"),
    row("12.03.2018", "61200", "Regulārā apkope: eļļas maiņa"),
    row("22.01.2020", "89400", "Motoreļļas maiņa"),
    row("04.06.2020", "91000", "Kārbas eļļas maiņa"),
    row("18.11.2022", "128500", "Engine oil change"),
    row("12.03.2024", "142220", "Eļļas maiņa"),
  ];

  it("builds chronological engine-oil gaps and ignores gearbox-only visits", () => {
    const series = buildOilChangeIntervalSeries(rows);
    expect(series.changeCount).toBe(5);
    expect(series.points[0]).toMatchObject({
      date: "03.04.2016",
      kind: "start",
      tone: "start",
      intervalKm: null,
    });
    expect(series.points[1]).toMatchObject({
      intervalKm: 29800,
      kind: "observed",
      tone: "neutral",
    });
    expect(series.points[3]).toMatchObject({
      intervalKm: 39100,
      kind: "observed",
      tone: "neutral",
    });
    expect(series.points[4]).toMatchObject({
      intervalKm: 13720,
      kind: "observed",
      tone: "neutral",
    });
    expect(series.ringStepCount).toBe(4);
    expect(series.gapStepCount).toBe(0);
    expect(series.ringIntervalKm).toBe(Math.round((29800 + 28200 + 39100 + 13720) / 4));
    expect(series.ringNote).toContain("visiem 4 intervāliem");
    expect(series.ringNote).not.toContain("datu iztrūkums");
    expect(series.ringNote).not.toContain("\u2014");
  });

  it("colours observed steps against this engine OEM, and keeps gaps grey", () => {
    const bmw = { km: 30_000, kmMin: null, months: 24 };
    const toyota = { km: 15_000, kmMin: null, months: 12 };
    const longLife = buildOilChangeIntervalSeries(
      [
        row("03.04.2016", "31400", "Eļļas maiņa"),
        row("12.03.2018", "61200", "Eļļas maiņa"),
        row("18.11.2022", "128500", "Eļļas maiņa"),
      ],
      bmw,
    );
    expect(longLife.points[1]).toMatchObject({ kind: "observed", tone: "ok", periodTone: "ok" });
    expect(longLife.points[2]).toMatchObject({ kind: "gap", tone: "gap", periodTone: "gap" });
    expect(longLife.points[2]?.intervalKm).toBe(67_300);
    expect(longLife.ringTone).toBe("ok");

    const shortBook = buildOilChangeIntervalSeries(
      [
        row("01.01.2018", "40000", "Eļļas maiņa"),
        row("01.01.2019", "62000", "Eļļas maiņa"),
      ],
      toyota,
    );
    expect(shortBook.points[1]).toMatchObject({ kind: "observed", tone: "stretch" });
    expect(shortBook.ringTone).toBe("stretch");
  });

  it("treats a 30 month stall under 2x OEM as over-interval, not missing data", () => {
    const series = buildOilChangeIntervalSeries(
      [
        row("01.01.2018", "50000", "Eļļas maiņa"),
        row("01.07.2020", "58000", "Eļļas maiņa"),
        row("01.07.2021", "73000", "Eļļas maiņa"),
      ],
      { km: 30_000, kmMin: null, months: 24 },
    );
    expect(series.points[1]).toMatchObject({
      kind: "observed",
      tone: "ok",
      periodTone: "stretch",
      intervalKm: 8_000,
      intervalMonths: 30,
    });
    expect(series.points[2]?.kind).toBe("observed");
    expect(series.ringIntervalKm).toBe(Math.round((8_000 + 15_000) / 2));
    expect(series.ringIntervalMonths).toBe(Math.round((30 + 12) / 2));
    expect(series.gapStepCount).toBe(0);
  });

  it("WAUZZZF47MA055473: 34k km steps over 30 000/24 OEM are virs intervāla, not datu iztrūkums", () => {
    const audiOem = { km: 30_000, kmMin: null, months: 24 };
    const series = buildOilChangeIntervalSeries(
      [
        row("13.12.2021", "28449", "Eļļas maiņa"),
        row("29.09.2022", "63235", "Eļļas maiņa"),
        row("22.01.2024", "96968", "Eļļas maiņa"),
      ],
      audiOem,
    );
    expect(series.changeCount).toBe(3);
    expect(series.points[1]).toMatchObject({
      intervalKm: 34_786,
      intervalMonths: 10,
      kind: "observed",
      tone: "stretch",
      periodTone: "ok",
    });
    expect(series.points[2]).toMatchObject({
      intervalKm: 33_733,
      intervalMonths: 16,
      kind: "observed",
      tone: "stretch",
      periodTone: "ok",
    });
    expect(series.gapStepCount).toBe(0);
    expect(series.ringStepCount).toBe(2);
    expect(series.ringIntervalKm).toBe(34_260);
    expect(series.ringIntervalMonths).toBe(13);
    expect(series.coverGapKm).toBe(0);
    expect(series.coverOverKm).toBe(34_786 + 33_733);
    expect(series.coverOkKm).toBe(0);

    const html = buildOilChangeIntervalPdfHtml(series);
    expect(html).not.toContain("Datu iztrūkums");
    expect(html).not.toContain(">Nav<");
    expect(html).toContain("34 260 km");
    expect(html).toContain("13 mēn.");
    expect(html).toContain("dīlera datos virs intervāla");
    // 22.11: nekāda „apliecina 100% nobraukuma” - tikai posms, ko ieraksti aptver.
    expect(html).not.toContain("Dīlera dati apliecina");
    expect(html).toContain("Dīlera eļļas maiņu ieraksti aptver 28 449-96 968 km");
  });

  it("omits the ring when every step is a data gap", () => {
    const series = buildOilChangeIntervalSeries([
      row("01.01.2016", "10000", "Eļļas maiņa"),
      row("01.01.2020", "80000", "Eļļas maiņa"),
    ]);
    expect(series.ringIntervalKm).toBeNull();
    expect(series.ringStepCount).toBe(0);
    expect(series.ringNote).toContain("Vidējo intervālu nevar rēķināt");
  });

  it("counts BMW MOTORÖL / dzinēja eļļa visits and collapses same-day duplicates", () => {
    const series = buildOilChangeIntervalSeries([
      row("19.11.2014", "27721", "Motoreļļa SAE 5W-30 Longlife-04 (83210398509)"),
      row("20.08.2015", "57325", "BMW dzinēja eļļa LL04 5W30 (83212405948)\nEļļas filtra elementu komplekts"),
      row("03.03.2017", "95176", "Dzinēja eļļa.\nBMW MOTORÖL 0W30 LONGL."),
      row("20.04.2018", "120526", "Dzinēja eļļa.\nDegvielas filtrs."),
      row("20.04.2018", "121015", "BMW MOTORÖL 0W30 LONGL.\nEļļas filtra elementu komplekts"),
      row("17.07.2019", "132396", "Serviss"),
      row("05.12.2023", "212247", "Serviss"),
    ]);
    expect(series.changeCount).toBe(4);
    expect(series.points.map((p) => p.odometer)).toEqual(["27721", "57325", "95176", "121015"]);
    expect(series.points[1]?.intervalKm).toBe(29604);
    expect(series.points[2]?.intervalKm).toBe(37851);
    expect(series.points[3]?.intervalKm).toBe(25839);
  });

  it("reads every BMW dealer engine-oil visit, not only Motoreļļa wording", () => {
    const series = buildOilChangeIntervalSeries([
      row("31.03.2026", "214259", "Serviss"),
      row("27.03.2026", "214257", "Dzinēja eļļa."),
      row("27.03.2026", "214257", "Gaisa filtra elements."),
      row("23.10.2025", "187900", "Dzinēja eļļa."),
      row("20.10.2025", "187207", "Serviss"),
      row("24.04.2025", "158979", "Dzinēja eļļa."),
      row("11.04.2025", "158985", "Eļļas filtra elementu komplekts (11428593186)"),
      row("11.04.2025", "158985", "BMW TwinPower Turbo LL-19FE 0W-30 (83215A65BF8)"),
      row("09.04.2025", "156726", "Serviss"),
      row("02.12.2024", "130568", "Dzinēja eļļa."),
      row("02.12.2024", "130568", "BMW TwinPower Turbo LL-19FE 0W-30 (83215A65BF8)"),
      row("25.07.2024", "104678", "Eļļas filtra elementu komplekts (11428593186)"),
      row("25.07.2024", "104678", "BMW TwinPower Turbo LL-19FE 0W-30 (83215A65BF8)"),
      row("25.07.2024", "104672", "Dzinēja eļļa."),
      row("04.03.2024", "77924", "Dzinēja eļļa."),
      row("04.03.2024", "77924", "Eļļas filtra elementu komplekts (11428593186)"),
      row("01.03.2024", "77110", "Serviss"),
      row("16.10.2023", "54338", "Dzinēja eļļa."),
      row("16.10.2023", "54338", "Motoreļļa 0W-30 1000ml (99990000167)"),
      row("26.05.2023", "26335", "Dzinēja eļļa."),
      row("24.11.2022", "11", "Vējstiklu mazgāšanas antifrīzs"),
    ]);
    expect(series.changeCount).toBe(9);
    expect(series.points.map((p) => `${p.date} ${p.odometer.replace(/\s/g, "")}`)).toEqual([
      "26.05.2023 26335",
      "16.10.2023 54338",
      "04.03.2024 77924",
      "25.07.2024 104678",
      "02.12.2024 130568",
      "11.04.2025 158985",
      "24.04.2025 158979",
      "23.10.2025 187900",
      "27.03.2026 214257",
    ]);
    expect(series.points[0]?.kind).toBe("start");
    expect(series.ringNote).not.toContain("Fiksēta viena eļļas maiņa");
  });
});

describe("buildOilChangeIntervalPdfHtml", () => {
  it("renders coverage, a separate period column, and a claim caution", () => {
    const html = buildOilChangeIntervalPdfHtml(
      buildOilChangeIntervalSeries([
        row("03.04.2016", "31400", "Eļļas maiņa"),
        row("12.03.2018", "61200", "Eļļas maiņa"),
        row("18.11.2022", "128500", "Eļļas maiņa"),
      ]),
    );
    expect(html).toContain("Eļļas maiņas intervāli");
    expect(html).toContain("fiksētas maiņas");
    expect(html).toContain("vidējais intervāls");
    expect(html).toContain("vidējais laiks");
    expect(html).toContain("pdf-oil-int__kpis");
    expect(html).toContain("pdf-oil-int__cov");
    expect(html).toContain("pdf-oil-int__caution");
    expect(html).toContain("Par apkopes datiem");
    expect(html).toContain("pdf-oil-int__card");
    // PDF atskaitē piezīmi liek zem dīlera komentāriem - tabulas HTML bez tās.
    const noNote = buildOilChangeIntervalPdfHtml(
      buildOilChangeIntervalSeries([row("03.04.2016", "31400", "Eļļas maiņa"), row("12.03.2018", "61200", "Eļļas maiņa")]),
      { omitCaution: true },
    );
    expect(noNote).toContain("pdf-oil-int__table");
    expect(noNote).not.toContain("pdf-oil-int__caution");
    expect(html).toContain("autorizētie dīleri un lieli servisu tīkli");
    expect(html).toContain("Neatkarīgie servisi šos datus nesūta");
    expect(html).toContain("nepierāda, ka apkope nav veikta");
    expect(html).toContain("Vispārīgi ieraksti");
    expect(html).toContain("„apkope” vai „serviss”");
    expect(html).toContain("Trūkstošs ieraksts");
    expect(html).toContain("servisa grāmatiņu un čekiem");
    expect(html).toContain("pirms pirkuma veiciet diagnostiku");
    expect(html).not.toContain("CarVertical");
    expect(html).not.toContain("AutoDNA");
    expect(html).not.toContain("apdrošinātājiem");
    expect(html).not.toMatch(/slēdzien/);
    expect(html).toContain("<th>Intervāls</th><th>Periods</th>");
    expect(html).toContain("31 400 km");
    expect(html).toContain("29 800 km");
    expect(html).toContain("23 mēn.");
    expect(html).toContain("Datu iztrūkums");
    expect(html).toContain("Sākums");
    expect(html).not.toContain("pdf-oil-int__note");
    expect(html).not.toMatch(/Vidējie rādītāji rēķināti/i);
    expect(html).not.toContain("pdf-oil-int__ring");
    expect(html).not.toContain("29 800 km, 23");
    expect(html).not.toContain("\u2014");
    expect(html).not.toContain("\u2013");
  });

  it("prints the OEM caption used for colours and does not call a longer dealer step a proven miss", () => {
    const html = buildOilChangeIntervalPdfHtml(
      buildOilChangeIntervalSeries(
        [
          row("03.04.2016", "31400", "Eļļas maiņa"),
          row("12.03.2018", "61200", "Eļļas maiņa"),
        ],
        { km: 30_000, kmMin: null, months: 24 },
      ),
    );
    expect(html).toContain("Ražotāja intervāls: 30 000 km / 24 mēn.");
    expect(html).toContain("pdf-oil-int__seg--ok");
    expect(html).toContain("dīlera datos atbilst intervālam");
    expect(html).toContain("dīlera datos virs intervāla");
    expect(html).not.toMatch(/intervāls tiešām ir pārsniegts/i);
    expect(html).toContain("vidējais laiks");
    expect(html).toContain("fiksētas maiņas");
  });

  it("OEM-garāku soli rāda neitrālā pelēkā, ne sarkanā", () => {
    expect(PDF_OIL_OVER_HEX).toBe("#7A828C");
    expect(PDF_OIL_OVER_TEXT_HEX).toBe("#475569");
    const css = oilChangeIntervalPdfBlockCss();
    expect(css).toContain("#7A828C");
    expect(css).not.toContain("#6B2030");
    expect(css).not.toContain("#8A3342");
    expect(css).not.toContain("#5A1A26");
  });

  it("is empty when no oil changes exist", () => {
    expect(
      buildOilChangeIntervalPdfHtml(
        buildOilChangeIntervalSeries([row("01.01.2020", "10000", "Bremžu kluči")]),
      ),
    ).toBe("");
  });
});

describe("apkopes datu piezīme - tulkojumi", () => {
  it("visi piezīmes teikumi ir EN/RU/DE sweep atslēgas", async () => {
    const { applyClientReportStaticTranslations } = await import("@/lib/client-report-i18n");
    const { oilClaimCautionHtml: caution } = await import("@/lib/oil-change-intervals");
    for (const makeModel of ["Opel Vivaro", "Mercedes-Benz Vito"]) {
      const lv = `<html lang="lv"><body>${caution({ makeModel })}</body></html>`;
      for (const lang of ["en", "ru", "de"] as const) {
        const out = applyClientReportStaticTranslations(lv, lang);
        expect(out, `${lang} ${makeModel}`).not.toMatch(/[āēīūčšžņļķģ]/i);
      }
    }
  });
});

describe("25.12: dublēti eļļas ieraksti = viena maiņa", () => {
  const base = [
    row("10.03.2012", "20000", "Motoreļļa 5W-30"),
    row("12.03.2012", "20150", "Motoreļļa 5W-30"), // dublikāts (2 dienas, 150 km)
    row("15.04.2014", "45000", "Motoreļļa 5W-30"),
    row("20.05.2015", "70000", "Motoreļļa 5W-30"),
    row("21.05.2015", "70040", "Motoreļļa 5W-30"), // dublikāts (1 diena, 40 km)
    row("01.06.2016", "95000", "Motoreļļa 5W-30"),
    row("01.07.2017", "120000", "Motoreļļa 5W-30"),
    row("01.08.2018", "145000", "Motoreļļa 5W-30"),
    row("01.09.2019", "170000", "Motoreļļa 5W-30"),
  ];

  it("9 ieraksti ar 2 dublētiem pāriem -> 7 maiņas, nav sīko intervālu", () => {
    const series = buildOilChangeIntervalSeries(base);
    expect(series.changeCount).toBe(7);
    const steps = series.points.map((p) => p.intervalKm).filter((x): x is number => x != null);
    expect(steps).toHaveLength(6);
    expect(Math.min(...steps)).toBeGreaterThan(20_000);
    // Paliek agrākais datums un lielākais nobraukums.
    expect(series.points[0]).toMatchObject({ date: "10.03.2012", odometer: "20150" });
  });

  it("ieraksti ar 8 dienu vai 600 km starpību netiek apvienoti", () => {
    const eight = collectEngineOilChangeRows([
      row("01.03.2015", "50000", "Motoreļļa 5W-30"),
      row("09.03.2015", "50100", "Motoreļļa 5W-30"),
    ]);
    expect(eight).toHaveLength(2);
    const far = collectEngineOilChangeRows([
      row("01.03.2015", "50000", "Motoreļļa 5W-30"),
      row("03.03.2015", "50600", "Motoreļļa 5W-30"),
    ]);
    expect(far).toHaveLength(2);
  });
});
