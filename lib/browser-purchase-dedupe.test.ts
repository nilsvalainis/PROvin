import { describe, expect, it } from "vitest";
import {
  BROWSER_PURCHASE_DEDUPE_TTL_MS,
  formatPurchaseDedupeRecord,
  hasPurchaseConversionFired,
  markPurchaseConversionFired,
  parsePurchaseDedupeRecord,
} from "@/lib/browser-purchase-dedupe";

describe("browser purchase dedupe", () => {
  it("marks and detects fired conversion within TTL", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    const now = 1_700_000_000_000;
    expect(hasPurchaseConversionFired(storage, "provin_gads_purchase_cs_test_abc", now)).toBe(false);
    markPurchaseConversionFired(storage, "provin_gads_purchase_cs_test_abc", now);
    expect(hasPurchaseConversionFired(storage, "provin_gads_purchase_cs_test_abc", now + 1000)).toBe(true);
    expect(
      hasPurchaseConversionFired(storage, "provin_gads_purchase_cs_test_abc", now + BROWSER_PURCHASE_DEDUPE_TTL_MS),
    ).toBe(false);
  });

  it("accepts legacy value 1", () => {
    expect(parsePurchaseDedupeRecord("1", Date.now())).toBe(true);
  });

  it("formats record with timestamp prefix", () => {
    expect(formatPurchaseDedupeRecord(123)).toBe("t:123");
  });
});