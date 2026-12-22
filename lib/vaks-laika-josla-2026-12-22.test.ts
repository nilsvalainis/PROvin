/**
 * 22.12.2026: vāka kartītes un laika josla - pasūtījumu pārbaudē atrastās kļūdas.
 * Paraugi - īstu pasūtījumu forma ar izdomātiem datiem.
 */
import { describe, expect, it } from "vitest";

import {
  createDefaultSourceBlocks,
  emptyCitiAvotiSection,
  emptyCsddFields,
  emptyTirgusFields,
  toPdfManualVendorBlocks,
} from "@/lib/admin-source-blocks";
import { buildReportHistoryTablesHtml } from "@/lib/client-report-html";
import { lvResidueSparsePayload } from "@/lib/client-report-lv-residue.fixtures";
import { translateClientReportStatic } from "@/lib/client-report-i18n";
import { getParticulateMatterUiFlag, particulateInspectionRating } from "@/lib/csdd-ui-flags";
import { classifyDealerVisitKind, dealerVisitKindLabel } from "@/lib/dealer-visit-kind";
import { translateDealerVehicleValue } from "@/lib/dealer-vehicle-value-i18n";
import { getAutoRecordsOutvinBundle } from "@/lib/outvin-admin-sync";
import { emptyOutvinDealerReport, emptyOutvinVehicleInfo } from "@/lib/outvin-dealer-types";
import { inferOwnerCountry, synthesizeOwnerCountsFromPdfInput } from "@/lib/owner-count-synthesis";
import { buildPdfReportSummaryTiles } from "@/lib/pdf-report-summary";
import { buildVehicleLifecycleEvents } from "@/lib/vehicle-lifecycle-timeline";

function serviceTile(section: Partial<ReturnType<typeof emptyCitiAvotiSection>>) {
  return buildPdfReportSummaryTiles(
    { citiAvoti: { sections: [{ ...emptyCitiAvotiSection(), ...section }] } },
    { keepEmpty: true },
  ).find((t) => t.id === "service")!;
}

describe("Vāka kartīte «Serviss»", () => {
  const dates = ["10.04.2015", "11.04.2017", "12.04.2019"];
  const km = dates.map((date, i) => ({ date, odometer: String(60_000 + i * 20_000), country: "Francija" }));

  it("ārvalstu reģistra tehniskās apskates un bojājumi nav servisa ieraksti", () => {
    const tile = serviceTile({
      label: "Histovec (Francija)",
      serviceHistory: km,
      incidents: [{ csngDate: "02.2018", lossAmount: "500 €", incidentNo: "Francija" }],
      vehicleHistoryTimeline: dates.map((date) => ({ date, country: "Francija", description: "Veikta tehniskā apskate" })),
    });
    expect(tile.value).toBe("Nav ierakstu");
    expect(tile.latestDate).toBeUndefined();
  });

  it("ar roku ievadītas rindas bez paskaidrojuma skaita - vāks nesaka «Nav ierakstu»", () => {
    expect(serviceTile({ label: "Cits avots", serviceHistory: km }).value).toBe("3 ieraksti");
  });

  it("servisa sadaļas rindas skaita, apskates dienu tajā - ne", () => {
    const tile = serviceTile({
      label: "Servisa grāmata",
      serviceHistory: km,
      vehicleHistoryTimeline: [{ date: dates[0]!, country: "Francija", description: "Veikta tehniskā apskate" }],
    });
    expect(tile.value).toBe("2 ieraksti");
    expect(tile.latestDate).toBe("12.04.2019");
  });
});

describe("CSDD daļiņas: vērtējums no pēdējās apskates bloka", () => {
  const csdd = {
    ...emptyCsddFields(),
    particulateMatter: "275 100",
    technicalInspectionHistory: [],
    prevInspectionBlock: {
      ...emptyCsddFields().prevInspectionBlock,
      inspectionDateText: "17.08.2026",
      ratingLabel: "1 - Ar pieļaujamiem defektiem",
      ratingLevel: 1,
      particleNumber: "275100",
    },
  };
  const flag = (f: typeof csdd) => getParticulateMatterUiFlag(f.particulateMatter, { inspectionRating: particulateInspectionRating(f) });

  it("vērtējums 1 un tukša apskašu vēsture - nav pārsniegums", () => {
    expect(particulateInspectionRating(csdd)).toBe(1);
    expect(flag(csdd)).toBe("none");
  });

  it("vērtējums 2, nezināms vērtējums un robežas pārsniegums paliek brīdinājums", () => {
    expect(flag({ ...csdd, prevInspectionBlock: { ...csdd.prevInspectionBlock, ratingLabel: "2 - Ar būtiskiem defektiem", ratingLevel: 2 } })).toBe("yellow");
    expect(flag({ ...csdd, prevInspectionBlock: { ...csdd.prevInspectionBlock, ratingLabel: "", ratingLevel: null as unknown as number } })).toBe("yellow");
    expect(flag({ ...csdd, particulateMatter: "1 200 000" })).toBe("red");
  });
});

describe("Īpašnieku valstis", () => {
  it("Beļģija un citas importa valstis ir ar nosaukumu, ne «Ārvalstīs»", () => {
    expect(inferOwnerCountry("Beļģijā 1 īpašnieki")).toBe("belgium");
    expect(inferOwnerCountry("2 īpašnieki Nīderlandē")).toBe("netherlands");
    expect(inferOwnerCountry("3 īpašnieki Francijā")).toBe("france");
    expect(inferOwnerCountry("3 īpašnieki")).toBe("other");
    const d = createDefaultSourceBlocks();
    d.autodna = { ...d.autodna, comments: "Beļģijā reģistrācijas dokumentā norādīts: īpašnieku skaits: 1." };
    const syn = synthesizeOwnerCountsFromPdfInput({ csddForm: emptyCsddFields(), manualVendorBlocks: toPdfManualVendorBlocks(d) });
    expect(syn.noteLine).toBe("Beļģijā: 1");
  });
});

