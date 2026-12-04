import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  emptyB2bCreditWallet,
  grantB2bCredits,
  remainingB2bCredits,
  type B2bCreditWallet,
} from "@/lib/b2b-partner-credits";

const PTR = "ptr_0123456789abcdef";
const VIN = "WVWZZZ1KZAW000001";

const state = vi.hoisted(() => ({
  wallet: null as B2bCreditWallet | null,
  writes: 0,
  authed: true,
  createOrder: vi.fn(),
  findRecent: vi.fn(),
  followups: vi.fn(),
}));

const partner = () => ({
  id: PTR,
  email: "demo@salons.lv",
  phone: "+37120000001",
  contactName: "Jānis",
  companyName: "SIA Demo",
  dealerEnabled: true,
});

vi.mock("@/lib/b2b-partner-auth", () => ({
  resolveActiveB2bPartner: async () => (state.authed ? partner() : null),
}));
vi.mock("@/lib/b2b-partner-vin-dedup", () => ({
  findRecentPartnerVinOrder: (...args: unknown[]) => state.findRecent(...args),
}));
vi.mock("@/lib/b2b-partner-place-vin-order", () => ({
  createPartnerCreditVinOrder: state.createOrder,
  schedulePartnerCreditVinOrderFollowups: state.followups,
}));
vi.mock("@/lib/b2b-partner-credit-store", () => ({
  updateB2bCreditWallet: async <R>(
    _id: string,
    fn: (w: B2bCreditWallet) => Promise<{ wallet?: B2bCreditWallet; value: R }> | { wallet?: B2bCreditWallet; value: R },
  ) => {
    const r = await fn(state.wallet!);
    if (r.wallet) {
      state.wallet = r.wallet;
      state.writes += 1;
    }
    return r.value;
  },
}));

function orderRequest(over: Record<string, unknown> = {}): Request {
  return new Request("http://localhost/api/partner/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": "ord_test_key_01" },
    body: JSON.stringify({
      vin: VIN,
      plan: "business",
      auditPurpose: "client",
      listingUrl: "",
      ...over,
    }),
  });
}

describe("POST /api/partner/orders", () => {
  const now = new Date("2026-09-14T10:00:00.000Z");

  beforeEach(() => {
    state.authed = true;
    state.wallet = grantB2bCredits(emptyB2bCreditWallet(), "business", 2, now);
    state.writes = 0;
    state.findRecent.mockResolvedValue(null);
    state.createOrder.mockReset();
    state.followups.mockReset();
    state.createOrder.mockResolvedValue({ ok: true, orderId: "ord_test00000001", dealerQueued: false });
  });

  it("samazina business kredītu par 1 un izveido pasūtījumu", async () => {
    const { POST } = await import("@/app/api/partner/orders/route");
    const before = remainingB2bCredits(state.wallet!.lots, now).business;
    const res = await POST(orderRequest());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; queued: boolean; orderId: string };
    expect(body.ok).toBe(true);
    expect(body.queued).toBe(true);
    expect(body.orderId).toBe("ord_test00000001");
    expect(remainingB2bCredits(state.wallet!.lots, now).business).toBe(before - 1);
    expect(state.createOrder).toHaveBeenCalledTimes(1);
    expect(state.writes).toBeGreaterThanOrEqual(1);
  });

  it("bez kredītiem -> 402 no_credits", async () => {
    state.wallet = emptyB2bCreditWallet();
    const { POST } = await import("@/app/api/partner/orders/route");
    const res = await POST(orderRequest());
    expect(res.status).toBe(402);
    expect(((await res.json()) as { error: string }).error).toBe("no_credits");
    expect(state.createOrder).not.toHaveBeenCalled();
  });

  it("ja rinda neizdodas, atjauno kredītu uz to pašu lot", async () => {
    state.createOrder.mockResolvedValueOnce({ ok: false, error: "queue_failed" });
    const { POST } = await import("@/app/api/partner/orders/route");
    const before = remainingB2bCredits(state.wallet!.lots, now).business;
    const res = await POST(orderRequest({ "Idempotency-Key": "ord_restore_key1" }));
    expect(res.status).toBe(500);
    expect(((await res.json()) as { error: string }).error).toBe("queue_failed");
    expect(remainingB2bCredits(state.wallet!.lots, now).business).toBe(before);
  });

  it("bez partnera sesijas -> 401", async () => {
    state.authed = false;
    const { POST } = await import("@/app/api/partner/orders/route");
    const res = await POST(orderRequest());
    expect(res.status).toBe(401);
  });
});