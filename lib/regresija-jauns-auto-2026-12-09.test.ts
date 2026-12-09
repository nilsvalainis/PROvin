/**
 * 09.12 regresija (jauns 2026 auto, PDF LV/RU): visi odometra rādījumi < 100 km, auto noņemts no uzskaites
 * (NAV eksports), dīlera PDI ieraksts, CSDD TA novērtējums «**», dīlera dzinējs tikai cm³. Testos tikai izdomāti dati.
 */
import { describe, expect, it } from "vitest";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import { resolvePdfLatestOdometerReading } from "@/lib/pdf-report-summary";
import { computeProvinInfoBannersFromPayloadSlice } from "@/lib/provin-alert-banners";
import { computeLatviaRegistrationTenure } from "@/lib/latvia-registration-tenure";
import { buildCsddOwnerMileageBlockHtml } from "@/lib/owner-mileage-block-html";
import { buildOwnerMileagePeriods, formatOwnerMileageFactLines, ownerMileageInputFromCsdd } from "@/lib/owner-mileage-periods";
import type { ClientManualVendorBlockPdf } from "@/lib/admin-source-blocks";
import { classifyDealerVisitKinds, dealerVisitKindLabel, dealerVisitTimelineTitle } from "@/lib/dealer-visit-kind";
import { translateClientReportStatic } from "@/lib/client-report-i18n";
import { dealerInfoOnlyKind } from "@/lib/service-term-meanings";
import { buildCsddRegistrySignalFactLines } from "@/lib/csdd-registry-signals";
import { buildCsddWarningSummaryTiles } from "@/lib/csdd-bloki-pdf-html";
import { buildPreviousInspectionBlockHtml, buildTechnicalInspectionHistoryTableHtml } from "@/lib/csdd-inspection-history-html";
import { translateClientReportLvTerms } from "@/lib/client-report-lv-terms-i18n";
import { emptyCsddPreviousInspectionBlock } from "@/lib/csdd-extended-parse";
import { buildOutvinDealerReportPdfInnerHtml } from "@/lib/outvin-dealer-pdf-html";
import { emptyOutvinDealerReport } from "@/lib/outvin-dealer-types";
import { formatBareEngineDisplacement, formatDealerEngineCode, translateDealerVehicleValue } from "@/lib/dealer-vehicle-value-i18n";

describe("1) jauna auto odometra kartīte (rādījumi < 100 km)", () => {
  it("kartītē jaunākais rādījums 15 km, nevis «Nav datu»", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.csdd = {
      ...blocks.csdd,
      mileageHistory: [
        { date: "12.05.2026", odometer: "8", country: "Vācija" },
        { date: "18.06.2026", odometer: "15", country: "Latvija" },
      ],
    };
    const latest = resolvePdfLatestOdometerReading({ csddForm: blocks.csdd });
    expect(latest).not.toBeNull();
    expect(latest?.odometer).toMatch(/^15\s?km$/);
    expect(latest?.date).toBe("18.06.2026");
    expect(buildCanonicalFacts({ sourceBlocks: blocks }).latestKm).toBe(15);
  });

  it("ja ir rādījums ≥ 100 km, mazais piegādes rādījums to nepārspēj", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.csdd = {
      ...blocks.csdd,
      mileageHistory: [
        { date: "10.07.2025", odometer: "181500", country: "Latvija" },
        { date: "11.07.2025", odometer: "15", country: "Latvija" },
      ],
    };
    const latest = resolvePdfLatestOdometerReading({ csddForm: blocks.csdd });
    expect(latest?.odometer).toMatch(/181\s?500/);
  });
});


const NOW = Date.UTC(2026, 11, 9);

function exportedCsdd() {
  const csdd = createDefaultSourceBlocks().csdd;
  return {
    ...csdd,
    registrationStatus: "Noņemts no uzskaites, atļauts piedalīties ceļu satiksmē līdz 30.06.2026",
    firstRegistrationLatvia: "18.06.2026",
    ownerRegistrationEvents: [{ date: "18.06.2026", label: "Pirmā reģistrācija Latvijā" }],
    mileageHistory: [{ date: "18.06.2026", odometer: "15", country: "Latvija" }],
  };
}

