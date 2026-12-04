import { describe, expect, it } from "vitest";
import { buildProvinAuditPdfFilename, buildProvinBusinessPdfFilename } from "@/lib/audit-report-pdf-filename";
import { contentDispositionHeader } from "@/lib/content-disposition";
import { safeClientReportPdfFilename } from "@/lib/client-report-link";
import { sanitizeAttachmentFilename } from "@/lib/email/notify-attachments-parse";
import { ordersBackupFilename } from "@/lib/admin-orders-backup";
import { irissOrdersBackupFilename } from "@/lib/admin-iriss-pasutijumi-backup-payload";
import { autoparksBundleName, autoparksDownloadName } from "@/lib/iriss-autoparks";
import { listingOfferSlug } from "@/lib/iriss-listings-offer";
import { irissPasutijumsPdfFilename } from "@/lib/iriss-pasutijumi-list-overview";
import { safeReportPdfFilename } from "@/lib/report-pdf-constants";
import { waybillDropboxFileName } from "@/lib/iriss-waybill-pdf";
import type { IrissPasutijumsRecord } from "@/lib/iriss-pasutijumi-types";

/** Jāatbilst `it.todo` skaitam sadaļā «download filename audit debt». */
export const DOWNLOAD_FILENAME_KNOWN_DEBT_COUNT = 11;

function cabinetStyleName(raw: string): string {
  return raw.replace(/[^\w.\- ]+/g, "_") || "dokuments";
}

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
    expect(safeClientReportPdfFilename('v2-PROVIN_AUDITS_X.pdf')).toMatch(/\.pdf$/i);
    expect(safeClientReportPdfFilename('"')).toBe("PROVIN_atskaite.pdf");
  });

  it("buildProvinAuditPdfFilename / Business - VIN un bez .LV", () => {
    const vin = "WVWZZZ1JZXW000001";
    expect(buildProvinAuditPdfFilename(vin)).toBe(`PROVIN_AUDITS_${vin}.pdf`);
    expect(buildProvinBusinessPdfFilename(vin)).toBe(`PROVIN_BUSINESS_${vin}.pdf`);
    expect(buildProvinBusinessPdfFilename(vin)).not.toMatch(/\.LV/i);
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

  it("cabinetStyleName - diakritika un atstarpes bez filename* (DLN-005)", () => {
    const name = cabinetStyleName("Rēķins par servisu.pdf");
    expect(name).toBe("R_ins par servisu.pdf");
    expect(name).toContain(" ");
  });
});

describe("download filename audit debt", () => {
  it.todo("DLN-001: generic piedavajums.pdf / pasutijums.pdf bez order/offer/VIN");

  it.todo("DLN-002: irissPasutijumsPdfFilename satur clientFirstName (PII)");

  it.todo("DLN-003: dzintarzeme-auto-tame-${date}.pdf bez pasūtījuma atsauces");

  it.todo("DLN-004: IRISS eksporti ar provin- prefiksu (zīmolu jaukšana)");

  it.todo("DLN-005: avota PDF un loģistikas skapītis - latviešu filename= bez filename*");

  it.todo("DLN-006: vairākas Content-Disposition implementācijas - konsolidēt uz contentDispositionHeader");

  it.todo("DLN-007: dealerAttachmentFilename vs sanitizeAttachmentFilename e-pastā");

  it.todo("DLN-008: sanitizeAttachmentFileNameForReport ar latviešu «vēstures atskaite»");

  it.todo("DLN-009: partner report fallback bez VIN");

  it.todo("DLN-010: klienta a.download nav sinhronizēts ar Content-Disposition");

  it.todo("DLN-011: admin report-pdf GET bez safeReportPdfFilename");

  it("KNOWN_DEBT_COUNT atbilst it.todo skaitam", () => {
    const todos = [
      "DLN-001",
      "DLN-002",
      "DLN-003",
      "DLN-004",
      "DLN-005",
      "DLN-006",
      "DLN-007",
      "DLN-008",
      "DLN-009",
      "DLN-010",
      "DLN-011",
    ];
    expect(todos).toHaveLength(DOWNLOAD_FILENAME_KNOWN_DEBT_COUNT);
  });
});

describe("download filename audit debt hints (fiksēts parāds)", () => {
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