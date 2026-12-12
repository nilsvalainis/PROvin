/**
 * Nils 29.11 («A», incidents WDC1641221A079595): sūtīšanas logā «Datu nav (atmaksa)» B2C Stripe
 * pasūtījumam vispirms atmaksa, ziņa TIKAI pēc veiksmīgas atmaksas; jau atmaksātam - tikai ziņa;
 * atmaksa ārpus sistēmas atpazīta; B2B nemainīts (tikai brīdinājums).
 */
/* eslint-disable @typescript-eslint/no-unused-vars -- testu mock signatūras */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import {
  decideStripeExistingRefund,
  dealerRefundAlreadyDoneLabel,
  dealerSendRefundButtonLabel,
  dealerSendSituationNeedsRefund,
  externalStripeRefundRecord,
  planDealerSendRefund,
  type DealerRefundPrep,
} from "@/lib/admin-dealer-data-refund";
import { buildDealerStripeRefundBody, submitDealerStripeRefund } from "@/lib/admin-dealer-refund-submit";
import { normalizeDealerDataJob } from "@/lib/dealer-data-job-types";
import { renderHtml } from "@/lib/test-render";
import { AdminDealerSendDialog } from "@/components/admin/AdminDealerSendDialog";

const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");

const prep = (p: Partial<DealerRefundPrep> = {}): DealerRefundPrep => ({
  allowed: true,
  amountCents: 1749,
  override: false,
  refunded: null,
  ...p,
});

const base = { sessionId: "cs_live_x", b2b: false, b2bRefunded: false };

describe("planDealerSendRefund", () => {
  it("«Datu nav» B2C, nav atmaksāts -> atmaksā un tad sūta", () => {
    expect(planDealerSendRefund({ ...base, situation: "no_data", prep: prep() })).toEqual({
      kind: "refund_and_send",
      amountCents: 1749,
      override: false,
    });
  });

  it("«Atcelts» arī prasa atmaksu (tekstā «atmaksājām»); «Dati gatavi» / arhīvs - nē", () => {
    expect(planDealerSendRefund({ ...base, situation: "cancelled", prep: prep({ override: true }) }).kind).toBe("refund_and_send");
    expect(planDealerSendRefund({ ...base, situation: "ready", prep: null }).kind).toBe("none");
    expect(planDealerSendRefund({ ...base, situation: "archive", prep: null }).kind).toBe("none");
    expect(dealerSendSituationNeedsRefund("no_data")).toBe(true);
    expect(dealerSendSituationNeedsRefund("ready")).toBe(false);
  });

  it("jau atmaksāts (job vai Stripe) -> tikai ziņa ar datumu", () => {
    const p = prep({ allowed: false, reason: "already_refunded", refunded: { at: "2026-11-28T10:00:00.000Z", amountCents: 1749, source: "job" } });
    expect(planDealerSendRefund({ ...base, situation: "no_data", prep: p })).toEqual({
      kind: "send_only",
      at: "2026-11-28T10:00:00.000Z",
      amountCents: 1749,
    });
  });

  it("ielādē / kļūda / atmaksa nav atļauta -> sūtīt nevar", () => {
    expect(planDealerSendRefund({ ...base, situation: "no_data", prep: null }).kind).toBe("loading");
    expect(planDealerSendRefund({ ...base, situation: "no_data", prep: null, prepError: "x" })).toEqual({ kind: "blocked", message: "x" });
    const blocked = planDealerSendRefund({ ...base, situation: "no_data", prep: prep({ allowed: false, reason: "amount_above_cap" }) });
    expect(blocked.kind).toBe("blocked");
    expect(blocked.kind === "blocked" && blocked.message).toContain("Ziņu par atmaksu nesūta");
    expect(planDealerSendRefund({ ...base, situation: "no_data", prep: prep({ allowed: false, reason: "partially_refunded" }) }).kind).toBe("blocked");
  });

  it("B2B (manual_order_* / b2b) -> nemainīts ceļš, tikai brīdinājums", () => {
    expect(planDealerSendRefund({ ...base, sessionId: "manual_order_1", situation: "no_data", prep: null })).toEqual({ kind: "b2b", refunded: false });
    expect(planDealerSendRefund({ ...base, b2b: true, b2bRefunded: true, situation: "no_data", prep: null })).toEqual({ kind: "b2b", refunded: true });
  });

  it("pogas teksts un «Atmaksa jau veikta DD.MM»", () => {
    expect(dealerSendRefundButtonLabel(1749, "email")).toBe("Atmaksāt 17,49 € un sūtīt");
    expect(dealerSendRefundButtonLabel(1749, "whatsapp")).toBe("Atmaksāt 17,49 € un atvērt WhatsApp");
    expect(dealerRefundAlreadyDoneLabel("2026-11-28T23:30:00.000Z")).toBe("Atmaksa jau veikta 29.11");
    expect(dealerRefundAlreadyDoneLabel(null)).toBe("Atmaksa jau veikta");
  });
});

