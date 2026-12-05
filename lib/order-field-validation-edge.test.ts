import { describe, expect, it } from "vitest";
import {
  getVinOrPlateErrorKind,
  isOutvinApiVin,
  isPlaceholderVin,
  normalizePlateNumber,
  vinOrPlateErrorMessage,
} from "@/lib/order-field-validation";

const TEST_VIN = "1HGCM82633A004352";

describe("isOutvinApiVin / isPlaceholderVin", () => {
  it("Outvin pattern", () => {
    expect(isOutvinApiVin(TEST_VIN)).toBe(true);
    expect(isOutvinApiVin("TESTVIN0000000000I")).toBe(false);
  });

  it("placeholder VIN", () => {
    expect(isPlaceholderVin("AAAAAAAAAAAAAAAAA")).toBe(true);
    expect(isPlaceholderVin("ABC00000000000000")).toBe(true);
    expect(isPlaceholderVin(TEST_VIN)).toBe(false);
    expect(isPlaceholderVin("")).toBe(true);
  });
});

describe("getVinOrPlateErrorKind", () => {
  const msgs = { vinLength: "17 zīmes", vin: "nederīgs" };

  it("tukšs, pilns VIN, 12-16, nederīgs", () => {
    expect(getVinOrPlateErrorKind("")).toBe("empty");
    expect(getVinOrPlateErrorKind(TEST_VIN)).toBeNull();
    expect(getVinOrPlateErrorKind("KG982")).toBeNull();
    expect(getVinOrPlateErrorKind("TESTVIN000000000")).toBe("vinLength");
    expect(getVinOrPlateErrorKind("!!!")).toBe("vin");
  });

  it("vinOrPlateErrorMessage", () => {
    expect(vinOrPlateErrorMessage(TEST_VIN, msgs)).toBeNull();
    expect(vinOrPlateErrorMessage("TESTVIN000000000", msgs)).toBe("17 zīmes");
  });
});

describe("normalizePlateNumber", () => {
  it("noņem atstarpes un defises", () => {
    expect(normalizePlateNumber("ab-1234")).toBe("AB1234");
    expect(normalizePlateNumber(" kg 982 ")).toBe("KG982");
  });
});