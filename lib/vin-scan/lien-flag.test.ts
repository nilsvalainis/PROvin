import { describe, expect, it } from "vitest";
import { vinScanRowHasLien } from "@/lib/vin-scan/lien-flag";

describe("vinScanRowHasLien", () => {
  it("karogs detail vai flags.lien", () => {
    expect(vinScanRowHasLien({ flags: { lien: true } })).toBe(true);
    expect(vinScanRowHasLien({ detail: "Reģistrēta ķīla DK" })).toBe(true);
    expect(vinScanRowHasLien({ detail: "Ķīla / parāds" })).toBe(true);
  });

  it("bez ķīlas", () => {
    expect(vinScanRowHasLien({})).toBe(false);
    expect(vinScanRowHasLien({ detail: "Tikai tehniskā info" })).toBe(false);
    expect(vinScanRowHasLien({ flags: { lien: false } })).toBe(false);
  });
});