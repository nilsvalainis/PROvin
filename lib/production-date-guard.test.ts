import { describe, expect, it } from "vitest";
import {
  plausibleProductionDate,
  productionDateContradictsRecords,
} from "@/lib/production-date-guard";

describe("productionDateContradictsRecords", () => {
  it("gads vēlāks par pirmo reģistrāciju ir pretruna", () => {
    expect(productionDateContradictsRecords("2014", ["01.03.2012"])).toBe(true);
  });

  it("mēnesis-gads pirms atsauces nav pretruna", () => {
    expect(productionDateContradictsRecords("03.2012", ["15.06.2013"])).toBe(false);
  });

  it("tukšs ražošanas datums nav pretruna", () => {
    expect(productionDateContradictsRecords("", ["01.01.2010"])).toBe(false);
  });
});

describe("plausibleProductionDate", () => {
  it("izmet pretrunīgu vērtību", () => {
    expect(plausibleProductionDate("2014", ["01.03.2012"])).toBe("");
  });

  it("atstāj pieņemamu vērtību", () => {
    expect(plausibleProductionDate("2011", ["01.03.2012"])).toBe("2011");
  });
});