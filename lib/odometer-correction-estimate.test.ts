import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { mergeSourceBlocksWithDefaults, toPdfManualVendorBlocks, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { buildCanonicalFacts, odometerCorrectionConfirmedDropsFromBlocks } from "@/lib/canonical-facts-sheet";
import { buildPdfMileageDropItems, buildPdfMileageHistoryModel } from "@/lib/pdf-mileage-history";
import { checkCommentContradictions } from "@/lib/comment-contradiction-check";
import type { OdometerAnomalyOverride } from "@/lib/odometer-anomaly-classify";
import { classifyOdometerAnomalies } from "@/lib/odometer-anomaly-classify";
import {
  ODOMETER_CORRECTION_FACTS_HEADER,
  ODOMETER_CORRECTION_INTERPRETATION_NOTE,
  computeOdometerCorrection,
  formatOdometerCorrectionClientTextLv,
  odometerCorrectionProvisional,
} from "@/lib/odometer-correction-estimate";
import {
  collectUnifiedMileageRows,
  prepareUnifiedMileageDisplayRows,
  type UnifiedMileageRow,
} from "@/lib/unified-mileage";

/**
 * 02.12.2026 (Nils): pierādītai manipulācijai > 20 000 km nobraukuma komentārā - pierādāmā un aprēķinātā odometra
 * korekcija. Etaloni no `lib/__fixtures__/mileage-etalons` (README: īstās manipulācijas un ievades kļūdas).
 */

const DIR = path.join(__dirname, "__fixtures__", "mileage-etalons");

type Fixture = {
  vin: string;
  listingUrl: string | null;
  odometerAnomalyOverrides: OdometerAnomalyOverride[] | null;
  sourceBlocks: WorkspaceSourceBlocks;
};

function load(vin: string) {
  const fx = JSON.parse(readFileSync(path.join(DIR, `${vin}.json`), "utf8")) as Fixture;
  const blocks = mergeSourceBlocksWithDefaults(fx.sourceBlocks);
  const rows = collectUnifiedMileageRows({
    csddForm: blocks.csdd,
    autoRecordsBlock: blocks.auto_records,
    oneautoBlock: blocks.oneauto,
    ccVinBlock: blocks.cc_vin,
    asvBlock: blocks.asv,
    manualVendorBlocks: toPdfManualVendorBlocks(blocks),
    citiAvotiBlock: blocks.citi_avoti,
    tirgusForm: blocks.tirgus,
    listingUrl: fx.listingUrl,
  });
  const facts = buildCanonicalFacts({ vin: fx.vin, listingUrl: fx.listingUrl, sourceBlocks: blocks });
  return { fx, rows, facts };
}

function expectCleanClientText(text: string) {
  expect(text).not.toMatch(/[–—]/);
  expect(text).not.toMatch(/eksperts|pirkt|nepirkt|jūdz|\bmi\b|€/i);
  // Avotu nosaukumi klienta tekstā nav (tie ir krituma teikumā).
  expect(text).not.toMatch(/CSDD|AutoDNA|CarVertical|dīler|reģistr/i);
}

describe("odometra korekcija: īstas manipulācijas > 20 000 km (etaloni)", () => {
  it("Škoda Superb (SE 253 760 -> LV 181 345): pierādāmā + aprēķinātā + aplēstais", () => {
    const { rows, facts } = load("TMBJH9NP4H7590004");
    const c = computeOdometerCorrection(rows);
    expect(c).not.toBeNull();
    expect(c!.high).toMatchObject({ date: "11.05.2020", km: 253760 });
    expect(c!.firstAfter).toMatchObject({ date: "28.09.2020", km: 181345 });
    expect(c!.provableKm).toBe(72415);
    expect(c!.last).toMatchObject({ date: "30.11.2025", km: 275181 });
    // Nils 03.12: posms bez rādījumiem 11.05.2020 -> 28.09.2020 ir 4,6 mēn. (< 6) - aprēķināto daļu nerēķina,
    // tikai pierādāmā (PDF tāpat bez provizoriskās korekcijas).
    expect(c!.estimate.gapYears * 12).toBeLessThan(6);
    expect(c!.estimate.skippedReason).toBe("short_gap");
    expect(c!.estimate.estimatedKm).toBe(0);
    expect(c!.estimatedActualKm).toBe(275181 + 72415);

    const text = formatOdometerCorrectionClientTextLv(c!);
    expect(text).toBe(
      "Pierādāmā odometra korekcija: vismaz 72 415 km (augstākais rādījums pirms krituma 253 760 km 11.05.2020, pirmais rādījums pēc krituma 181 345 km 28.09.2020). Aplēstais faktiskais nobraukums: vismaz 347 596 km (pēdējais rādījums 275 181 km + pierādāmā korekcija 72 415 km).",
    );
    expect(text).not.toContain("Aprēķinātā");
    expect(text).not.toContain(ODOMETER_CORRECTION_INTERPRETATION_NOTE);
    expectCleanClientText(text);

    // Faktu lapā (AI uzvedne) - bloks ar gatavu tekstu; tie paši skaitļi.
    expect(facts.odometerCorrection?.provableKm).toBe(72415);
    expect(facts.sheet).toContain(ODOMETER_CORRECTION_FACTS_HEADER);
    expect(facts.sheet).toContain(text);
  });

  it("Ford F-150 (EE 340 543 -> LV 72 348): augstākais nav krituma 'no' punkts; aprēķinātā daļa ~1 000 km", () => {
    const { rows, facts } = load("1FTEX15N2SKB90001");
    // Tabulas kritums sākas no CarVertical 12.2025 339 738, bet augstākais rādījums pirms krituma ir 10.07.2025 340 543.
    expect(classifyOdometerAnomalies(prepareUnifiedMileageDisplayRows(rows)).find((a) => a.class === "rollback")?.fromKm).toBe(339738);
    const c = computeOdometerCorrection(rows);
    expect(c).not.toBeNull();
    expect(c!.high).toMatchObject({ date: "10.07.2025", km: 340543 });
    expect(c!.provableKm).toBe(340543 - 72348);
    // EE intensitāte ~1 000 km gadā x 0,65 g. bez rādījumiem = ~1 000 km.
    expect(c!.estimate.estimatedKm).toBe(1000);
    const text = formatOdometerCorrectionClientTextLv(c!);
    expect(text).toBe(
      "Pierādāmā odometra korekcija: vismaz 268 195 km (augstākais rādījums pirms krituma 340 543 km 10.07.2025, pirmais rādījums pēc krituma 72 348 km 05.03.2026). Aprēķinātā korekcija: vēl ~1 000 km. Pirms krituma auto vidēji nobrauca ~1 000 km gadā (2022-2025); laikā no 10.07.2025 līdz 05.03.2026, par kuru rādījumu nav, ar šādu intensitāti auto būtu nobraucis ~1 000 km. Tā ir datu interpretācija, nevis pierādījums. Aplēstais faktiskais nobraukums: ~344 000 km (pēdējais rādījums 74 973 km + pierādāmā korekcija 268 195 km + aprēķinātā ~1 000 km).",
    );
    expect(facts.odometerCorrection?.provableKm).toBe(268195);
  });

  it("Ford Galaxy (DK 529 000 -> LV 195 623)", () => {
    const { rows } = load("WF0K-maskets-anon01");
    const c = computeOdometerCorrection(rows);
    expect(c!.provableKm).toBe(333377);
    // ~69 000 km gadā x 2,37 g. bez rādījumiem (20.04.2022 -> 01.09.2024); Nils 03.12: ņem tikai 24 mēn. (2 g.).
    expect(c!.estimate.countedGapYears).toBe(2);
    expect(c!.estimate.estimatedKm).toBe(138000);
    expect(c!.estimatedActualKm).toBe(672000);
    const text = formatOdometerCorrectionClientTextLv(c!);
    expect(text).toBe(
      "Pierādāmā odometra korekcija: vismaz 333 377 km (augstākais rādījums pirms krituma 529 000 km 20.04.2022, pirmais rādījums pēc krituma 195 623 km 01.09.2024). Aprēķinātā korekcija: vēl ~138 000 km. Pirms krituma auto vidēji nobrauca ~69 000 km gadā (2019-2022); laiks no 20.04.2022 līdz 01.09.2024, par kuru rādījumu nav, ir 28 mēneši - aprēķinā ņemti ne vairāk kā 24 mēneši, ar šādu intensitāti tas ir ~138 000 km. Tā ir datu interpretācija, nevis pierādījums. Aplēstais faktiskais nobraukums: ~672 000 km (pēdējais rādījums 200 596 km + pierādāmā korekcija 333 377 km + aprēķinātā ~138 000 km).",
    );
    expectCleanClientText(text);
  });

  it("PDF krituma bloks ar faktu lapas apstiprinātajiem kritumiem = komentāra korekcija (Galaxy, F-150)", () => {
    for (const vin of ["WF0K-maskets-anon01", "1FTEX15N2SKB90001"]) {
      const { fx, rows, facts } = load(vin);
      const confirmed = odometerCorrectionConfirmedDropsFromBlocks(fx.sourceBlocks);
      expect(confirmed.length, vin).toBeGreaterThan(0);
      const display = prepareUnifiedMileageDisplayRows(rows);
      const model = buildPdfMileageHistoryModel(display);
      const items = buildPdfMileageDropItems(display, model, { collectedRows: rows, confirmedDrops: confirmed });
      const c = facts.odometerCorrection!;
      const item = items.find((i) => i.to.km === c.firstAfter.km && i.to.date === c.firstAfter.date)!;
      expect(item, vin).toBeDefined();
      expect(item.provenKm, vin).toBe(c.provableKm);
      expect(item.from.km, vin).toBe(c.high.km);
      expect(item.provisional, vin).toEqual(odometerCorrectionProvisional(c));
    }
  });

  it("operators kritumu atcēlis - korekcijas nav", () => {
    const { rows } = load("TMBJH9NP4H7590004");
    const a = classifyOdometerAnomalies(prepareUnifiedMileageDisplayRows(rows)).find((x) => x.class === "rollback")!;
    expect(computeOdometerCorrection(rows, { overrides: [{ key: a.key, action: "dismiss" }] })).toBeNull();
  });

  it("validators neatzīmē aplēsto faktisko nobraukumu kā neatbilstošu rādījumu", () => {
    const { facts } = load("TMBJH9NP4H7590004");
    const text = formatOdometerCorrectionClientTextLv(facts.odometerCorrection!);
    const flags = checkCommentContradictions({ text, field: "mileage", facts });
    expect(flags.filter((f) => f.id === "km_mismatch" || f.id === "computed_km_exceeds_total")).toEqual([]);
  });
});

describe("odometra korekcija: kur tā NEDRĪKST parādīties (etaloni)", () => {
  it("BMW 650i: dīlera 18.03.2016 105 643 ir ievades kļūda (kritums 18 397) - nav korekcijas", () => {
    const { rows, facts } = load("WBAYM9C51DDW90033");
    expect(computeOdometerCorrection(rows)).toBeNull();
    expect(facts.odometerCorrection ?? null).toBeNull();
    expect(facts.sheet).not.toContain(ODOMETER_CORRECTION_FACTS_HEADER);
  });

  it("BMW 640i: ievades kļūda + kritums 13 358 km (< 20 000) - nav korekcijas", () => {
    const { rows, facts } = load("WBALW3C54CC890023");
    expect(facts.rollbacks.length).toBeGreaterThan(0);
    expect(computeOdometerCorrection(rows)).toBeNull();
    expect(facts.sheet).not.toContain(ODOMETER_CORRECTION_FACTS_HEADER);
  });

  it("BMW 330i: kritums 17 338 km (< 20 000) - nav korekcijas", () => {
    const { rows, facts } = load("WBA5R1C06LFH90015");
    expect(facts.rollbacks.length).toBeGreaterThan(0);
    expect(computeOdometerCorrection(rows)).toBeNull();
  });

  it("tīra lieta (BMW M340i) - nav korekcijas", () => {
    const { rows } = load("WBA6N11040FM90016");
    expect(computeOdometerCorrection(rows)).toBeNull();
  });
});

describe("odometra korekcija: robežgadījumi (sintētiski)", () => {
  const Y = (y: number, m = 1, d = 1) => Date.UTC(y, m - 1, d);
  const row = (date: string, km: number, t: number, order: number, extra: Partial<UnifiedMileageRow> = {}): UnifiedMileageRow => ({
    date,
    odometer: String(km),
    country: "Latvija",
    sortableTime: t,
    sourceOrder: order,
    sourceLabel: "CSDD",
    ...extra,
  });
  /** Tā pati sērija, bet pirmais rādījums pēc krituma 01.09.2020 (8 mēn. bez rādījumiem, ≥ 6). */
  const seriesLong = (dropKm: number) =>
    series(dropKm).map((r) => (r.sourceOrder === 5 ? { ...r, date: "01.09.2020", sortableTime: Y(2020, 9) } : r));
  /** 4 gadi pa 20 000 km, tad kritums uz `afterKm`, tad 2 gadi pa 10 000 km. */
  const series = (dropKm: number, extra: Partial<UnifiedMileageRow> = {}) => {
    const after = 100_000 - dropKm;
    return [
      row("01.01.2016", 20_000, Y(2016), 0),
      row("01.01.2017", 40_000, Y(2017), 1),
      row("01.01.2018", 60_000, Y(2018), 2),
      row("01.01.2019", 80_000, Y(2019), 3),
      row("01.01.2020", 100_000, Y(2020), 4),
      row("01.03.2020", after, Y(2020, 3), 5, { country: "Latvija", ...extra }),
      row("01.03.2021", after + 10_000, Y(2021, 3), 6),
      row("01.03.2022", after + 20_000, Y(2022, 3), 7),
    ];
  };

  it("kritums tieši 20 000 km - nav korekcijas; 20 001 km - ir", () => {
    expect(computeOdometerCorrection(series(20_000))).toBeNull();
    const c = computeOdometerCorrection(series(20_001));
    expect(c?.provableKm).toBe(20_001);
  });

  it("posms < 6 mēn. (60 dienas) - aprēķināto daļu nerēķina, tikai pierādāmā (Nils 03.12)", () => {
    const c = computeOdometerCorrection(series(50_000))!;
    expect(c.provableKm).toBe(50_000);
    expect(c.estimate.skippedReason).toBe("short_gap");
    expect(c.estimate.estimatedKm).toBe(0);
    expect(c.estimatedActualKm).toBe(120_000);
    expect(odometerCorrectionProvisional(c)).toBeNull();
    expect(formatOdometerCorrectionClientTextLv(c)).toBe(
      "Pierādāmā odometra korekcija: vismaz 50 000 km (augstākais rādījums pirms krituma 100 000 km 01.01.2020, pirmais rādījums pēc krituma 50 000 km 01.03.2020). Aplēstais faktiskais nobraukums: vismaz 120 000 km (pēdējais rādījums 70 000 km + pierādāmā korekcija 50 000 km).",
    );
  });

  it("posms tieši ap 6 mēn.: 5,9 mēn. - nav; 6,0 mēn. - ir", () => {
    const at = (date: string, t: number) =>
      series(50_000).map((r) => (r.sourceOrder === 5 ? { ...r, date, sortableTime: t } : r));
    // 01.01.2020 + 179 d. = 5,88 mēn.; + 183 d. = 6,01 mēn.
    expect(computeOdometerCorrection(at("28.06.2020", Y(2020, 6, 28)))!.estimate.skippedReason).toBe("short_gap");
    const c = computeOdometerCorrection(at("02.07.2020", Y(2020, 7, 2)))!;
    expect(c.estimate.skippedReason).toBeNull();
    expect(c.estimate.estimatedKm).toBeGreaterThan(0);
  });

  it("aprēķins: ~20 000 km/gadā x 8 mēn. bez rādījumiem = ~13 000 km (noapaļots līdz 1 000); PDF provizoriskā", () => {
    const c = computeOdometerCorrection(seriesLong(50_000))!;
    expect(c.provableKm).toBe(50_000);
    expect(Math.round(c.estimate.ratePerYearKm!)).toBeGreaterThan(19_900);
    expect(Math.round(c.estimate.ratePerYearKm!)).toBeLessThan(20_100);
    // 01.01.2020 -> 01.09.2020 = 244 d. x 20 000 / 365,25 = ~13 360 -> ~13 000.
    expect(c.estimate.estimatedKm).toBe(13_000);
    expect(c.last.km).toBe(70_000);
    expect(c.estimatedActualKm).toBe(133_000);
    expect(formatOdometerCorrectionClientTextLv(c)).toBe(
      "Pierādāmā odometra korekcija: vismaz 50 000 km (augstākais rādījums pirms krituma 100 000 km 01.01.2020, pirmais rādījums pēc krituma 50 000 km 01.09.2020). Aprēķinātā korekcija: vēl ~13 000 km. Pirms krituma auto vidēji nobrauca ~20 000 km gadā (2017-2020); laikā no 01.01.2020 līdz 01.09.2020, par kuru rādījumu nav, ar šādu intensitāti auto būtu nobraucis ~13 000 km. Tā ir datu interpretācija, nevis pierādījums. Aplēstais faktiskais nobraukums: ~133 000 km (pēdējais rādījums 70 000 km + pierādāmā korekcija 50 000 km + aprēķinātā ~13 000 km).",
    );
    // PDF «Provizoriski ≈»: pierādāmā + aprēķinātā (tie paši skaitļi), līdz 100 km; intensitāte km/mēn.
    expect(odometerCorrectionProvisional(c)).toEqual({ totalKm: 63_000, ratePerMonthKm: 1_700 });
  });

  it("posms > 24 mēn. (79,5 mēn.): aprēķinātajā daļā ņem tikai 24 mēn. (Nils 03.12); PDF tie paši skaitļi", () => {
    // Augstākais 01.01.2020, pirmais pēc krituma 15.08.2026 (~79,5 mēn.).
    const rows = series(50_000).map((r) =>
      r.sourceOrder === 5
        ? { ...r, date: "15.08.2026", sortableTime: Y(2026, 8, 15) }
        : r.sourceOrder === 6
          ? { ...r, date: "15.08.2027", sortableTime: Y(2027, 8, 15) }
          : r.sourceOrder === 7
            ? { ...r, date: "15.08.2028", sortableTime: Y(2028, 8, 15) }
            : r,
    );
    const c = computeOdometerCorrection(rows)!;
    expect(c.estimate.gapYears * 12).toBeGreaterThan(79);
    expect(c.estimate.gapYears * 12).toBeLessThan(80);
    expect(c.estimate.countedGapYears).toBe(2);
    // ~20 000 km gadā x 2 g. = ~40 000 km (nevis x 6,6 g. = ~132 000 km).
    const rate = c.estimate.ratePerYearKm!;
    expect(c.estimate.estimatedKm).toBe(Math.round((rate * 2) / 1000) * 1000);
    expect(c.estimate.estimatedKm).toBe(40_000);
    const text = formatOdometerCorrectionClientTextLv(c);
    expect(text).toContain("aprēķinā ņemti ne vairāk kā 24 mēneši, ar šādu intensitāti tas ir ~40 000 km");
    expect(text).toContain("ir 79 mēneši");
    expectCleanClientText(text);
    expect(odometerCorrectionProvisional(c)!.totalKm).toBe(90_000);
  });

  it("par īsu vēsture pirms krituma (< 2 gadi) - tikai pierādāmā daļa", () => {
    const rows = seriesLong(50_000).filter((r) => r.sortableTime >= Y(2019));
    const c = computeOdometerCorrection(rows)!;
    expect(c.provableKm).toBe(50_000);
    expect(c.estimate.estimatedKm).toBe(0);
    expect(c.estimate.skippedReason).toBe("short_history");
    expect(formatOdometerCorrectionClientTextLv(c)).not.toContain("interpretācija");
  });

  it("par maz rādījumu pirms krituma (< 3) - tikai pierādāmā daļa", () => {
    const rows = seriesLong(50_000).filter((r) => ![1, 2, 3].includes(r.sourceOrder));
    const c = computeOdometerCorrection(rows)!;
    expect(c.estimate.skippedReason).toBe("few_readings");
    expect(c.estimate.estimatedKm).toBe(0);
  });

  it("izolēts kritums > 20 000 km, kas nākamajā rādījumā atgriežas (ievades kļūda) - nav korekcijas", () => {
    const rows = [
      row("01.01.2018", 60_000, Y(2018), 0),
      row("01.01.2019", 80_000, Y(2019), 1),
      row("01.01.2020", 100_000, Y(2020), 2),
      row("01.02.2020", 10_000, Y(2020, 2), 3),
      row("01.03.2020", 103_000, Y(2020, 3), 4),
      row("01.03.2021", 120_000, Y(2021, 3), 5),
    ];
    expect(computeOdometerCorrection(rows)).toBeNull();
  });

  it("jūdzes: rādījums avotā jūdzēs vai attiecība ~1,609 - nav korekcijas", () => {
    expect(computeOdometerCorrection(series(50_000, { unit: "mi" }))).toBeNull();
    // 100 000 / 62 150 = 1,609
    expect(computeOdometerCorrection(series(100_000 - 62_150))).toBeNull();
  });
});
