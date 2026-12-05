import { describe, expect, it } from "vitest";
import { formatManualOrderPayAmount, parseManualOrderPayAmountToCents } from "@/lib/manual-order-payment";

describe("parseManualOrderPayAmountToCents edge cases", () => {
  it("parses grouped thousands and comma decimals", () => {
    expect(parseManualOrderPayAmountToCents("1 234,56")).toBe(123_456);
    expect(parseManualOrderPayAmountToCents("99")).toBe(9900);
  });

  it("rejects garbage and negative", () => {
    expect(parseManualOrderPayAmountToCents("")).toBeNull();
    expect(parseManualOrderPayAmountToCents("abc")).toBeNull();
    expect(parseManualOrderPayAmountToCents("-10")).toBeNull();
  });

  it("formats cents back to EUR string", () => {
    expect(formatManualOrderPayAmount(12550)).toMatch(/125[,.]50/);
  });
});