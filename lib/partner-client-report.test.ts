import { describe, expect, it } from "vitest";
import {
  emailsMatchForPartnerArchive,
  partnerB2bReportDownloadFilename,
  pickClientReportPdfAttachment,
} from "@/lib/partner-client-report";

describe("pickClientReportPdfAttachment", () => {
  it("prefers the PROVIN report over other PDFs", () => {
    const picked = pickClientReportPdfAttachment([
      { filename: "servisa-izraksts.pdf", contentType: "application/pdf" },
      { filename: "PROVIN_AUDITS_WVWZZZ3CZWE123456.pdf", contentType: "application/pdf" },
      { filename: "foto.jpg", contentType: "image/jpeg" },
    ]);
    expect(picked?.filename).toBe("PROVIN_AUDITS_WVWZZZ3CZWE123456.pdf");
  });

  it("falls back to the first PDF when the report name is generic", () => {
    const picked = pickClientReportPdfAttachment([
      { filename: "atskaite.pdf", contentType: "application/pdf" },
      { filename: "pielikums.pdf", contentType: "application/pdf" },
    ]);
    expect(picked?.filename).toBe("atskaite.pdf");
  });

  it("returns null when there is no PDF", () => {
    expect(
      pickClientReportPdfAttachment([{ filename: "foto.jpg", contentType: "image/jpeg" }]),
    ).toBeNull();
  });
});

describe("partnerB2bReportDownloadFilename", () => {
  it("fallback ar VIN, ja nav saglabāta atskaite", () => {
    expect(partnerB2bReportDownloadFilename({ vin: "WVWZZZ1JZXW000001" })).toBe(
      "PROVIN_BUSINESS_WVWZZZ1JZXW000001.pdf",
    );
  });
});

describe("emailsMatchForPartnerArchive", () => {
  it("matches emails case-insensitively", () => {
    expect(emailsMatchForPartnerArchive("Demo@PROvin.lv", "demo@provin.lv")).toBe(true);
    expect(emailsMatchForPartnerArchive("a@b.example.lv", "c@d.example.lv")).toBe(false);
    expect(emailsMatchForPartnerArchive("", "a@b.example.lv")).toBe(false);
  });
});
