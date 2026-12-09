import { describe, expect, it } from "vitest";
import { isLikelyYearNotOdometerKm, ODOMETER_KM_NUMERIC } from "@/lib/odometer-km-regex";

describe("ODOMETER_KM_NUMERIC", () => {
  const re = new RegExp(`(${ODOMETER_KM_NUMERIC})`, "i");

  it("neapgriež garus skaitļus bez atdalītāja", () => {
    expect(re.exec("123456")?.[1]).toBe("123456");
    expect(re.exec("150000 km")?.[1]).toBe("150000");
  });

  it("ļauj tūkstošu atdalītājus", () => {
    expect(re.exec("281,122")?.[1]).toBe("281,122");
    expect(re.exec("123 456")?.[1]).toBe("123 456");
  });
});

describe("isLikelyYearNotOdometerKm", () => {
  it("gads bez km, ne diapazonā ārpus kalendāra", () => {
    expect(isLikelyYearNotOdometerKm("2023", false)).toBe(true);
    expect(isLikelyYearNotOdometerKm("2023", true)).toBe(false);
    expect(isLikelyYearNotOdometerKm("1776", false)).toBe(false);
  });
});