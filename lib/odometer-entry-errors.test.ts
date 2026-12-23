import { describe, expect, it } from "vitest";
import { classifyOdometerAnomalies } from "@/lib/odometer-anomaly-classify";
import {
  ISOLATED_MILEAGE_DROP_MAX_RECOVERY_MS,
  UNIFIED_MILEAGE_ANOMALY_MIN_DROP_KM,
  type UnifiedMileageRow,
} from "@/lib/unified-mileage";
import {
  ODOMETER_ENTRY_MAX_RECOVERY_DAYS,
  ODOMETER_ENTRY_MIN_DEVIATION_KM,
  detectOdometerEntryErrors,
  explainOdometerDigitError,
  odometerEntryErrorHintLv,
  odometerEntryErrorLabelLv,
  type OdometerEntryReading,
} from "@/lib/odometer-entry-errors";

/** Viltoti dati (VIN nav vajadzīgs): tikai datumi, km, valsts, avots. */
const NOW = new Date(Date.UTC(2026, 11, 3));
const r = (date: string, km: number | string, country = "Vācija", source = "Dīleris"): OdometerEntryReading => ({
  date,
  km,
  country,
  source,
});
const detect = (rows: OdometerEntryReading[]) => detectOdometerEntryErrors(rows, { now: NOW });
const flaggedIdx = (rows: OdometerEntryReading[]) => detect(rows).map((e) => e.index);

/** Tā pati sērija kā `UnifiedMileageRow` - salīdzinājumam ar esošo korekcijas klasifikāciju. */
const asUnified = (rows: OdometerEntryReading[]): UnifiedMileageRow[] =>
  rows.map((x, i) => {
    const [d, m, y] = x.date.split(".").map(Number);
    return {
      date: x.date,
      odometer: String(x.km),
      country: x.country ?? "",
      sortableTime: Date.UTC(y!, m! - 1, d!),
      sourceOrder: i,
      sourceLabel: x.source === "CSDD" ? "CSDD" : "OFICIĀLĀ DĪLERA DATI",
      datePrecision: "day",
    } as UnifiedMileageRow;
  });

const rollbackIdx = (rows: OdometerEntryReading[]) =>
  classifyOdometerAnomalies(asUnified(rows))
    .filter((a) => a.class === "rollback")
    .map((a) => a.sourceOrder);

describe("konstantes saskan ar nobraukuma tabulas loģiku", () => {
  it("min. novirze un atgūšanās logs ir tie paši", () => {
    // Novirze > 1 000 km = kritums no 1 001 km (viena kopīga robeža SMALL_ODOMETER_DROP_MAX_KM).
    expect(ODOMETER_ENTRY_MIN_DEVIATION_KM + 1).toBe(UNIFIED_MILEAGE_ANOMALY_MIN_DROP_KM);
    expect(ODOMETER_ENTRY_MAX_RECOVERY_DAYS * 24 * 60 * 60 * 1000).toBe(ISOLATED_MILEAGE_DROP_MAX_RECOVERY_MS);
  });
});

describe("ciparu skaidrojums", () => {
  it("trūkst cipara / lieks cipars / samainīti / x10 / ÷10", () => {
    expect(explainOdometerDigitError(15_040, 149_800, 152_200, 150_000)).toEqual({ reason: "missing_digit", expectedKm: 150_040, unique: false });
    expect(explainOdometerDigitError(1_503_400, 149_800, 152_200)?.reason).toBe("extra_digit");
    expect(explainOdometerDigitError(135_000, 149_800, 152_200)).toBeNull();
    expect(explainOdometerDigitError(84_500, 47_000, 49_000)).toEqual({ reason: "swapped_digits", expectedKm: 48_500, unique: true });
    expect(explainOdometerDigitError(1_234_567, 120_000, 125_000)?.reason).toBe("extra_digit");
    expect(explainOdometerDigitError(1_298_765, 120_000, 125_000)?.reason).toBe("times10");
    expect(explainOdometerDigitError(12_398, 120_000, 125_000)?.reason).toBe("missing_digit");
    expect(explainOdometerDigitError(12_450, 125_000, 125_100)?.reason).toBe("div10");
  });
});