const autodnaExport: ClientManualVendorBlockPdf = {
  title: "AutoDNA",
  mileageRows: [],
  incidentRows: [],
  comments: "",
  vehicleHistoryTimeline: [
    { date: "18.06.2026", country: "Latvija", description: "Reģistrēts" },
    { date: "25.06.2026", country: "Latvija", description: "Noņemšana no uzskaites" },
  ],
};

describe("2) noņemts no uzskaites - ilgums līdz noņemšanai, ne «šodien»", () => {
  it("kartīte «Reģistrācija Latvijā»: 7 dienas, 18.06.2026 - 25.06.2026 (LV un RU)", () => {
    const t = computeLatviaRegistrationTenure({
      csddForm: exportedCsdd(),
      manualVendorBlocks: [autodnaExport],
      referenceDate: new Date(NOW),
    });
    expect(t?.daysRegistered).toBe(7);
    expect(t?.endDateDisplay).toBe("25.06.2026");
    expect(t?.sentence).toContain("no 18.06.2026 līdz 25.06.2026");
    const lv = computeProvinInfoBannersFromPayloadSlice(
      { csddForm: exportedCsdd(), manualVendorBlocks: [autodnaExport] },
      new Date(NOW),
      "lv",
    )[0];
    expect(lv?.value).toBe("7 dienas");
    expect(lv?.note).toBe("18.06.2026 - 25.06.2026");
    const ru = computeProvinInfoBannersFromPayloadSlice(
      { csddForm: exportedCsdd(), manualVendorBlocks: [autodnaExport] },
      new Date(NOW),
      "ru",
    )[0];
    expect(ru?.value).toBe("7 дн.");
    expect(ru?.note).not.toMatch(/Kopš|С /);
    // «Noņemts no uzskaites» NAV eksports (Nila likums 09.12).
    expect(`${t?.sentence} ${lv?.value} ${lv?.note}`).not.toMatch(/izvest|eksport/i);
  });

  it("AI konteksts: «noņemts no uzskaites» - NAV izvešanas pierādījums; kartītēs nav «Eksports»", () => {
    const csdd = { ...exportedCsdd(), rawUnprocessedData: "Reģistrācijas statuss:\tNoņemts no uzskaites, atļauts piedalīties ceļu satiksmē līdz 30.06.2026" };
    const facts = buildCsddRegistrySignalFactLines(csdd, NOW).join("\n");
    expect(facts).toContain("noņemts no uzskaites");
    expect(facts).toContain("NAV izvešanas pierādījums");
    expect(facts).not.toMatch(/Reģistrācijas statuss: eksports/);
    for (const lang of ["lv", "ru"] as const) {
      const tiles = JSON.stringify(buildCsddWarningSummaryTiles(csdd, lang, NOW));
      expect(tiles).not.toMatch(/Eksport|izvest|Экспорт|вывез/i);
    }
  });

  it("CSDD statuss «Eksports» (tiešs) - drīkst saukt par eksportu", () => {
    const csdd = { ...exportedCsdd(), registrationStatus: "Eksports", rawUnprocessedData: "Reģistrācijas statuss:\tEksports" };
    expect(buildCsddRegistrySignalFactLines(csdd, NOW).join("\n")).toContain("eksports");
  });

  it("bez avota datuma - CSDD «līdz 30.06.2026» kā augšējā robeža (≤), nevis līdz šodienai", () => {
    const lv = computeProvinInfoBannersFromPayloadSlice({ csddForm: exportedCsdd() }, new Date(NOW), "lv")[0];
    expect(lv?.value).toBe("≤ 12 dienas");
    expect(lv?.note).toBe("18.06.2026 - ≤ 30.06.2026");
    expect(lv?.value).not.toMatch(/mēn/);
  });

  it("noņemts bez jebkāda datuma - «Noņemts no uzskaites», ne ilgums līdz šodienai", () => {
    const csdd = { ...exportedCsdd(), registrationStatus: "Noņemts no uzskaites" };
    const ru = computeProvinInfoBannersFromPayloadSlice({ csddForm: csdd }, new Date(NOW), "ru")[0];
    expect(ru?.value).toBe("Снят с учёта");
  });

  it("reģistrēts auto - bez izmaiņām (ilgums līdz šodienai)", () => {
    const csdd = { ...exportedCsdd(), registrationStatus: "Reģistrēts" };
    const lv = computeProvinInfoBannersFromPayloadSlice({ csddForm: csdd }, new Date(NOW), "lv")[0];
    expect(lv?.value).toBe("5 mēn.");
    expect(lv?.note).toBe("Kopš 18.06.2026");
  });

  it("īpašnieku bloks: 1. īpašnieks 18.06.2026-25.06.2026, nevis «kopš … šodien»", () => {
    const input = ownerMileageInputFromCsdd(exportedCsdd(), [], NOW, undefined, [autodnaExport]);
    const r = buildOwnerMileagePeriods(input!);
    const o = r!.owners[0]!;
    expect(o.current).toBe(false);
    expect(o.deregistered).toBe(true);
    expect(o.days).toBe(7);
    const facts = formatOwnerMileageFactLines(r).join("\n");
    expect(facts).toContain("25.06.2026 (noņemts no uzskaites)");
    expect(facts).not.toContain("šodien");
    for (const lang of ["lv", "ru"] as const) {
      const html = buildCsddOwnerMileageBlockHtml(exportedCsdd(), [], {
        nowMs: NOW,
        lang,
        manualVendorBlocks: [autodnaExport],
      });
      expect(html).toContain("18.06.2026-25.06.2026");
      expect(html).not.toContain("pdf-own-col--cur");
    }
  });
});

