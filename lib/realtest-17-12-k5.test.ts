/**
 * 17.12.2026 reālā FlashMax pārbaude (BMW 530d B2B, Opel Vivaro AUDITS) - 5. kārta: sistēmiskās kļūdas kodā.
 * Teksti saīsināti no prod (bez personas datiem, bez VIN).
 */
import { describe, expect, it } from "vitest";
import {
  classifyLowOdometerReadings,
  enforceOdometerLowReadingText,
  odometerLowReadingSentenceLv,
} from "@/lib/odometer-isolated-low";
import {
  REPORT_CLOSING_TEXT,
  applyReportOpeningSentence,
  reportCheckPointsSentence,
  reportClosingSignalsFromFacts,
  resolveReportClosing,
  selectReportClosingScenario,
} from "@/lib/report-closing-sentence";
import { isCodeProtectedSentence } from "@/lib/code-protected-sentences";
import { SUMMARY_HARD_MAX_CHARS, hardTrimSummary, postprocessSummaryText } from "@/lib/summary-postprocess";
import { LENGTH_RULES_V2_SUMMARY, AI_LENGTH_WORDING_RULES_V2, evaluateLengthRulesV2 } from "@/lib/ai-length-rules-v2";
import { COMMENT_LENGTH_BUDGET } from "@/lib/ai-comment-length-budget";
import { checkAiCommentLint } from "@/lib/pre-pdf-ai-lint";
import { normalizeMileageStagePhrase } from "@/lib/risk-km-range-guard";
import { getParticulateMatterUiFlag, particulateInspectionRating } from "@/lib/csdd-ui-flags";
import { postprocessTechnicalRiskText, sourceHasRecallEvidence } from "@/lib/tech-risk-text-postprocess";
import { ensureVehicleNameMake, vehicleNameHasMake } from "@/lib/vehicle-display-name";
import { dealerAccidentZoneDetail, dealerMajorAssembliesInWork, isAccidentRepairWork } from "@/lib/dealer-major-works";
import { formatServiceWorksLines } from "@/lib/service-works-lines";
import { polishDealerWorkLineLv } from "@/lib/dealer-work-lv-polish";
import { parseFactoryEquipmentPaste, parseGmGluedRpoLines } from "@/lib/factory-equipment-paste-parse";
import { buildPdfMileageHistoryChartSvg, buildPdfMileageHistoryModel } from "@/lib/pdf-mileage-history";
import { analyzeUnifiedMileageAnomalies, type UnifiedMileageRow } from "@/lib/unified-mileage";
import { findObviousLowMileageIndices } from "@/lib/mileage-obvious-outliers";
import { AI_ODOMETER_DROP_RULES } from "@/lib/provin-style-canon";
import { OIL_NOT_SKIPPED_NOTE, compactOilNoteDates, ensureOilIntervalNotes, oilGenericRecordsNote } from "@/lib/oil-interval-dealer-notes";

// BMW: 230 000 km (DE) -> 21.08.2023 215 078 km LV, tā paša rādījuma dublikāts 22.08.2023, tad aug.
const BMW_READINGS = [
  { date: "10.03.2021", km: 190_000, source: "DE dīleris" },
  { date: "15.05.2023", km: 230_000, source: "DE dīleris" },
  { date: "21.08.2023", km: 215_078, source: "CSDD" },
  { date: "22.08.2023", km: 215_078, source: "CSDD API" },
  { date: "20.08.2025", km: 262_000, source: "CSDD" },
];

describe("1) odometra anomālija: «nākamais» nav tā paša rādījuma dublikāts", () => {
  it("BMW: 21.08 un 22.08.2023 (abi 215 078) - viens punkts, nākamais 20.08.2025, nav «0 km gadā»", () => {
    const lows = classifyLowOdometerReadings(BMW_READINGS);
    expect(lows).toHaveLength(1);
    expect(lows[0]).toMatchObject({ date: "21.08.2023", km: 215_078, nextDate: "20.08.2025", nextKm: 262_000 });
    const s = odometerLowReadingSentenceLv(lows[0]!);
    expect(s).not.toMatch(/\b0 km/);
    expect(s).not.toMatch(/~0 km gadā|\(~500 km gadā\)/);
    expect(s).toContain("būtu jānobrauc ap 47 000 km - ap 23 000 km gadā");
  });

  it("datumam priekšroka dienas precizitātes avotam («08.2023» un «22.08.2023» ar to pašu km)", () => {
    const lows = classifyLowOdometerReadings([
      { date: "15.05.2023", km: 230_000 },
      { date: "08.2023", km: 215_078 },
      { date: "22.08.2023", km: 215_078 },
      { date: "20.08.2025", km: 262_000 },
    ]);
    expect(lows).toHaveLength(1);
    expect(lows[0]!.date).toBe("22.08.2023");
  });
});

