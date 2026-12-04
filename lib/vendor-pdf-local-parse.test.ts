import { describe, expect, it } from "vitest";
import {
  detectVendorPdfStructure,
  parseVendorPdfLocal,
  vendorLocalParseHasData,
} from "@/lib/vendor-pdf-local-parse";

describe("detectVendorPdfStructure", () => {
  it("matches AutoDNA markers", () => {
    const m = detectVendorPdfStructure("autodna", "TRANSPORTLĪDZEKĻA VĒSTURE\nOdometra rādījums 10 km");
    expect(m.matched).toBe(true);
    expect(m.markers).toContain("transportlidzekla_vesture");
  });

  it("matches CarVertical markers with fictional VIN", () => {
    const text = "VIN numurs: JH4KA8260MC000001\nOdometra rādījumu ieraksti\n01.2020. 12 km\ncarVertical";
    const m = detectVendorPdfStructure("carvertical", text);
    expect(m.matched).toBe(true);
    expect(m.markers).toContain("vin_numurs");
    expect(m.markers).toContain("odometra_zurnals");
  });

  it("matches LTAB markers", () => {
    const m = detectVendorPdfStructure("ltab", "Negadījumu skaits: 0\nReģistrācijas numurs: AB-0001");
    expect(m.matched).toBe(true);
    expect(m.markers).toContain("negadijumu_skaits");
  });

  it("returns unmatched for unknown target", () => {
    expect(detectVendorPdfStructure("other" as "autodna", "anything")).toEqual({
      matched: false,
      markers: [],
    });
  });
});

describe("parseVendorPdfLocal", () => {
  it("returns empty mileage for blank CarVertical text without throwing", () => {
    const r = parseVendorPdfLocal("carvertical", "   ");
    expect(r.serviceHistory).toEqual([]);
    expect(r.meta.charCount).toBe(0);
    expect(vendorLocalParseHasData(r)).toBe(false);
  });

  it("extracts odometer from minimal CarVertical MM.YYYY block", () => {
    const text = `VIN numurs: JH4KA8260MC000001
Odometra rādījumu ieraksti
06.2022. 55 000 km`;
    const r = parseVendorPdfLocal("carvertical", text);
    expect(r.serviceHistory.some((row) => row.odometer === "55000")).toBe(true);
    expect(vendorLocalParseHasData(r)).toBe(true);
  });
});