describe("3) dīlera PDI - «Pirmspārdošanas pārbaude», nevis «Apkope»", () => {
  const variants = [
    "Pirmsatdošanas pārbaude (PDI)",
    "Pre-delivery inspection (PDI)",
    "PDI - Pre delivery inspection",
    "Pirmsatdošanas pārbaude (PDI) / Pre-delivery inspection",
    "Übergabeinspektion",
    "Übergabeinspektion\nPirmsatdošanas pārbaude (PDI)",
    "PDI Übergabedurchsicht",
  ];
  it.each(variants)("%s", (works) => {
    expect(dealerInfoOnlyKind(works)).toBe("delivery_inspection");
    expect(classifyDealerVisitKinds(works).primary).toBe("delivery");
    expect(dealerVisitTimelineTitle(works)).toBe("Pirmspārdošanas pārbaude");
  });

  it("nosaukums visās valodās", () => {
    const lv = dealerVisitKindLabel("delivery");
    expect(lv).toBe("Pirmspārdošanas pārbaude");
    expect(translateClientReportStatic(lv, "ru")).toBe("Предпродажная подготовка");
    expect(translateClientReportStatic(lv, "en")).toBe("Pre-delivery inspection");
    expect(translateClientReportStatic(lv, "de")).toBe("Übergabeinspektion");
  });

  it("PDI kopā ar reālu apkopi paliek apkope", () => {
    expect(classifyDealerVisitKinds("Pre-delivery inspection\nEngine oil change").primary).toBe("maintenance");
  });
});

