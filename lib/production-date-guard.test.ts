import { describe, expect, it } from "vitest";
import {
  plausibleProductionDate,
  productionDateContradictsRecords,
} from "@/lib/production-date-guard";

describe("productionDateContradictsRecords", () => {
  it("gads vēlāks par pirmo reģistrāciju", () => {
    expect(productionDateContradictsRecords("2014", ["01.03.2012"])).toBe(true);
    expect(productionDateContradictsRecords("03.2014", ["15.02.2014"])).toBe(true);
  });

  it("saskaņots periods", () => {
    expect(productionDateContradictsRecords("2012", ["01.03.2012"])).toBe(false);
    expect(productionDateContradictsRecords("12.03.2012", ["15.03.2012"])).toBe(false);
  });

  it("tukšs vai nederīgs ražošanas datums", () => {
    expect(productionDateContradictsRecords("", ["01.03.2012"])).toBe(false);
    expect(productionDateContradictsRecords("9999", ["01.03.2012"])).toBe(false);
  });
});

describe("plausibleProductionDate", () => {
  it("pretrunīgu vērtību izmet", () => {
    expect(plausibleProductionDate("2014", ["2012-01-01"])).toBe("");
    expect(plausibleProductionDate(" 2012 ", ["2012-01-01"])).toBe("2012");
  });
});