/**
 * Dīlera datu reputācijas pakete (Nils 02.12): datu avota skaidrojums visur, jautājumu rinda ar «kļūdu»,
 * «jauns LV» teikums atmaksas ziņā, līguma rinda e-pasta kājenē (tikai ar `withdrawal_waiver_ack`).
 */
import { describe, expect, it } from "vitest";
import { CLIENT_REPORT_LANGS } from "@/lib/client-report-i18n";
import { buildDealerSendMessage } from "@/lib/dealer-send-message";
import {
  DEALER_DATA_SOURCE_NOTE,
  DEALER_DATA_SOURCE_NOTE_SHORT,
  DEALER_NEW_IN_LATVIA_NOTE,
  DEALER_NEW_IN_LATVIA_NOTE_SHORT,
} from "@/lib/dealer-data-source-note";
import {
  CLIENT_EMAIL_CONTRACT_NOTE,
  CLIENT_EMAIL_QUESTION_LINE,
  hasWithdrawalWaiverAck,
  withContractNotePlain,
} from "@/lib/email/client-email-contact";
import { emailDocument } from "@/lib/email/email-layout";
import {
  auditCompletedEmailHtml,
  dealerDataNoDataRefundEmailHtml,
  dealerDataOperatorMessageEmailHtml,
} from "@/lib/email/html-templates";
import { buildReportReadyPlainText } from "@/lib/email/report-ready-copy";
import { oilClaimCautionHtml, dealerDataSourceNotePdfHtml } from "@/lib/oil-change-intervals";
import { getTp5CheckoutSubmitMessage } from "@/lib/test-pricing-5-inline-checkout";
import { getHomeV6Copy } from "@/lib/home-v6-copy";
import { whatsappPrefillDealerNoDataRefunded, whatsappPrefillReportReady } from "@/lib/admin-whatsapp-messages";
import lvFaq from "@/messages/lv/faq.json";
import enFaq from "@/messages/en/faq.json";
import ruFaq from "@/messages/ru/faq.json";
import deFaq from "@/messages/de/faq.json";

const VIN = "VF1KZ0Z0H55807710";

describe("datu avota skaidrojums - teksti", () => {
  it("visās valodās, bez garās domuzīmes", () => {
    for (const l of CLIENT_REPORT_LANGS) {
      for (const t of [DEALER_DATA_SOURCE_NOTE[l], DEALER_DATA_SOURCE_NOTE_SHORT[l], DEALER_NEW_IN_LATVIA_NOTE[l], DEALER_NEW_IN_LATVIA_NOTE_SHORT[l]]) {
        expect(t.length).toBeGreaterThan(20);
        expect(t).not.toMatch(/[–—]/);
      }
    }
    expect(DEALER_DATA_SOURCE_NOTE.lv).toBe(
      "Dati iegūti no oficiālo dīleru sistēmām, kas pieejamas caur Latvijas un starptautiskajiem reģistriem un datu piegādātājiem. Atsevišķos gadījumos ieraksti var būt nepilnīgi - dīlera iekšējā sistēmā var būt informācija, kas mums nav pieejama. Ieraksta neesamība nenozīmē, ka darbs nav veikts.",
    );
  });
});

