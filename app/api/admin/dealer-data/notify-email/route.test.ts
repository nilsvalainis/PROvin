/** Nils 29.11: atkārtots «Datu nav» e-pasts ar signāliem atzīmē esošo atmaksu (dublikāta novēršana). */
/* eslint-disable @typescript-eslint/no-unused-vars -- vitest mock signatūras */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  job: null as Record<string, unknown> | null,
  upsert: vi.fn(async (_sid: string, _patch: unknown) => null),
  sendMail: vi.fn(async (_o: unknown) => true),
}));

vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => ({ user: "admin" }) }));
vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: () => true,
  readOrderDraft: async () => null,
}));
vi.mock("@/lib/admin-orders", () => ({
  getCheckoutSessionDetail: async () => ({ customerEmail: "k@example.com", vin: "WBA5R1C0XLFH42873", notes: "" }),
}));
vi.mock("@/lib/admin-notify-client-eligibility", () => ({ canNotifyClientOrder: () => true }));
vi.mock("@/lib/dealer-data-client-email", () => ({ isB2bDealerReadyEmailOrder: () => false }));
vi.mock("@/lib/email/send-transactional", () => ({ trySendDealerDataOperatorEmail: h.sendMail }));
vi.mock("@/lib/order-client-marks-store", () => ({ recordDealerSendOnServer: async () => null }));
vi.mock("@/lib/dealer-send-recipient", () => ({
  resolveDealerSendRecipient: async () => ({ ok: true, to: "k@example.com" }),
  dealerSendRecipientErrorBody: () => ({}),
}));
vi.mock("@/lib/dealer-data-job-store", () => ({
  readDealerDataJob: async () => h.job,
  upsertDealerDataJob: h.upsert,
}));

import { POST } from "@/app/api/admin/dealer-data/notify-email/route";

const req = (b: Record<string, unknown>) =>
  new Request("http://x/api/admin/dealer-data/notify-email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId: "cs_x", subject: "S", text: "T", situation: "no_data", ...b }),
  });

const refund = { at: "a", amountCents: 1749, stripeRefundId: "re_1", by: "admin", reason: "x", kind: "stripe" };

beforeEach(() => {
  h.upsert.mockClear();
  h.sendMail.mockClear();
  h.sendMail.mockResolvedValue(true);
  h.job = { sessionId: "cs_x", vin: "WBA5R1C0XLFH42873", refund };
});

describe("notify-email signālu atzīme", () => {
  it("ar signāliem + esoša atmaksa -> atzīme", async () => {
    expect((await POST(req({ signalsIncluded: true }))).status).toBe(200);
    expect(h.upsert).toHaveBeenCalledTimes(1);
    expect(h.upsert.mock.calls[0]![1]).toMatchObject({ refund: { stripeRefundId: "re_1", signalsChannel: "email" } });
  });

  it("bez signāliem / bez atmaksas / e-pasts neaizgāja -> nekādas atzīmes", async () => {
    await POST(req({}));
    h.job = { sessionId: "cs_x", vin: "V" };
    await POST(req({ signalsIncluded: true }));
    h.job = { sessionId: "cs_x", vin: "V", refund };
    h.sendMail.mockResolvedValue(false);
    expect((await POST(req({ signalsIncluded: true }))).status).toBe(502);
    expect(h.upsert).not.toHaveBeenCalled();
  });
});

describe("notify-email: «datu nav / atcelts» B2C tikai pēc atmaksas (Nils 29.11)", () => {
  it("cs_ bez atmaksas ieraksta -> 409 refund_not_done, e-pasts neaiziet", async () => {
    h.job = { sessionId: "cs_x", vin: "V" };
    for (const situation of ["no_data", "cancelled"]) {
      const res = await POST(req({ situation }));
      expect(res.status).toBe(409);
      expect(((await res.json()) as { error: string }).error).toBe("refund_not_done");
    }
    h.job = null;
    expect((await POST(req({}))).status).toBe(409);
    expect(h.sendMail).not.toHaveBeenCalled();
  });

  it("ar atmaksas ierakstu -> sūta; «Dati gatavi» un B2B nav skarti", async () => {
    expect((await POST(req({}))).status).toBe(200);
    h.job = null;
    expect((await POST(req({ situation: "ready" }))).status).toBe(200);
    expect((await POST(req({ sessionId: "manual_order_1" }))).status).toBe(200);
    expect(h.sendMail).toHaveBeenCalledTimes(3);
  });
});
