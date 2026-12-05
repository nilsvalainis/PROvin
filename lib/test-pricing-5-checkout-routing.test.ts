import { describe, expect, it } from "vitest";
import { getTp5DealerFootnote } from "@/lib/test-pricing-5-checkout-routing";

describe("getTp5DealerFootnote", () => {
  it("LV noklusējums", () => {
    expect(getTp5DealerFootnote()).toContain("dīleru sistēmām");
    expect(getTp5DealerFootnote("lv")).toContain("dīleru sistēmām");
  });

  it("tulkojumi", () => {
    expect(getTp5DealerFootnote("en")).toMatch(/dealer system/i);
    expect(getTp5DealerFootnote("de")).toMatch(/Händlersystemen/i);
    expect(getTp5DealerFootnote("ru")).toMatch(/дилерских/i);
    expect(getTp5DealerFootnote("fr")).toContain("dīleru sistēmām");
  });
});