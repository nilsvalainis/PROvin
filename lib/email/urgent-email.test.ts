/** Klienta e-pasts ar «Steidzami» (makets v7, 30.12). */
import { describe, expect, it } from "vitest";
import { buildUrgentPaymentEmail } from "@/lib/email/urgent-email";

const base = {
  totalCents: 11998,
  vin: "WVWZZZ3CZJE123456",
  invoiceUrl: "https://www.provin.lv/api/invoice/download?t=x",
  lang: "lv" as const,
  nowMs: Date.parse("2026-12-05T12:10:00Z"),
};
const audits = { product: "audits" as const, priceCents: 1999, deadlineIso: "2026-12-05T22:00:00.000Z" };
const dealer = { product: "dealer" as const, priceCents: 349, deadlineIso: "2026-12-05T18:10:00.000Z" };

describe("steidzama pasūtījuma e-pasts", () => {
  it("audits: teksts un summas kā maketā", () => {
    const m = buildUrgentPaymentEmail({ ...base, urgent: audits });
    expect(m.subject).toBe("PROVIN audits - pasūtījums saņemts");
    expect(m.text).toContain("Atskaiti plānojam sagatavot šodien līdz 24:00. Ja nepaspēsim, piemaksu atgriezīsim kontā automātiski.");
    expect(m.text).toContain("PROVIN audits: 99,99 €\nSteidzami: 19,99 €\nKopā: 119,98 €\nVIN: WVWZZZ3CZJE123456");
    for (const s of ["Paldies par pasūtījumu", "99,99 €", "19,99 €", "119,98 €", "WVWZZZ3CZJE123456"]) expect(m.html).toContain(s);
  });
  it("dīlera dati", () => {
    const m = buildUrgentPaymentEmail({ ...base, urgent: dealer, totalCents: 2348 });
    expect(m.subject).toBe("Dīlera dati - pasūtījums saņemts");
    expect(m.text).toContain("Datus plānojam sagatavot šodien līdz 20:10.");
    expect(m.text).toContain("Dīlera dati: 19,99 €\nSteidzami: 3,49 €\nKopā: 23,48 €");
  });
  it("piemaksa pēc apmaksas: tikai piemaksas rinda", () => {
    const m = buildUrgentPaymentEmail({ ...base, urgent: { ...audits, addon: true }, totalCents: 1999 });
    expect(m.subject).toBe("PROVIN audits - piemaksa saņemta");
    expect(m.text).toContain("Steidzami: 19,99 €");
    expect(m.text).not.toMatch(/Kopā|99,99 €\nSteidzami/);
  });
  it("EN/RU/DE sava valoda un cena, nekur garās domuzīmes", () => {
    const en = buildUrgentPaymentEmail({ ...base, urgent: audits, lang: "en" });
    expect(en.text).toContain("ready today by midnight");
    expect(en.text).toContain("Total: €119.98");
    for (const lang of ["en", "ru", "de"] as const) {
      const m = buildUrgentPaymentEmail({ ...base, urgent: dealer, totalCents: 2348, lang });
      expect(m.text).toContain("20:10");
      expect(m.subject + m.text).not.toMatch(/[–—]|Steidzami|Kopā/);
    }
  });
});