describe("2) modeļa pārfrāze par to pašu rādījumu izmesta, kanons paliek vienreiz", () => {
  it("nobraukuma lauks: rindkopa ar «215078» un turpinājuma teikums ārā", () => {
    const lows = classifyLowOdometerReadings(BMW_READINGS);
    const canon = odometerLowReadingSentenceLv(lows[0]!);
    const model = [
      "Nobraukums Vācijā pieauga vienmērīgi.",
      "2023. gada augustā Latvijā fiksēts rādījums 215078 km, kas ir zemāks par iepriekšējo. Šis kritums var liecināt par odometra korekciju.",
      "Pēdējais rādījums 262 000 km.",
    ].join("\n\n");
    const out = enforceOdometerLowReadingText(model, lows, { insertParagraph: 0 });
    expect(out).toContain(canon);
    expect(out).not.toContain("215078");
    expect(out).not.toContain("Šis kritums var liecināt");
    expect(out.split(canon)).toHaveLength(2);
    expect(enforceOdometerLowReadingText(out, lows, { insertParagraph: 0 })).toBe(out);
  });
});

describe("3) secinājums ar anomāliju / pilnīgu zaudējumu - nav «būtiski šķēršļi … netika konstatēti»", () => {
  const base = {
    rollbacks: [],
    odometerAnomaly: false,
    carverticalMileageWarning: false,
    registryStatusLines: [],
    reportIncidentCount: 0,
    damageEvidence: { total: 0, hasDealerBodyOrGlassWork: false, rows: [] },
    suspectedEntryErrors: [],
    alertBannerTexts: [],
  };
  it("odometra anomālija -> «Datos ir punkts, kas jāpārbauda: …» ar datumu", () => {
    const s = reportClosingSignalsFromFacts({ ...base, odometerLowReadings: classifyLowOdometerReadings(BMW_READINGS) });
    const c = resolveReportClosing(s);
    expect(c.scenario).toBe("check_in_person");
    expect(c.sentence).toBe("Datos ir punkts, kas jāpārbauda: odometra rādījumu anomālija (21.08.2023).");
    expect(c.sentence).not.toContain("netika konstatēti");
    expect(isCodeProtectedSentence(c.sentence)).toBe(true);
    expect(resolveReportClosing(s, "B2B").sentence).toBe(c.sentence);
  });

  it("vairāki punkti - skaits vārdiem", () => {
    expect(reportCheckPointsSentence(["a", "b"])).toBe("Datos ir divi punkti, kas jāpārbauda: a; b.");
  });

  it("«pilnīgs zaudējums» bojājumu ierakstā -> serious", () => {
    const s = reportClosingSignalsFromFacts({
      ...base,
      damageEvidence: { total: 1, hasDealerBodyOrGlassWork: false, rows: [{ date: "2019", descriptionLv: "Pilnīgs zaudējums (izsole)" }] },
    });
    expect(selectReportClosingScenario(s)).toBe("serious");
    expect(resolveReportClosing(s).sentence).toMatch(/^Datos fiksēts pilnīgs zaudējums/);
  });

  it("secinājums tikai vienreiz: modeļa otrais «būtiski šķēršļi …» tekstā ārā", () => {
    const opening = "Datos ir punkts, kas jāpārbauda: odometra rādījumu anomālija (21.08.2023).";
    const text = `${REPORT_CLOSING_TEXT.clear}\n\nAuto līdz 2023. gadam Vācijā.\n\nVēsture bez negadījumiem. ${REPORT_CLOSING_TEXT.clear}`;
    const out = applyReportOpeningSentence(text, opening);
    expect(out.startsWith(opening)).toBe(true);
    expect(out).not.toContain("netika konstatēti");
    expect(out).toContain("Vēsture bez negadījumiem.");
    expect(applyReportOpeningSentence(out, opening)).toBe(out);
  });
});

