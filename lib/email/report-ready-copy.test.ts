import { describe, expect, it } from "vitest";
import { auditCompletedEmailHtml } from "@/lib/email/html-templates";
import {
  buildReportReadyPlainText,
  buildReportReadySubject,
  resolveReportReadyProductKind,
} from "@/lib/email/report-ready-copy";

describe("report-ready product emails", () => {
  it("resolves dealer mini and audits from checkout line", () => {
    expect(resolveReportReadyProductKind({ checkoutLine: "dealer" })).toBe("dealer");
    expect(resolveReportReadyProductKind({ checkoutLine: "mini" })).toBe("mini");
    expect(resolveReportReadyProductKind({ checkoutLine: "premium" })).toBe("audits");
  });

  it("builds dealer subject without a consumer discount", () => {
    expect(buildReportReadySubject("dealer", "WAUZZZF44LA062962")).toBe(
      "PROVIN · Atskaite gatava · Oficiālā dīlera dati · WAUZZZF44LA062962",
    );
    const text = buildReportReadyPlainText({
      kind: "dealer",
      vin: "WAUZZZF44LA062962",
      attachmentLines: ["OFICIALA_DILERA_DATI.pdf"],
    });
    expect(text).toContain("oficiālā dīlera dati");
    expect(text).toContain("OFICIALA_DILERA_DATI.pdf");
    expect(text).not.toContain("20%");
    expect(text).not.toContain("79,99");
    expect(text).not.toContain("PROVIN AUDITS");
    expect(text).not.toContain("Nils");
    expect(text).toContain("PROVIN.LV");
    expect(text).not.toContain("PROVIN.LV komanda");
    expect(text).not.toContain("g.page");
    expect(text).not.toMatch(/—/);
  });

  it("builds mini and audits bodies", () => {
    expect(buildReportReadySubject("mini", "ABC")).toBe("PROVIN · Atskaite gatava · PROVIN MINI");
    expect(buildReportReadyPlainText({ kind: "mini", vin: "ABC", attachmentLines: [] })).toContain(
      "PROVIN MINI atskaite",
    );
    expect(buildReportReadyPlainText({ kind: "audits", vin: "ABC", attachmentLines: [] })).toContain(
      "Kopsavilkuma PDF atskaiti",
    );
  });

  it("dealer HTML does not offer a consumer discount", () => {
    const html = auditCompletedEmailHtml({
      carVin: "WAUZZZF44LA062962",
      attachmentLines: ["dileris.pdf"],
      productKind: "dealer",
    });
    expect(html).toContain("oficiālā dīlera");
    expect(html).not.toContain("Pasūtīt PROVIN AUDITS");
    expect(html).not.toContain("20%");
    expect(html).not.toContain("79,99");
    expect(html).not.toContain("Nils");
  });

  it("never adds the Google review to the report HTML (separate email since 26.11)", () => {
    const off = auditCompletedEmailHtml({
      carVin: "ABC",
      attachmentLines: [],
      productKind: "audits",
    });
    expect(off).not.toContain("g.page");

    const on = auditCompletedEmailHtml({
      carVin: "ABC",
      attachmentLines: [],
      productKind: "audits",
      includeGoogleReview: true,
    });
    expect(on).not.toContain("atsauksmi");
    expect(on).not.toContain("g.page");
  });

  it("rebrands B2B client report-ready mail to PROVIN without Nils or IRISS", () => {
    const text = buildReportReadyPlainText({
      kind: "audits",
      vin: "WVWZZZ3HZHE703058",
      attachmentLines: ["PROVIN_atskaite.pdf"],
      includeGoogleReview: true,
      b2bClient: true,
    });
    expect(text).toContain("PROVIN AUDITS atskaite");
    expect(text).toContain("Ar cieņu,\nPROVIN");
    expect(text).not.toContain("Nils");
    expect(text).not.toContain("IRISS");
    expect(text).not.toContain("PROVIN.LV");
    expect(text).not.toContain("g.page");
    expect(text).not.toMatch(/[–—]/);

    const html = auditCompletedEmailHtml({
      carVin: "WVWZZZ3HZHE703058",
      attachmentLines: ["PROVIN_atskaite.pdf"],
      productKind: "audits",
      includeGoogleReview: true,
      b2bClient: true,
    });
    expect(html).toContain("#0061D2");
    expect(html).toContain("Ar cieņu,<br/><span style=\"color:#0061D2;font-weight:600;\">PROVIN</span>");
    expect(html).not.toContain("Nils / IRISS");
    expect(html).not.toContain("PROVIN.LV");
    expect(html).not.toContain("g.page");
    expect(html).not.toMatch(/[–—]/);

    const retail = auditCompletedEmailHtml({
      carVin: "WVWZZZ3HZHE703058",
      attachmentLines: ["PROVIN_atskaite.pdf"],
      productKind: "audits",
    });
    expect(retail).not.toContain("Nils");
    expect(retail).toContain("PROVIN.LV");
  });

  it("never adds the Google review to the report text (separate email since 26.11)", () => {
    const off = buildReportReadyPlainText({
      kind: "mini",
      vin: "ABC",
      attachmentLines: [],
    });
    expect(off).not.toContain("g.page");

    const on = buildReportReadyPlainText({
      kind: "mini",
      vin: "ABC",
      attachmentLines: [],
      includeGoogleReview: true,
    });
    expect(on).not.toContain("g.page");
    expect(on).not.toContain("Nils");
    expect(on.trim().endsWith("PROVIN.LV")).toBe(true);
  });

  it("omits VIN parentheses when the VIN is missing or invalid", () => {
    expect(buildReportReadySubject("dealer")).toBe("PROVIN · Atskaite gatava · Oficiālā dīlera dati");
    expect(buildReportReadySubject("dealer", "")).toBe("PROVIN · Atskaite gatava · Oficiālā dīlera dati");
    expect(buildReportReadySubject("dealer", "ABC")).toBe("PROVIN · Atskaite gatava · Oficiālā dīlera dati");
    expect(buildReportReadySubject("mini", "ABC")).toBe("PROVIN · Atskaite gatava · PROVIN MINI");
    expect(buildReportReadySubject("audits", "  ")).toBe("PROVIN · Atskaite gatava · PROVIN AUDITS");
  });

  it("sends the dealer ready subject and body in the client's chosen language", () => {
    expect(buildReportReadySubject("dealer", "WAUZZZF44LA062962", "en")).toBe(
      "PROVIN · Report ready · Official dealer data · WAUZZZF44LA062962",
    );
    expect(buildReportReadySubject("dealer", "WAUZZZF44LA062962", "ru")).toBe(
      "PROVIN · Отчёт готов · Официальные данные дилера · WAUZZZF44LA062962",
    );
    expect(buildReportReadySubject("dealer", "WAUZZZF44LA062962", "de")).toBe(
      "PROVIN · Bericht fertig · Offizielle Händlerdaten · WAUZZZF44LA062962",
    );

    const textEn = buildReportReadyPlainText({
      kind: "dealer",
      vin: "WAUZZZF44LA062962",
      attachmentLines: ["OFICIALA_DILERA_DATI_EN.pdf"],
      lang: "en",
    });
    expect(textEn).toContain("Hello!");
    expect(textEn).toContain("The official dealer data you ordered is ready.");
    expect(textEn).toContain("You will find attached:");
    expect(textEn).toContain("OFICIALA_DILERA_DATI_EN.pdf");
    expect(textEn).toContain("Best regards,");
    expect(textEn).not.toContain("Nils");
    expect(textEn).not.toContain("Labdien!");
    expect(textEn).not.toMatch(/[–—]/);

    const htmlDe = auditCompletedEmailHtml({
      carVin: "WAUZZZF44LA062962",
      attachmentLines: ["OFICIALA_DILERA_DATI_DE.pdf"],
      productKind: "dealer",
      lang: "de",
    });
    expect(htmlDe).toContain('<html lang="de">');
    expect(htmlDe).toContain("Guten Tag!");
    expect(htmlDe).toContain("Sie können auf diese E-Mail antworten - wir lesen jede Antwort.");
    expect(htmlDe).not.toContain("Šis e-pasts nosūtīts automātiski.");
    expect(htmlDe).not.toContain("automatisch gesendet");

    const textRuMini = buildReportReadyPlainText({ kind: "mini", vin: "ABC", attachmentLines: [], lang: "ru" });
    expect(textRuMini).toContain("Здравствуйте!");
    expect(textRuMini).toContain("Ваш отчёт PROVIN MINI готов");

    const textDeAudits = buildReportReadyPlainText({ kind: "audits", vin: "ABC", attachmentLines: [], lang: "de" });
    expect(textDeAudits).toContain("Zusammenfassung als PDF-Bericht");
  });
});
