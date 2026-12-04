/**
 * Datumu un laika joslu audits (Europe/Riga uz Vercel UTC).
 * Fiksēts laiks + TZ=UTC (Vitest noklusējums) simulē serveri.
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { cspReportDayKey } from "@/lib/csp-report-store";
import { ordersBackupFilename } from "@/lib/admin-orders-backup";
import {
  irissOrdersBackupFilename,
} from "@/lib/admin-iriss-pasutijumi-backup-payload";
import { irissPasutijumiListPdfFilename } from "@/lib/iriss-pasutijumi-list-overview";
import { draftBackupDateSlug } from "@/lib/admin-drafts-daily-backup";
import { defaultArchivePhotoGroupTitle } from "@/lib/photo-group-default-title";
import { filterLogisticsOrdersByView } from "@/lib/iriss-logistics-archive";
import { getNextInspectionDateUiFlag } from "@/lib/csdd-ui-flags";
import { fallbackB2bTopupInvoiceNumber } from "@/lib/b2b-topup-invoice";
import { dealerRiskCarAgeMonths } from "@/lib/dealer-data-risk";
import {
  formatRigaInvoiceDateDot,
  rigaYmd,
  rigaYearFromUnixSec,
} from "@/lib/riga-datetime";
import type { LogisticsOrder } from "@/lib/iriss-logistics-types";

afterEach(() => {
  vi.useRealTimers();
});

describe("rigaYmd ap pusnakti un DST (servera UTC)", () => {
  it("ziemā: pēc 22:00 UTC jau nākamā Rīgas diena", () => {
    expect(rigaYmd(new Date("2026-01-02T22:00:00.000Z"))).toBe("2026-01-03");
    expect(rigaYmd(new Date("2026-01-02T21:59:59.000Z"))).toBe("2026-01-02");
  });

  it("vasarā: pēc 21:00 UTC jau nākamā Rīgas diena", () => {
    expect(rigaYmd(new Date("2026-07-01T21:00:00.000Z"))).toBe("2026-07-02");
    expect(rigaYmd(new Date("2026-07-01T20:59:59.000Z"))).toBe("2026-07-01");
  });

  it("DST pāreja oktobrī: pusnakts Rīgā", () => {
    expect(rigaYmd(new Date("2026-10-24T21:30:00.000Z"))).toBe("2026-10-25");
  });

  it("DST pāreja martā: pusnakts Rīgā", () => {
    expect(rigaYmd(new Date("2026-03-28T22:30:00.000Z"))).toBe("2026-03-29");
  });
});

describe("dienas atslēgas un rezerves kopiju failu nosaukumi", () => {
  const edge = new Date("2026-10-24T21:45:00.000Z"); // 25.10. 00:45 Rīgā

  it("CSP Redis/Blob dienas prefikss seko Rīgai", () => {
    expect(cspReportDayKey(edge)).toBe("provin:csp:2026-10-25");
    expect(cspReportDayKey(new Date("2026-01-02T23:00:00.000Z"))).toBe("provin:csp:2026-01-03");
  });

  it("admin eksportu fallback datumi", () => {
    expect(ordersBackupFilename("zip", edge)).toBe("provin-orders-backup-2026-10-25.zip");
    expect(irissOrdersBackupFilename("json", edge)).toBe("provin-iriss-pasutijumi-backup-2026-10-25.json");
    expect(irissPasutijumiListPdfFilename(edge)).toBe("provin-pasutijumu-saraksts-2026-10-25.pdf");
    expect(draftBackupDateSlug(edge)).toBe("2026-10-25");
  });

  it("foto grupas virsraksts serverī", () => {
    expect(defaultArchivePhotoGroupTitle(edge)).toBe("Arhīva fotogrāfijas 2026-10-25");
  });
});

describe("loģistikas «šodien» skats", () => {
  const lo = (id: string, pickup: string): LogisticsOrder =>
    ({
      id,
      archived: false,
      status: "ready",
      pickupDate: pickup,
      nextAction: "",
    }) as LogisticsOrder;

  it("noklusējuma šodienas datums ir Rīgā, ne UTC", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T22:30:00.000Z")); // 04.12. 00:30 Rīgā
    expect(filterLogisticsOrdersByView([lo("a", "2026-12-04")], "today").map((o) => o.id)).toEqual(["a"]);
    expect(filterLogisticsOrdersByView([lo("b", "2026-12-03")], "today").map((o) => o.id)).toEqual([]);
  });
});

describe("CSDD nākamā apskate pret Rīgas «šodien»", () => {
  it("30 dienu robeža ap UTC pusnakti", () => {
    const ref = new Date("2026-06-01T22:30:00.000Z"); // 02.06. Rīgā
    expect(getNextInspectionDateUiFlag("2026-07-01", ref)).toBe("red");
    expect(getNextInspectionDateUiFlag("2026-08-02", ref)).toBe("yellow");
    expect(getNextInspectionDateUiFlag("2026-09-02", ref)).toBe("none");
  });
});

describe("B2B IRS rēķina gads", () => {
  it("janvāra 1. pēc pusnakts Rīgā = jaunais gads, arī ja UTC vēl iepriekšējā gadā", () => {
    const created = Math.floor(new Date("2025-12-31T22:30:00.000Z").getTime() / 1000);
    expect(rigaYearFromUnixSec(created)).toBe(2026);
    expect(fallbackB2bTopupInvoiceNumber("cs_demo", created)).toMatch(/^IRS-2026-/);
  });
});

describe("PKD rēķina datums LV", () => {
  it("formatē Europe/Riga, ne getDate() UTC", () => {
    expect(formatRigaInvoiceDateDot(new Date("2026-10-24T21:00:00.000Z"))).toBe("25.10.2026.");
  });
});

describe("dīlera riska auto vecums mēnešos", () => {
  it("«šodien» mēnesis pēc Rīgas kalendāra", () => {
    const now = new Date("2026-01-01T00:30:00.000Z"); // 01:30 Rīgā 01.01.
    expect(dealerRiskCarAgeMonths({ firstRegistration: "2020-01-15" }, now)).toBe(72);
  });
});