import { describe, expect, it } from "vitest";
import { guardTestPricingCheckout, publicTestPricingPlanIds } from "@/lib/test-pricing-checkout-guard";

describe("publicTestPricingPlanIds", () => {
  it("atgriež tikai publiski pārdodamos plānus", () => {
    const ids = publicTestPricingPlanIds();
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).not.toContain("mini");
    expect(ids).toContain("premium");
  });
});

describe("guardTestPricingCheckout", () => {
  const okBase = {
    planId: "premium",
    sourcePage: "home-pricing",
    withdrawalConsent: true,
  };

  it("derīga ievade", () => {
    const r = guardTestPricingCheckout(okBase);
    expect(r).toEqual({ ok: true, planId: "premium", sourcePage: "home-pricing" });
  });

  it("noraida nederīgu plānu", () => {
    expect(guardTestPricingCheckout({ ...okBase, planId: "nezināms" })).toEqual({
      ok: false,
      status: 400,
      reason: "invalid_plan",
    });
  });

  it("noraida nepublisku plānu", () => {
    expect(guardTestPricingCheckout({ ...okBase, planId: "mini" })).toEqual({
      ok: false,
      status: 404,
      reason: "plan_not_public",
    });
  });

  it("noraida nezināmu avota lapu", () => {
    expect(guardTestPricingCheckout({ ...okBase, sourcePage: "landing-x" })).toEqual({
      ok: false,
      status: 400,
      reason: "invalid_source",
    });
  });

  it("bez atteikuma tiesību piekrišanas", () => {
    expect(guardTestPricingCheckout({ ...okBase, withdrawalConsent: false })).toEqual({
      ok: false,
      status: 400,
      reason: "consent_required",
    });
    expect(guardTestPricingCheckout({ ...okBase, withdrawalConsent: "true" })).toEqual({
      ok: false,
      status: 400,
      reason: "consent_required",
    });
  });
});