import { describe, expect, it } from "vitest";
import { buildProvinAuditPdfFilename, buildProvinBusinessPdfFilename } from "@/lib/audit-report-pdf-filename";
import { contentDispositionHeader } from "@/lib/content-disposition";
import { safeClientReportPdfFilename } from "@/lib/client-report-link";
import { sanitizeAttachmentFilename } from "@/lib/email/notify-attachments-parse";
import { ordersBackupFilename } from "@/lib/admin-orders-backup";
import { irissOrdersBackupFilename } from "@/lib/admin-iriss-pasutijumi-backup-payload";
import { autoparksBundleName, autoparksDownloadName } from "@/lib/iriss-autoparks";
import { listingOfferSlug } from "@/lib/iriss-listings-offer";
import { irissPasutijumsPdfContentDisposition, irissPasutijumsPdfFilename } from "@/lib/iriss-pasutijumi-list-overview";
import { partnerB2bReportDownloadFilename } from "@/lib/partner-client-report";
import { safeReportPdfFilename, reportPdfPathPrefix } from "@/lib/report-pdf-constants";
import { waybillDropboxFileName } from "@/lib/iriss-waybill-pdf";
import type { IrissPasutijumsRecord } from "@/lib/iriss-pasutijumi-types";

/** Jāatbilst `it.todo` skaitam sadaļā «download filename audit debt». */
export const DOWNLOAD_FILENAME_KNOWN_DEBT_COUNT = 7;

const VIN = "WVWZZZ1JZXW000001";
const SESSION = "cs_test_abc123";

describe("download filename audit guards", () => {
  it("contentDispositionHeader - der Fetch Headers un saglabā latviešu filename*", () => {
    const h = contentDispositionHeader("P02846 Škoda Superb.pdf", "attachment", "pavadzime.pdf");
    expect(() => new Headers({ "Content-Disposition": h })).not.toThrow();
    expect(h).toMatch(/^attachment; filename="[^"]+"; filename\*=UTF-8''/);
    expect(decodeURIComponent(h.split("UTF-8''")[1]!)).toBe("P02846 Škoda Superb.pdf");
  });

  it("safeReportPdfFilename - no Windows bīstamajām zīmēm un pēdiņām", () => {
    expect(safeReportPdfFilename('a b"/<x>.html')).toBe("a_b_x_.pdf");
    expect(safeReportPdfFilename("")).toBe("PROVIN_atskaite.pdf");
  });

  it("safeClientReportPdfFilename - tikai drošs ASCII", () => {
    expect(safeClientReportPdfFilename("v2-PROVIN_AUDITS_X.pdf")).toMatch(/\.pdf$/i);
    expect(safeClientReportPdfFilename('"')).toBe("PROVIN_atskaite.pdf");
  });

  it("buildProvinAuditPdfFilename / Business - VIN un bez .LV", () => {
    expect(buildProvinAuditPdfFilename(VIN)).toBe(`PROVIN_AUDITS_${VIN}.pdf`);
    expect(buildProvinBusinessPdfFilename(VIN)).toBe(`PROVIN_BUSINESS_${VIN}.pdf`);
    expect(buildProvinBusinessPdfFilename(VIN)).not.toMatch(/\.LV/i);
  });

  it("waybillDropboxFileName - numurs, marka, numurzīme", () => {
    expect(
      waybillDropboxFileName({ waybillNo: "P02813", brandModel: "MB E250", plate: "B762-7" }),
    ).toBe("P02813_MB_E250_B762-7.pdf");
  });

  it("ordersBackupFilename - ASCII datums", () => {
    expect(ordersBackupFilename("zip")).toMatch(/^provin-orders-backup-\d{4}-\d{2}-\d{2}\.zip$/);
  });

  it("autoparksDownloadName - diakritika noņemta, atdalītājs domuzīme", () => {
    const name = autoparksDownloadName(
      { make: "Škoda", model: "Superb", vin: "TMBJG9NP9H7045709" },
      { title: "Serviss", stage: "service", fileName: "a.pdf" },
    );
    expect(name).toMatch(/^[\w.\-]+\.pdf$/);
    expect(name.toLowerCase()).toContain("skoda");
  });

  it("autoparksBundleName - PDF paplašinājums", () => {
    const name = autoparksBundleName({ make: "VW", model: "Golf", vin: "WVWZZZ1JZXW000001" }, null);
    expect(name.endsWith(".pdf")).toBe(true);
  });

  it("listingOfferSlug - ASCII ZIP ārējais nosaukums", () => {
    expect(listingOfferSlug("Audi A4 āķis", "2020")).toMatch(/^audi-a4-akis-2020$/);
  });

  it("sanitizeAttachmentFilename - ceļi un whitespace", () => {
    expect(sanitizeAttachmentFilename("C:\\x\\rēķins.pdf", "pielikums.pdf")).toBe("rēķins.pdf".replace(/[^a-zA-Z0-9._\-\s]+/g, "_"));
  });
});

