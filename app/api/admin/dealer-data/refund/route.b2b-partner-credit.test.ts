/**
 * B2B partnera kredīta atmaksa adminā (override), kad dīlera dati nav.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildPartnerOrderNotes } from "@/lib/b2b-partner-orders";
import {
  debitB2bCredit,
  emptyB2bCreditWallet,
  grantB2bCredits,
  remainingB2bCredits,
  type B2bCreditWallet,
} from "@/lib/b2b-partner-credits";

const PTR = "ptr_0123456789abcdef";
const SESSION = "manual_order_credov01";

const state = vi.hoisted(() => ({
  wallet: null as B2bCreditWallet | null,
  lotId: "lot_override1",
  jobs: new Map<string, unknown>(),
}));

vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => ({ user: "admin" }) }));
vi.mock("@/lib/b2b-wallet-refund", () => ({
  notifyB2bWalletRefundEmail: vi.fn(),
  refundB2bWalletOrder: vi.fn(),
}));
vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: (s: string) => /^[A-Za-z0-9_-]{4,200}$/.test(s),
  readOrderDraft: async () => ({
    orderEdits: {
      vin: "WVWZZZ1KZAW000001",
      notes: buildPartnerOrderNotes({
        plan: "dealer",
        partnerId: PTR,
        lotId: state.lotId,
        companyName: "SIA Demo",
      }),
    },
  }),
}));
vi.mock("@/lib/dealer-data-job-store", async () => {
  const t = await import("@/lib/dealer-data-job-types");
  const read = async (sid: string) =>
    state.jobs.has(sid) ? (t.normalizeDealerDataJob(state.jobs.get(sid), sid) as import("@/lib/dealer-data-job-types").DealerDataJob) : null;
  return {
    readDealerDataJob: read,
    writeDealerDataJob: async (job: import("@/lib/dealer-data-job-types").DealerDataJob) => {
      state.jobs.set(job.sessionId, job);
      return true;
    },
    upsertDealerDataJob: async () => null,
    claimDealerRefundLock: async () => ({ ok: false, reason: "skip" }),
    releaseDealerRefundLock: async () => {},
  };
});
vi.mock("@/lib/b2b-partner-credit-store", () => ({
  updateB2bCreditWallet: async (_id: string, fn: (w: B2bCreditWallet) => { wallet?: B2bCreditWallet; value: boolean }) => {
    const r = fn(state.wallet!);
    if (r.wallet) state.wallet = r.wallet;
    return r.value;
  },
}));
vi.mock("@/lib/stripe", () => ({ getStripe: () => ({}) }));
vi.mock("@/lib/email/send-transactional", () => ({ trySendDealerDataOperatorEmail: vi.fn() }));

describe("POST /api/admin/dealer-data/refund B2B kredīts", () => {
  const now = new Date("2026-09-14T10:00:00.000Z");

  beforeEach(() => {
    state.jobs.clear();
    let wallet = grantB2bCredits(emptyB2bCreditWallet(), "dealer", 1, now);
    const debit = debitB2bCredit(wallet, "dealer", now);
    if (debit.ok) {
      wallet = debit.wallet;
      state.lotId = debit.lotId;
    }
    state.wallet = wallet;
    state.jobs.set(SESSION, {
      sessionId: SESSION,
      vin: "WVWZZZ1KZAW000001",
      status: "done",
      attempts: 1,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
  });

  it("override atjauno dealer kredītu bez Stripe", async () => {
    const before = remainingB2bCredits(state.wallet!.lots, now).dealer;
    const { POST } = await import("@/app/api/admin/dealer-data/refund/route");
    const res = await POST(
      new Request("http://localhost/api/admin/dealer-data/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: SESSION, override: true, reason: "dealer_data_no_data_credit" }),
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; kind: string };
    expect(body.ok).toBe(true);
    expect(body.kind).toBe("credit");
    expect(remainingB2bCredits(state.wallet!.lots, now).dealer).toBe(before + 1);
  });
});