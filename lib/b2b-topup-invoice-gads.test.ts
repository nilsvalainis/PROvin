import { beforeEach, describe, expect, it, vi } from "vitest";

const next = vi.hoisted(() => vi.fn(async (_year: number, _file: string) => 1));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/invoice-counter", () => ({ nextInvoiceSequenceForYear: next }));
vi.mock("@/lib/admin-order-draft-store", () => ({
  readOrderDraft: async () => null,
  isOrderDraftStorageDurable: () => true,
  assignOrderDraftInvoiceNumber: async (_id: string, n: string) => n,
}));

import { fallbackB2bTopupInvoiceNumber } from "@/lib/b2b-topup-invoice";
import { getOrCreateB2bTopupInvoiceNumber } from "@/lib/b2b-topup-invoice-number";

const unix = (iso: string) => Date.parse(iso) / 1000;
/** 23:59:59 un 00:00:00 Rīgā (UTC+2). */
const CASES: [string, number][] = [
  ["2026-12-31T21:59:59Z", 2026],
  ["2026-12-31T22:00:00Z", 2027],
  ["2027-01-01T00:00:00Z", 2027],
];

describe("maka papildināšanas rēķina gads pēc Rīgas laika", () => {
  beforeEach(() => next.mockClear());

  it.each(CASES)("%s -> %i", async (iso, year) => {
    expect(await getOrCreateB2bTopupInvoiceNumber("cs_test_izdomats", unix(iso))).toBe(`IRS-${year}-0001`);
    expect(next.mock.calls[0]?.[0]).toBe(year);
    expect(fallbackB2bTopupInvoiceNumber("cs_test_izdomats", unix(iso))).toMatch(new RegExp(`^IRS-${year}-\\d{4}$`));
  });
});
