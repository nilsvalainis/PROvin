import { describe, expect, it } from "vitest";

import {
  compactCatalogKey,
  normalizeCatalogKey,
  resolveEcarstradeMake,
  resolveEcarstradeMakeFromBrandId,
  resolveEcarstradeModel,
  resolveMakeModelFromBrand,
  splitBrandModel,
} from "@/lib/iriss-listings-ecarstrade-catalog";

describe("iriss-listings-ecarstrade-catalog", () => {
  it("normalizeCatalogKey un compactCatalogKey", () => {
    expect(normalizeCatalogKey("Mercedes-Benz")).toBe("mercedes benz");
    expect(compactCatalogKey("Škoda")).toBe("skoda");
  });

  it("resolveEcarstradeMake atpazīst aliasus", () => {
    const vw = resolveEcarstradeMake("VW");
    expect(vw?.name).toBe("Volkswagen");
    expect(resolveEcarstradeMake("nope-brand-xyz")).toBeNull();
  });

  it("resolveEcarstradeMakeFromBrandId Autobid kartē uz ET marku", () => {
    const mercedes = resolveEcarstradeMakeFromBrandId("271");
    expect(mercedes?.name).toBe("Mercedes");
  });

  it("resolveEcarstradeModel atrod modeli markai", () => {
    const bmw = resolveEcarstradeMake("BMW");
    expect(bmw).not.toBeNull();
    const m3 = resolveEcarstradeModel(bmw!.id, "3 Series");
    expect(m3?.name).toMatch(/3/i);
  });

  it("splitBrandModel un resolveMakeModelFromBrand", () => {
    expect(splitBrandModel("BMW 320d xDrive")).toEqual({ make: "BMW", model: "320d xDrive" });
    const r = resolveMakeModelFromBrand("Volkswagen Golf 1.4 TSI");
    expect(r.make?.name).toBe("Volkswagen");
    expect(r.modelText.length).toBeGreaterThan(0);
  });
});