describe("4) kopsavilkuma garums (29.12): privātajam bez cietiem griestiem, brīdinājums > 2 500; B2B cietie 1 200", () => {
  it("limiti saskaņoti", () => {
    expect(SUMMARY_HARD_MAX_CHARS).toBe(1200);
    expect(LENGTH_RULES_V2_SUMMARY.lintMax).toBe(2500);
    expect(LENGTH_RULES_V2_SUMMARY.regenMax).toBe(2500);
    expect(COMMENT_LENGTH_BUDGET.summary.maxChars).toBe(2500);
  });

  it("1 901 zīmes: B2B griež līdz ≤ 1 200 (secinājums paliek); privātajam (29.12) teksts paliek pilns", () => {
    const opening = REPORT_CLOSING_TEXT.check_in_person;
    const mid = Array.from({ length: 6 }, (_, i) => `Fakts numur ${i + 1} par auto vēsturi un apkopēm ar garu paskaidrojumu.`).join(" ");
    const text = [opening, mid, mid.replace(/Fakts/g, "Ieraksts"), `Svarīgākais tehniskais risks - sadales ķēde. ${mid}`].join("\n\n");
    expect(text.length).toBeGreaterThan(1200);
    const out = hardTrimSummary(text, 1200);
    expect(out.length).toBeLessThanOrEqual(1200);
    expect(out.startsWith(opening)).toBe(true);
    expect(out).toContain("Svarīgākais tehniskais risks - sadales ķēde.");
    const pp = postprocessSummaryText(text, { variant: "B2B" });
    expect(pp.length).toBeLessThanOrEqual(1200);
    const priv = postprocessSummaryText(text, { variant: "PRIVĀTS" });
    // Tikai burtiski dublētie teikumi ārā - neviens unikāls teikums nepazūd.
    expect(priv.startsWith(opening)).toBe(true);
    for (const s of ["Fakts numur 6", "Ieraksts numur 6", "Svarīgākais tehniskais risks - sadales ķēde."]) expect(priv).toContain(s);
  });
});

describe("5) «Nākamajos 100 000 km» vairs neprasa (17.12 «šajā nobraukuma posmā»)", () => {
  it("pirms-PDF pārbaude: bez virsraksta - bez karoga; ar veco virsrakstu - karogs", () => {
    const risks = `${"Dzinējs N57: ķēde. ".repeat(10)}\nŠajā nobraukuma posmā\nIesakām pārbaudīt DPF.`;
    expect(checkAiCommentLint([{ label: "Risku analīze", text: risks }], { totalLossFound: false })).toEqual([]);
    const old = `${"Dzinējs N57: ķēde. ".repeat(10)}\nNākamajos 100 000 km\nIesakām pārbaudīt DPF.`;
    expect(checkAiCommentLint([{ label: "Risku analīze", text: old }], { totalLossFound: false }).map((f) => f.message).join()).toMatch(
      /km diapazons/,
    );
  });

  it("G3 vairs neprasa sadaļu; uzvednē nav «Nākamajos 100 000 km»; virsraksts pārrakstīts", () => {
    process.env.LENGTH_RULES_V2 = "1";
    const body = `${"Ķēde aizmugurē. ".repeat(60)}`;
    expect(evaluateLengthRulesV2(body, "technical_risks", { sourcePrompt: "Dīzeļdegviela" }).map((i) => i.code)).not.toContain(
      "g3_km_range_heading",
    );
    expect(AI_LENGTH_WORDING_RULES_V2).not.toMatch(/Nākamajos 100 000 km/);
    expect(normalizeMileageStagePhrase("Nākamajos 100 000 km\nEGR.")).toBe("Šajā nobraukuma posmā\nEGR.");
    delete process.env.LENGTH_RULES_V2;
  });
});

describe("6) cietās daļiņas: CSDD vērtējums 0 nav pārsniegums", () => {
  it("344 900 cm⁻³ ar vērtējumu 0 - bez karoga; bez vērtējuma - dzeltens; > 1 000 000 - sarkans", () => {
    expect(getParticulateMatterUiFlag("344900", { inspectionRating: 0 })).toBe("none");
    expect(getParticulateMatterUiFlag("344900")).toBe("yellow");
    expect(getParticulateMatterUiFlag("1200000", { inspectionRating: 0 })).toBe("red");
    expect(
      particulateInspectionRating({
        particulateMatter: "344 900",
        technicalInspectionHistory: [
          { ratingLabel: "0 - Teicamā tehniskā stāvoklī", ratingLevel: null, particleNumber: "344900" },
        ],
      }),
    ).toBe(0);
  });
});

