import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildPartnerOrderNotes } from "@/lib/b2b-partner-orders";
import { buildB2bWalletOrderNoteParts } from "@/lib/b2b-wallet";
import type { DealerDataJob } from "@/lib/dealer-data-job-types";

const ORDER_ID = "manual_order_testraw01";

const state = vi.hoisted(() => ({
  partnerId: "ptr_0123456789abcdef",
  job: null as DealerDataJob | null,
  refund: vi.fn(),
}));

const PTR = "ptr_0123456789abcdef";
const OTHER = "ptr_ffffffffffffffff";

const partner = () => ({
  id: PTR,
  email: "demo@salons.lv",
  phone: "+37120000001",
  contactName: "Jānis",
  companyName: "SIA Demo",
});

function draftNotes(partnerId: string): string {
  return buildPartnerOrderNotes({
    plan: "dealer",
    partnerId,
    lotId: "lot_wallet_raw",
    companyName: "SIA Demo",
    extraParts: buildB2bWalletOrderNoteParts({
      txnId: "wtx_testraw00001",
      product: "dealer_raw",
      priceCents: 1900,
    }),
  });
}

vi.mock("@/lib/b2b-partner-auth", () => ({ resolveActiveB2bPartner: async () => partner() }));
vi.mock("@/lib/b2b-wallet-refund", () => ({
  refundB2bWalletOrderIfNoData: (...args: unknown[]) => state.refund(...args),
}));
vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: (s: string) => /^[A-Za-z0-9_-]{4,200}$/.test(s),
  readOrderDraft: async () => ({
    orderEdits: { vin: "WVWZZZ1KZAW000001", notes: draftNotes(state.partnerId) },
    workspace: { sourceBlocks: { auto_records: { oneautoIngest: null } } },
  }),
}));
vi.mock("@/lib/dealer-data-job-store", () => ({
  readDealerDataJob: async () => state.job,
}));

describe("GET /api/partner/wallet/raw/[orderId]", () => {
  beforeEach(() => {
    state.partnerId = PTR;
    state.refund.mockReset();
    state.refund.mockResolvedValue({ refunded: true, amountCents: 1900, partnerId: PTR });
    state.job = {
      sessionId: ORDER_ID,
      vin: "WVWZZZ1KZAW000001",
      status: "no_data",
      attempts: 1,
      createdAt: "2026-09-01T00:00:00.000Z",
      updatedAt: "2026-09-01T00:00:00.000Z",
      refund: { at: "2026-09-02T00:00:00.000Z", amountCents: 1900, stripeRefundId: "wallet_wtx_testraw00001", by: "auto", reason: "dealer_data_no_data_wallet", kind: "wallet" },
    };
  });

  it("status no_data bez refund ieraksta izsauc automātisko maka atmaksu", async () => {
    state.job = { ...state.job!, refund: undefined };
    const { GET } = await import("@/app/api/partner/wallet/raw/[orderId]/route");
    const res = await GET(new Request("http://localhost"), { params: Promise.resolve({ orderId: ORDER_ID }) });
    expect(res.status).toBe(200);
    expect(state.refund).toHaveBeenCalledWith(ORDER_ID);
  });

  it("sveša partnera piezīmes -> 404", async () => {
    state.partnerId = OTHER;
    state.refund.mockResolvedValue({ refunded: false, reason: "not_wallet" });
    const { GET } = await import("@/app/api/partner/wallet/raw/[orderId]/route");
    const res = await GET(new Request("http://localhost"), { params: Promise.resolve({ orderId: ORDER_ID }) });
    expect(res.status).toBe(404);
    expect(state.refund).not.toHaveBeenCalled();
  });
});