describe("«Sūtīt klientam» ziņas", () => {
  for (const lang of CLIENT_REPORT_LANGS) {
    it(`${lang}: gatavs / datu nav / atcelts e-pastā - pilns skaidrojums`, () => {
      for (const situation of ["ready", "no_data", "cancelled"] as const) {
        const m = buildDealerSendMessage({ channel: "email", situation, b2b: false, vin: VIN, refundCents: 2499, lang });
        expect(m.text).toContain(DEALER_DATA_SOURCE_NOTE[lang]);
      }
    });
    it(`${lang}: WhatsApp - īsais skaidrojums`, () => {
      for (const situation of ["ready", "no_data", "cancelled"] as const) {
        const m = buildDealerSendMessage({ channel: "whatsapp", situation, b2b: false, vin: VIN, refundCents: 2499, lang });
        expect(m.text).toContain(DEALER_DATA_SOURCE_NOTE_SHORT[lang]);
      }
    });
    it(`${lang}: jauns LV teikums tikai «Datu nav» un tikai, ja auto jauns LV`, () => {
      const on = buildDealerSendMessage({ channel: "email", situation: "no_data", b2b: false, vin: VIN, refundCents: 2499, lang, newInLatvia: true });
      const off = buildDealerSendMessage({ channel: "email", situation: "no_data", b2b: false, vin: VIN, refundCents: 2499, lang });
      expect(on.text).toContain(DEALER_NEW_IN_LATVIA_NOTE[lang]);
      expect(off.text).not.toContain(DEALER_NEW_IN_LATVIA_NOTE[lang]);
      const wa = buildDealerSendMessage({ channel: "whatsapp", situation: "no_data", b2b: false, vin: VIN, refundCents: 2499, lang, newInLatvia: true });
      expect(wa.text).toContain(DEALER_NEW_IN_LATVIA_NOTE_SHORT[lang]);
      const ready = buildDealerSendMessage({ channel: "email", situation: "ready", b2b: false, vin: VIN, lang, newInLatvia: true });
      expect(ready.text).not.toContain(DEALER_NEW_IN_LATVIA_NOTE[lang]);
    });
    it(`${lang}: e-pastā jautājumu rinda ar «kļūdu»`, () => {
      const m = buildDealerSendMessage({ channel: "email", situation: "ready", b2b: false, vin: VIN, lang });
      expect(m.text).toContain(CLIENT_EMAIL_QUESTION_LINE[lang]);
    });
  }
  it("LV jautājumu rinda - Nila formulējums, bez personas datiem", () => {
    expect(CLIENT_EMAIL_QUESTION_LINE.lv).toBe("Ja ir jautājumi vai pamanāt kļūdu, rakstiet mums - atbildiet uz šo e-pastu.");
    const m = buildDealerSendMessage({ channel: "email", situation: "ready", b2b: false, vin: VIN });
    expect(m.text).not.toMatch(/Valainis|09118711109/);
  });
});

