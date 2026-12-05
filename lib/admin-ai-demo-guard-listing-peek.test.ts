import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getStripeCheckoutSessionMeta = vi.fn();
const getCheckoutSessionDetail = vi.fn();
const getListingPeekById = vi.fn();

vi.mock("@/lib/admin-stripe-cache", () => ({
  getStripeCheckoutSessionMeta: (...a: unknown[]) => getStripeCheckoutSessionMeta(...a),
}));
vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: (...a: unknown[]) => getCheckoutSessionDetail(...a),
}));
vi.mock("@/lib/listing-peek-store", () => ({
  getListingPeekById: (...a: unknown[]) => getListingPeekById(...a),
}));

import { assertAiAllowedForListingPeekAi } from "@/lib/admin-ai-demo-guard";

beforeEach(() => {
  getStripeCheckoutSessionMeta.mockReset();
  getCheckoutSessionDetail.mockReset();
  getListingPeekById.mockReset();
});

describe("assertAiAllowedForListingPeekAi", () => {
  it("ar sessionId delegē uz Stripe pasūtījuma pārbaudi", async () => {
    getStripeCheckoutSessionMeta.mockResolvedValue({ isDemo: false });
    const r = await assertAiAllowedForListingPeekAi({ sessionId: "cs_test_zz999" });
    expect(r.ok).toBe(true);
    expect(getStripeCheckoutSessionMeta).toHaveBeenCalled();
    expect(getListingPeekById).not.toHaveBeenCalled();
  });

  it("ar peekId pārbauda ātro vērtēšanu", async () => {
    getListingPeekById.mockResolvedValue({ id: "peek_zz999" });
    expect((await assertAiAllowedForListingPeekAi({ peekId: "peek_zz999" })).ok).toBe(true);
    getListingPeekById.mockResolvedValue(null);
    expect((await assertAiAllowedForListingPeekAi({ peekId: "missing" })).ok).toBe(false);
    expect((await assertAiAllowedForListingPeekAi({})).ok).toBe(false);
  });
});