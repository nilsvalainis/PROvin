import { describe, expect, it } from "vitest";
import {
  dealerLogToMileageRows,
  emptyOutvinDataBundle,
  hasOutvinPurchaseForType,
  outvinBundleHasStructuredContent,
  outvinDealerServiceRowHasData,
  outvinEuropeanRowHasData,
  outvinUsCarfaxHasData,
  parseOutvinDataBundleRaw,
} from "@/lib/outvin-data-bundle";

const VIN = "TESTVIN00000000001";

describe("outvin data bundle helpers", () => {
  it("detects purchases by history type", () => {
    const b = emptyOutvinDataBundle(VIN);
    expect(hasOutvinPurchaseForType(b, 1)).toBe(false);
    b.purchases.push({ historyType: 1, fetchedAt: "2026-01-01T00:00:00.000Z", payload: {} });
    expect(hasOutvinPurchaseForType(b, 1)).toBe(true);
    expect(hasOutvinPurchaseForType(b, 2)).toBe(false);
  });

  it("strips dealer log to mileage rows", () => {
    const rows = dealerLogToMileageRows([
      { date: "01.01.2026", odometer: "120 000", country: "LV", serviceNotes: "oil" },
    ]);
    expect(rows).toEqual([{ date: "01.01.2026", odometer: "120 000", country: "LV" }]);
  });

  it("reports structured content when dealer row or purchase exists", () => {
    const empty = emptyOutvinDataBundle(VIN);
    expect(outvinBundleHasStructuredContent(empty)).toBe(false);
    empty.dealerServiceLog[0]!.odometer = "1";
    expect(outvinBundleHasStructuredContent(empty)).toBe(true);
  });

  it("row has-data guards ignore whitespace", () => {
    expect(outvinDealerServiceRowHasData({ date: "  ", odometer: "", country: "", serviceNotes: "" })).toBe(false);
    expect(outvinEuropeanRowHasData({ date: "", country: "LV", registerType: "", details: "" })).toBe(true);
    expect(outvinUsCarfaxHasData({ importDate: "", registeredDamage: "", auctionData: "", usOdometer: "", notes: "x" })).toBe(
      true,
    );
  });

  it("parses raw bundle when vin key missing uses fallback", () => {
    const parsed = parseOutvinDataBundleRaw({ purchases: [] }, VIN);
    expect(parsed?.vin).toBe(VIN);
  });

  it("uses fallbackVin when raw vin key is empty string", () => {
    const parsed = parseOutvinDataBundleRaw({ vin: "", purchases: [] }, VIN);
    expect(parsed?.vin).toBe(VIN);
  });
});