describe("HTML / plain e-pasti", () => {
  it("atskaite gatava (dīleris) - skaidrojums HTML un tekstā, visās valodās", () => {
    for (const lang of CLIENT_REPORT_LANGS) {
      const html = auditCompletedEmailHtml({ carVin: VIN, attachmentLines: ["a.pdf"], productKind: "dealer", lang });
      expect(html).toContain(DEALER_DATA_SOURCE_NOTE[lang].replace(/'/g, "&#39;").slice(0, 40));
      const text = buildReportReadyPlainText({ kind: "dealer", vin: VIN, attachmentLines: ["a.pdf"], lang, b2bClient: lang !== "lv" });
      expect(text).toContain(DEALER_DATA_SOURCE_NOTE[lang]);
    }
  });
  it("AUDITS / MINI e-pastā skaidrojuma nav", () => {
    expect(auditCompletedEmailHtml({ carVin: VIN, attachmentLines: ["a.pdf"], productKind: "mini" })).not.toContain(DEALER_DATA_SOURCE_NOTE.lv);
  });
  it("vecā atmaksas veidne - skaidrojums", () => {
    expect(dealerDataNoDataRefundEmailHtml({ vin: VIN })).toContain(DEALER_DATA_SOURCE_NOTE.lv);
    expect(dealerDataNoDataRefundEmailHtml({ vin: VIN, cancelled: true })).toContain(DEALER_DATA_SOURCE_NOTE.lv);
  });
  it("WhatsApp rezerves teksti - īsais skaidrojums", () => {
    expect(whatsappPrefillDealerNoDataRefunded(VIN, "24,99 €")).toContain(DEALER_DATA_SOURCE_NOTE_SHORT.lv);
    expect(whatsappPrefillReportReady({ kind: "dealer", vin: VIN })).toContain(DEALER_DATA_SOURCE_NOTE_SHORT.lv);
  });
});

describe("līguma rinda kājenē (5. punkts)", () => {
  it("withdrawal_waiver_ack atpazīšana", () => {
    expect(hasWithdrawalWaiverAck({ withdrawal_waiver_ack: "true" })).toBe(true);
    expect(hasWithdrawalWaiverAck({})).toBe(false);
    expect(hasWithdrawalWaiverAck(null)).toBe(false);
  });
  it("emailDocument: tikai ar contractNote, ar noteikumu un privātuma saitēm", () => {
    const off = emailDocument({ rows: "<tr><td>x</td></tr>" });
    expect(off).not.toContain("data-contract-note");
    for (const lang of CLIENT_REPORT_LANGS) {
      const on = emailDocument({ rows: "<tr><td>x</td></tr>", lang, contractNote: true });
      expect(on).toContain("data-contract-note");
      expect(on).toContain(`https://www.provin.lv/${lang}/lietosanas-noteikumi`);
      expect(on).toContain(`https://www.provin.lv/${lang}/privatuma-politika`);
      expect(on).not.toMatch(/Valainis|09118711109|Tukums/);
    }
    expect(CLIENT_EMAIL_CONTRACT_NOTE.lv).toBe(
      "Pasūtot Jūs piekritāt tūlītējai pakalpojuma izpildei un tam, ka 14 dienu atteikuma tiesības pēc izpildes nav piemērojamas.",
    );
  });
  it("operatora e-pasts: tikai «Dati gatavi», ne B2B, ne datu nav", () => {
    const ready = dealerDataOperatorMessageEmailHtml({ text: "Labdien!", context: { situation: "ready", contractNote: true } });
    expect(ready).toContain("data-contract-note");
    const noData = dealerDataOperatorMessageEmailHtml({ text: "Labdien!", context: { situation: "no_data", contractNote: true } });
    expect(noData).not.toContain("data-contract-note");
    const b2b = dealerDataOperatorMessageEmailHtml({ text: "Labdien!", b2bClient: true, context: { situation: "ready", contractNote: true } });
    expect(b2b).not.toContain("data-contract-note");
  });
  it("atskaite gatava ar contractNote", () => {
    expect(auditCompletedEmailHtml({ carVin: VIN, attachmentLines: ["a.pdf"], productKind: "audits", contractNote: true })).toContain(
      "data-contract-note",
    );
    expect(auditCompletedEmailHtml({ carVin: VIN, attachmentLines: ["a.pdf"], productKind: "audits" })).not.toContain("data-contract-note");
  });
  it("plain teksts: rinda + saites vienreiz", () => {
    const once = withContractNotePlain("Labdien!", "lv");
    expect(once).toContain(CLIENT_EMAIL_CONTRACT_NOTE.lv);
    expect(once).toContain("https://www.provin.lv/lv/lietosanas-noteikumi");
    expect(withContractNotePlain(once, "lv")).toBe(once);
  });
});

describe("PDF, mājas lapa, FAQ, Stripe", () => {
  it("PDF sistēmas piezīme «Par apkopes datiem» sākas ar avota skaidrojumu", () => {
    const html = oilClaimCautionHtml({ includeSourceNote: true });
    expect(html.indexOf(DEALER_DATA_SOURCE_NOTE.lv)).toBeGreaterThan(-1);
    expect(html.indexOf(DEALER_DATA_SOURCE_NOTE.lv)).toBeLessThan(html.indexOf("Apkopes ierakstus sniedz"));
    expect(oilClaimCautionHtml()).not.toContain(DEALER_DATA_SOURCE_NOTE.lv);
    expect(dealerDataSourceNotePdfHtml()).toContain(DEALER_DATA_SOURCE_NOTE.lv);
  });
  it("mājas lapas dīlera bloks un FAQ visās valodās", () => {
    const faqs = { lv: lvFaq, en: enFaq, ru: ruFaq, de: deFaq } as const;
    for (const lang of CLIENT_REPORT_LANGS) {
      expect(getHomeV6Copy(lang).dealer.sourceNote).toBe(DEALER_DATA_SOURCE_NOTE[lang]);
      const item = (faqs[lang] as { Faq: { items: { id?: string; a: string }[] } }).Faq.items.find((i) => i.id === "dealer-data");
      expect(item?.a).toContain(DEALER_DATA_SOURCE_NOTE[lang]);
    }
  });
  it("Stripe apmaksas piezīme (dīleris) ar īso skaidrojumu, ≤ 1200 zīmes", () => {
    for (const lang of CLIENT_REPORT_LANGS) {
      const note = getTp5CheckoutSubmitMessage("dealer", lang) ?? "";
      expect(note).toContain(DEALER_DATA_SOURCE_NOTE_SHORT[lang]);
      expect(note.length).toBeLessThanOrEqual(1200);
    }
  });
});