describe("atzīmē izolētus izlēcējus", () => {
  it("izlēcējs vidū - trūkst cipara (kritums un atgūšanās)", () => {
    const rows = [
      r("10.03.2018", 60_100),
      r("12.03.2019", 85_000),
      r("15.06.2019", 8_640),
      r("20.09.2019", 87_300),
      r("22.03.2021", 118_000),
    ];
    const out = detect(rows);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ index: 2, reason: "missing_digit", confidence: "high" });
    // 8 640 -> 85 640 vai 86 640: vairāki iespējamie labojumi - konkrētu skaitli neiesaka.
    expect(out[0]!.expectedKm).toBeUndefined();
    expect(odometerEntryErrorLabelLv(out[0]!.reason)).toBe("Iespējama ievades kļūda: trūkst cipara");
  });

  it("kritums, kas atgūstas vēlāk par 183 dienām, ir tabulas «rollback» - neatzīmē arī ar ciparu skaidrojumu", () => {
    const rows = [r("10.03.2018", 60_100), r("12.03.2019", 81_200), r("15.03.2020", 9_830), r("20.03.2021", 117_900)];
    expect(detect(rows)).toEqual([]);
    expect(rollbackIdx(rows)).toContain(2);
  });

  it("x10 vidū (lieks cipars) - lēciens uz augšu ar nereālu km dienā", () => {
    const rows = [r("01.02.2019", 41_000), r("05.02.2020", 553_000), r("07.02.2021", 69_000), r("10.02.2022", 83_000)];
    const out = detect(rows);
    expect(out).toHaveLength(1);
    expect(out[0]!.index).toBe(1);
    expect(["extra_digit", "times10"]).toContain(out[0]!.reason);
    expect(out[0]!.confidence).toBe("high");
  });

  it("samainīti cipari kritumā", () => {
    const rows = [r("01.06.2017", 31_000), r("01.06.2018", 48_400), r("01.07.2018", 44_800), r("01.12.2018", 52_000), r("01.06.2019", 63_500)];
    expect(flaggedIdx(rows)).toEqual([2]);
    expect(detect(rows)[0]!.reason).toBe("swapped_digits");
  });

  it("0 km starp reāliem rādījumiem", () => {
    const rows = [r("01.01.2020", 50_000), r("01.01.2021", 0), r("01.01.2022", 70_000)];
    expect(detect(rows)).toEqual([{ index: 1, reason: "zero_km", confidence: "high" }]);
  });

  it("1 km pēdējais rādījums arī ir kļūda", () => {
    const rows = [r("01.01.2020", 50_000), r("01.01.2021", 60_000), r("01.01.2022", "1")];
    expect(detect(rows)).toEqual([{ index: 2, reason: "zero_km", confidence: "high" }]);
  });

  it("nākotnes datums", () => {
    const rows = [r("01.01.2020", 50_000), r("01.01.2021", 60_000), r("01.01.2028", 61_000)];
    expect(detect(rows)).toEqual([{ index: 2, reason: "future_date", confidence: "high" }]);
  });

  it("nereāls km dienā bez ciparu skaidrojuma", () => {
    const rows = [r("01.01.2021", 60_000), r("05.01.2021", 97_000), r("01.03.2021", 62_000), r("01.06.2021", 66_000)];
    expect(detect(rows)).toEqual([{ index: 1, reason: "unrealistic_rate", confidence: "high" }]);
  });

  it("izlēcējs kritumā bez ciparu skaidrojuma, ātri atgūstas - vidēja pārliecība", () => {
    const rows = [r("01.01.2021", 100_000), r("01.03.2021", 61_234), r("01.05.2021", 104_000), r("01.01.2022", 115_000)];
    expect(detect(rows)).toEqual([{ index: 1, reason: "outlier", confidence: "medium" }]);
  });

  it("ievades secība nav svarīga - indekss no ievades masīva", () => {
    const rows = [r("22.03.2021", 118_000), r("15.06.2019", 8_640), r("10.03.2018", 60_100), r("20.09.2019", 87_300), r("12.03.2019", 85_000)];
    expect(flaggedIdx(rows)).toEqual([1]);
  });

  it("dažādi avoti un valstis (bez valsts maiņas krituma brīdī)", () => {
    const rows = [
      r("10.03.2018", 60_100, "Vācija", "CSDD"),
      r("12.03.2019", 85_000, "Vācija", "Dīleris"),
      r("15.06.2019", 8_640, "Vācija", "carVertical"),
      r("20.09.2019", 87_300, "Latvija", "CSDD"),
    ];
    expect(flaggedIdx(rows)).toEqual([2]);
  });

  it("pirmais rādījums ar lieku ciparu (x10)", () => {
    const rows = [r("01.01.2019", 1_205_000), r("01.02.2019", 120_900), r("01.02.2020", 140_000)];
    const out = detect(rows);
    expect(out.map((e) => e.index)).toEqual([0]);
    expect(out[0]!.confidence).toBe("high");
  });

  it("pēdējais rādījums ar lieku ciparu (x10)", () => {
    const rows = [r("01.01.2019", 100_000), r("01.01.2020", 120_000), r("01.03.2020", 1_240_000)];
    expect(flaggedIdx(rows)).toEqual([2]);
  });
});