describe("7) atsaukumi tikai no avotu datiem", () => {
  const text = [
    "N57 dzinējs\nSadales ķēde šajā nobraukuma posmā var izstiepties.",
    "Ražotāja atsaukumi\nKBA atsaukums 0032890700 par EGR dzesētāju. VOSA R/2019/123 attiecas uz šo modeli.",
  ].join("\n\n");
  const recalls = [{ id_or_title: "0032890700 EGR cooler", source: "KBA", status_known: false }];

  it("KBA/VOSA atsaukums, kura nav avotos, tiek izmests", () => {
    const out = postprocessTechnicalRiskText(text, { recalls, recallEvidence: { sourceText: "CSDD: ...\nAtsaukumi: nav", dealerCampaign: false } });
    expect(out).not.toMatch(/KBA|VOSA|atsaukum/i);
    expect(out).toContain("Sadales ķēde");
  });

  it("dīlera kampaņa vai VIN SCAN Safety Gate ieraksts - sadaļa paliek", () => {
    expect(postprocessTechnicalRiskText(text, { recalls, recallEvidence: { sourceText: "", dealerCampaign: true } })).toContain("KBA");
    expect(sourceHasRecallEvidence("Safety Gate: recall A12/00345/19 - EGR cooler")).toBe(true);
    expect(sourceHasRecallEvidence("Atsaukumi: nav")).toBe(false);
  });
});

describe("8) PDF vāks: marka + modelis", () => {
  it("«530d» -> «BMW 530d»; ar marku - nemainās", () => {
    expect(ensureVehicleNameMake("530d", "BMW")).toBe("BMW 530d");
    expect(ensureVehicleNameMake("Vivaro", "Opel")).toBe("Opel Vivaro");
    expect(ensureVehicleNameMake("BMW 530d", "BMW")).toBe("BMW 530d");
    expect(vehicleNameHasMake("Mercedes-Benz E 300 de")).toBe(true);
    expect(vehicleNameHasMake("530")).toBe(false);
  });
});

describe("9) dīlera lielie darbi: bremzes / stūre nav «Virsbūve / stikls»; priekšdaļas remonts", () => {
  it("bremžu diski un stūres stieņi", () => {
    expect(dealerMajorAssembliesInWork("Bremsscheiben und Bremsbeläge vorne erneuert, Spurstangenkopf links erneuert")).toEqual([]);
    expect(dealerMajorAssembliesInWork("Windschutzscheibe ersetzt")).toEqual(["body_glass"]);
  });

  it("2014 šķērssija + radiators + interkūlers -> bojājuma remonts priekšā", () => {
    for (const t of [
      "Querträger vorne, Kühler, Ladeluftkühler ersetzt",
      "Front cross member, radiator, intercooler replaced",
      "Priekšējās šķērssijas, radiatora un interkūlera nomaiņa",
    ]) {
      expect(isAccidentRepairWork(t)).toBe(true);
      expect(dealerMajorAssembliesInWork(t)).toContain("accident_repair");
      expect(dealerAccidentZoneDetail(t)).toBe("priekšā");
    }
    expect(isAccidentRepairWork("Kühlmittel erneuert")).toBe(false);
  });
});

