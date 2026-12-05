import { describe, expect, it } from "vitest";

import {
  isSingleVehicleListingUrl,
  isWildcardCriterion,
  mapEcarstradeColor,
  mapEcarstradeDrive,
  mapEngineCc,
  mapVat,
  parseAuto1Manufacturers,
  parseAutobidCarlistManufacturerModel,
  parseMobileDeColonRange,
  parseOpenlaneMakesModels,
  parseZeroUnboundedRange,
  resolveMakeFromAutobidBrandId,
  resolveMakeFromMobileMs,
} from "@/lib/iriss-listings-ecarstrade-criteria";

describe("iriss-listings-ecarstrade-criteria", () => {
  it("isWildcardCriterion neatpazīst automatic kā all", () => {
    expect(isWildcardCriterion("all")).toBe(true);
    expect(isWildcardCriterion("automatic")).toBe(false);
  });

  it("mapEcarstradeColor un drive", () => {
    expect(mapEcarstradeColor("Metallic Grey")).toBe("Grey");
    expect(mapEcarstradeColor("all")).toBeNull();
    expect(mapEcarstradeDrive("quattro")).toBe("awd");
    expect(mapEcarstradeDrive("front wheel drive")).toBe("fwd");
  });

  it("mapEngineCc no litriem un cm3", () => {
    expect(mapEngineCc("2.0")).toBe(2000);
    expect(mapEngineCc("1998 cm3")).toBe(1998);
    expect(mapEngineCc("")).toBeNull();
    expect(mapEngineCc("99")).toBeNull();
  });

  it("mapVat", () => {
    expect(mapVat("margin scheme")).toBe("not_reclaimable");
    expect(mapVat("reclaimable VAT")).toBe("reclaimable");
    expect(mapVat("")).toBeNull();
  });

  it("resolveMakeFromAutobidBrandId", () => {
    expect(resolveMakeFromAutobidBrandId("10")).toBe("Audi");
    expect(resolveMakeFromAutobidBrandId("999")).toBeNull();
  });

  it("parseAuto1Manufacturers saglabā make|model", () => {
    expect(parseAuto1Manufacturers("BMW|320;Audi|A4")).toEqual([
      { make: "BMW", model: "320" },
      { make: "Audi", model: "A4" },
    ]);
  });

  it("parseOpenlaneMakesModels un Autobid manufacturer", () => {
    expect(parseOpenlaneMakesModels("BMW,320|Audi,A4")).toEqual([
      { make: "BMW", model: "320" },
      { make: "Audi", model: "A4" },
    ]);
    expect(parseAutobidCarlistManufacturerModel("10;320")).toEqual([{ make: "Audi", model: "320" }]);
  });

  it("parseZeroUnboundedRange un mobile.de kolona", () => {
    expect(parseZeroUnboundedRange("2015,2020")).toEqual({ from: 2015, to: 2020 });
    expect(parseZeroUnboundedRange("0,50000")).toEqual({ from: null, to: 50000 });
    expect(parseMobileDeColonRange("2018:")).toEqual({ from: 2018, to: null });
    expect(parseMobileDeColonRange("2018")).toEqual({ from: 2018, to: null });
  });

  it("resolveMakeFromMobileMs izlaiž kemperus", () => {
    expect(resolveMakeFromMobileMs("1900;10;;A4")).toMatchObject({ make: "Audi", model: "A4" });
    expect(resolveMakeFromMobileMs("20700;1;;Wohnmobil Evado")).toEqual({ make: null, model: "", modelId: "" });
  });

  it("isSingleVehicleListingUrl", () => {
    expect(isSingleVehicleListingUrl("https://www.auto1.com/en/app/offer/details.html?id=12345")).toBe(true);
    expect(
      isSingleVehicleListingUrl("https://www.auto1.com/en/app/merchant/cars?manufacturers=BMW|320&id=1"),
    ).toBe(false);
    expect(isSingleVehicleListingUrl("not-a-url")).toBe(false);
  });
});