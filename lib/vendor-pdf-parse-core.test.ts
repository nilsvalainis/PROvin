import { describe, expect, it } from "vitest";

import { parseVendorPdfTarget } from "@/lib/vendor-pdf-parse-core";

describe("vendor-pdf-parse-core parseVendorPdfTarget", () => {
  it("atpazīst LTAB, CC VIN, Finnik, Traficom, CARFAX", () => {
    expect(parseVendorPdfTarget("ltab")).toEqual({
      isLtab: true,
      isCcVin: false,
      isFinnik: false,
      isTraficomFi: false,
      isCarfax: false,
      target: null,
    });
    expect(parseVendorPdfTarget("cc_vin")?.isCcVin).toBe(true);
    expect(parseVendorPdfTarget("finnik")?.isFinnik).toBe(true);
    expect(parseVendorPdfTarget("traficom_fi")?.isTraficomFi).toBe(true);
    expect(parseVendorPdfTarget("carfax")?.isCarfax).toBe(true);
  });

  it("vendor target autodna un carvertical", () => {
    expect(parseVendorPdfTarget("autodna")?.target).toBe("autodna");
    expect(parseVendorPdfTarget("carvertical")?.target).toBe("carvertical");
  });

  it("auto_records un dealer mapē uz dealer", () => {
    expect(parseVendorPdfTarget("auto_records")?.target).toBe("dealer");
    expect(parseVendorPdfTarget("dealer")?.target).toBe("dealer");
  });

  it("nederīgs mērķis atgriež null", () => {
    expect(parseVendorPdfTarget("")).toBeNull();
    expect(parseVendorPdfTarget("unknown_vendor")).toBeNull();
  });
});