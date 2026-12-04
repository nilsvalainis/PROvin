import { describe, expect, it } from "vitest";
import { maskThanksCheckoutSessionId } from "@/lib/thanks-display";

describe("maskThanksCheckoutSessionId", () => {
  it("masks long Stripe session ids", () => {
    const id = "cs_test_a1b2c3d4e5f6g7h8i9j0";
    expect(maskThanksCheckoutSessionId(id)).toBe("cs_test_a1...i9j0");
  });

  it("leaves short values unchanged", () => {
    expect(maskThanksCheckoutSessionId("cs_short")).toBe("cs_short");
  });
});