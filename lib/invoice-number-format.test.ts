import { describe, expect, it } from "vitest";
import {
  formatPrvInvoiceNumber,
  invoiceYearRiga,
  parsePrvInvoiceSequence,
} from "@/lib/invoice-number-format";

describe("formatPrvInvoiceNumber", () => {
  it("pads sequence to four digits", () => {
    expect(formatPrvInvoiceNumber(2026, 1)).toBe("PRV-2026-0001");
    expect(formatPrvInvoiceNumber(2026, 42)).toBe("PRV-2026-0042");
  });
});

describe("parsePrvInvoiceSequence", () => {
  it("parses matching year", () => {
    expect(parsePrvInvoiceSequence("PRV-2026-0007", 2026)).toBe(7);
  });

  it("rejects wrong year", () => {
    expect(parsePrvInvoiceSequence("PRV-2025-0007", 2026)).toBeNull();
  });
});

describe("rēķina gads (Rīgas laiks)", () => {
  it("pusnakts Rīgā, nevis UTC", () => {
    expect(invoiceYearRiga(Date.parse("2026-12-31T21:59:59Z") / 1000)).toBe(2026);
    expect(invoiceYearRiga(Date.parse("2026-12-31T22:00:00Z") / 1000)).toBe(2027);
    expect(invoiceYearRiga(Date.parse("2027-01-01T00:00:00Z") / 1000)).toBe(2027);
  });
});
