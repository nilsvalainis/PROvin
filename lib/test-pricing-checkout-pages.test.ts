import { describe, expect, it } from "vitest";
import {
  isTestPricingModalCheckoutPage,
  testPricingCancelPath,
} from "@/lib/test-pricing-checkout-pages";

describe("isTestPricingModalCheckoutPage", () => {
  it("atļautie avoti", () => {
    expect(isTestPricingModalCheckoutPage("home-pricing")).toBe(true);
    expect(isTestPricingModalCheckoutPage("test-checkout")).toBe(true);
    expect(isTestPricingModalCheckoutPage("test-pricing-5")).toBe(true);
  });

  it("noraida nezināmus", () => {
    expect(isTestPricingModalCheckoutPage("landing-x")).toBe(false);
    expect(isTestPricingModalCheckoutPage("")).toBe(false);
  });
});

describe("testPricingCancelPath", () => {
  it("ved uz /{locale}?atcelts=1", () => {
    expect(testPricingCancelPath("home-pricing", "lv")).toBe("/lv?atcelts=1");
    expect(testPricingCancelPath("test-checkout", "en")).toBe("/en?atcelts=1");
  });
});