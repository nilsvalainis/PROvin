/**
 * BMW WBA0SINT0X0000001: OneAuto API dublikāts (23.07.2026, 204 356 km = 30.06.2023 ieraksts ar pārvilktu datumu)
 * nedrīkst kļūt par «odometra kritumu». Admin labotas dīlera rindas ir noteicošās.
 */
import { describe, expect, it } from "vitest";

import { createDefaultSourceBlocks, type AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import { dropDuplicateOneautoServiceEvents, filledOneautoServiceEvents } from "@/lib/oneauto-catalog";
import { emptyOneautoIngest } from "@/lib/oneauto-to-auto-records";
import { collectUnifiedMileageRows, isVendorListingMileageSource } from "@/lib/unified-mileage";

const WORKS = "Dzinēja spilveni nomainīti\nPriekšējie bremžu kluči";
const ORIGINAL = [
  { date: "30.06.2023", odometer: "204356", place: "München", works: WORKS },
  { date: "23.07.2026", odometer: "204356", place: "München", works: WORKS },
];

function blockWith(patch: Partial<AutoRecordsBlockState>): AutoRecordsBlockState {
  return {
    ...createDefaultSourceBlocks().auto_records,
    oneautoIngest: { ...emptyOneautoIngest(), serviceTimelineOriginal: ORIGINAL },
    ...patch,
  };
}

function dealerKeys(autoRecordsBlock: AutoRecordsBlockState): string[] {
  const rows = collectUnifiedMileageRows({ autoRecordsBlock }, { dropDealerDuplicates: true });
  return rows.map((r) => `${r.date}|${r.odometer.replace(/\D/g, "")}`);
}

describe("OneAuto dublikāts nav jauns nobraukuma punkts", () => {
  it("vēlāka datuma ieraksts ar to pašu km un tiem pašiem darbiem tiek izmests", () => {
    const out = dropDuplicateOneautoServiceEvents(filledOneautoServiceEvents(ORIGINAL));
    expect(out.map((e) => e.date)).toEqual(["30.06.2023"]);
  });

  it("citi darbi ar to pašu km (īsts atkārtots apmeklējums) paliek", () => {
    const out = dropDuplicateOneautoServiceEvents([
      ORIGINAL[0]!,
      { date: "23.07.2026", odometer: "204356", place: "Rīga", works: "Gaisa filtra maiņa\nSalona filtrs" },
    ]);
    expect(out).toHaveLength(2);
  });

  it("dīlera rindas no dublikāta nerada punktu 23.07.2026", () => {
    const block = blockWith({
      serviceHistory: [
        { date: "30.06.2023", odometer: "204356", country: "Vācija" },
        { date: "23.07.2026", odometer: "204356", country: "Vācija" },
      ],
      serviceWorks: [{ date: "30.06.2023", odometer: "204356", location: "München", works: WORKS }],
    });
    const keys = dealerKeys(block);
    expect(keys.some((k) => k.startsWith("23.07.2026"))).toBe(false);
    expect(keys.some((k) => k.startsWith("30.06.2023"))).toBe(true);
  });

  it("admin labotas rindas ir noteicošas: izdzēstā oriģināla rinda netiek lietota", () => {
    const original = [
      { date: "01.03.2022", odometer: "150000", place: "Rīga", works: "Eļļas serviss" },
      { date: "10.05.2023", odometer: "190000", place: "Rīga", works: "Bremžu diski" },
    ];
    const block = blockWith({
      oneautoIngest: { ...emptyOneautoIngest(), serviceTimelineOriginal: original },
      serviceHistory: [
        { date: "01.03.2022", odometer: "150000", country: "Latvija" },
        { date: "10.05.2023", odometer: "190000", country: "Latvija" },
      ],
      serviceWorks: [{ date: "01.03.2022", odometer: "150000", location: "Rīga", works: "Eļļas serviss" }],
    });
    const keys = dealerKeys(block);
    expect(keys.some((k) => k.startsWith("10.05.2023"))).toBe(false);
    expect(keys.some((k) => k.startsWith("01.03.2022"))).toBe(true);
  });
});

describe("sludinājuma avots", () => {
  it("vendora (AutoDNA) sludinājums nav pašreizējais sludinājums", () => {
    expect(isVendorListingMileageSource({ sourceLabel: "AutoDNA (sludinājums)" })).toBe(true);
    expect(isVendorListingMileageSource({ sourceLabel: "ss.lv" })).toBe(false);
  });
});
