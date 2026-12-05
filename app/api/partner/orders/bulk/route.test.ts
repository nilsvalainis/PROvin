import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  emptyB2bCreditWallet,
  grantB2bCredits,
  remainingB2bCredits,
  type B2bCreditWallet,
} from "@/lib/b2b-partner-credits";
const PTR = "ptr_0123456789abcdef";
const VIN_A = "WVWZZZ1KZAW000001";
const VIN_B = "WVWZZZ1JZXW000001";

const state = vi.hoisted(() => ({
  wallet: null as B2bCreditWallet | null,
  already: new Map<string, { id: string; created: number; reportReady: boolean }>(),
  createOrder: vi.fn(),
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

vi.mock("@/lib/b2b-partner-auth", () => ({ resolveActiveB2bPartner: async () => partner() }));
vi.mock("@/lib/b2b-partner-vin-dedup", () => ({
  findPartnerVinOrdersMap: async () => state.already,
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
    if (r.wallet) state.wallet = r.wallet;
    return r.value;
  },
}));

function bulkBody(items: { vin: string; auditPurpose?: string; reorder?: boolean }[], plan = "business") {
  return {
    plan,
    items: items.map((item) => ({ auditPurpose: "client", ...item })),
  };
}

function bulkRequest(body: Record<string, unknown>, key = "bulk_route_key01"): Request {
  return new Request("http://localhost/api/partner/orders/bulk", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(body),
  });
}

describe("POST /api/partner/orders/bulk", () => {
  const now = new Date("2026-09-14T10:00:00.000Z");

  beforeEach(() => {
    state.wallet = grantB2bCredits(emptyB2bCreditWallet(), "business", 5, now);
    state.already = new Map();
    state.createOrder.mockReset();
    state.followups.mockReset();
    state.createOrder.mockImplementation(async ({ vin }: { vin: string }) => ({
      ok: true,
      orderId: `ord_${vin.slice(-6)}`,
      dealerQueued: false,
    }));
  });

  it("noraida dublikātu VIN vienā pieprasījumā", async () => {
    const { POST } = await import("@/app/api/partner/orders/bulk/route");
    const res = await POST(bulkRequest(bulkBody([{ vin: VIN_A }, { vin: VIN_A }])));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("items");
    expect(state.createOrder).not.toHaveBeenCalled();
  });

  it("bez kredītiem -> 402 ar have un need", async () => {
    state.wallet = emptyB2bCreditWallet();
    const { POST } = await import("@/app/api/partner/orders/bulk/route");
    const res = await POST(bulkRequest(bulkBody([{ vin: VIN_A }, { vin: VIN_B }])));
    expect(res.status).toBe(402);
    const body = (await res.json()) as { error: string; have: number; need: number };
    expect(body.error).toBe("no_credits");
    expect(body.need).toBeGreaterThan(body.have);
  });

  it("debeta tikai jaunos VIN, jau pasūtītos neiekasē atkārtoti", async () => {
    state.already.set(VIN_A, { id: "ord_existing1", created: 1_700_000_000, reportReady: true });
    const { POST } = await import("@/app/api/partner/orders/bulk/route");
    const before = remainingB2bCredits(state.wallet!.lots, now).business;
    const res = await POST(bulkRequest(bulkBody([{ vin: VIN_A }, { vin: VIN_B }]), "bulk_dedupe_k1"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; accepted: unknown[]; failed: unknown[] };
    expect(body.ok).toBe(true);
    expect(body.accepted).toHaveLength(1);
    expect(body.failed).toHaveLength(0);
    expect(remainingB2bCredits(state.wallet!.lots, now).business).toBe(before - 1);
    expect(state.createOrder).toHaveBeenCalledTimes(1);
    expect(state.createOrder.mock.calls[0]?.[0]?.vin).toBe(VIN_B);
  });

  it("ja viens pasūtījums neizdodas, atgriež kredītu šim VIN", async () => {
    state.createOrder.mockImplementation(async ({ vin }: { vin: string }) =>
      vin === VIN_B ? { ok: false, error: "queue_failed" } : { ok: true, orderId: "ord_ok01", dealerQueued: false },
    );
    const { POST } = await import("@/app/api/partner/orders/bulk/route");
    const before = remainingB2bCredits(state.wallet!.lots, now).business;
    const res = await POST(bulkRequest(bulkBody([{ vin: VIN_A }, { vin: VIN_B }]), "bulk_fail_restore"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { accepted: { vin: string }[]; failed: { vin: string; error: string }[] };
    expect(body.accepted).toHaveLength(1);
    expect(body.failed[0]).toMatchObject({ vin: VIN_B, error: "queue_failed" });
    expect(remainingB2bCredits(state.wallet!.lots, now).business).toBe(before - 1);
  });
});