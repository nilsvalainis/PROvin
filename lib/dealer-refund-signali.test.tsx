/**
 * Nils 29.11 («A»): atmaksas logā «Signāli ārpus dīlera datiem» + PROVIN AUDITA saite tajā pašā
 * atmaksas e-pastā (viens e-pasts klientam); sūtīšanas logs tos otrreiz nepiedāvā.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  dealerRefundSignalsSentNote,
  parseDealerStripeRefundMessage,
  toggleDealerRefundSignalsInText,
} from "@/lib/admin-dealer-data-refund";
import { buildDealerStripeRefundBody } from "@/lib/admin-dealer-refund-submit";
import { mergeDealerDataJobPatch } from "@/lib/dealer-data-job-merge";
import { normalizeDealerDataJob, type DealerDataJob } from "@/lib/dealer-data-job-types";
import { buildDealerSendMessage, DEALER_SEND_AUDITS_URL } from "@/lib/dealer-send-message";
import {
  addManualDealerSignal,
  DEALER_SIGNALS_NO_DATA_INTRO,
  dealerSignalsMessageBlock,
  emptyDealerSignalsState,
  type DealerSignalsState,
} from "@/lib/dealer-signals";
import { renderHtml } from "@/lib/test-render";
import { AdminDealerSendDialog } from "@/components/admin/AdminDealerSendDialog";

const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");

function signals(): DealerSignalsState {
  let s = addManualDealerSignal(emptyDealerSignalsState(), "incidents");
  s = addManualDealerSignal(s, "us_history");
  return { ...s, enabled: true };
}

const msg = (block: string | null) =>
  buildDealerSendMessage({ channel: "email", situation: "no_data", b2b: false, vin: "WBA5R1C0XLFH42873", refundCents: 1749, lang: "lv", signalsBlock: block });

describe("Atmaksas e-pasts ar signāliem", () => {
  it("ieslēgts: teksts satur signālu bloku un PROVIN AUDITA saiti; paraksts PROVIN.LV", () => {
    const block = dealerSignalsMessageBlock(signals(), "lv");
    const { text } = msg(block);
    expect(text).toContain(DEALER_SIGNALS_NO_DATA_INTRO.lv);
    expect(text).toContain(block);
    expect(text).toContain(DEALER_SEND_AUDITS_URL);
    expect(text.indexOf(block)).toBeLessThan(text.indexOf(DEALER_SEND_AUDITS_URL));
    expect(text).toContain("PROVIN.LV");
    expect(text).not.toMatch(/Nils/);
  });

  it("izslēgts / nav signālu: bloka nav, audita saite paliek", () => {
    expect(msg(null).text).not.toContain(DEALER_SIGNALS_NO_DATA_INTRO.lv);
    expect(msg(null).text).toContain(DEALER_SEND_AUDITS_URL);
    expect(dealerSignalsMessageBlock(null, "lv")).toBe("");
    expect(dealerSignalsMessageBlock({ ...signals(), enabled: false }, "lv")).toBe("");
  });

  it("klienta valodā (EN)", () => {
    const block = dealerSignalsMessageBlock(signals(), "en");
    const { text } = buildDealerSendMessage({ channel: "email", situation: "no_data", b2b: false, refundCents: 1749, lang: "en", signalsBlock: block });
    expect(text).toContain(DEALER_SIGNALS_NO_DATA_INTRO.en);
  });

  it("ķeksis izlabotā tekstā: ieliek/izņem bloku, Nila labojumi paliek", () => {
    const block = dealerSignalsMessageBlock(signals(), "lv");
    const edited = msg(null).text.replace("Labdien", "Labdien, Jāni");
    const on = toggleDealerRefundSignalsInText(edited, block, true);
    expect(on).toContain(block);
    expect(on).toContain("Labdien, Jāni");
    const off = toggleDealerRefundSignalsInText(on, block, false);
    expect(off).not.toContain(DEALER_SIGNALS_NO_DATA_INTRO.lv);
    expect(off).toContain("Labdien, Jāni");
    expect(off).not.toMatch(/\n{3,}/);
    expect(toggleDealerRefundSignalsInText(edited, null, true)).toBe(edited);
  });

  it("serveris saņem tikai atzīmi (teksts nemainīts), API ķermenī signalsIncluded", () => {
    const body = buildDealerStripeRefundBody({
      sessionId: "cs_x",
      channel: "email",
      subject: "S",
      text: "T",
      lang: "lv",
      customerEmail: "a@b.example.lv",
      signalsIncluded: true,
    });
    expect(body.signalsIncluded).toBe(true);
    expect(body.text).toBe("T");
    expect(buildDealerStripeRefundBody({ sessionId: "cs_x", channel: "email", subject: "S", text: "T", lang: "lv", customerEmail: "" })).not.toHaveProperty("signalsIncluded");
    const p = parseDealerStripeRefundMessage({ channel: "email", subject: "S", text: "T", signalsIncluded: true });
    expect(p.ok && p.message.signalsIncluded).toBe(true);
    expect(p.ok && p.message.text).toBe("T");
  });

  it("atmaksas logā ķeksis «Signāli tekstā (N)», noklusējumā ieslēgts", () => {
    const src = read("components/admin/AdminDealerRefundDialog.tsx");
    expect(src).toContain("Signāli tekstā ({signalsCount})");
    expect(src).toContain("setSignalsInText(true)");
    expect(src).toContain("signalsBlock,");
  });
});

describe("Atzīme atmaksas ierakstā un sūtīšanas loga dublikāta novēršana", () => {
  const base = {
    sessionId: "cs_test_sig",
    vin: "WBA5R1C0XLFH42873",
    status: "no_data",
    attempts: 1,
    createdAt: "2026-11-29T10:00:00.000Z",
    updatedAt: "2026-11-29T10:00:00.000Z",
    serviceEventCount: 0,
    refund: { at: "2026-11-29T10:01:00.000Z", amountCents: 1749, stripeRefundId: "re_1", by: "admin", reason: "x", kind: "stripe" },
  };

  it("normalize saglabā signalsSentAt + kanālu; merge ļauj pievienot, nomest nē", () => {
    const withSig = normalizeDealerDataJob(
      { ...base, refund: { ...base.refund, signalsSentAt: "2026-11-29T10:02:00.000Z", signalsChannel: "email" } },
      base.sessionId,
    ) as DealerDataJob;
    expect(withSig.refund?.signalsSentAt).toBe("2026-11-29T10:02:00.000Z");
    expect(withSig.refund?.signalsChannel).toBe("email");

    const plain = normalizeDealerDataJob(base, base.sessionId) as DealerDataJob;
    const added = mergeDealerDataJobPatch(base.sessionId, plain, {
      vin: base.vin,
      refund: { ...plain.refund!, signalsSentAt: "2026-11-29T10:03:00.000Z", signalsChannel: "whatsapp" },
    });
    expect(added.refund?.signalsSentAt).toBe("2026-11-29T10:03:00.000Z");
    expect(added.refund?.signalsChannel).toBe("whatsapp");
    const kept = mergeDealerDataJobPatch(base.sessionId, withSig, { vin: base.vin, refund: plain.refund! });
    expect(kept.refund?.signalsSentAt).toBe("2026-11-29T10:02:00.000Z");
  });

  it("piezīme: e-pasts / WhatsApp / nav", () => {
    expect(dealerRefundSignalsSentNote({ signalsSentAt: "2026-11-29T10:02:00.000Z" })).toBe("Signāli jau nosūtīti atmaksas e-pastā");
    expect(dealerRefundSignalsSentNote({ signalsSentAt: "x", signalsChannel: "whatsapp" })).toBe("Signāli jau nosūtīti atmaksas WhatsApp ziņā");
    expect(dealerRefundSignalsSentNote(null)).toBeNull();
    expect(dealerRefundSignalsSentNote({})).toBeNull();
  });

  const dialog = (note: string | null) =>
    renderHtml(
      <AdminDealerSendDialog
        open
        onClose={() => undefined}
        sessionId="cs_test_sig"
        vin="WBA5R1C0XLFH42873"
        b2b={false}
        customerEmail="klients@example.com"
        defaultSituation="no_data"
        refundCents={1749}
        pdfLang="lv"
        bridge={{ customerPhoneDigits: null, paidCents: 1749, dealerSignals: signals(), prepareDealerPdf: async () => { throw new Error("x"); }, sendDealerReport: async () => ({ sentTo: "" }) }}
        signalsAlreadySentNote={note}
        onSent={() => undefined}
      />,
    );

  it("«Datu nav (atmaksa)»: signāli jau nosūtīti -> ķeksis izslēgts, piezīme, tekstā bloka nav", () => {
    const html = dialog("Signāli jau nosūtīti atmaksas e-pastā");
    const label = html.slice(html.indexOf("data-dealer-send-signals"));
    expect(label).toContain("Signāli jau nosūtīti atmaksas e-pastā");
    expect(label.slice(0, label.indexOf("/>"))).not.toContain("checked");
    expect(html).not.toContain(DEALER_SIGNALS_NO_DATA_INTRO.lv);
  });

  it("bez atzīmes -> ķeksis ieslēgts, bloks tekstā, piezīmes nav", () => {
    const html = dialog(null);
    expect(html).not.toContain("data-dealer-send-signals-sent");
    const label = html.slice(html.indexOf("data-dealer-send-signals"));
    expect(label.slice(0, label.indexOf("/>"))).toContain("checked");
    expect(html).toContain(DEALER_SIGNALS_NO_DATA_INTRO.lv);
  });
});
