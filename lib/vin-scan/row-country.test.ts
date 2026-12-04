import { describe, expect, it } from "vitest";
import {
  isManufactureCountrySource,
  vinScanRowManufactureCountry,
  vinScanRowRegistrationCountry,
} from "@/lib/vin-scan/row-country";

describe("vin scan row country", () => {
  it("treats vin_decode as manufacture-only", () => {
    expect(isManufactureCountrySource("vin_decode")).toBe(true);
    expect(isManufactureCountrySource("csdd")).toBe(false);
  });

  it("hides registration country on WMI row", () => {
    const row = { id: "vin_decode", flags: { registrationCountry: "de", manufactureCountry: "DE" } };
    expect(vinScanRowRegistrationCountry(row)).toBe("");
    expect(vinScanRowManufactureCountry(row)).toBe("DE");
  });

  it("uses registration country on normal sources", () => {
    const row = { id: "csdd", flags: { registrationCountry: "lv" } };
    expect(vinScanRowRegistrationCountry(row)).toBe("LV");
    expect(vinScanRowManufactureCountry(row)).toBe("");
  });

  it("legacy snapshots store manufacture in registrationCountry", () => {
    const row = { id: "vin_decode", flags: { registrationCountry: "us" } };
    expect(vinScanRowManufactureCountry(row)).toBe("US");
  });
});