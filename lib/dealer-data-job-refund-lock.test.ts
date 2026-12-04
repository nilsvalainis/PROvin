import { describe, expect, it } from "vitest";
import {
  DEALER_REFUND_LOCK_MS,
  decideDealerRefundLock,
} from "@/lib/dealer-data-job-types";

describe("decideDealerRefundLock", () => {
  const now = 1_700_000_000_000;

  it("atļauj, ja nav atmaksas un slēdzene", () => {
    expect(decideDealerRefundLock(null, now)).toEqual({ ok: true });
    expect(decideDealerRefundLock({ refundPendingAt: undefined }, now)).toEqual({ ok: true });
  });

  it("bloķē jau atmaksātu", () => {
    expect(
      decideDealerRefundLock(
        {
          refund: {
            at: "2026-01-01",
            amountCents: 2499,
            stripeRefundId: "re_test",
            by: "admin@test.local",
            reason: "no_data",
          },
        },
        now,
      ),
    ).toEqual({ ok: false, reason: "already_refunded" });
  });

  it("bloķē, kamēr svaiga slēdzene", () => {
    const pendingAt = new Date(now - DEALER_REFUND_LOCK_MS + 1000).toISOString();
    expect(decideDealerRefundLock({ refundPendingAt: pendingAt }, now)).toEqual({
      ok: false,
      reason: "refund_in_progress",
    });
    const old = new Date(now - DEALER_REFUND_LOCK_MS - 1000).toISOString();
    expect(decideDealerRefundLock({ refundPendingAt: old }, now)).toEqual({ ok: true });
  });
});