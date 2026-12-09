import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const invalidateSession = vi.fn();
const invalidatePaid = vi.fn();
const invalidateUnpaid = vi.fn();

vi.mock("@/lib/admin-stripe-cache", () => ({
  invalidateStripeSessionCache: (...args: unknown[]) => invalidateSession(...args),
  invalidateStripePaidListCache: () => invalidatePaid(),
}));

vi.mock("@/lib/admin-unpaid-orders", () => ({
  invalidateUnpaidCheckoutListCache: () => invalidateUnpaid(),
}));

describe("stripe checkout admin cache invalidate (SD-006, SD-007)", () => {
  beforeEach(() => {
    invalidateSession.mockClear();
    invalidatePaid.mockClear();
    invalidateUnpaid.mockClear();
  });

  it("clears session, paid list, and unpaid list", async () => {
    const { invalidateAdminOrderCachesAfterStripeCheckout } = await import(
      "@/lib/stripe-checkout-admin-cache-invalidate"
    );
    invalidateAdminOrderCachesAfterStripeCheckout("cs_test_zz999");
    expect(invalidateSession).toHaveBeenCalledWith("cs_test_zz999");
    expect(invalidatePaid).toHaveBeenCalledTimes(1);
    expect(invalidateUnpaid).toHaveBeenCalledTimes(1);
  });

  it("skips session id when empty", async () => {
    const { invalidateAdminOrderCachesAfterStripeCheckout } = await import(
      "@/lib/stripe-checkout-admin-cache-invalidate"
    );
    invalidateAdminOrderCachesAfterStripeCheckout("  ");
    expect(invalidateSession).not.toHaveBeenCalled();
    expect(invalidatePaid).toHaveBeenCalledTimes(1);
    expect(invalidateUnpaid).toHaveBeenCalledTimes(1);
  });
});