import { describe, expect, it } from "vitest";
import { formatPrvInvoiceNumber, parsePrvInvoiceSequence } from "@/lib/invoice-number-format";

describe("formatPrvInvoiceNumber", () => {
  it("zero-pads sequence to four digits", () => {
    expect(formatPrvInvoiceNumber(2026, 1)).toBe("PRV-2026-0001");
    expect(formatPrvInvoiceNumber(2026, 42)).toBe("PRV-2026-0042");
    expect(formatPrvInvoiceNumber(2026, 9999)).toBe("PRV-2026-9999");
  });
});

describe("parsePrvInvoiceSequence", () => {
  it("parses matching year and positive sequence", () => {
    expect(parsePrvInvoiceSequence("PRV-2026-0007", 2026)).toBe(7);
    expect(parsePrvInvoiceSequence("  PRV-2026-0042  ", 2026)).toBe(42);
  });

  it("returns null for wrong year, bad format, or non-positive seq", () => {
    expect(parsePrvInvoiceSequence("PRV-2025-0001", 2026)).toBeNull();
    expect(parsePrvInvoiceSequence("PRV-2026-ABCD", 2026)).toBeNull();
    expect(parsePrvInvoiceSequence("INV-2026-0001", 2026)).toBeNull();
    expect(parsePrvInvoiceSequence("PRV-2026-0000", 2026)).toBeNull();
    expect(parsePrvInvoiceSequence("", 2026)).toBeNull();
  });
});