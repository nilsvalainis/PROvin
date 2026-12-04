import { describe, expect, it } from "vitest";
import { isDealerHighlightAdminOrder } from "@/lib/admin-customer-identity";

/** B5 (Nils 04.12): «+ Extra» un «Signāli» tikai dīlera datu pasūtījumos - AUDITS / MINI / Business tos nerāda. */
describe("dīlera datu pasūtījuma noteikšana (+ Extra / Signāli vārti)", () => {
  it("dīlera datu pasūtījums - jā", () => {
    expect(isDealerHighlightAdminOrder({ checkoutLine: "dealer", amountTotalCents: 2499 })).toBe(true);
    expect(isDealerHighlightAdminOrder({ checkoutLine: null, amountTotalCents: 2499 })).toBe(true);
  });
  it("AUDITS / MINI / Business - nē", () => {
    expect(isDealerHighlightAdminOrder({ checkoutLine: "audits", amountTotalCents: 9999 })).toBe(false);
    expect(isDealerHighlightAdminOrder({ checkoutLine: "mini", amountTotalCents: 3999 })).toBe(false);
    expect(isDealerHighlightAdminOrder({ checkoutLine: "business", amountTotalCents: 6999 })).toBe(false);
  });
});
