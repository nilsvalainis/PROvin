import { describe, expect, it } from "vitest";
import { buildDealerVisitSummaryHtml, dealerPdfWorkLines, buildDealerVisitSummary } from "@/lib/pdf-dealer-timeline";
import { polishDealerWorkLineLv } from "@/lib/dealer-work-lv-polish";

const row = (date: string, odometer: string, works: string) => ({ date, odometer, location: "Germany", works });

describe("Opel dīlera PDF (02.01.2027)", () => {
  it("eļļas spiediena devējs nav lielais darbs «Dzinējs», dzinēja maiņa ir", () => {
    const hits = (w: string) => buildDealerVisitSummary([row("17.12.2019", "123841", w)])?.majorWorks.map((h) => h.label) ?? [];
    expect(hits("Dzinēja eļļas spiediena devēja maiņa\nBremžu šķidruma maiņa")).not.toContain("Dzinējs");
    expect(hits("Dzinēja maiņa")).toContain("Dzinējs");
  });
  it("kampaņas kods vienā no darbiem = kampaņas veiktas", () => {
    const html = buildDealerVisitSummaryHtml([row("15.11.2013", "36093", "Ventilatora releja maiņa 13-R-055\nČetru riteņu noņemšana un uzstādīšana")]);
    expect(html).toMatch(/Kampaņas veiktas<\/span><b>Jā/);
  });
  it("pēc koda izņemšanas nepaliek defise; «iepriekšējās automašīnas» nenogriež", () => {
    expect(dealerPdfWorkLines("E150048 - Starpdzesētāja maiņa 16-R-017")).toEqual(["Starpdzesētāja maiņa 16-R-017"]);
    expect(polishDealerWorkLineLv("Ziemas riepas no iepriekšējās automašīnas")).toBe("Ziemas riepas no iepriekšējās automašīnas");
  });
});