describe("download filename audit debt (atlikušais parāds)", () => {
  it.todo("DLN-001: generic piedavajums.pdf / pasutijums.pdf bez order/offer/VIN");

  it.todo("DLN-002: irissPasutijumsPdfFilename satur clientFirstName (PII)");

  it.todo("DLN-003: dzintarzeme-auto-tame-${date}.pdf bez pasūtījuma atsauces");

  it.todo("DLN-004: IRISS eksporti ar provin- prefiksu (zīmolu jaukšana)");

  it.todo("DLN-007: dealerAttachmentFilename vs sanitizeAttachmentFilename e-pastā");

  it.todo("DLN-008: sanitizeAttachmentFileNameForReport ar latviešu «vēstures atskaite»");

  it.todo("DLN-010: klienta a.download nav sinhronizēts ar Content-Disposition");

  it("KNOWN_DEBT_COUNT atbilst it.todo skaitam", () => {
    const todos = ["DLN-001", "DLN-002", "DLN-003", "DLN-004", "DLN-007", "DLN-008", "DLN-010"];
    expect(todos).toHaveLength(DOWNLOAD_FILENAME_KNOWN_DEBT_COUNT);
  });
});

describe("download filename audit DLN-005 (labots)", () => {
  it("avota PDF un skapīša stils: latviešu burti ar filename*", () => {
    const h = contentDispositionHeader("Rēķins par servisu.pdf", "inline", "dokuments.pdf");
    expect(h).toContain("filename*=");
    expect(decodeURIComponent(h.split("UTF-8''")[1]!)).toBe("Rēķins par servisu.pdf");
    expect(() => new Headers({ "Content-Disposition": h })).not.toThrow();
  });

  it("ASCII Traficom nosaukums filename= nemainās", () => {
    const h = contentDispositionHeader("Traficom FI.pdf", "inline", "Traficom FI.pdf");
    expect(h.startsWith('inline; filename="Traficom FI.pdf"')).toBe(true);
  });
});

describe("download filename audit DLN-006 (labots)", () => {
  it("irissPasutijumsPdfContentDisposition izmanto vienoto helperi", () => {
    const r = {
      brandModel: "VW ID.3",
      clientFirstName: "Aigars",
      orderDate: "2026-08-08",
    } as IrissPasutijumsRecord;
    const h = irissPasutijumsPdfContentDisposition(r, false);
    expect(h).toContain('filename="VW ID.3 Aigars 2026-08-08.pdf"');
    expect(h).toContain("filename*=UTF-8''");
  });
});

describe("download filename audit DLN-009 (labots)", () => {
  it("B2B fallback satur VIN, kad nav saglabātā nosaukuma", () => {
    expect(partnerB2bReportDownloadFilename({ clientReportFilename: "", vin: VIN })).toBe(
      `PROVIN_BUSINESS_${VIN}.pdf`,
    );
  });

  it("saglabā eksplicitu klienta nosaukumu", () => {
    expect(partnerB2bReportDownloadFilename({ clientReportFilename: `PROVIN_BUSINESS_${VIN}.pdf`, vin: VIN })).toBe(
      `PROVIN_BUSINESS_${VIN}.pdf`,
    );
  });
});

describe("download filename audit DLN-011 (labots)", () => {
  it("report-pdf GET nosaukums caur safeReportPdfFilename", () => {
    const pathname = `${reportPdfPathPrefix(SESSION)}1733320000-PROVIN_AUDITS_${VIN}.pdf`;
    const raw = pathname.slice(reportPdfPathPrefix(SESSION).length).replace(/^\d+-/, "");
    const filename = safeReportPdfFilename(raw);
    expect(filename).toBe(`PROVIN_AUDITS_${VIN}.pdf`);
    const h = contentDispositionHeader(filename, "inline", "PROVIN_atskaite.pdf");
    expect(h).toContain(`filename="PROVIN_AUDITS_${VIN}.pdf"`);
  });

  it("nedrošs Blob nosaukums tiek sanitizēts pirms galvenes", () => {
    const pathname = `${reportPdfPathPrefix(SESSION)}1-a"b<x>.pdf`;
    const raw = pathname.slice(reportPdfPathPrefix(SESSION).length).replace(/^\d+-/, "");
    expect(safeReportPdfFilename(raw)).toBe("a_b_x_.pdf");
  });
});

describe("download filename audit debt hints (atlikušais parāds)", () => {
  const sampleOrder = {
    brandModel: "BMW 320",
    clientFirstName: "Janis",
    orderDate: "2026-12-01",
  } as IrissPasutijumsRecord;

  it("irissPasutijumsPdfFilename pašlaik iekļauj klienta vārdu (DLN-002)", () => {
    expect(irissPasutijumsPdfFilename(sampleOrder)).toContain("Janis");
  });

  it("irissOrdersBackupFilename pašlaik provin- prefikss (DLN-004)", () => {
    const fixed = new Date("2026-10-14T12:00:00.000Z");
    expect(irissOrdersBackupFilename("zip", fixed)).toMatch(/^provin-iriss-/);
  });
});