describe("10) OneAuto darbu teksts un aprīkojums", () => {
  it("«Inspektion nach 1, 3, 5 Jahren usw.» - viena rinda, «Periodiskā apkope», nav «(5 gab.)»", () => {
    const lines = formatServiceWorksLines("Inspektion nach 1, 3, 5 Jahren usw.").split("\n");
    expect(lines).toHaveLength(1);
    const lv = polishDealerWorkLineLv(lines[0]!);
    expect(lv).toBe("Periodiskā apkope");
    expect(polishDealerWorkLineLv("Inspekcija pēc 1, 3, 5 gadiem utt.")).toBe("Periodiskā apkope");
  });

  it("Opel carVertical aprīkojums: 3 zīmju kodi, nav «RMKM / OULDING»", () => {
    const text = [
      "QTBTYRES,215/65R16-BWR5ATYRES,CONTINENTAL",
      "RMKMOULDING REAR PILLAR, UPPER, PRIMEDSBKRESTRAINT SEAT BELT PRETENSIONER RR",
      "SWBSHORT WHEEL BASET3UFRONT FOGLAMP",
      "T80HEADLAMPS,DELAYEDU18SPEEDOMETER,ASSY.,K.P.H",
      "U3LCD20 MP3U68INFORMATION COMPUTER",
      "UB4LAMP TURN SIGNAL,AUX,CLEAR LENSUTJFOR THEFT DETERRENT SYSTEM",
      "VT5BUMPER REAR,COLOUR KEYEDWSCINTERIOR PACKAGE SATIN CHROME",
      "Z1OFOR HUNGARYZ86NAMEPLATE,OPEL",
    ].join("\n");
    const rows = parseGmGluedRpoLines(text.split("\n"));
    const by = Object.fromEntries(rows.map((r) => [r.code, r.description]));
    expect(by.RMK).toBe("MOULDING REAR PILLAR, UPPER, PRIMED");
    expect(by.SBK).toBe("RESTRAINT SEAT BELT PRETENSIONER RR");
    expect(by.T3U).toBe("FRONT FOGLAMP");
    expect(by.T80).toBe("HEADLAMPS,DELAYED");
    expect(by.WSC).toBe("INTERIOR PACKAGE SATIN CHROME");
    const all = parseFactoryEquipmentPaste(text);
    expect(all.some((r) => r.code === "RMKM" || /^OULDING/.test(r.description))).toBe(false);
    expect(parseFactoryEquipmentPaste("Optional equipment\n0205Automatic transmission\n0249Multifunction steering wheel\n0302Alarm system\n0403Glass roof, electrical\n0423Floor mats velour\n0428Warning triangle\n0441Smoker package\n0465Through-loading system")
      .map((r) => r.code)).toContain("0205");
  });
});

describe("11) eļļas piebildes: viena atruna, datumi kompakti", () => {
  it("pārsniegums + garš periods bez ierakstiem - tikai «Tas nenozīmē …»", () => {
    const text = "Eļļas maiņu regularitāte\nPēdējā eļļas maiņa 2019. gadā, intervāls pārsniegts.";
    const out = ensureOilIntervalNotes(
      text,
      [
        { fromDate: "01.03.2018", toDate: "01.05.2020", genericDates: [] },
        { fromDate: "01.05.2020", toDate: "", genericDates: [], noRecordsSince: true },
      ],
      "lv",
    );
    expect(out).toContain(OIL_NOT_SKIPPED_NOTE.lv);
    expect(out).not.toContain("Pēc pēdējā dīlera ieraksta");
  });

  it("> 4 ieraksti - datumi kompakti, nevis tikai skaits", () => {
    const dates = ["12.03.2016", "20.11.2016", "05.06.2017", "14.02.2018", "30.09.2018"];
    expect(compactOilNoteDates(dates)).toBe("03.2016, 11.2016, 06.2017, 02.2018, 09.2018");
    expect(oilGenericRecordsNote("lv", dates)).toContain("5 dīlera ieraksti bez detalizēta darbu apraksta (03.2016, 11.2016, 06.2017, 02.2018, 09.2018)");
    const many = Array.from({ length: 12 }, (_, i) => `01.${String((i % 12) + 1).padStart(2, "0")}.${2014 + Math.floor(i / 3)}`);
    expect(compactOilNoteDates(many)).toBe("2014-2017");
  });
});

