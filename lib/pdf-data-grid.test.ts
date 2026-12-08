import { describe, expect, it } from "vitest";
import { buildPdfDataGridHtml } from "@/lib/pdf-data-grid";
import { composeDealerVehicleGridRows, buildOutvinDealerReportPdfInnerHtml } from "@/lib/outvin-dealer-pdf-html";
import { emptyOutvinVehicleInfo } from "@/lib/outvin-dealer-types";

const keys = (html: string) => [...html.matchAll(/pdf-csddx-gk">([^<]*)</g)].map((m) => m[1]);

describe("pdf datu režģis", () => {
  it("izlaiž tukšos laukus un atstāj secību", () => {
    const html = buildPdfDataGridHtml([
      { k: "A", v: "1" },
      { k: "B", v: "" },
      { k: "C", v: "-" },
      { k: "D", v: "4" },
    ]);
    expect(keys(html)).toEqual(["A", "D"]);
    expect(html).toContain("pdf-csddx-grid pdf-dg");
  });
  it("tukšos var rādīt neitrāli kā «Nav datu»", () => {
    const html = buildPdfDataGridHtml([{ k: "A", v: "" }], { emptyLabel: "Nav datu" });
    expect(html).toContain("pdf-dg-empty");
    expect(html).toContain("Nav datu");
  });
  it("garas vērtības aizņem visu rindu; HTML tiek escape", () => {
    const html = buildPdfDataGridHtml([{ k: "Piezīmes", v: "x".repeat(60) }, { k: "<b>", v: "&" }]);
    expect(html).toContain('class="pdf-dg-wide"');
    expect(html).toContain("&lt;b&gt;");
    expect(html).toContain("&amp;");
  });
  it("dīlera 12 lauki secībā ar apvienotām vērtībām", () => {
    const rows = composeDealerVehicleGridRows({
      vinCode: "WBA0SINT0X0000001", model: "320", modelSeries: "G21", vehicleType: "3' G21 Touring", body: "Universālis",
      engineCode: "B47D", displacement: "2.0", fuel: "Dīzelis", power: "140 kW (190 ZS)", transmission: "Automātiskā ātrumkārba",
      drive: "Aizmugures piedziņa", steeringSide: "Kreisā stūre", firstRegistration: "29.01.2020", color: "Melns", colorCode: "668",
      interior: "Audums / Sensatec, Melns (PKFSW)", productionDate: "2020",
    });
    expect(rows.map((r) => r.k)).toEqual([
      "VIN kods", "Modelis", "Virsbūve", "Dzinējs", "Degviela", "Jauda", "Ātrumkārba", "Piedziņa", "Stūre", "Pirmā reģistrācija", "Krāsa", "Interjers",
    ]);
    expect(rows.find((r) => r.k === "Modelis")!.v).toBe("320 G21 Touring");
    expect(rows.find((r) => r.k === "Dzinējs")!.v).toBe("B47D 2.0");
    expect(rows.find((r) => r.k === "Krāsa")!.v).toBe("Melns (668)");
  });
  it("tukšie dīlera lauki netiek rādīti", () => {
    const vi = { ...emptyOutvinVehicleInfo(), vinCode: "WBA0SINT0X0000001", model: "320", fuel: "Diesel" };
    const html = buildOutvinDealerReportPdfInnerHtml({ vehicleInfo: vi, accidentCheck: "", stolenCheck: "", equipment: [] });
    expect(keys(html)).toEqual(["VIN kods", "Modelis", "Degviela"]);
  });
});
