import { describe, expect, it } from "vitest";
import { formatPrvInvoiceNumber, parsePrvInvoiceSequence } from "@/lib/invoice-number-format";

describe("PRV invoice numbers", () => {
  it("pads sequence to four digits", () => {
    expect(formatPrvInvoiceNumber(2026, 3)).toBe("PRV-2026-0003");
    expect(formatPrvInvoiceNumber(2026, 12345)).toBe("PRV-2026-12345");
  });

  it("parses valid PRV numbers for the matching year", () => {
    expect(parsePrvInvoiceSequence("PRV-2026-0042", 2026)).toBe(42);
    expect(parsePrvInvoiceSequence("  PRV-2026-0001  ", 2026)).toBe(1);
  });

  it("rejects wrong year, bad format, or zero sequence", () => {
    expect(parsePrvInvoiceSequence("PRV-2025-0001", 2026)).toBeNull();
    expect(parsePrvInvoiceSequence("IRS-2026-0001", 2026)).toBeNull();
    expect(parsePrvInvoiceSequence("PRV-2026-0000", 2026)).toBeNull();
    expect(parsePrvInvoiceSequence("PRV-2026-ABCD", 2026)).toBeNull();
  });
});