describe("ieteiktā vērtība", () => {
  it("viennozīmīgs labojums (samainīti cipari) - iesaka konkrētu km", () => {
    const rows = [r("11.09.2024", 91_870, "Latvija"), r("02.04.2025", 69_120, "Latvija"), r("14.09.2025", 103_435, "Latvija")];
    expect(detect(rows)).toEqual([{ index: 1, reason: "swapped_digits", confidence: "high", expectedKm: 96_120 }]);
    expect(odometerEntryErrorHintLv(detect(rows)[0]!)).toBe("samainīti cipari - iespējams 96 120 km");
  });

  it("vairāki iespējami labojumi - tikai iemesls", () => {
    const rows = [r("11.09.2024", 91_870, "Latvija"), r("02.04.2025", 9_612, "Latvija"), r("14.09.2025", 103_435, "Latvija")];
    const out = detect(rows);
    expect(out).toHaveLength(1);
    expect(out[0]!.expectedKm).toBeUndefined();
    expect(odometerEntryErrorHintLv(out[0]!)).toBe("trūkst cipara");
  });
});

describe("NEATZĪMĒ reālas korekcijas un šaubīgus gadījumus", () => {
  it("reāla korekcija ar turpinājumu zemāk", () => {
    const rows = [
      r("01.04.2016", 80_000),
      r("01.04.2017", 110_000),
      r("01.04.2018", 142_000),
      r("01.04.2019", 95_000),
      r("01.04.2020", 101_000),
      r("01.04.2021", 108_000),
    ];
    expect(detect(rows)).toEqual([]);
    expect(rollbackIdx(rows)).toContain(3);
  });

  it("korekcija par desmitkārt (142 000 -> 14 500) ar turpinājumu zemāk", () => {
    const rows = [r("01.04.2017", 110_000), r("01.04.2018", 142_000), r("01.04.2019", 14_500), r("01.04.2020", 21_000)];
    expect(detect(rows)).toEqual([]);
    expect(rollbackIdx(rows)).toContain(2);
  });

  it("divi secīgi zemi rādījumi - neatzīmē", () => {
    const rows = [
      r("01.01.2018", 140_000),
      r("01.01.2019", 150_000),
      r("01.02.2019", 50_000),
      r("01.03.2019", 52_000),
      r("01.01.2020", 160_000),
    ];
    expect(detect(rows)).toEqual([]);
  });

  it("kritums valsts maiņas brīdī (imports) - neatzīmē arī ar atgūšanos", () => {
    const rows = [
      r("01.01.2018", 180_000, "Vācija"),
      r("01.06.2018", 199_000, "Vācija"),
      r("01.09.2018", 121_000, "Latvija"),
      r("01.12.2018", 201_000, "Latvija"),
    ];
    expect(detect(rows)).toEqual([]);
  });

  it("pēdējais rādījums zemāks (svaigākā korekcija) - neatzīmē, arī ja ÷10", () => {
    const rows = [r("01.01.2019", 130_000), r("01.01.2020", 150_000), r("01.01.2021", 15_200)];
    expect(detect(rows)).toEqual([]);
  });

  it("pirmais rādījums augstāks (imports ar korekciju) - neatzīmē", () => {
    const rows = [r("01.01.2018", 210_000, "Vācija"), r("01.05.2018", 120_000, "Latvija"), r("01.05.2019", 135_000, "Latvija")];
    expect(detect(rows)).toEqual([]);
  });

  it("liels lēciens uz augšu, fiziski iespējams (210 000 -> 120 000) - šaubas, neatzīmē", () => {
    const rows = [r("01.01.2018", 100_000), r("01.01.2020", 210_000), r("01.01.2021", 120_000), r("01.01.2022", 130_000)];
    expect(detect(rows)).toEqual([]);
  });

  it("kritums ar atgūšanos pēc > 183 dienām bez ciparu skaidrojuma - neatzīmē", () => {
    const rows = [r("01.01.2018", 100_000), r("01.02.2018", 61_234), r("01.01.2019", 125_000), r("01.01.2020", 140_000)];
    expect(detect(rows)).toEqual([]);
  });

  it("jauns auto - 0 km pirmais rādījums nav kļūda", () => {
    const rows = [r("01.01.2019", 0), r("01.01.2020", 15_000), r("01.01.2021", 31_000)];
    expect(detect(rows)).toEqual([]);
  });

  it("dīlera vizītes atvēršana / aizvēršana un mazas avotu atšķirības", () => {
    const rows = [
      r("10.05.2020", 50_000, "Vācija", "Dīleris"),
      r("11.05.2020", 50_020, "Vācija", "Dīleris"),
      r("11.05.2020", 49_900, "Vācija", "CSDD"),
      r("01.05.2021", 61_000),
    ];
    expect(detect(rows)).toEqual([]);
  });

  it("tikai divi rādījumi - nekad", () => {
    expect(detect([r("01.01.2020", 100_000), r("01.01.2021", 10_500)])).toEqual([]);
    expect(detect([r("01.01.2020", 100_000), r("01.01.2021", 1_100_000)])).toEqual([]);
  });

  it("monotona sērija bez anomālijām", () => {
    const rows = [r("01.2016", 10_000), r("03.2017", 31_000), r("2018-04-10", 52_000), r("10.05.2019", 70_500)];
    expect(detect(rows)).toEqual([]);
  });

  it("rindas bez datuma vai km netiek vērtētas", () => {
    expect(detect([r("", 50_000), r("01.01.2020", ""), r("01.01.2021", 60_000)])).toEqual([]);
  });
});

