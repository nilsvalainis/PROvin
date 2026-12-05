import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";

const upsertRow = vi.fn();

vi.mock("@/lib/stripe", () => ({ getStripe: vi.fn() }));
vi.mock("@/lib/admin-stripe-paid-index", () => ({
  mergePaidIndexAfterStripeRefresh: vi.fn(),
  readStripePaidIndex: vi.fn(),
  shouldRefreshStripePaidIndexInBackground: vi.fn(),
  shouldRefreshStripePaidIndexSync: vi.fn(),
  upsertStripePaidIndexRow: (...a: unknown[]) => upsertRow(...a),
  writeStripePaidIndex: vi.fn(),
}));
vi.mock("@/lib/admin-stripe-cache", () => ({
  getCachedCheckoutSessionDetail: vi.fn(),
  getCachedPaidCheckoutSessions: vi.fn(),
}));
vi.mock("@/lib/admin-manual-orders", () => ({
  getManualOrder: vi.fn(),
  isManualOrderId: vi.fn(() => false),
  listManualOrders: vi.fn(async () => []),
  manualOrderListPaymentStatus: vi.fn(),
}));
vi.mock("@/lib/demo-orders", () => ({
  getDemoConsultationDetail: vi.fn(),
  getDemoConsultationRows: vi.fn(async () => []),
  getDemoOrderDetail: vi.fn(),
  getDemoOrderRows: vi.fn(async () => []),
}));

const { upsertPaidCheckoutSessionFromStripeWithRetry, PAID_CHECKOUT_UPSERT_RETRY_DELAY_MS } = await import(
  "@/lib/admin-orders"
);

function paidSession(): Stripe.Checkout.Session {
  return {
    id: "cs_test_zz999",
    created: 1_700_000_000,
    amount_total: 9999,
    currency: "eur",
    payment_status: "paid",
    metadata: { vin: "ZZ999ZZZZZZZZZZZ9", fulfillment: "audit" },
  } as unknown as Stripe.Checkout.Session;
}

beforeEach(() => {
  upsertRow.mockReset();
  vi.useRealTimers();
});

describe("upsertPaidCheckoutSessionFromStripeWithRetry", () => {
  it("atkārto vienu reizi ar īsu aizturi", async () => {
    vi.useFakeTimers();
    let calls = 0;
    upsertRow.mockImplementation(async () => {
      calls += 1;
      if (calls === 1) throw new Error("blob_conflict");
    });

    const p = upsertPaidCheckoutSessionFromStripeWithRetry(paidSession());
    await vi.advanceTimersByTimeAsync(PAID_CHECKOUT_UPSERT_RETRY_DELAY_MS);
    await p;

    expect(calls).toBe(2);
  });

  it("met kļūdu, ja abi mēģinājumi neizdodas", async () => {
    vi.useFakeTimers();
    upsertRow.mockRejectedValue(new Error("blob_conflict"));

    const p = upsertPaidCheckoutSessionFromStripeWithRetry(paidSession());
    const expectation = expect(p).rejects.toThrow("blob_conflict");
    await vi.runAllTimersAsync();
    await expectation;
    expect(upsertRow).toHaveBeenCalledTimes(2);
  });
});