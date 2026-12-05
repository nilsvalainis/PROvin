/**
 * Apstiprinājuma e-pasts ar «Steidzami» (Nils 05.12): «Steidzami · +19,99 €» un «Gatavs: ...» visās valodās.
 */
import { describe, expect, it } from "vitest";
import { insertUrgentTextLines, urgentPaymentEmailLines } from "@/lib/email/urgent-email-lines";
import { paymentConfirmationHtml } from "@/lib/email/html-templates";

const U = { product: "audits" as const, phase: "early" as const, priceCents: 1999, deadlineIso: "2026-12-05T22:00:00.000Z" };

describe("urgent e-pasta rindas", () => {
  it("LV/EN/RU/DE", () => {
    expect(urgentPaymentEmailLines(U, "lv")).toEqual([
      { label: "Steidzami", value: "+19,99 €" },
      { label: "Gatavs", value: "šodien līdz 24:00" },
    ]);
    expect(urgentPaymentEmailLines({ ...U, product: "dealer", phase: "late", priceCents: 499 }, "en")).toEqual([
      { label: "Urgent", value: "+€4.99" },
      { label: "Ready", value: "Tomorrow by 12:00" },
    ]);
    expect(urgentPaymentEmailLines(U, "ru")[1]).toEqual({ label: "Готово", value: "сегодня до 24:00" });
    expect(urgentPaymentEmailLines(U, "de")[0]).toEqual({ label: "Express", value: "+19,99 €" });
  });
  it("bez fāzes - konkrēts datums Rīgas laikā", () => {
    expect(urgentPaymentEmailLines({ ...U, phase: null }, "lv")[1]!.value).toBe("06.12.2026 00:00");
  });
  it("teksta versijā aiz summas rindas", () => {
    const text = "Labdien!\n\nSumma: 119,98 €\n\nRēķins...";
    expect(insertUrgentTextLines(text, "119,98 €", urgentPaymentEmailLines(U, "lv"))).toBe(
      "Labdien!\n\nSumma: 119,98 €\nSteidzami · +19,99 €\nGatavs: šodien līdz 24:00\n\nRēķins...",
    );
    expect(insertUrgentTextLines("A", "x", [])).toBe("A");
  });
  it("HTML: rindas zem summas; bez steidzamības - nav", () => {
    const html = paymentConfirmationHtml({
      invoiceUrl: "https://provin.lv/r",
      amountLine: "119,98 €",
      vin: "WBAFF41000L090020",
      extraLines: urgentPaymentEmailLines(U, "lv"),
    });
    expect(html).toContain("data-urgent-lines");
    expect(html).toContain("+19,99 €");
    expect(html).toContain("šodien līdz 24:00");
    expect(html.indexOf("119,98 €")).toBeLessThan(html.indexOf("data-urgent-lines"));
    const plain = paymentConfirmationHtml({ invoiceUrl: "https://provin.lv/r", amountLine: "99,99 €", vin: "-" });
    expect(plain).not.toContain("data-urgent-lines");
  });
});
