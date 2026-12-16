import { describe, expect, it } from "vitest";
import { emptyAutoRecordsBlock, mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import type { AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import { buildOilIntervalSeriesForBlock, oilExceededIntervalsForBlock, oilIntervalIsFlexibleForBlock } from "@/lib/oil-change-interval-chart";
import { buildOilChangeIntervalPdfHtml, isEngineOilChangeWork, OIL_FLEXIBLE_TABLE_NOTE_LV } from "@/lib/oil-change-intervals";
import { buildDealerFactsBrief, extractDealerFacts } from "@/lib/admin-ai-dealer-facts";
import { buildEngineOilChangeListForPrompt } from "@/lib/engine-oil-prompt-list";
import { buildDealerVisitSummary, buildDealerVisitSummaryHtml } from "@/lib/pdf-dealer-timeline";
import { buildDealerCodeFactsForPrompt } from "@/lib/dealer-code-facts-prompt";
import { buildDealerServiceVisitsHtml } from "@/lib/pdf-dealer-service-visits";
import { classifyDealerVisitKind } from "@/lib/dealer-visit-kind";
import { DEALER_OIL_NONE_TEXT, DEALER_OIL_UNSPECIFIED_TEXT, scoreDealerReview, type DealerReviewScoreInput } from "@/lib/dealer-review-score";
import {
  dealerInfoOnlyKind,
  isUnspecifiedServiceWorks,
  serviceTermNote,
  serviceTermNoteSegments,
} from "@/lib/service-term-meanings";

/** Viltoti VIN (publisks repo). */
const VIN_MB = "W1K2050001A000001";
const VIN_MB_EQ = "W1N2930001A000001";
const VIN_PORSCHE = "WP0ZZZ99ZKS000001";
const VIN_TAYCAN = "WP0ZZZY1ZMS000001";
const VIN_VW = "WVWZZZ3CZNE000001";
const VIN_BMW = "WBA5R1C0XLFH00001";
const VIN_TOYOTA = "JTHBA1D20J5000001";

function blockOf(vin: string, model: string, fuel: string, works: [string, string, string][]): AutoRecordsBlockState {
  const b = emptyAutoRecordsBlock();
  b.outvinReport = { ...(b.outvinReport as object), vehicleInfo: { vinCode: vin, model, fuel } } as never;
  b.serviceWorks = works.map(([date, odometer, w]) => ({ date, odometer, location: "Dīleris", works: w }));
  return b;
}

const NOW = Date.UTC(2026, 11, 3);

describe("1. Ražotāja plānotā apkope = eļļas maiņa", () => {
  it("Mercedes «Service A» / «Apkope B» / «A apkope» - eļļas maiņa ar piezīmi «pēc ražotāja apkopes programmas»", () => {
    const b = blockOf(VIN_MB, "Mercedes-Benz C 220 d", "Diesel", [
      ["10.03.2021", "30000", "Service A."],
      ["10.03.2022", "55000", "Apkope B."],
      ["10.03.2023", "80000", "A apkope"],
    ]);
    const s = buildOilIntervalSeriesForBlock(b, { nowMs: NOW });
    expect(s.changeCount).toBe(3);
    expect(s.points.every((p) => p.scheduleBased)).toBe(true);
    expect(buildOilChangeIntervalPdfHtml(s)).toContain("pēc ražotāja apkopes programmas");
  });

  it("Mercedes «Maintenance A» / «Wartung B» / «A-Service»", () => {
    for (const w of ["Maintenance A", "Maintenance B.", "Wartung B", "A-Service"]) {
      const b = blockOf(VIN_MB, "Mercedes-Benz E 300", "Petrol", [["10.03.2021", "30000", w]]);
      expect(buildOilIntervalSeriesForBlock(b, { nowMs: NOW }).changeCount, w).toBe(1);
    }
    expect(isEngineOilChangeWork("maintenance a vehicle")).toBe(false);
  });

  it("Mercedes A/B ar tiešu eļļas rindu - bez piezīmes (tiešs)", () => {
    const b = blockOf(VIN_MB, "Mercedes-Benz C 220 d", "Diesel", [
      ["10.03.2021", "30000", "Motoreļļas un eļļas filtra maiņa\nA apkope"],
    ]);
    const s = buildOilIntervalSeriesForBlock(b, { nowMs: NOW });
    expect(s.changeCount).toBe(1);
    expect(s.points[0]!.scheduleBased).toBeUndefined();
  });

  it("Mercedes EQ (BEV) «Service A» - NAV eļļas maiņa", () => {
    const b = blockOf(VIN_MB_EQ, "Mercedes-Benz EQS 450+", "Electric", [["10.03.2023", "20000", "Service A."]]);
    expect(buildOilIntervalSeriesForBlock(b, { nowMs: NOW }).changeCount).toBe(0);
    const facts = extractDealerFacts({ autoRecords: b });
    expect(facts.rows[0]!.meaningLv).toMatch(/elektroauto/);
  });

  it("Porsche «Minor maintenance» / «Mazā apkope» = eļļas maiņa; «Major» - nē (C); Taycan - nē", () => {
    const b = blockOf(VIN_PORSCHE, "Porsche Macan S", "Petrol", [
      ["10.03.2021", "15000", "Entire vehicle – General (Minor maintenance)."],
      ["10.03.2023", "45000", "Mazā apkope"],
      ["10.03.2024", "60000", "Lielā apkope"],
    ]);
    const s = buildOilIntervalSeriesForBlock(b, { nowMs: NOW });
    expect(s.changeCount).toBe(2);
    expect(s.points.every((p) => p.scheduleBased)).toBe(true);
    const t = blockOf(VIN_TAYCAN, "Porsche Taycan 4S", "Electric", [["10.03.2023", "15000", "Minor maintenance"]]);
    expect(buildOilIntervalSeriesForBlock(t, { nowMs: NOW }).changeCount).toBe(0);
    const k = blockOf(VIN_PORSCHE, "Porsche Macan", "Petrol", [["10.03.2023", "15000", "Kleine Wartung"]]);
    expect(buildOilIntervalSeriesForBlock(k, { nowMs: NOW }).changeCount).toBe(1);
  });

  it("BMW ar «Mazā apkope» / «Minor maintenance» nemainās (nav Porsche/Toyota)", () => {
    const b = blockOf(VIN_BMW, "BMW 320d", "Diesel", [["10.03.2023", "15000", "Minor maintenance"]]);
    expect(buildOilIntervalSeriesForBlock(b, { nowMs: NOW }).changeCount).toBe(0);
  });

  it("VW/Audi/Škoda LV tulkojumi «Apkope / Pārbaude ar eļļas maiņu» un EN/DE oriģināli", () => {
    for (const w of [
      "Apkope ar eļļas maiņu (elastīgais intervāls)",
      "Pārbaude ar eļļas maiņu",
      "Inspekcijas apkope ar eļļas maiņu (mainīgais intervāls)",
      "Inspection with Oil change (flexible)",
      "Inspektion mit Ölwechsel",
      "Oil change service",
      "Eļļas maiņas serviss",
    ]) {
      expect(isEngineOilChangeWork(w), w).toBe(true);
    }
    expect(isEngineOilChangeWork("Pārnesumkārbas eļļas maiņu")).toBe(false);
  });

  it("Regresija: BMW «Engine oil» / Mercedes «Engine: oil and filter change» nemainās (bez piezīmes)", () => {
    const b = blockOf(VIN_BMW, "BMW 320d", "Diesel", [
      ["10.03.2021", "30000", "Engine oil"],
      ["10.03.2022", "55000", "Dzinēja eļļa"],
    ]);
    const s = buildOilIntervalSeriesForBlock(b, { nowMs: NOW });
    expect(s.changeCount).toBe(2);
    expect(s.points.some((p) => p.scheduleBased)).toBe(false);
    expect(isEngineOilChangeWork("Engine: oil and filter change.")).toBe(true);
  });

  it("Regresija: Toyota #1469 «Mazā apkope» joprojām eļļas maiņa", () => {
    const b = blockOf(VIN_TOYOTA, "Lexus NX 300h", "Petrol/Electric", [
      ["10.03.2023", "50000", "Mazā apkope"],
      ["10.04.2024", "64153", "Apkope Mazā apkope"],
    ]);
    const s = buildOilIntervalSeriesForBlock(b, { nowMs: NOW });
    expect(s.changeCount).toBe(2);
    expect(s.points.every((p) => p.scheduleBased)).toBe(true);
  });
});

describe("2. Informatīvi ieraksti - nav servisa vizīte", () => {
  it("atpazīst tikai, ja tas ir vienīgais ieraksta saturs", () => {
    expect(dealerInfoOnlyKind("Delivery inspection")).toBe("delivery_inspection");
    expect(dealerInfoOnlyKind("Pirmsatdošanas pārbaude")).toBe("delivery_inspection");
    expect(dealerInfoOnlyKind("Pirmspārdošanas pārbaude\nPirms piegādes sagatavošana")).toBe("delivery_inspection");
    expect(dealerInfoOnlyKind("Workshop remark; Workshop remark; Delivery inspection")).toBe("delivery_inspection");
    expect(dealerInfoOnlyKind("Servisa piezīme")).toBe("workshop_remark");
    expect(dealerInfoOnlyKind("Werkstatthinweis")).toBe("workshop_remark");
    expect(dealerInfoOnlyKind("Key Read History")).toBe("key_read");
    expect(dealerInfoOnlyKind("Key Read History\nDetalizēts darbu saraksts atskaitē nav pieejams")).toBe("key_read");
    expect(
      dealerInfoOnlyKind("Vadības moduļa programmatūras lejupielāde.\nTOTAL UPGRADE (31483292)\nTJ 30819 VCM un CMQ programmatūra ielādēta piegādes servisā"),
    ).toBe("software_update");
    // Ar reālu darbu - paliek vizīte.
    expect(dealerInfoOnlyKind("Apkope ar eļļas maiņu\nServisa piezīme")).toBeNull();
    expect(dealerInfoOnlyKind("Key Read History\nMirror glass, heated")).toBeNull();
    expect(dealerInfoOnlyKind("Degvielas caurules maiņa saskaņā ar QB-29904.\nTJ: nav, QB R29904.")).toBeNull();
    expect(dealerInfoOnlyKind("Vadības moduļa programmatūras lejupielāde.\nPēc programmatūras lejupielādes lūka bija jākalibrē ar VIDA")).toBeNull();
  });

  it("vizīšu skaitā, pēdējā vizītē un periodos neskaitās; kampaņas paliek", () => {
    const rows = [
      { date: "10.01.2019", odometer: "15", location: "VW", works: "Delivery inspection" },
      { date: "10.02.2020", odometer: "20000", location: "VW", works: "Apkope ar eļļas maiņu" },
      { date: "10.02.2021", odometer: "40000", location: "VW", works: "Apkope ar eļļas maiņu" },
      { date: "10.06.2024", odometer: "90000", location: "VW", works: "Servisa piezīme" },
    ];
    const s = buildDealerVisitSummary(rows, null, null, NOW)!;
    expect(s.visitCount).toBe(2);
    expect(s.firstDate).toBe("10.02.2020");
    expect(s.lastDate).toBe("10.02.2021");
    expect(classifyDealerVisitKind("Delivery inspection")).toBe("delivery");
    // Pēdējais dīlera kontakts un svaigums - arī informatīvie ieraksti (auto tomēr bija pie dīlera).
    expect(s.lastRecordDate).toBe("10.06.2024");
    expect(s.lastRecordKm).toBe("90 000 km");
    expect(s.lastRecordInfoKind).toBe("workshop_remark");
    expect(s.firstRecordDate).toBe("10.01.2019");
    expect(s.monthsSinceLast).toBe(30);
  });

  it("BMW: pēdējā apkope 2012, atslēgas nolasīšana 2026 - PDF un AI saka abus", () => {
    const rows = [
      { date: "30.01.2012", odometer: "60072", location: "BMW", works: "Motoreļļa\nEļļas filtra elements" },
      { date: "04.03.2021", odometer: "267646", location: "BMW", works: "Key Read History" },
      { date: "02.06.2026", odometer: "375191", location: "BMW", works: "Key Read History" },
      { date: "09.11.2010", odometer: "30438", location: "BMW", works: "Motoreļļa" },
    ];
    const s = buildDealerVisitSummary(rows, null, null, NOW)!;
    expect(s.visitCount).toBe(2);
    expect(s.lastDate).toBe("30.01.2012");
    expect(s.lastRecordDate).toBe("02.06.2026");
    expect(s.lastRecordInfoKind).toBe("key_read");
    expect(s.monthsSinceLast).toBe(6);
    // Bez apkopēm no 2012 līdz atslēgas nolasīšanai 2026 - tas ir garākais pārtraukums, ar informatīvajiem ierakstiem.
    expect(s.longestGap?.months).toBeGreaterThan(160);
    expect(s.longestGapInfoRecords.map((r) => r.date)).toEqual(["04.03.2021", "02.06.2026"]);
    const html = buildDealerVisitSummaryHtml(rows, null, "lv", null, NOW);
    expect(html).toContain("Pēdējais dīlera ieraksts 02.06.2026 - atslēgas datu nolasīšana (auto bija pie dīlera, apkope ierakstā nav redzama).");
    expect(html).toContain("375 191 km");
    const b = blockOf(VIN_BMW, "BMW 320d", "Diesel", rows.map((r) => [r.date, r.odometer, r.works]));
    const facts = buildDealerCodeFactsForPrompt(mergeSourceBlocksWithDefaults({ auto_records: b } as never), NOW);
    expect(facts).toContain("Pēdējais dīlera ieraksts: 02.06.2026");
    expect(facts).toContain("pēdējā apkope 30.01.2012, pēdējais dīlera ieraksts (atslēgas datu nolasīšana) 02.06.2026");
  });

  it("garākais pārtraukums - starp apkopēm; informatīvais ieraksts vidū pieminēts AI kontekstam", () => {
    const rows = [
      { date: "10.02.2015", odometer: "20000", location: "VW", works: "Apkope ar eļļas maiņu" },
      { date: "10.02.2018", odometer: "50000", location: "VW", works: "Servisa piezīme" },
      { date: "10.02.2021", odometer: "80000", location: "VW", works: "Apkope ar eļļas maiņu" },
    ];
    const s = buildDealerVisitSummary(rows, null, null, NOW)!;
    expect(s.longestGap?.km).toBe(60000);
    expect(s.longestGapInfoRecords).toEqual([{ date: "10.02.2018", kind: "workshop_remark" }]);
  });

  it("PDF: pelēks «Pirmspārdošanas pārbaude» čips, rinda bez dubulta skaidrojuma (09.12)", () => {
    const html = buildDealerServiceVisitsHtml(
      [{ date: "10.01.2019", odometer: "15", location: "VW", works: "Pirmsatdošanas pārbaude" }],
      { lang: "lv" },
    );
    expect(html).toContain("pdf-svc-tag--delivery");
    expect(html).toContain("Pirmspārdošanas pārbaude");
    expect(html).not.toContain(">Apkope<");
    const ru = buildDealerServiceVisitsHtml(
      [{ date: "10.01.2019", odometer: "15", location: "VW", works: "Pirmsatdošanas pārbaude (PDI)" }],
      { lang: "ru" },
    );
    expect(ru).toContain("Предпродажная подготовка");
    expect(ru).not.toContain(">ТО<");
    // 09.12 (īstie dati): PDI vizītē skaidrojums netiek pielīmēts - čips jau saka «Pirmspārdošanas pārbaude».
    expect(html).not.toContain("pirmspārdošanas sagatavošana; nav regulārā apkope");
  });
});

describe("3. Skaidrojums klientam pie skopa ieraksta", () => {
  it("Mercedes A/B, VW, BMW (ar marku), filtri; nezināmam - nekas", () => {
    expect(serviceTermNote("Apkope A.", "lv")).toBe("kārtējā apkope: motoreļļa un filtrs, pārbaudes");
    expect(serviceTermNote("B apkope", "lv")).toBe("paplašinātā apkope: motoreļļa, filtri, bremžu šķidrums, pārbaudes");
    expect(serviceTermNote("Service B", "en")).toBe("extended service: engine oil, filters, brake fluid, inspections");
    expect(serviceTermNote("Inspection with oil change", "de")).toBe("Wartung mit Motoröl- und Filterwechsel");
    expect(serviceTermNote("Apkope ar eļļas maiņu (elastīgais intervāls)", "lv")).toMatch(/^apkope ar motoreļļas un filtra maiņu; laiku/);
    expect(serviceTermNote("Mazā apkope", "lv", { make: "toyota" })).toBe("kārtējā apkope: motoreļļa un filtrs, pārbaudes");
    expect(serviceTermNote("Mazā apkope", "lv", { make: "bmw" })).toBeNull();
    expect(serviceTermNote("Transportlīdzekļa pārbaude", "lv", { make: "bmw" })).toBe("plānotā tehniskā pārbaude");
    expect(serviceTermNote("Transportlīdzekļa pārbaude", "lv")).toBeNull();
    expect(serviceTermNote("Mikrofiltrs (apsvērt papildu darbus, ja nepieciešams)", "lv")).toBe("salona filtra maiņa");
    expect(serviceTermNote("Brake fluid service", "ru")).toBe("замена тормозной жидкости");
    expect(serviceTermNote("Delivery inspection", "ru")).toBe("предпродажная подготовка; не плановое ТО");
    expect(serviceTermNote("Apkope", "lv")).toBeNull();
    expect(serviceTermNote("Servisa piezīme", "lv")).toBeNull();
    expect(serviceTermNote("Key Read History", "lv")).toBeNull();
    for (const lang of ["lv", "en", "ru", "de"] as const) {
      const n = serviceTermNote("Service A", lang) ?? "";
      expect(n).not.toMatch(/eksperts|pirkt|nepirkt|AutoDNA|CarVertical|OneAuto/i);
    }
  });

  it("PDF vizītē piebilde pie rindas", () => {
    const html = buildDealerServiceVisitsHtml(
      [{ date: "10.01.2022", odometer: "30000", location: "MB", works: "Apkope A." }],
      { lang: "en" },
    );
    expect(html).toContain('<span class="pdf-svc-work-note"> - routine service: engine oil and filter, inspections</span>');
  });
});

describe("4. Neskaidrie ieraksti: eļļa «nezināma», nevis «nav»", () => {
  it("bare Apkope / Service / Regulārā apkope", () => {
    expect(isUnspecifiedServiceWorks("Apkope")).toBe(true);
    expect(isUnspecifiedServiceWorks("Service")).toBe(true);
    expect(isUnspecifiedServiceWorks("Regulārā apkope")).toBe(true);
    expect(isUnspecifiedServiceWorks("Apkope\nKey Read History")).toBe(true);
    expect(isUnspecifiedServiceWorks("Service A")).toBe(false);
    expect(isUnspecifiedServiceWorks("Apkope\nBremžu šķidruma maiņa")).toBe(false);
    expect(isUnspecifiedServiceWorks("Delivery inspection")).toBe(false);
  });

  it("signāls un AI konteksts nesaka «eļļas maiņu nav»", () => {
    const base: DealerReviewScoreInput = {
      dataState: "data",
      refunded: false,
      recordCount: 4,
      firstDate: "01.01.2020",
      lastDate: "01.01.2024",
      orderDateMs: NOW,
      majorWorks: [],
      odometerDrops: [],
      campaignsDone: false,
      oilCoveragePct: null,
      paintSigns: [],
      taxiSignals: [],
      annualKm: null,
      totalLoss: false,
      auditsPurchased: false,
      shadowVerdict: null,
      shadowHoldReason: "",
      unspecifiedServiceCount: 3,
    } as DealerReviewScoreInput;
    const sc = scoreDealerReview(base);
    const texts = [...sc.reasons.map((r) => r.text), ...sc.audits.reasons];
    expect(texts).toContain(DEALER_OIL_UNSPECIFIED_TEXT);
    expect(texts).not.toContain(DEALER_OIL_NONE_TEXT);
    const none = scoreDealerReview({ ...base, unspecifiedServiceCount: 0 });
    expect(none.reasons.map((r) => r.text)).toContain(DEALER_OIL_NONE_TEXT);

    const b = blockOf(VIN_BMW, "BMW 320d", "Diesel", [
      ["10.03.2021", "30000", "Apkope"],
      ["10.03.2022", "55000", "Apkope"],
    ]);
    const prompt = buildEngineOilChangeListForPrompt(mergeSourceBlocksWithDefaults({ auto_records: b } as never));
    expect(prompt).toContain("apkopes saturs nav norādīts, eļļas maiņa iespējama");
    const brief = buildDealerFactsBrief(extractDealerFacts({ autoRecords: b }));
    expect(brief).toContain("[nozīme: apkopes saturs nav norādīts, eļļas maiņa iespējama");
  });

  it("AI faktos A/B un informatīvo ierakstu nozīme", () => {
    const b = blockOf(VIN_VW, "VW Passat", "Diesel", [
      ["10.01.2019", "15", "Delivery inspection"],
      ["10.02.2020", "20000", "Apkope ar eļļas maiņu"],
    ]);
    const brief = buildDealerFactsBrief(extractDealerFacts({ autoRecords: b }));
    expect(brief).toMatch(/pirmspārdošanas sagatavošana - informatīvs ieraksts, NAV servisa vizīte/);
    expect(brief).toMatch(/apkope ar motoreļļas un filtra maiņu/);
  });
});

describe("5. Mainīgs apkopes intervāls: laika pārsniegumu neiekrāso (Nils 03.12)", () => {
  // 30 000 km / 24 mēn. OEM; solis 20 000 km / 36 mēn. - km OK, laiks virs OEM.
  const ROWS: [string, string, string][] = [
    ["10.03.2019", "30000", "Motoreļļas maiņa"],
    ["10.03.2022", "50000", "Motoreļļas maiņa"],
  ];
  function withOem(b: AutoRecordsBlockState): AutoRecordsBlockState {
    b.oilIntervalChart = { rows: [], oemKm: 30000, oemMonths: 24, highlightOverOem: true, useSavedRows: false };
    return b;
  }

  it("fiksēts intervāls (Toyota): laika pārsniegums iekrāsots", () => {
    const b = withOem(blockOf(VIN_TOYOTA, "Toyota Avensis", "Diesel", ROWS));
    expect(oilIntervalIsFlexibleForBlock(b)).toBe(false);
    const s = buildOilIntervalSeriesForBlock(b, { nowMs: NOW });
    expect(s.points[1]!.periodTone).toBe("stretch");
    const html = buildOilChangeIntervalPdfHtml(s);
    expect(html).toContain('<span class="pdf-oil-int__over">36 mēn.</span>');
    expect(html).not.toContain(OIL_FLEXIBLE_TABLE_NOTE_LV);
    expect(oilExceededIntervalsForBlock(b).length).toBeGreaterThan(0);
  });

  it("mainīgs intervāls (VW «flexible», BMW CBS, Mercedes): laiks neiekrāsots, piezīme neitrāla", () => {
    const vw = withOem(
      blockOf(VIN_VW, "VW Passat", "Diesel", [
        ["10.03.2019", "30000", "Inspection with Oil change (flexible)"],
        ["10.03.2022", "50000", "Inspection with Oil change (flexible)"],
      ]),
    );
    const bmw = withOem(blockOf(VIN_BMW, "BMW 320d", "Diesel", ROWS));
    const mb = withOem(blockOf(VIN_MB, "Mercedes-Benz C 220 d", "Diesel", ROWS));
    for (const b of [vw, bmw, mb]) {
      expect(oilIntervalIsFlexibleForBlock(b)).toBe(true);
      const s = buildOilIntervalSeriesForBlock(b, { nowMs: NOW });
      expect(s.points[1]!.periodTone).not.toBe("stretch");
      const html = buildOilChangeIntervalPdfHtml(s);
      expect(html).not.toContain('<span class="pdf-oil-int__over">36 mēn.</span>');
      expect(html).toContain(OIL_FLEXIBLE_TABLE_NOTE_LV);
      expect(oilExceededIntervalsForBlock(b)).toEqual([]);
    }
  });

  it("mainīgs intervāls: km pārsniegums joprojām iekrāsots (26.11 LAW piebilde paliek)", () => {
    const b = withOem(
      blockOf(VIN_BMW, "BMW 320d", "Diesel", [
        ["10.03.2019", "30000", "Motoreļļas maiņa"],
        ["10.03.2021", "65000", "Motoreļļas maiņa"],
      ]),
    );
    const s = buildOilIntervalSeriesForBlock(b, { nowMs: NOW });
    expect(s.points[1]!.tone).toBe("stretch");
    expect(oilExceededIntervalsForBlock(b).length).toBeGreaterThan(0);
  });

  it("VW bez «flexible» ieraksta - fiksēts", () => {
    const b = withOem(blockOf(VIN_VW, "VW Passat", "Diesel", ROWS));
    expect(oilIntervalIsFlexibleForBlock(b)).toBe(false);
  });
});

describe("Skaidrojums saliktā rindā (koordinators 03.12)", () => {
  it("Lexus: «Mazā apkope, … (HHC) pārbaude» - piebilde tieši aiz termina, pārējais teksts nemainīgs", () => {
    const html = buildDealerServiceVisitsHtml(
      [
        {
          date: "30.10.2026",
          odometer: "64153",
          location: "Lexus",
          works: "Mazā apkope, palīgsistēmas braukšanas uzsākšanai kalnā (HHC) pārbaude",
        },
      ],
      { lang: "lv", termMake: "toyota" },
    );
    expect(html).toContain(
      'Mazā apkope<span class="pdf-svc-work-note"> - kārtējā apkope: motoreļļa un filtrs, pārbaudes</span>, palīgsistēmas braukšanas uzsākšanai kalnā (HHC) pārbaude',
    );
  });

  it("visi vārdnīcas termini saliktā rindā: komats, semikols, « / »", () => {
    expect(serviceTermNoteSegments("Service A; AdBlue refilled", "en")).toEqual([
      { text: "Service A", sep: "; ", note: "routine service: engine oil and filter, inspections" },
      { text: "AdBlue refilled", sep: "", note: null },
    ]);
    const vw = serviceTermNoteSegments("Inspection with oil change, Dust and pollen filter", "lv");
    expect(vw[0]!.note).toBe("apkope ar motoreļļas un filtra maiņu");
    expect(vw[1]!.note).toBeNull();
    const b = serviceTermNoteSegments("Apkope / B apkope", "lv");
    expect(b.map((s) => s.text + s.sep).join("")).toBe("Apkope / B apkope");
    expect(b[1]!.note).toMatch(/^paplašinātā apkope/);
    // Volvo biļetena daļa saliktā (remonta) rindā - bez «nav apkope».
    expect(serviceTermNoteSegments("TJ: nav, QB R29904.", "lv", { make: "volvo" }).every((x) => x.note == null)).toBe(true);
    // Komats iekavās netiek dalīts.
    const m = serviceTermNoteSegments("Mikrofiltrs (apsvērt papildu darbus, ja nepieciešams)", "lv");
    expect(m).toEqual([{ text: "Mikrofiltrs (apsvērt papildu darbus, ja nepieciešams)", sep: "", note: "salona filtra maiņa" }]);
    // Nezināms - bez piebildes, teksts nemainīgs.
    const u = serviceTermNoteSegments("Bremžu kluči, Riepu maiņa", "lv");
    expect(u.every((s) => s.note == null)).toBe(true);
    expect(u.map((s) => s.text + s.sep).join("")).toBe("Bremžu kluči, Riepu maiņa");
  });

  it("viena piebilde vizītē tikai vienreiz", () => {
    const html = buildDealerServiceVisitsHtml(
      [{ date: "10.01.2022", odometer: "30000", location: "MB", works: "Apkope A.\nService A, Brake fluid replaced" }],
      { lang: "lv" },
    );
    expect(html.match(/kārtējā apkope: motoreļļa un filtrs/g)?.length).toBe(1);
  });
});
