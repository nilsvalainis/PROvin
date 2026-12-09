import { describe, expect, it } from "vitest";
import { irissListingVehicleMatchesQuery, irissScanRecordMatchesQuery } from "@/lib/iriss-admin-list-search";

describe("irissListingVehicleMatchesQuery", () => {
  const base = {
    title: "Volkswagen Golf",
    manufacturer: "VW",
    year: "2019",
    location: "DE",
    vin: "WVWZZZ1JZ3W386752",
    stockNumber: "STK99",
    orderBrandModels: ["Golf VII"],
    linkedOrderText: "Anna Bērziņa Golf balta",
    platformLabel: "Auto1",
  };

  it("garumzīmes, vairāki vārdi, daļējs VIN", () => {
    expect(irissListingVehicleMatchesQuery(base, "anna golf")).toBe(true);
    expect(irissListingVehicleMatchesQuery(base, "berzina")).toBe(true);
    expect(irissListingVehicleMatchesQuery(base, "386752")).toBe(true);
    expect(irissListingVehicleMatchesQuery(base, "auto1")).toBe(true);
  });
});

describe("irissScanRecordMatchesQuery", () => {
  it("marka bez garumzīmēm un VIN daļa", () => {
    const rec = { brandModel: "Škoda Kodiaq", vin: "TMBZZZ5FZMD012345" };
    expect(irissScanRecordMatchesQuery(rec, "skoda")).toBe(true);
    expect(irissScanRecordMatchesQuery(rec, "kodiaq md012")).toBe(true);
  });
});