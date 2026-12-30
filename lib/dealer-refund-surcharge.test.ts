import { describe, expect, it } from "vitest";
import { planDealerRefund } from "@/lib/dealer-refund-surcharge";

const none = { parentRefundedCents: 0, autoSurchargeCents: 0, addon: null };

describe("dīlera «datu nav»: atgriež visu samaksāto, neko divreiz", () => {
  it("bez piemaksas un ar piemaksu tajā pašā maksājumā - visa summa", () => {
    expect(planDealerRefund({ ...none, parentCents: 1999 })).toEqual({ kind: "refund", parentCents: 1999, addonCents: 0, totalCents: 1999 });
    expect(planDealerRefund({ ...none, parentCents: 2348 })).toMatchObject({ parentCents: 2348, totalCents: 2348 });
  });
  it("piemaksa jau automātiski atmaksāta - tikai atlikums", () => {
    expect(planDealerRefund({ parentCents: 2348, parentRefundedCents: 349, autoSurchargeCents: 349, addon: null })).toEqual({
      kind: "refund",
      parentCents: 1999,
      addonCents: 0,
      totalCents: 2348,
    });
  });
  it("piemaksa atsevišķā maksājumā - abi; jau atgriezto neskar", () => {
    const addon = { priceCents: 349, refundedCents: 0 };
    expect(planDealerRefund({ ...none, parentCents: 1999, addon })).toEqual({ kind: "refund", parentCents: 1999, addonCents: 349, totalCents: 2348 });
    expect(planDealerRefund({ ...none, parentCents: 1999, autoSurchargeCents: 349, addon: { ...addon, refundedCents: 349 } })).toMatchObject({
      parentCents: 1999,
      addonCents: 0,
    });
    // Pamats atmaksāts Stripe pārvaldē, piemaksa vēl ne.
    expect(planDealerRefund({ ...none, parentCents: 1999, parentRefundedCents: 1999, addon })).toMatchObject({ parentCents: 0, addonCents: 349 });
  });
  it("cita daļēja atmaksa - apstājas; viss atmaksāts - full", () => {
    expect(planDealerRefund({ ...none, parentCents: 2348, parentRefundedCents: 500 })).toEqual({ kind: "partial", refundedCents: 500 });
    expect(planDealerRefund({ parentCents: 2348, parentRefundedCents: 500, autoSurchargeCents: 349, addon: null }).kind).toBe("partial");
    expect(planDealerRefund({ ...none, parentCents: 1999, addon: { priceCents: 349, refundedCents: 100 } }).kind).toBe("partial");
    expect(planDealerRefund({ ...none, parentCents: 1999, parentRefundedCents: 1999, addon: { priceCents: 349, refundedCents: 349 } })).toEqual({
      kind: "full",
      totalCents: 2348,
    });
  });
});
