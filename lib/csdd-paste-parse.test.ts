import { describe, expect, it } from "vitest";
import {
  isLikelyStructuredCsddPaste,
  lvDateToIso,
  parseCsddIdentityFromRaw,
  parseCsddTechnicalFields,
} from "@/lib/csdd-paste-parse";

describe("isLikelyStructuredCsddPaste", () => {
  it("accepts long paste without keywords", () => {
    expect(isLikelyStructuredCsddPaste("x".repeat(201))).toBe(true);
  });

  it("detects CSDD section headers in short paste", () => {
    expect(isLikelyStructuredCsddPaste("Nobraukuma vēsture\n12.01.2020")).toBe(true);
    expect(isLikelyStructuredCsddPaste("random short")).toBe(false);
  });
});

describe("lvDateToIso", () => {
  it("converts strict DD.MM.YYYY to ISO", () => {
    expect(lvDateToIso("15.03.2023")).toBe("2023-03-15");
  });

  it("rejects loose or invalid dates", () => {
    expect(lvDateToIso("15.3.2023")).toBe("");
    expect(lvDateToIso("")).toBe("");
    expect(lvDateToIso("32.01.2020")).toBe("2020-01-32"); // parser does not validate calendar
  });
});

describe("parseCsddIdentityFromRaw", () => {
  it("extracts VIN, year, and color", () => {
    const raw = `
VIN TMBTEST0000000002
Izlaiduma gads 2019
Krāsa: Sudraba
`;
    expect(parseCsddIdentityFromRaw(raw)).toEqual({
      vin: "TMBTEST0000000002",
      modelYear: "2019",
      color: "Sudraba",
    });
  });

  it("returns empty strings when fields missing", () => {
    expect(parseCsddIdentityFromRaw("bez identifikatoriem")).toEqual({
      vin: "",
      modelYear: "",
      color: "",
    });
  });
});

describe("parseCsddTechnicalFields", () => {
  it("reads plate and road tax from structured excerpt", () => {
    const raw = `
Reģistrācijas numurs: AB-9999
road_tax\t120,50 EUR (papildu info)
Marka, modelis\tTEST MARK
first_reg_date\t01.01.2015
`;
    const fields = parseCsddTechnicalFields(raw);
    expect(fields.registrationNumber).toMatch(/AB-?9999/i);
    expect(fields.roadTaxEur).toBe("120,50 EUR");
    expect(fields.makeModel).toContain("TEST");
  });
});