describe("Laika josla", () => {
  it("nezināma valsts vienā avotā nav pretruna - paliek zināmā", () => {
    const d = createDefaultSourceBlocks();
    const damage = (country: string) => [{ date: "12.01.2012", country, description: "Fiksēts bojājums", includeInPdf: true }];
    d.autodna = { ...d.autodna, vehicleHistoryTimeline: damage("Vācija") };
    d.carvertical = { ...d.carvertical, vehicleHistoryTimeline: damage("Nezināmā") };
    const ev = buildVehicleLifecycleEvents({ manualVendorBlocks: toPdfManualVendorBlocks(d) }).filter((e) => e.date === "12.01.2012");
    expect(ev.map((e) => [e.country, e.detail])).toEqual([["Vācija", ""]]);
  });

  it("reģistra īpašnieka maiņas piezīme redzama kartītē", () => {
    const d = createDefaultSourceBlocks();
    d.citi_avoti = {
      sections: [
        {
          ...emptyCitiAvotiSection(),
          label: "Histovec (Francija)",
          vehicleHistoryTimeline: [
            {
              date: "16.01.2018", country: "Francija", description: "Īpašnieka maiņa", includeInPdf: true,
              details: "Tajā pašā dienā reģistrā fiksēta arī tirgotāja pārņemšana",
            },
          ],
        },
      ],
    };
    const ev = buildVehicleLifecycleEvents({ manualVendorBlocks: toPdfManualVendorBlocks(d), citiAvoti: d.citi_avoti });
    expect(ev.find((e) => e.kind === "owner_change")?.detail).toContain("tirgotāja pārņemšana");
  });
});

describe("Dīlera lauki", () => {
  it("riteņu glabāšana ar maiņas auto kuponu nav garantija; vārds «garantija» paliek garantija", () => {
    const works = "Ziemas riteņu uzglabāšana, nr.: (36001)\nMaiņas auto kupons (0000158)";
    expect(dealerVisitKindLabel(classifyDealerVisitKind(works))).toBe("Piederumi / riepas");
    expect(classifyDealerVisitKind("Maiņas auto kupons (0000158)")).not.toBe("warranty");
    expect(classifyDealerVisitKind("Garantijas remonts: sēdekļa slēdzis")).toBe("warranty");
  });

  it("VW «UNIVERS» pie hečbeka: virsbūve no OE datiem; bez citas norādes kods paliek", () => {
    const body = (vehicleType: string) => {
      const block = createDefaultSourceBlocks().auto_records;
      block.outvinReport = { ...emptyOutvinDealerReport(), vehicleInfo: { ...emptyOutvinVehicleInfo(), body: "UNIVERS", vehicleType } };
      return translateDealerVehicleValue("body", getAutoRecordsOutvinBundle(block).vehicleInfo.body, "lv");
    };
    expect(body("Hatchback")).toBe("hečbeks");
    expect(body("")).toBe("universālis");
    expect(body("Estate")).toBe("universālis");
  });

  it("ātrumkārbas kods aiz iekavām nesalauž iekavas", () => {
    expect(translateDealerVehicleValue("transmission", "5-speed manual transmission (G0C) · LEG", "lv")).toBe("5 pakāpju manuālā ātrumkārba (G0C) · LEG");
    expect(translateDealerVehicleValue("transmission", "7-speed automatic transmission for four-wheel drive (G1D) · MYB", "lv")).toBe(
      "7 pakāpju automātiskā ātrumkārba pilnpiedziņas auto (G1D) · MYB",
    );
    expect(translateDealerVehicleValue("transmission", "LEG (G0C : 5-speed manual transmission)", "lv")).toBe("LEG (G0C : 5 pakāpju manuālā ātrumkārba)");
  });

  it("PDI tips krieviski un vāciski ir tulkots", () => {
    expect(translateClientReportStatic("Pirmspārdošanas pārbaude", "ru")).toBe("Предпродажная подготовка");
    expect(translateClientReportStatic("Pirmspārdošanas pārbaude", "de")).toBe("Übergabeinspektion");
  });
});

describe("Nobraukuma leģenda: sludinājuma portāls", () => {
  const HISTORY = [{ date: "01.02.2026", price: 9000, mileage: 90_000, year: 2016, delta: 0 }];
  const legend = (listingUrl: string) => {
    const { mileageHtml } = buildReportHistoryTablesHtml({
      ...lvResidueSparsePayload(),
      listingUrl,
      tirgusForm: {
        ...emptyTirgusFields(), listingCreated: "01.02.2026", listingMileageDate: "01.02.2026", listingMileageOdometer: "90 000",
        listingMileageCountry: "Latvija", priceHistory: HISTORY,
      },
    } as never);
    const from = mileageHtml.indexOf('class="pdf-src-legend"');
    expect(from).toBeGreaterThan(-1);
    return mileageHtml.slice(from);
  };
  it("cits portāls - «Sludinājums», ss.lv paliek", () => {
    expect(legend("https://automoto.com.lv/auto/12345")).toContain(">Sludinājums<");
    expect(legend("https://automoto.com.lv/auto/12345")).not.toContain(">ss.lv<");
    expect(legend("https://www.ss.com/msg/lv/transport/cars/bmw/530/abcde.html")).toContain(">ss.lv<");
  });
});
