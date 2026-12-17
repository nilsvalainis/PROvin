/**
 * Kopsavilkums pēc Nila Golf etalona (17.12.2026): deterministiskie palīgi + formas pārbaude.
 * Nekādu AI izsaukumu. Etalona teksts - sintētisks pārraksts pēc Nila struktūras (bez personas datiem).
 */
import { describe, expect, it } from "vitest";
import {
  buildMileageRateSegments,
  formatMileageRateBlock,
  longestMileageGapMonths,
  roundRatePerYear,
} from "@/lib/mileage-rate-segments";
import {
  COUNTRY_NEXT_STEP_TABLE,
  formatReportNextStepBlock,
  resolveReportNextStep,
} from "@/lib/report-next-step-by-country";
import {
  checkSummaryShape,
  formatSummaryTopRiskBlock,
  summaryParagraphs,
  topTechnicalRiskForSummary,
} from "@/lib/summary-shape";
import { summaryNextStepBlock, summaryShapePromptBlocks } from "@/lib/summary-prompt-blocks";
import {
  REPORT_CLOSING_TEXT,
  applyReportOpeningSentence,
  reportClosingPromptBlock,
  resolveReportClosing,
  EMPTY_REPORT_CLOSING_SIGNALS,
} from "@/lib/report-closing-sentence";

const GOLF_READINGS = [
  { date: "02.2012", km: 11, source: "Reģistrs" },
  { date: "01.2014", km: 7000, source: "Serviss" },
  { date: "03.2026", km: 43143, source: "Reģistrs" },
];

const OPEN = REPORT_CLOSING_TEXT.clear;

/** Nila etalona struktūra (B2B variants): secinājums, vēsture + tempi, nākamais solis, bojājumi. */
const GOLF_ETALON = [
  OPEN,
  "Automašīna kopš pirmās reģistrācijas 2012. gadā bijusi Beļģijā pie viena īpašnieka. Pirmajos divos gados nobraukti 7 000 km, t. i. ap 3 500 km gadā, un no 2014. līdz 2026. gadam vēl 36 143 km, t. i. ap 3 000 km gadā - intensitāte līdzīga. Tas atbilst nelielam benzīna dzinējam, ko viens īpašnieks maz izmanto, galvenokārt pilsētā. Pieaugums ir vienmērīgs, manipulāciju pazīmju nav.",
  "Beļģijas perioda rādījumus var apliecināt Car-Pass dokuments no iepriekšējā īpašnieka vai numuru salīdzināšana CSDD pirms reģistrācijas Latvijā; citos veidos šie dati nav iegūstami.",
  "Fiksētie bojājumi (2013. un 2014. gadā) ir nelieli, lokāli un pēc rakstura kosmētiski.",
].join("\n\n");

/** FlashMax teksts pirms Nila labojuma (struktūra, saīsināts). */
const FLASHMAX_BEFORE = [
  "Fakti",
  "Neatkarīgi reģistri fiksē 11 km 2012. gadā un 7 000 km 2014. gadā. Tam seko datu pārtraukums līdz 43 143 km. Tā kā pārdevējs ir starpnieks, apkopes, iespējams, veiktas neatkarīgā servisā.",
  "",
  "Rekomendācija",
  "Ieteicams pārbaudīt virsbūvi ar krāsas mērītāju un pacēlājā.",
  "",
  "Kopsavilkums: Izvērtējot pieejamos datus, konstatēti punkti, kas pirms lēmuma par automašīnas iegādi jāpārbauda klātienē vai servisā.",
].join("\n");

