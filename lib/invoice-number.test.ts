import { describe, expect, it } from "vitest";

import { fallbackInvoiceNumber } from "@/lib/invoice-number";

describe("invoice-number fallback", () => {
  const created = 1_700_000_000; // 2023-11-14 UTC

  it("formāts PRV-GADS-XXXX", () => {
    expect(fallbackInvoiceNumber("cs_demo_sess_01", created)).toMatch(/^PRV-2023-\d{4}$/);
  });

  it("deterministisks vienai sesijai", () => {
    const a = fallbackInvoiceNumber("cs_repeat_01", created);
    const b = fallbackInvoiceNumber("cs_repeat_01", created);
    expect(a).toBe(b);
  });

  it("atšķiras starp sesijām", () => {
    const a = fallbackInvoiceNumber("cs_a", created);
    const b = fallbackInvoiceNumber("cs_b", created);
    expect(a).not.toBe(b);
  });

  it("tukša sesija joprojām dod numuru", () => {
    expect(fallbackInvoiceNumber("", created)).toMatch(/^PRV-2023-\d{4}$/);
  });
});