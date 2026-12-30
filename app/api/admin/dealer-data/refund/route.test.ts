/**
 * Nils 26.11: dīlera datu atmaksa tikai no loga ar Nila apstiprināto tekstu.
 * - bez teksta atmaksas nav;
 * - aiziet tieši rediģētais teksts;
 * - Stripe kļūda -> e-pastu nesūta;
 * - dubulta atmaksa nav iespējama.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DealerDataJob } from "@/lib/dealer-data-job-types";

const h = vi.hoisted(() => ({
  jobs: new Map<string, unknown>(),
  refundsCreate: vi.fn(),
  piRetrieve: vi.fn(),
  refundsList: vi.fn(),
  sendMail: vi.fn(async (_opts: unknown) => true),
  recordSend: vi.fn(async (_sid: string, _rec: unknown) => ({ dealerSends: [] })),
}));

vi.mock("@/lib/admin-auth", () => ({ getAdminSession: async () => ({ user: "admin" }) }));
vi.mock("@/lib/admin-order-draft-store", () => ({
  isSafeOrderDraftSessionId: (s: string) => /^[A-Za-z0-9_-]{4,200}$/.test(s),
  readOrderDraft: async () => ({ orderEdits: { customerEmail: "klients@example.com", vin: "WAUZZZ4F87N058349" } }),
}));
// «Steidzami» piemaksas šiem pasūtījumiem nav (piemaksas ceļi - lib/dealer-refund-route-surcharge.test.ts).
vi.mock("@/lib/urgent-addon-store", () => ({ readUrgentAddonEntry: async () => ({}) }));
vi.mock("@/lib/urgent-order-store", () => ({ readUrgentRefundRecord: async () => null }));
vi.mock("@/lib/dealer-data-job-store", async () => {
  const t = await import("@/lib/dealer-data-job-types");
  const read = async (sid: string) => (h.jobs.has(sid) ? (t.normalizeDealerDataJob(h.jobs.get(sid), sid) as DealerDataJob) : null);
  return {
    readDealerDataJob: read,
    writeDealerDataJob: async (job: DealerDataJob) => {
      h.jobs.set(job.sessionId, job);
      return true;
    },
    upsertDealerDataJob: async (sid: string, patch: Partial<DealerDataJob>) => {
      const cur = (await read(sid)) ?? {};
      const next = { ...cur, ...patch, sessionId: sid };
      h.jobs.set(sid, next);
      return next;
    },
    claimDealerRefundLock: async (sid: string) => {
      const cur = await read(sid);
      const gate = t.decideDealerRefundLock(cur);
      if (!gate.ok) return gate;
      const next = { ...cur!, refundPendingAt: new Date().toISOString() };
      h.jobs.set(sid, next);
      return { ok: true, job: next };
    },
    releaseDealerRefundLock: async (sid: string) => {
      const cur = await read(sid);
      if (cur) {
        const { refundPendingAt: _x, ...rest } = cur;
        void _x;
        h.jobs.set(sid, rest);
      }
    },
  };
});
vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    checkout: {
      sessions: {
        retrieve: async (id: string) => ({
          id,
          amount_total: 1749,
          payment_status: "paid",
          payment_intent: "pi_test_1",
          locale: "lv",
          customer_details: { email: "klients@example.com" },
        }),
      },
    },
    paymentIntents: { retrieve: h.piRetrieve },
    refunds: { create: h.refundsCreate, list: h.refundsList },
  }),
}));
vi.mock("@/lib/stripe-session", () => ({ getCheckoutLineFromSession: () => null }));
vi.mock("@/lib/email/send-transactional", () => ({
  trySendDealerDataOperatorEmail: h.sendMail,
}));
vi.mock("@/lib/order-client-marks-store", () => ({ recordDealerSendOnServer: h.recordSend }));
vi.mock("@/lib/dealer-send-recipient", () => ({
  resolveDealerSendRecipient: async (o: { requested: string }) => ({ ok: true, to: o.requested || "klients@example.com" }),
  dealerSendRecipientErrorBody: () => ({ error: "recipient" }),
}));
vi.mock("@/lib/b2b-wallet-refund", () => ({ notifyB2bWalletRefundEmail: vi.fn(), refundB2bWalletOrder: vi.fn() }));
vi.mock("@/lib/b2b-partner-credit-store", () => ({ updateB2bCreditWallet: vi.fn() }));

import { POST } from "@/app/api/admin/dealer-data/refund/route";

const SID = "cs_live_test_refund_1";

function req(body: unknown) {
  return new Request("http://localhost/api/admin/dealer-data/refund", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const EDITED = {
  sessionId: SID,
  channel: "email",
  subject: "PROVIN · Nila labots temats",
  text: "Labdien!\n\nNila labots teksts par atmaksu.\n\nAr cieņu,\nPROVIN.LV",
  lang: "lv",
  customerEmail: "klients@example.com",
};

beforeEach(() => {
  h.jobs.clear();
  h.jobs.set(SID, {
    sessionId: SID,
    vin: "WAUZZZ4F87N058349",
    status: "no_data",
    attempts: 1,
    createdAt: "2026-11-26T18:00:00.000Z",
    updatedAt: "2026-11-26T18:00:00.000Z",
  });
  h.refundsCreate.mockReset();
  h.refundsCreate.mockResolvedValue({ id: "re_test_1" });
  h.piRetrieve.mockReset();
  h.piRetrieve.mockResolvedValue({ id: "pi_test_1", latest_charge: { id: "ch_1", amount_refunded: 0 } });
  h.refundsList.mockReset();
  h.refundsList.mockResolvedValue({ data: [] });
  h.sendMail.mockClear();
  h.sendMail.mockResolvedValue(true);
  h.recordSend.mockClear();
});

describe("POST /api/admin/dealer-data/refund (Stripe, atmaksas logs)", () => {
  it("bez loga teksta (vecais «notifyEmail» pieprasījums) - nekādas atmaksas un e-pasta", async () => {
    const res = await POST(req({ sessionId: SID, notifyEmail: true }));
    expect(res.status).toBe(400);
    expect(h.refundsCreate).not.toHaveBeenCalled();
    expect(h.sendMail).not.toHaveBeenCalled();
  });

  it("aiziet tieši Nila rediģētais temats un teksts, bez «nosūtīts automātiski», pēc atmaksas", async () => {
    const res = await POST(req(EDITED));
    const body = (await res.json()) as { ok: boolean; emailSent: boolean };
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ ok: true, emailSent: true });
    expect(h.refundsCreate).toHaveBeenCalledTimes(1);
    expect(h.refundsCreate.mock.calls[0]![0]).toMatchObject({ payment_intent: "pi_test_1", amount: 1749 });
    expect(h.sendMail).toHaveBeenCalledTimes(1);
    const mail = h.sendMail.mock.calls[0]![0] as Record<string, unknown>;
    expect(mail).toMatchObject({ to: "klients@example.com", subject: EDITED.subject, text: EDITED.text, lang: "lv", humanSent: true });
    expect(h.refundsCreate.mock.invocationCallOrder[0]!).toBeLessThan(h.sendMail.mock.invocationCallOrder[0]!);
    const job = h.jobs.get(SID) as DealerDataJob;
    expect(job.refund?.stripeRefundId).toBe("re_test_1");
    expect(job.refund?.emailSentAt).toBeTruthy();
    expect(job.refundPendingAt).toBeUndefined();
  });

  it("Stripe atmaksa neizdodas - e-pastu NESŪTA, rāda kļūdu, slēdzene noņemta", async () => {
    h.refundsCreate.mockRejectedValue(new Error("card_declined"));
    const res = await POST(req(EDITED));
    const body = (await res.json()) as { error: string; emailSent: boolean };
    expect(res.status).toBe(502);
    expect(body).toMatchObject({ error: "refund_failed", emailSent: false });
    expect(h.sendMail).not.toHaveBeenCalled();
    expect(h.recordSend).not.toHaveBeenCalled();
    const job = h.jobs.get(SID) as DealerDataJob;
    expect(job.refund).toBeUndefined();
    expect(job.refundPendingAt).toBeUndefined();
  });

  it("dubulta atmaksa nav iespējama: otrā poga -> 409, Stripe un e-pasts tikai vienreiz", async () => {
    expect((await POST(req(EDITED))).status).toBe(200);
    const second = await POST(req(EDITED));
    expect(second.status).toBe(409);
    expect(((await second.json()) as { error: string }).error).toBe("already_refunded");
    expect(h.refundsCreate).toHaveBeenCalledTimes(1);
    expect(h.sendMail).toHaveBeenCalledTimes(1);
  });

  it("paralēla atmaksa ceļā (svaiga slēdzene) -> 409 refund_in_progress, Stripe neizsauc", async () => {
    const cur = h.jobs.get(SID) as DealerDataJob;
    h.jobs.set(SID, { ...cur, refundPendingAt: new Date().toISOString() });
    const res = await POST(req(EDITED));
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe("refund_in_progress");
    expect(h.refundsCreate).not.toHaveBeenCalled();
    expect(h.sendMail).not.toHaveBeenCalled();
  });

  it("Stripe idempotences atslēga katram pasūtījumam viena", async () => {
    await POST(req(EDITED));
    expect(h.refundsCreate.mock.calls[0]![1]).toEqual({ idempotencyKey: `provin-dealer-refund-${SID}` });
  });

  it("WhatsApp: atmaksa notiek, e-pastu nesūta, saziņas žurnālā WhatsApp", async () => {
    const res = await POST(req({ ...EDITED, channel: "whatsapp", subject: "" }));
    expect(res.status).toBe(200);
    expect(h.sendMail).not.toHaveBeenCalled();
    expect(h.recordSend).toHaveBeenCalledTimes(1);
    expect(h.recordSend.mock.calls[0]![1]).toMatchObject({ channel: "whatsapp", situation: "no_data" });
  });
});

describe("Signāli atmaksas e-pastā (Nils 29.11)", () => {
  const SIG_TEXT =
    "Labdien!\n\nNila labots teksts par atmaksu.\n\nLai gan dīlera dati nav pieejami, citos datos par šo auto redzami šādi signāli:\n- Negadījumi: x\n\nJa auto vēl plānojat pirkt, varam sagatavot pilno PROVIN AUDITU: https://www.provin.lv/lv?plan=audits\n\nAr cieņu,\nPROVIN.LV";

  it("ieslēgts: aiziet tieši apstiprinātais teksts ar signāliem (serveris neko nepievieno), atzīme ierakstā", async () => {
    const res = await POST(req({ ...EDITED, text: SIG_TEXT, signalsIncluded: true }));
    expect(res.status).toBe(200);
    expect(h.sendMail).toHaveBeenCalledTimes(1);
    const mail = h.sendMail.mock.calls[0]![0] as { text: string };
    expect(mail.text).toBe(SIG_TEXT);
    const job = h.jobs.get(SID) as DealerDataJob;
    expect(job.refund?.signalsSentAt).toBeTruthy();
    expect(job.refund?.signalsChannel).toBe("email");
  });

  it("izslēgts: signālu atzīmes nav, teksts bez signāliem nemainīts", async () => {
    const res = await POST(req(EDITED));
    expect(res.status).toBe(200);
    const mail = h.sendMail.mock.calls[0]![0] as { text: string };
    expect(mail.text).toBe(EDITED.text);
    expect((h.jobs.get(SID) as DealerDataJob).refund?.signalsSentAt).toBeUndefined();
  });

  it("Stripe kļūda ar signāliem -> nav e-pasta, nav atzīmes", async () => {
    h.refundsCreate.mockRejectedValue(new Error("card_declined"));
    const res = await POST(req({ ...EDITED, text: SIG_TEXT, signalsIncluded: true }));
    expect(res.status).toBe(502);
    expect(h.sendMail).not.toHaveBeenCalled();
    expect((h.jobs.get(SID) as DealerDataJob).refund).toBeUndefined();
  });

  it("e-pasts neaizgāja -> signāli nav atzīmēti kā nosūtīti", async () => {
    h.sendMail.mockResolvedValue(false);
    const res = await POST(req({ ...EDITED, text: SIG_TEXT, signalsIncluded: true }));
    expect(res.status).toBe(200);
    const job = h.jobs.get(SID) as DealerDataJob;
    expect(job.refund).toBeTruthy();
    expect(job.refund?.signalsSentAt).toBeUndefined();
  });

  it("WhatsApp ar signāliem -> atzīme ar kanālu whatsapp", async () => {
    const res = await POST(req({ ...EDITED, channel: "whatsapp", subject: "", text: SIG_TEXT, signalsIncluded: true }));
    expect(res.status).toBe(200);
    expect(h.sendMail).not.toHaveBeenCalled();
    expect((h.jobs.get(SID) as DealerDataJob).refund?.signalsChannel).toBe("whatsapp");
  });
});

describe("Sūtīšanas logs «Datu nav (atmaksa)»: atmaksa + ziņa vienā darbībā (Nils 29.11)", () => {
  it("datu nav -> Stripe atmaksa, tad ziņa (secība), ieraksts job", async () => {
    const res = await POST(req(EDITED));
    expect(res.status).toBe(200);
    expect(h.refundsCreate).toHaveBeenCalledTimes(1);
    expect(h.sendMail).toHaveBeenCalledTimes(1);
    expect(h.piRetrieve.mock.invocationCallOrder[0]!).toBeLessThan(h.refundsCreate.mock.invocationCallOrder[0]!);
    expect(h.refundsCreate.mock.invocationCallOrder[0]!).toBeLessThan(h.sendMail.mock.invocationCallOrder[0]!);
    expect((h.jobs.get(SID) as DealerDataJob).refund?.stripeRefundId).toBe("re_test_1");
  });

  it("Stripe atmaksas kļūda -> nav ziņas (arī WhatsApp nav žurnālā)", async () => {
    h.refundsCreate.mockRejectedValue(new Error("insufficient_funds"));
    const res = await POST(req({ ...EDITED, channel: "whatsapp", subject: "" }));
    expect(res.status).toBe(502);
    expect(h.sendMail).not.toHaveBeenCalled();
    expect(h.recordSend).not.toHaveBeenCalled();
  });

  it("Stripe pārbaude neizdodas -> neatmaksā, nesūta, slēdzene noņemta", async () => {
    h.piRetrieve.mockRejectedValue(new Error("api_down"));
    const res = await POST(req(EDITED));
    expect(res.status).toBe(502);
    expect(((await res.json()) as { error: string }).error).toBe("stripe_check_failed");
    expect(h.refundsCreate).not.toHaveBeenCalled();
    expect(h.sendMail).not.toHaveBeenCalled();
    expect((h.jobs.get(SID) as DealerDataJob).refundPendingAt).toBeUndefined();
  });

  it("jau atmaksāts (job ieraksts) + sendIfAlreadyRefunded -> tikai ziņa, Stripe neaiztiek", async () => {
    const cur = h.jobs.get(SID) as DealerDataJob;
    h.jobs.set(SID, {
      ...cur,
      refund: { at: "2026-11-28T10:00:00.000Z", amountCents: 1749, stripeRefundId: "re_old", by: "admin", reason: "x", kind: "stripe" },
    });
    const res = await POST(req({ ...EDITED, sendIfAlreadyRefunded: true }));
    const body = (await res.json()) as { ok: boolean; alreadyRefunded: string; emailSent: boolean };
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ ok: true, alreadyRefunded: "job", emailSent: true });
    expect(h.refundsCreate).not.toHaveBeenCalled();
    expect(h.piRetrieve).not.toHaveBeenCalled();
    expect(h.sendMail).toHaveBeenCalledTimes(1);
    const job = h.jobs.get(SID) as DealerDataJob;
    expect(job.refund?.stripeRefundId).toBe("re_old");
    expect(job.refund?.emailSentAt).toBeTruthy();
  });

  it("jau atmaksāts (job) bez karoga -> 409, nekas nenotiek", async () => {
    const cur = h.jobs.get(SID) as DealerDataJob;
    h.jobs.set(SID, { ...cur, refund: { at: "a", amountCents: 1749, stripeRefundId: "re_old", by: "admin", reason: "x", kind: "stripe" } });
    const res = await POST(req(EDITED));
    expect(res.status).toBe(409);
    expect(h.refundsCreate).not.toHaveBeenCalled();
    expect(h.sendMail).not.toHaveBeenCalled();
  });

  it("atmaksāts ārpus sistēmas (Stripe amount_refunded) -> atpazīts, pierakstīts job, otrreiz neatmaksā, sūta tikai ziņu", async () => {
    h.piRetrieve.mockResolvedValue({ id: "pi_test_1", latest_charge: { id: "ch_1", amount_refunded: 1749 } });
    h.refundsList.mockResolvedValue({ data: [{ id: "re_ext_1", status: "succeeded", created: 1764410000, amount: 1749 }] });
    const res = await POST(req({ ...EDITED, sendIfAlreadyRefunded: true }));
    const body = (await res.json()) as { ok: boolean; alreadyRefunded: string };
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ ok: true, alreadyRefunded: "stripe" });
    expect(h.refundsCreate).not.toHaveBeenCalled();
    expect(h.sendMail).toHaveBeenCalledTimes(1);
    const job = h.jobs.get(SID) as DealerDataJob;
    expect(job.refund).toMatchObject({ stripeRefundId: "re_ext_1", amountCents: 1749, by: "stripe_external" });
    expect(job.refundPendingAt).toBeUndefined();
  });

  it("ārēja atmaksa bez karoga (atmaksas logs) -> pierakstīta, neatmaksā, nesūta, 409 already_refunded_external", async () => {
    h.piRetrieve.mockResolvedValue({ id: "pi_test_1", latest_charge: { id: "ch_1", amount_refunded: 1749 } });
    const res = await POST(req(EDITED));
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe("already_refunded_external");
    expect(h.refundsCreate).not.toHaveBeenCalled();
    expect(h.sendMail).not.toHaveBeenCalled();
    expect((h.jobs.get(SID) as DealerDataJob).refund?.stripeRefundId).toBe("external_pi_test_1");
  });

  it("daļēja ārēja atmaksa -> neatmaksā, nesūta, nepieraksta", async () => {
    h.piRetrieve.mockResolvedValue({ id: "pi_test_1", latest_charge: { id: "ch_1", amount_refunded: 500 } });
    const res = await POST(req({ ...EDITED, sendIfAlreadyRefunded: true }));
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe("partially_refunded");
    expect(h.refundsCreate).not.toHaveBeenCalled();
    expect(h.sendMail).not.toHaveBeenCalled();
    const job = h.jobs.get(SID) as DealerDataJob;
    expect(job.refund).toBeUndefined();
    expect(job.refundPendingAt).toBeUndefined();
  });

  it("«Atcelts»: cancelled karogs nonāk e-pasta kontekstā un žurnālā", async () => {
    const res = await POST(req({ ...EDITED, cancelled: true, override: true }));
    expect(res.status).toBe(200);
    const mail = h.sendMail.mock.calls[0]![0] as { context: { situation: string } };
    expect(mail.context.situation).toBe("cancelled");
    expect(h.recordSend.mock.calls[0]![1]).toMatchObject({ situation: "cancelled" });
  });

  it("B2B manual_order_* (kredīts) nemainīts: neprasa tekstu, Stripe neaiztiek, e-pastu nesūta", async () => {
    const res = await POST(req({ sessionId: "manual_order_abc123", override: true }));
    // partner_id piezīmēs nav -> esošā B2B kļūda, nevis Stripe ceļš
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe("partner_missing");
    expect(h.refundsCreate).not.toHaveBeenCalled();
    expect(h.piRetrieve).not.toHaveBeenCalled();
    expect(h.sendMail).not.toHaveBeenCalled();
  });
});
