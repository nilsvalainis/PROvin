import { describe, expect, it } from "vitest";
import { readStripeExistingRefund } from "@/lib/stripe-existing-refund";

describe("readStripeExistingRefund", () => {
  it("returns null when charge has no refund", async () => {
    const stripe = {
      paymentIntents: {
        retrieve: async () => ({ latest_charge: { amount_refunded: 0 } }),
      },
      refunds: { list: async () => ({ data: [] }) },
    };
    await expect(readStripeExistingRefund(stripe, "pi_test")).resolves.toBeNull();
  });

  it("reads amount and latest refund metadata", async () => {
    const stripe = {
      paymentIntents: {
        retrieve: async () => ({ latest_charge: { amount_refunded: 2500 } }),
      },
      refunds: {
        list: async () => ({
          data: [
            { id: "re_old", status: "succeeded", created: 100 },
            { id: "re_new", status: "succeeded", created: 200 },
            { id: "re_fail", status: "failed", created: 300 },
          ],
        }),
      },
    };
  const result = await readStripeExistingRefund(stripe, "pi_test");
    expect(result?.amountRefundedCents).toBe(2500);
    expect(result?.refundId).toBe("re_new");
    expect(result?.at).toBe(new Date(200 * 1000).toISOString());
  });

  it("ignores refund list errors when charge amount known", async () => {
    const stripe = {
      paymentIntents: {
        retrieve: async () => ({ latest_charge: { amount_refunded: 100 } }),
      },
      refunds: { list: async () => { throw new Error("network"); } },
    };
    const result = await readStripeExistingRefund(stripe, "pi_test");
    expect(result?.amountRefundedCents).toBe(100);
    expect(result?.refundId).toBeNull();
  });
});