import { describe, expect, it } from "vitest";

import { irissPdDisplayValue } from "@/lib/iriss-piedavajumi-display";

describe("iriss-piedavajumi-display", () => {
  it("tulko zināmos vārdus", () => {
    expect(irissPdDisplayValue("Available")).toBe("Ir");
    expect(irissPdDisplayValue("automatic")).toBe("Automātiskā");
  });

  it("US datums uz LV", () => {
    expect(irissPdDisplayValue("12/21/2020")).toBe("21.12.2020");
  });

  it("nobraukuma grupēšana", () => {
    expect(irissPdDisplayValue("130,129 km")).toBe("130 129 km");
  });

  it("tukšs un nezināms paliek", () => {
    expect(irissPdDisplayValue("")).toBe("");
    expect(irissPdDisplayValue("Mythos Black")).toBe("Mythos Black");
  });
});