import { describe, expect, it } from "vitest";
import { buildDealerSendMessage } from "@/lib/dealer-send-message";
import { dealerDataOperatorMessageEmailHtml, dealerReadyTextForPurpose, paymentConfirmationHtml } from "@/lib/email/html-templates";

const OFFER = {
  url: "https://www.provin.lv/lv/papildinajums/zz9999",
  priorCents: 2499,
  chargeCents: 7500,
  targetCents: 9999,
};

const readyText = buildDealerSendMessage({
  channel: "email",
  situation: "ready",
  b2b: false,
  vin: "ZZ9999",
  offer: OFFER,
}).text;

function readyHtml(purpose?: "pre_purchase" | "own_car") {
  return dealerDataOperatorMessageEmailHtml({
    text: readyText,
    context: {
      situation: "ready",
      productKind: "dealer",
      vin: "ZZ9999",
      ...(purpose ? { reportPurpose: purpose } : {}),
    },
  });
}

describe("Atskaites mērķis e-pastos", () => {
  it("apstiprinājumā ir rinda, bez mērķa tās nav", () => {
    const line = "Atskaites mērķis: Pārbaudu auto pirms pirkuma";
    const html = paymentConfirmationHtml({
      invoiceUrl: "https://www.provin.lv/i",
      amountLine: "24,99 €",
      vin: "ZZ9999",
      purposeLine: line,
    });
    expect(html).toContain("data-report-purpose");
    expect(html).toContain(line);
    const plain = paymentConfirmationHtml({
      invoiceUrl: "https://www.provin.lv/i",
      amountLine: "24,99 €",
      vin: "ZZ9999",
    });
    expect(plain).not.toContain("Atskaites mērķis");
    expect(plain).not.toContain("data-report-purpose");
    expect(html).not.toMatch(/[—–]/);
  });

  it("Dati gatavi: savam auto bez AUDITS piedāvājuma, pirms pirkuma un veciem pasūtījumiem ar to", () => {
    const own = readyHtml("own_car");
    const before = readyHtml("pre_purchase");
    const unknown = readyHtml();
    expect(own).not.toContain("Papildiniet līdz pilnam");
    expect(own).not.toContain("/papildinajums/");
    expect(own).not.toContain("Piemaksa:");
    expect(before).toContain("Papildiniet līdz pilnam");
    expect(before).toContain("/papildinajums/zz9999");
    expect(unknown).toContain("Papildiniet līdz pilnam");
    expect(dealerReadyTextForPurpose(readyText, "own_car")).not.toContain(OFFER.url);
    expect(dealerReadyTextForPurpose(readyText, "pre_purchase")).toContain(OFFER.url);
    expect(dealerReadyTextForPurpose(readyText, null)).toBe(readyText.trim());
  });
});