describe("Atmaksa ārpus sistēmas (Stripe)", () => {
  it("pilna / daļēja / nav", () => {
    expect(decideStripeExistingRefund(null, 1749)).toEqual({ kind: "none" });
    expect(decideStripeExistingRefund({ amountRefundedCents: 0, refundId: null, at: null }, 1749)).toEqual({ kind: "none" });
    expect(decideStripeExistingRefund({ amountRefundedCents: 1749, refundId: "re_1", at: null }, 1749)).toEqual({ kind: "full", amountCents: 1749 });
    expect(decideStripeExistingRefund({ amountRefundedCents: 500, refundId: "re_1", at: null }, 1749)).toEqual({ kind: "partial", amountCents: 500 });
  });

  it("job ieraksts saglabājas nolasot (atmaksa vairs netiek piedāvāta)", () => {
    const rec = externalStripeRefundRecord({ amountRefundedCents: 1749, refundId: null, at: null }, { paymentIntentId: "pi_1", nowIso: "2026-11-29T10:00:00.000Z" });
    expect(rec).toMatchObject({ stripeRefundId: "external_pi_1", amountCents: 1749, by: "stripe_external", kind: "stripe", at: "2026-11-29T10:00:00.000Z" });
    const job = normalizeDealerDataJob(
      { sessionId: "cs_live_x", vin: "WDC1641221A079595", status: "no_data", attempts: 1, createdAt: "a", updatedAt: "a", refund: rec },
      "cs_live_x",
    );
    expect(job?.refund?.stripeRefundId).toBe("external_pi_1");
  });
});

describe("Sūtīšanas logs -> atmaksas maršruts", () => {
  it("API ķermenis: sendIfAlreadyRefunded un cancelled tikai, ja vajag", () => {
    const b = buildDealerStripeRefundBody({ sessionId: "cs_x", channel: "email", subject: "S", text: "T", lang: "lv", customerEmail: "k@x.example.lv" });
    expect(b).not.toHaveProperty("sendIfAlreadyRefunded");
    expect(b).not.toHaveProperty("cancelled");
    expect(
      buildDealerStripeRefundBody({ sessionId: "cs_x", channel: "whatsapp", subject: "", text: "T", lang: "lv", customerEmail: "", sendIfAlreadyRefunded: true, cancelled: true }),
    ).toMatchObject({ sendIfAlreadyRefunded: true, cancelled: true, channel: "whatsapp" });
  });

  it("submit: alreadyRefunded no servera atbildes", async () => {
    const fetchImpl = vi.fn(async (_u: string, _i: RequestInit) => ({ ok: true, status: 200, json: async () => ({ ok: true, emailSent: true, alreadyRefunded: "stripe", job: null }) }));
    const r = await submitDealerStripeRefund({ sessionId: "cs_x", channel: "email", subject: "S", text: "T", lang: "lv", customerEmail: "k@x.example.lv", sendIfAlreadyRefunded: true }, fetchImpl);
    expect(r).toMatchObject({ ok: true, alreadyRefunded: "stripe" });
    expect(fetchImpl.mock.calls[0]![0]).toBe("/api/admin/dealer-data/refund");
  });

  it("komponente: «Datu nav» B2C sūta caur atmaksas maršrutu (submitDealerStripeRefund), nevis notify-email; WhatsApp logs atvērts sinhroni", () => {
    const src = read("components/admin/AdminDealerSendDialog.tsx");
    const fn = src.slice(src.indexOf("const sendWithRefund"), src.indexOf("const send = async"));
    expect(fn).toContain("submitDealerStripeRefund");
    expect(fn).not.toContain("notify-email");
    expect(fn.indexOf("openWindowSyncThen()")).toBeLessThan(fn.indexOf("submitDealerStripeRefund"));
    // Ziņa (WhatsApp) tikai pēc veiksmīgas atmaksas; kļūdā logs aizvērts.
    expect(fn.indexOf("wa?.close()")).toBeLessThan(fn.indexOf("wa?.navigate"));
    const send = src.slice(src.indexOf("const send = async"));
    expect(send.indexOf("sendWithRefund()")).toBeLessThan(send.indexOf("dealer-data/notify-email"));
  });

  it("abi bloki (dators + telefons) padod onRefunded un refundedAt", () => {
    for (const f of ["components/admin/AdminDealerDataJobStrip.tsx", "components/admin/mobile/MobileDealerOrderPanel.tsx"]) {
      const s = read(f);
      const dlg = s.slice(s.indexOf("<AdminDealerSendDialog"));
      expect(dlg).toContain("onRefunded=");
      expect(dlg).toContain("refundedAt=");
    }
  });

  it("atmaksas logs: jau atmaksātam - tikai ziņa (sendIfAlreadyRefunded), zaļa «Atmaksa jau veikta»", () => {
    const src = read("components/admin/AdminDealerRefundDialog.tsx");
    expect(src).toContain("sendIfAlreadyRefunded: true");
    expect(src).toContain("data-dealer-refund-already");
    expect(src).toContain("already_refunded_external");
  });

  const dialog = (sessionId: string, b2b: boolean) =>
    renderHtml(
      <AdminDealerSendDialog
        open
        onClose={() => undefined}
        sessionId={sessionId}
        vin="WDC1641221A079595"
        b2b={b2b}
        customerEmail="klients@example.com"
        defaultSituation="no_data"
        refundCents={null}
        pdfLang="lv"
        onSent={() => undefined}
      />,
    );

  it("B2C pirms atmaksas stāvokļa ielādes: poga bloķēta (nekas neaiziet bez pārbaudes)", () => {
    const html = dialog("cs_live_wdc", false);
    expect(html).toContain('data-dealer-send-refund="loading"');
    expect(html).toContain("Pārbauda atmaksu");
    const btn = html.slice(html.lastIndexOf("<button", html.indexOf("Sūtīt e-pastu")), html.indexOf("Sūtīt e-pastu"));
    expect(btn).toContain("disabled");
  });

  it("B2B bez atmaksas: sarkans «Atmaksa vēl nav veikta», sūtīšana nemainīta", () => {
    const html = dialog("manual_order_abc", true);
    expect(html).toContain('data-dealer-send-refund="b2b"');
    expect(html).toContain("Atmaksa vēl nav veikta");
  });
});