describe("4) TA «Novērtējums: **» un kolonna «Nov.» - saprotami un tulkoti", () => {
  const block = {
    ...emptyCsddPreviousInspectionBlock(),
    inspectionType: "Pamatpārbaude",
    inspectionDateText: "18.06.2026",
    odometer: "15",
    ratingLabel: "**",
  };

  it("«**» -> «Bez vērtējuma», bez tukšas «Nov.» tabulas; RU «Без оценки»", () => {
    const html = buildPreviousInspectionBlockHtml(block, "18.06.2026");
    expect(html).toContain("Bez vērtējuma");
    expect(html).not.toContain("**");
    expect(html).not.toContain("Nov.");
    expect(html).not.toContain("Latvijā TA vēl nav veikta");
    expect(translateClientReportLvTerms("Bez vērtējuma", "ru")).toBe("Без оценки");
  });

  it("kolonnas saīsinājums «Nov.» tulkots visās valodās", () => {
    expect(translateClientReportLvTerms("Nov.", "ru")).toBe("Оценка");
    expect(translateClientReportLvTerms("Nov.", "en")).toBe("Rating");
    expect(translateClientReportLvTerms("Nov.", "de")).toBe("Bew.");
    expect(translateClientReportLvTerms("Latvijā TA vēl nav veikta", "ru")).toBe("Техосмотр в Латвии ещё не проводился");
  });

  it("apskate ar vērtējumu un defektiem - tabula paliek", () => {
    const html = buildTechnicalInspectionHistoryTableHtml([
      {
        date: "10.07.2025",
        inspectionType: "pamatpārbaude",
        ratingLabel: "1 - Ar pieļaujamiem defektiem",
        ratingLevel: 1,
        maxDefectLevel: 1,
        smokeCoefficient: "",
        notes: "",
        defects: [{ code: "8.4.1.", rating: "1", description: "Neveidojot piles, sūcas eļļa no motora." }],
      },
    ]);
    // Otrais labojums 09.12: galvene pilnā vārdā «Novērtējums» (ne «Nov.»).
    expect(html).toContain("Novērtējums</th>");
    expect(html).not.toContain(">Nov.<");
    expect(html).toContain("Novērtējums 1 - Ar pieļaujamiem defektiem");
  });
});

describe("5) dīlera «Dzinējs» = tikai tilpums - ar mērvienību", () => {
  it("formatētājs LV/RU/EN/DE", () => {
    expect(formatBareEngineDisplacement("2995", "lv")).toBe("3,0 l (2995 cm³)");
    expect(formatBareEngineDisplacement("2995", "ru")).toBe("3,0 л (2995 см³)");
    expect(formatBareEngineDisplacement("2995", "en")).toBe("3.0 l (2995 cm³)");
    expect(formatBareEngineDisplacement("2995 ccm", "de")).toBe("3,0 l (2995 cm³)");
    expect(formatBareEngineDisplacement("1598", "lv")).toBe("1,6 l (1598 cm³)");
    expect(formatBareEngineDisplacement("120", "lv")).toBeNull();
    expect(formatBareEngineDisplacement("B47D20A", "lv")).toBeNull();
    // Dzinēja koda laukā trīsciparu kods («642») nav tilpums.
    expect(formatBareEngineDisplacement("642", "lv", true)).toBeNull();
    expect(formatDealerEngineCode("642", "", "lv")).toBe("642");
    expect(formatDealerEngineCode("2995", "", "lv")).toBe("3,0 l (2995 cm³)");
    expect(translateDealerVehicleValue("displacement", "2995", "ru")).toBe("3,0 л (2995 см³)");
  });

  for (const [field, lang, want] of [
    ["displacement", "lv", "3,0 l (2995 cm³)"],
    ["displacement", "ru", "3,0 л (2995 см³)"],
    ["engineCode", "lv", "3,0 l (2995 cm³)"],
    ["engineCode", "ru", "3,0 л (2995 см³)"],
  ] as const) {
    it(`PDF režģis: ${field}=2995 (${lang})`, () => {
      const report = emptyOutvinDealerReport();
      report.vehicleInfo = { ...report.vehicleInfo, model: "Cayenne", [field]: "2995" };
      const html = buildOutvinDealerReportPdfInnerHtml(report, { lang, omitEquipment: true });
      expect(html).toContain(want);
      expect(html).not.toMatch(/>2995</);
    });
  }
});