describe("buildMileageRateSegments (Golf etalons)", () => {
  const r = buildMileageRateSegments(GOLF_READINGS, { firstRegDate: "02.2012" });

  it("divi posmi: pirmie 2 gadi ~3 500 km/g., robs 7 000 -> 43 143 km = ~3 000 km/g., temps līdzīgs", () => {
    expect(r.hasDrop).toBe(false);
    expect(r.segments).toHaveLength(2);
    const [a, b] = r.segments;
    expect(a!.fromFirstReg).toBe(true);
    expect(a!.ratePerYear).toBe(3500);
    expect(a!.longGap).toBe(false);
    expect(b!.fromKm).toBe(7000);
    expect(b!.toKm).toBe(43143);
    expect(b!.km).toBe(36143);
    expect(b!.years).toBeCloseTo(12.2, 1);
    expect(b!.ratePerYear).toBe(3000);
    expect(b!.longGap).toBe(true);
    expect(b!.vsPrevious).toBe("līdzīgs");
    expect(longestMileageGapMonths(r)).toBeGreaterThan(140);
  });

  it("faktu lapas bloks: skaitļi gatavi, robs jāaizpilda ar aprēķinu, nevis «datu pārtraukums»", () => {
    const block = formatMileageRateBlock(r);
    expect(block).toContain("NOBRAUKUMA TEMPI");
    expect(block).toContain("01.2014-03.2026: 7 000 km -> 43 143 km = 36 143 km 12,2 gados, ap 3 000 km gadā");
    expect(block).toContain("ap 3 500 km gadā");
    expect(block).toContain("NE tikai „datu pārtraukums”");
    expect(block).toContain("temps līdzīgs");
    expect(block).toContain("„par N km vairāk” tikai kopā ar km gadā");
  });

  it("Vivaro: 175 260 -> 238 000 km 4 gados = ~16 000 km/g. (≥ 10 000 noapaļo līdz 1 000)", () => {
    const v = buildMileageRateSegments([
      { date: "01.2022", km: 175260 },
      { date: "01.2026", km: 238000 },
    ]);
    expect(v.segments).toHaveLength(1);
    expect(v.segments[0]!.ratePerYear).toBe(16000);
    expect(roundRatePerYear(3640)).toBe(3500);
    expect(roundRatePerYear(15685)).toBe(16000);
  });

  it("ievades kļūda (14 km) un sludinājuma km netiek ņemti; bez izslēgšanas - kritums, tempi netiek rēķināti", () => {
    const withTypo = [...GOLF_READINGS, { date: "06.2016", km: 14, source: "Reģistrs" }];
    const ok = buildMileageRateSegments(withTypo, { firstRegDate: "02.2012", excludeKeys: new Set(["14|06.2016"]) });
    expect(ok.hasDrop).toBe(false);
    expect(ok.segments.map((s) => s.ratePerYear)).toEqual([3500, 3000]);
    const bad = buildMileageRateSegments(withTypo, { firstRegDate: "02.2012" });
    expect(bad.hasDrop).toBe(true);
    expect(formatMileageRateBlock(bad)).toContain("netiek rēķināti");
    const listing = buildMileageRateSegments(
      [...GOLF_READINGS, { date: "11.2026", km: 45304, source: "Sludinājums" }],
      { firstRegDate: "02.2012", isListingSource: (s) => /sludin/i.test(s) },
    );
    expect(listing.segments[listing.segments.length - 1]!.toKm).toBe(43143);
  });

  it("valsts maiņa sadala posmus (DE -> LV)", () => {
    const de = Date.UTC(2015, 0, 1);
    const lv = Date.UTC(2023, 0, 1);
    const rr = buildMileageRateSegments(
      [
        { date: "01.2016", km: 30000 },
        { date: "01.2020", km: 150000 },
        { date: "06.2023", km: 160000 },
        { date: "06.2025", km: 203000 },
      ],
      { countryAt: (t) => (t >= lv ? "Latvija" : t >= de ? "Vācija" : "") },
    );
    expect(rr.segments.some((s) => s.country === "Vācija" && s.ratePerYear === 30000)).toBe(true);
    expect(rr.segments.some((s) => s.country === "Latvija" && s.ratePerYear === 21000)).toBe(true);
  });
});

describe("NĀKAMAIS SOLIS - valstu dokumentu tabula", () => {
  it("Beļģija ar 12 g. robu -> TIKAI Car-Pass (17.12 reālais tests: viens solis, nejaukt ar numuru salīdzināšanu CSDD)", () => {
    const n = resolveReportNextStep({ gapCountryIso: "BE", longestGapMonths: 146, lvStatus: "unregistered" });
    expect(n.steps.map((s) => s.iso)).toEqual(["BE"]);
    const block = formatReportNextStepBlock(n);
    expect(block).toContain("Car-Pass");
    expect(block).toContain("citos veidos šie dati nav iegūstami");
    expect(block).not.toContain("numuru salīdzināšana CSDD");
    expect(block).toContain("Tikai šis viens solis");
  });

  it("tabulā ir BE, NL, DE, SE, FI, EE, DK; publiski reģistri ar jau esošiem rādījumiem netiek ieteikti", () => {
    expect(Object.keys(COUNTRY_NEXT_STEP_TABLE).sort()).toEqual(["BE", "DE", "DK", "EE", "FI", "NL", "SE"]);
    expect(COUNTRY_NEXT_STEP_TABLE.DE!.stepLv).toContain("centrāla nobraukuma reģistra Vācijā nav");
    expect(resolveReportNextStep({ gapCountryIso: "SE", longestGapMonths: 60, readingCountryIsos: new Set(["SE"]) }).steps).toEqual([]);
    expect(resolveReportNextStep({ gapCountryIso: "SE", longestGapMonths: 60 }).steps.map((s) => s.iso)).toEqual(["SE"]);
  });

  it("bez roba un LV reģistrēts -> soļa nav, rindkopu neraksta", () => {
    const n = resolveReportNextStep({ lastForeignIso: "DE", longestGapMonths: 12, lvStatus: "registered" });
    expect(n.steps).toEqual([]);
    expect(formatReportNextStepBlock(n)).toContain("NERAKSTI");
  });

  it("no faktu lapas tempiem + situācijas kartes (Golf: robs Beļģijā)", () => {
    const rates = buildMileageRateSegments(GOLF_READINGS, { firstRegDate: "02.2012", countryAt: () => "Beļģija" });
    const block = summaryNextStepBlock(
      { mileageRates: rates },
      { importedFromLv: "", countryChain: [{ iso: "BE", countryLv: "Beļģija", fromYear: 2012, toYear: 2026, kinds: [] }], lvStatus: "unregistered" },
    );
    expect(block).toContain("Car-Pass");
    expect(block).not.toContain("numuru salīdzināšana CSDD");
  });
});

