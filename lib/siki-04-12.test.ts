/** 04.12 (Nils): «aizmugures piedziņa», Toyota/Lexus eļļas noklusējums, PDF simbolu lint. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { translateDealerVehicleValue } from "@/lib/dealer-vehicle-value-i18n";
import { defaultOemOilIntervalForVehicle, TOYOTA_LEXUS_OIL_INTERVAL } from "@/lib/oem-oil-interval";
import { normalizeReportPdfGlyphs, pdfUnsupportedGlyphs } from "@/lib/report-pdf-glyphs";
import { buildTechnicalInspectionHistoryTableHtml } from "@/lib/csdd-inspection-history-html";
import { repairRawCcVinDamageDescription } from "@/lib/cc-vin-damage-text";

describe("aizmugures piedziņa (LV)", () => {
  it("RWD / rear-wheel drive / vecā forma -> «aizmugures piedziņa»; priekšpiedziņa paliek", () => {
    expect(translateDealerVehicleValue("drive", "Rear-Wheel Drive", "lv")).toBe("aizmugures piedziņa");
    expect(translateDealerVehicleValue("drive", "aizmugurpiedziņa", "lv")).toBe("aizmugures piedziņa");
    expect(translateDealerVehicleValue("drive", "Front-Wheel Drive", "lv")).toBe("priekšpiedziņa");
    expect(translateDealerVehicleValue("transmission", "Auto trans for rear-wheel drive", "lv")).not.toMatch(/aizmugurpiedziņ/);
  });
});

describe("Toyota / Lexus eļļas ražotāja noklusējums 15 000 km / 12 mēn.", () => {
  it("pēc VIN WMI un pēc markas apraksta", () => {
    expect(defaultOemOilIntervalForVehicle({ vin: "JTDKB20U093000001", fuel: ["petrol"] })).toEqual(TOYOTA_LEXUS_OIL_INTERVAL);
    expect(defaultOemOilIntervalForVehicle({ vin: "XXXXXXXXXXXXXXXXX", descriptions: ["Lexus RX 450h"], fuel: ["hybrid"] })).toEqual({
      km: 15_000,
      kmMin: null,
      months: 12,
    });
    expect(defaultOemOilIntervalForVehicle({ vin: "SB1ZS3JE20E000001", descriptions: ["Toyota Auris"] })?.km).toBe(15_000);
  });
  it("elektroauto - nekā; citas markas nemainās", () => {
    expect(defaultOemOilIntervalForVehicle({ vin: "JTMABAAA000000001", descriptions: ["Toyota bZ4X"], fuel: ["electric"] })).toBeNull();
    expect(defaultOemOilIntervalForVehicle({ vin: "JTDKB20U093000001", fuel: ["electric"] })).toBeNull();
    expect(defaultOemOilIntervalForVehicle({ vin: "WBA5R1C09LFZ00102", fuel: ["diesel"] })?.km).toBe(30_000);
    expect(defaultOemOilIntervalForVehicle({ vin: "VF1RFB00X56789012", fuel: ["diesel"] })).toBeNull();
  });
});

describe("PDF simbolu lint (↗, ⁻¹ u.c.)", () => {
  it("renderētājs vienmēr pārlaiž HTML caur normalizeReportPdfGlyphs", () => {
    const src = readFileSync("lib/report-pdf-server.ts", "utf8");
    expect(src).toMatch(/normalizeReportPdfGlyphs\(/);
  });

  it("PDF HTML ģenerators neizdod ↗ (aizvietots / noņemts avotā)", () => {
    const src = readFileSync("lib/client-report-html.ts", "utf8");
    expect(src).not.toContain("↗");
  });

  it("m⁻¹ / cm⁻³ / ↗ / ✓ pēc normalizācijas nepaliek (nav «▯»); ¹ ² ³ paliek", () => {
    const raw =
      "<p>Dūmainības koeficients (m⁻¹): 0,35</p><p>Daļiņas (cm⁻³)</p><p>Skatīt ↗ ✓ m² m³ ¹</p>";
    const out = normalizeReportPdfGlyphs(raw);
    expect(pdfUnsupportedGlyphs(out)).toEqual([]);
    expect(out).toContain("m<sup>-1</sup>");
    expect(out).toContain("m² m³");
  });

  it("CSDD apskates bloks ar dūmainību netur nesaderīgus simbolus", () => {
    const html = normalizeReportPdfGlyphs(
      '<span class="pdf-csdd-tech-bit">Dūmainības koeficients (m⁻¹):</span> 0,35 <span>Atgāzu cietās daļiņas (cm⁻³):</span>',
    );
    expect(pdfUnsupportedGlyphs(html)).toEqual([]);
    expect(typeof buildTechnicalInspectionHistoryTableHtml).toBe("function");
  });
});

describe("Negadījuma neapstrādātais teksts laika joslā (jau salabots 01.-02.12)", () => {
  it("date/currency/value/odometer -> cilvēka teksts; summa un 0 km netiek aprakstā", () => {
    const r = repairRawCcVinDamageDescription(
      "Negadījums: date: 2026-09-01T00:00:00.000000Z; currency: EUR; value: 5068; text: Total Repair (estimate) cost; country: LV; odometer: 0",
    );
    expect(r?.description).toBe("Negadījums · Remonta tāme");
    expect(r?.description).not.toMatch(/EUR|5\s?068|km|currency|T00/);
  });
});