describe("nekonfliktē ar esošo korekcijas klasifikāciju", () => {
  const scenarios: OdometerEntryReading[][] = [
    [r("01.04.2016", 80_000), r("01.04.2017", 110_000), r("01.04.2018", 142_000), r("01.04.2019", 95_000), r("01.04.2020", 101_000)],
    [r("01.04.2017", 110_000), r("01.04.2018", 142_000), r("01.04.2019", 14_500), r("01.04.2020", 21_000)],
    [r("01.01.2018", 180_000, "Vācija"), r("01.06.2018", 199_000, "Vācija"), r("01.09.2018", 121_000, "Latvija"), r("01.12.2018", 201_000, "Latvija")],
    [r("10.03.2018", 60_100), r("12.03.2019", 81_200), r("15.03.2020", 9_830), r("20.03.2021", 117_900)],
    [r("10.03.2018", 60_100), r("12.03.2019", 85_000), r("15.06.2019", 8_640), r("20.09.2019", 87_300)],
    [r("01.01.2021", 100_000), r("01.03.2021", 61_234), r("01.05.2021", 104_000), r("01.01.2022", 115_000)],
    [r("01.01.2019", 130_000), r("01.01.2020", 150_000), r("01.01.2021", 15_200)],
  ];
  it.each(scenarios.map((s, i) => [i, s] as const))("scenārijs %i: «rollback» rinda nekad nav ievades kļūda", (_i, rows) => {
    const rollback = new Set(rollbackIdx(rows));
    for (const e of detect(rows)) expect(rollback.has(e.index)).toBe(false);
  });
});
