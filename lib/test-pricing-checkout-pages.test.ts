import { describe, expect, it } from "vitest";
import {
  isTestPricingModalCheckoutPage,
  testPricingCancelPath,
} from "@/lib/test-pricing-checkout-pages";

describe("isTestPricingModalCheckoutPage", () => {
  it("ļauj zināmos avotus", () => {
    expect(isTestPricingModalCheckoutPage("home-pricing")).toBe(true);
    expect(isTestPricingModalCheckoutPage("test-checkout")).toBe(true);
  });

  it("noraida nezināmu avotu", () => {
    expect(isTestPricingModalCheckoutPage("random-page")).toBe(false);
    expect(isTestPricingModalCheckoutPage("")).toBe(false);
  });
});

describe("testPricingCancelPath", () => {
  it("ved uz lokāli ar atcelts parametru", () => {
    expect(testPricingCancelPath("home-pricing", "lv")).toBe("/lv?atcelts=1");
    expect(testPricingCancelPath("x", "en")).toBe("/en?atcelts=1");
  });
});