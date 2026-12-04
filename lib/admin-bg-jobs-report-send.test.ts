import { describe, expect, it } from "vitest";
import {
  parseReportSendJobInput,
  reportSendAttachmentNames,
  reportSendContentKey,
} from "@/lib/admin-bg-jobs-report-send";
import { bgJobBannerLine } from "@/lib/admin-bg-jobs-view";

const SID = "cs_test_a1B2c3";
const HTML = `admin-report-pdf/${SID}/1700000000000-atskaite.html`;
const PDF = `admin-report-pdf/${SID}/1700000000001-PROVIN_AUDITS_WDC0000000TEST001.pdf`;

describe("report_send satura atslēga", () => {
  const base = {
    customerEmail: "Klients@Example.com ",
    customSubject: "Atskaite",
    customText: "Labdien,\n\nAtskaite pielikumā.",
    lang: "lv",
    auditSend: { situation: "ready", kind: "audits" },
    attachmentNames: ["b.pdf", "a.jpg"],
  };

  it("tas pats saturs -> tā pati atslēga (e-pasta reģistrs, atstarpes, failu secība nav svarīga)", () => {
    expect(reportSendContentKey(base)).toBe(
      reportSendContentKey({ ...base, customerEmail: "klients@example.com", customText: "Labdien, Atskaite pielikumā.", attachmentNames: ["a.jpg", "b.pdf"] }),
    );
  });

  it("cits teksts, saņēmējs, valoda, PDF veids vai faili -> cita atslēga", () => {
    const k = reportSendContentKey(base);
    expect(reportSendContentKey({ ...base, customText: "Cits" })).not.toBe(k);
    expect(reportSendContentKey({ ...base, customerEmail: "cits@example.com" })).not.toBe(k);
    expect(reportSendContentKey({ ...base, lang: "en" })).not.toBe(k);
    expect(reportSendContentKey({ ...base, auditSend: { kind: "business" } })).not.toBe(k);
    expect(reportSendContentKey({ ...base, attachmentNames: ["a.jpg"] })).not.toBe(k);
  });

  it("priekšpārbaudes un izveides atslēga sakrīt (nosaukumi no Blob pielikumiem)", () => {
    const notify = { ...base, blobAttachments: [{ url: "https://x/1", filename: "a.jpg" }, { url: "https://x/2", filename: "b.pdf" }] };
    expect(reportSendContentKey({ ...notify, attachmentNames: reportSendAttachmentNames(notify) })).toBe(reportSendContentKey(base));
  });
});

describe("report_send ievade", () => {
  it("pieņem HTML vai PDF tikai sava pasūtījuma mapē", () => {
    expect(parseReportSendJobInput(SID, { htmlPathname: HTML, filename: "PROVIN_AUDITS_X.pdf", notify: {} }).ok).toBe(true);
    expect(parseReportSendJobInput(SID, { pdfPathname: PDF, filename: "x.pdf", notify: {} }).ok).toBe(true);
    expect(parseReportSendJobInput("cs_cits_pasutijums", { htmlPathname: HTML, filename: "x.pdf", notify: {} }).ok).toBe(false);
    expect(parseReportSendJobInput(SID, { htmlPathname: `admin-report-pdf/${SID}/../x.html`, filename: "x.pdf", notify: {} }).ok).toBe(false);
    expect(parseReportSendJobInput(SID, { filename: "x.pdf", notify: {} }).ok).toBe(false);
  });

  it("klients nevar iestatīt servera PDF ceļu vai citu pasūtījumu sūtīšanas ķermenī", () => {
    const r = parseReportSendJobInput(SID, {
      htmlPathname: HTML,
      filename: "PROVIN AUDITS/../x.pdf",
      notify: { sessionId: "cs_cits", serverPdfPathname: PDF, customSubject: "S" },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.input.notify).toEqual({ customSubject: "S" });
    expect(r.input.filename).toMatch(/^[A-Za-z0-9._-]+\.pdf$/);
  });
});

describe("paziņojuma teksts", () => {
  const j = { type: "report_send", attempts: 0, maxAttempts: 3 } as const;
  it("statusi latviski", () => {
    expect(bgJobBannerLine({ ...j, status: "running" }).title).toBe("Gatavo PDF fonā");
    expect(bgJobBannerLine({ ...j, status: "running", attempts: 1 }).detail).toBe("2. mēģinājums no 3");
    expect(bgJobBannerLine({ ...j, status: "done", result: { sentTo: "a@b.example.lv" } })).toEqual({ title: "PDF nosūtīts", detail: "Uz a@b.example.lv" });
    expect(bgJobBannerLine({ ...j, status: "error", error: "SMTP" })).toEqual({ title: "PDF nav nosūtīts - kļūda", detail: "SMTP" });
    expect(bgJobBannerLine({ ...j, status: "error", uncertain: true }).title).toBe("Nav zināms, vai aizgāja");
  });
});
