import { describe, expect, it } from "vitest";
import { logisticsPurchaseNumbers } from "./iriss-logistics-purchase-form";

describe("«Nopirkts» loga skaitļi", () => {
  it.each([
    ["12 500", 12500],
    ["12\u00a0500 €", 12500],
    ["12.500", 12500],
    ["12500,50", 12500.5],
    ["9800", 9800],
    ["12.500,50", 12500.5],
    ["12,500", 12500],
    ["12,5", 12.5],
  ])("cena «%s» -> %s (agrāk atstarpe apgrieza summu)", (raw, want) => {
    expect(logisticsPurchaseNumbers(raw, "")).toEqual({ ok: true, priceEur: want, mileageKm: null });
  });

  it.each([
    ["120 000", 120000],
    ["120.000", 120000],
    ["99000 km", 99000],
    ["120 000 km ", 120000],
  ])("nobraukums «%s» -> %s", (raw, want) => {
    expect(logisticsPurchaseNumbers("", raw)).toEqual({ ok: true, priceEur: null, mileageKm: want });
  });

  it("nenolasāmu vērtību nesaglabā klusām kā tukšu", () => {
    expect(logisticsPurchaseNumbers("nezinu", "")).toMatchObject({ ok: false, message: expect.stringContaining("Cenu") });
    expect(logisticsPurchaseNumbers("", "ap 100")).toMatchObject({ ok: false, message: expect.stringContaining("Nobraukumu") });
  });
});