describe("Kopsavilkuma forma (Golf etalons)", () => {
  it("etalons: secinājums pirmais, bez beigu «Kopsavilkums:», bez avotiem, B2B bez riska rindkopas, ≤ 1 000 zīmes", () => {
    expect(summaryParagraphs(GOLF_ETALON)[0]).toBe(OPEN);
    expect(checkSummaryShape(GOLF_ETALON, { opening: OPEN, variant: "B2B" })).toEqual([]);
    expect(GOLF_ETALON.length).toBeLessThanOrEqual(1000);
    // Katrs skaitlis vienreiz.
    for (const n of ["7 000", "36 143", "3 500", "3 000"]) {
      expect(GOLF_ETALON.split(n).length - 1, n).toBe(1);
    }
  });

  it("FlashMax pirms labojuma - visi Nila aizrādījumi atrasti", () => {
    const issues = checkSummaryShape(FLASHMAX_BEFORE, { opening: OPEN, variant: "B2B" });
    expect(issues).toEqual(
      expect.arrayContaining(["opening_not_first", "trailing_closing", "headings", "seller_role", "generic_inspection_advice"]),
    );
  });

  it("kods: modeļa teksts ar beigu «Kopsavilkums: … jāpārbauda klātienē» -> secinājums pirmais, pretrunīgā beiga izņemta", () => {
    const model = `Datos būtiski trūkumi netika konstatēti.\n\n${summaryParagraphs(GOLF_ETALON).slice(1).join("\n\n")}\n\n${REPORT_CLOSING_TEXT.check_in_person.replace(/^/, "Kopsavilkums: ")}`;
    const out = applyReportOpeningSentence(model, OPEN);
    expect(checkSummaryShape(out, { opening: OPEN, variant: "B2B" })).toEqual([]);
    expect(out).not.toContain("jāpārbauda klātienē");
  });

  it("B2B ar riska rindkopu - kļūda; privātais bez riska rindkopas, ja risks dots - kļūda", () => {
    const risk = "Atmosfēriskajam 1,4 litru benzīna dzinējam šajā vecumā tipiskākais risks ir sadales piedziņas nolietojums.";
    const withRisk = `${GOLF_ETALON}\n\n${risk}`;
    expect(checkSummaryShape(withRisk, { variant: "B2B", maxChars: 2000 })).toContain("b2b_has_risk_paragraph");
    expect(checkSummaryShape(withRisk, { variant: "PRIVĀTS", expectRiskParagraph: true, maxChars: 2000 })).toEqual([]);
    expect(checkSummaryShape(GOLF_ETALON, { variant: "PRIVĀTS", expectRiskParagraph: true })).toContain(
      "private_missing_risk_paragraph",
    );
  });

  it("uzvednes bloki: B2B bez risku bloka; privātajam - risks no risku sadaļas 1. vietas; secinājums pirmais", () => {
    const closingBlock = reportClosingPromptBlock(resolveReportClosing(EMPTY_REPORT_CLOSING_SIGNALS));
    const riskPlain =
      "Sadales piedziņa\nŠim dzinējam sadales piedziņa pēc 12 gadiem ir galvenais nolietojuma punkts. Maiņas intervāls atkarīgs no vecuma.\n\nTermostats\nTipisks defekts.";
    const b2b = summaryShapePromptBlocks({ variant: "B2B", closingBlock, nextStepBlock: "NĀKAMAIS SOLIS: nav", technicalRisksPlain: riskPlain });
    expect(b2b).toContain("VARIANTS: B2B");
    expect(b2b).not.toContain("SVARĪGĀKAIS TEHNISKAIS RISKS");
    expect(b2b).toContain(OPEN);
    expect(b2b).toContain("1. rindkopa");
    const priv = summaryShapePromptBlocks({ variant: "PRIVĀTS", closingBlock, nextStepBlock: "", technicalRisksPlain: riskPlain });
    expect(priv).toContain("VARIANTS: PRIVĀTS");
    expect(priv).toContain("SVARĪGĀKAIS TEHNISKAIS RISKS");
    expect(priv).toContain("Sadales piedziņa: Šim dzinējam");
    expect(priv).not.toContain("Termostats");
    expect(topTechnicalRiskForSummary("")).toBe("");
    expect(formatSummaryTopRiskBlock("PRIVĀTS", "")).toContain("risku neizdomā");
  });
});
