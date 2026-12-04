import { describe, expect, it } from "vitest";
import {
  guardTestPricingCheckout,
  publicTestPricingPlanIds,
} from "@/lib/test-pricing-checkout-guard";

const FICTION_VIN = "TSTVIN00000000001";

describe("publicTestPricingPlanIds", () => {
  it("neietver paslēpto mini", () => {
    const ids = publicTestPricingPlanIds();
    expect(ids).toContain("premium");
    expect(ids).not.toContain("mini");
  });
});

describe("guardTestPricingCheckout", () => {
  const okBase = {
    planId: "premium",
    sourcePage: "home-pricing",
    withdrawalConsent: true,
  };

  it("pieņem derīgu pieprasījumu", () => {
    const r = guardTestPricingCheckout(okBase);
    expect(r).toEqual({ ok: true, planId: "premium", sourcePage: "home-pricing" });
    void FICTION_VIN;
  });

  it("noraida nepublicētu plānu", () => {
    expect(guardTestPricingCheckout({ ...okBase, planId: "mini" })).toMatchObject({
      ok: false,
      reason: "plan_not_public",
    });
  });

  it("noraida nezināmu avotu", () => {
    expect(guardTestPricingCheckout({ ...okBase, planId: "dealer", sourcePage: "evil" })).toMatchObject({
      ok: false,
      reason: "invalid_source",
    });
  });

  it("prasa atteikuma piekrišanu", () => {
    expect(guardTestPricingCheckout({ ...okBase, withdrawalConsent: false })).toMatchObject({
      ok: false,
      reason: "consent_required",
    });
  });
});