describe("Nila labojums 17.12: Vivaro zems rādījums = korekcija (augsta ticamība), grafikā kā anomālija", () => {
  const row = (so: number, date: string, iso: string, km: number, src: string, country: string): UnifiedMileageRow =>
    ({ date, odometer: String(km), country, sortableTime: Date.parse(iso), sourceOrder: so, sourceLabel: src }) as UnifiedMileageRow;
  const VIV = [
    row(0, "08.08.2018", "2018-08-08", 148_053, "OFICIĀLĀ DĪLERA DATI", "Vācija"),
    row(1, "20.03.2020", "2020-03-20", 90_409, "CSDD ārvalstu", "Vācija"),
    row(2, "16.03.2022", "2022-03-16", 214_553, "CSDD ārvalstu", "Vācija"),
    row(3, "10.04.2024", "2024-04-10", 254_062, "CSDD ārvalstu", "Vācija"),
  ];

  it("grafikā punkts ir un ir marķēts kā kritums (nav izfiltrēts kā ievades kļūda)", () => {
    const m = buildPdfMileageHistoryModel(VIV);
    expect(m.dropOrders.has(1)).toBe(true);
    expect(m.entryErrorOrders.has(1)).toBe(false);
    expect(m.analysis.chartExcludeSourceOrders.has(1) && !m.dropOrders.has(1)).toBe(false);
    const svg = buildPdfMileageHistoryChartSvg(VIV, m);
    expect(svg).not.toBe("");
    expect(m.drops.map((d) => d.toKm)).toContain(90_409);
  });

  it("tā paša avota zems rādījums starp tuviem (≤ 6 mēn.) - ievades kļūda (kā līdz šim)", () => {
    const same = [
      row(0, "10.01.2020", "2020-01-10", 150_000, "OFICIĀLĀ DĪLERA DATI", "Vācija"),
      row(1, "15.03.2020", "2020-03-15", 90_000, "OFICIĀLĀ DĪLERA DATI", "Vācija"),
      row(2, "20.05.2020", "2020-05-20", 156_000, "OFICIĀLĀ DĪLERA DATI", "Vācija"),
    ];
    expect(analyzeUnifiedMileageAnomalies(same).dataEntryErrorSourceOrders.has(1)).toBe(true);
  });

  it("dīlera vāks: krasi zems rādījums ar tālu atgriešanos nav izmests; 0 km un tuvs - izmests", () => {
    const Y = 365 * 24 * 3600 * 1000;
    expect(findObviousLowMileageIndices([{ km: 150_000, time: 0 }, { km: 40_000, time: 1.5 * Y }, { km: 214_000, time: 3.5 * Y }]).size).toBe(0);
    expect(findObviousLowMileageIndices([{ km: 94_000, time: 0 }, { km: 0, time: 2 * Y }, { km: 96_000, time: 2.1 * Y }]).has(1)).toBe(true);
    expect(findObviousLowMileageIndices([{ km: 94_000, time: 0 }, { km: 9_400, time: 0.1 * Y }, { km: 96_000, time: 0.2 * Y }]).has(1)).toBe(true);
  });

  it("teksts sāk ar korekcijas versiju (augsta ticamība), ieraksta kļūda tikai kā mazāk ticama", () => {
    const lows = classifyLowOdometerReadings([
      { date: "08.08.2018", km: 148_053, source: "DE dīleris" },
      { date: "20.03.2020", km: 90_409, source: "CSDD ārvalstu" },
      { date: "16.03.2022", km: 214_553, source: "CSDD ārvalstu" },
      { date: "10.04.2024", km: 254_062, source: "CSDD ārvalstu" },
    ]);
    const t = odometerLowReadingSentenceLv(lows[0]!);
    const body = t.slice(t.indexOf("km mazāk.") + 10);
    expect(body.startsWith("Tā var būt odometra korekcija pirms 03.2020")).toBe(true);
    expect(t.indexOf("Ja, ievadot rādījumu, izlaists viens cipars")).toBeGreaterThan(t.indexOf("odometra korekcija"));
    expect(t).not.toMatch(/visticamāk/);
    for (const s of ["Tā var būt odometra korekcija pirms 03.2020 - no", "Vienlaikus ir citas ticamas alternatīvas, ko nevar pilnībā izslēgt, piemēram, x."]) {
      expect(isCodeProtectedSentence(s)).toBe(true);
    }
  });

  it("kanons un secinājums - kā pirms 4. kārtas (18.11): kritums = manipulācija, «nobraukuma samazinājums»", () => {
    expect(AI_ODOMETER_DROP_RULES).toMatch(/Kritums ir „odometra manipulācija”/);
    expect(AI_ODOMETER_DROP_RULES).toContain("„Tā var būt odometra korekcija”");
    const s = reportClosingSignalsFromFacts({
      rollbacks: [{ fromKm: 230000, toKm: 215078, fromCountry: "Vācija", toCountry: "Latvija" }],
      odometerAnomaly: false,
      carverticalMileageWarning: false,
      registryStatusLines: [],
      reportIncidentCount: 0,
      damageEvidence: { total: 0, hasDealerBodyOrGlassWork: false, rows: [] },
      suspectedEntryErrors: [],
      alertBannerTexts: [],
    });
    expect(resolveReportClosing(s).sentence).toMatch(/^Datos fiksēts nobraukuma samazinājums pēc ievešanas Latvijā \(230 000 -> 215 078 km\)/);
  });
});
