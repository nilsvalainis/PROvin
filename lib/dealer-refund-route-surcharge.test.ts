/**
 * Dīlera «datu nav» atmaksas maršruts ar «Steidzami» piemaksu: kādas Stripe atmaksas tiek izveidotas.
 * Stripe, krātuve un pasts aizstāti - nauda netiek aiztikta.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const st = vi.hoisted(() => ({
  refunded: {} as Record<string, number>,
  failPi: "",
  created: [] as { pi: string; amount: number; key: string }[],
  addon: null as null | { sessionId: string; priceCents: number; deadlineIso: string; paidAt: string },
  surcharge: null as null | { status: string; amountCents: number },
  parentCents: 1999,
  job: { sessionId: "cs_live_parent", vin: "WVWZZZ3CZJE123456", status: "no_data", attempts: 1 } as Record<string, unknown>,
  mails: [] as Record<string, unknown>[],
}));
vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => ({ user: "t" }) }));
vi.mock("@/lib/admin-order-draft-store", () => ({ isSafeOrderDraftSessionId: () => true, readOrderDraft: async () => null }));
vi.mock("@/lib/dealer-data-job-store", () => ({
  readDealerDataJob: async () => st.job,
  claimDealerRefundLock: async () => ({ ok: true, job: st.job }),
  releaseDealerRefundLock: async () => undefined,
  upsertDealerDataJob: async () => true,
  writeDealerDataJob: async (j: Record<string, unknown>) => {
    st.job = j;
    return true;
  },
}));
vi.mock("@/lib/email/send-transactional", () => ({
  trySendDealerDataOperatorEmail: async (m: Record<string, unknown>) => {
    st.mails.push(m);
    return true;
  },
}));
vi.mock("@/lib/order-client-marks-store", () => ({ recordDealerSendOnServer: async () => null }));
vi.mock("@/lib/dealer-send-recipient", () => ({
  resolveDealerSendRecipient: async () => ({ ok: true, to: "klients@example.test" }),
  dealerSendRecipientErrorBody: () => ({}),
}));
vi.mock("@/lib/urgent-addon-store", () => ({ readUrgentAddonEntry: async () => (st.addon ? { paid: st.addon } : {}) }));
vi.mock("@/lib/urgent-order-store", () => ({ readUrgentRefundRecord: async () => st.surcharge }));
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        retrieve: async (id: string) => ({
          id,
          payment_status: "paid",
          amount_total: id === "cs_live_parent" ? st.parentCents : 349,
          payment_intent: id === "cs_live_parent" ? "pi_parent" : "pi_addon",
          customer_details: { email: "klients@example.test" },
          metadata: { checkout_line: "dealer" },
        }),
      },
    },
    paymentIntents: { retrieve: async (pi: string) => ({ latest_charge: { amount_refunded: st.refunded[pi] ?? 0 } }) },
    refunds: {
      list: async () => ({ data: [] }),
      create: async (p: { payment_intent: string; amount: number }, o: { idempotencyKey: string }) => {
        if (p.payment_intent === st.failPi) throw new Error("stripe down");
        st.created.push({ pi: p.payment_intent, amount: p.amount, key: o.idempotencyKey });
        st.refunded[p.payment_intent] = (st.refunded[p.payment_intent] ?? 0) + p.amount;
        return { id: `re_${st.created.length}` };
      },
    },
  }),
}));

import { GET, POST } from "@/app/api/admin/dealer-data/refund/route";

const url = "http://localhost/api/admin/dealer-data/refund";
const post = () =>
  POST(
    new Request(url, {
      method: "POST",
      body: JSON.stringify({
        sessionId: "cs_live_parent",
        channel: "email",
        subject: "Datu nav",
        text: "Maksājums ir atmaksāts pilnā apmērā, kā norunāts.",
        lang: "lv",
        customerEmail: "klients@example.test",
      }),
    }),
  );
const shownCents = async () =>
  ((await (await GET(new Request(`${url}?sessionId=cs_live_parent`))).json()) as { amountCents: number }).amountCents;
const amounts = () => st.created.map((c) => [c.pi, c.amount]);
const addon = { sessionId: "cs_live_addon", priceCents: 349, deadlineIso: "2026-12-05T18:10:00.000Z", paidAt: "x" };

beforeEach(() => {
  Object.assign(st, {
    refunded: {},
    failPi: "",
    created: [],
    addon: null,
    surcharge: null,
    parentCents: 1999,
    mails: [],
    job: { sessionId: "cs_live_parent", vin: "WVWZZZ3CZJE123456", status: "no_data", attempts: 1 },
  });
});

describe("atmaksas maršruts", () => {
  it("bez piemaksas - kā līdz šim, ar to pašu idempotences atslēgu", async () => {
    expect(await shownCents()).toBe(1999);
    expect((await post()).status).toBe(200);
    expect(st.created).toEqual([{ pi: "pi_parent", amount: 1999, key: "provin-dealer-refund-cs_live_parent" }]);
    expect(st.mails).toHaveLength(1);
  });
  it("piemaksa atsevišķā maksājumā - atgriež abus; ierakstā un logā kopsumma", async () => {
    st.addon = addon;
    expect(await shownCents()).toBe(2348);
    expect((await post()).status).toBe(200);
    expect(amounts()).toEqual([["pi_addon", 349], ["pi_parent", 1999]]);
    expect(st.job.refund).toMatchObject({ amountCents: 2348 });
  });
  it("piemaksa jau automātiski atmaksāta - tikai atlikums", async () => {
    st.parentCents = 2348;
    st.surcharge = { status: "refunded", amountCents: 349 };
    st.refunded.pi_parent = 349;
    expect((await post()).status).toBe(200);
    expect(amounts()).toEqual([["pi_parent", 1999]]);
  });
  it("pamata atmaksa neizdodas pēc piemaksas - e-pasta nav; atkārtojot piemaksu otrreiz neatgriež", async () => {
    st.addon = addon;
    st.failPi = "pi_parent";
    expect((await post()).status).toBe(502);
    expect(st.mails).toHaveLength(0);
    st.failPi = "";
    expect((await post()).status).toBe(200);
    expect(amounts()).toEqual([["pi_addon", 349], ["pi_parent", 1999]]);
  });
  it("cita daļēja atmaksa - apstājas", async () => {
    st.refunded.pi_parent = 500;
    expect((await post()).status).toBe(409);
    expect(st.created).toHaveLength(0);
  });
});
