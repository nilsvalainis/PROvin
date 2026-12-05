import { describe, expect, it } from "vitest";
import { milesToKmDigits } from "@/lib/carfax-us-report-parse";

describe("milesToKmDigits", () => {
  it("converts grouped US miles string to km digits", () => {
    expect(milesToKmDigits("62,150")).toBe("100021");
  });

  it("returns empty for missing or non-numeric mileage", () => {
    expect(milesToKmDigits("")).toBe("");
    expect(milesToKmDigits("n/a")).toBe("");
  });

  it("rounds statute miles to whole km", () => {
    expect(milesToKmDigits("100")).toBe("161");
    expect(milesToKmDigits("62,150")).toBe("100021");
  });
});