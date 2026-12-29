import { describe, expect, it } from "vitest";

import { agreedOemOilInterval, oemOilLookupIsFresh, oemOilLookupKey, oemOilVehicle, parseOemOilAnswer } from "@/lib/oem-oil-lookup";

const src = [{ title: "Manual", url: "https://example.eu/a" }];
const ans = (km: number | null, months: number | null, kmMin: number | null = null) =>
  parseOemOilAnswer(JSON.stringify({ km, km_min: kmMin, months, sources: src }), "m");

describe("ražotāja eļļas intervāla meklēšana (3B)", () => {
  it("mēnešus un apakšējo robežu ņem tikai, ja abi sakrīt", () => {
    expect(agreedOemOilInterval(ans(30_000, 24, 15_000), ans(30_000, 12))).toEqual({ km: 30_000, kmMin: null, months: null });
    expect(agreedOemOilInterval(ans(30_000, 24), ans(30_000, 24))).toEqual({ km: 30_000, kmMin: null, months: 24 });
  });

  it("neticamu skaitli un avotu bez saites atmet", () => {
    expect(ans(300_000, 12).oem).toBeNull();
    expect(parseOemOilAnswer('{"km":20000,"sources":[{"url":"grāmata"}]}', "m").sources).toEqual([]);
  });

  it("par maz datu par auto - nemeklē; VIN no apraksta izņem", () => {
    expect(oemOilVehicle({ makeModel: "Volvo XC60", year: 2018 })).toBeNull();
    expect(oemOilVehicle({ makeModel: "Volvo XC60", engineCode: "D4204T5" })).toBeNull();
    const v = oemOilVehicle({ makeModel: "Volvo XC60 YV1TEST0000000001", engineCode: "d4204 t5", year: 2018 })!;
    expect(v.makeModel).toBe("Volvo XC60");
    expect(oemOilLookupKey(v)).toBe("volvo xc60|d4204t5|2018");
  });

  it("neatrastu meklē no jauna pēc 30 dienām, atrastu patur", () => {
    const base = { key: "k", vehicle: oemOilVehicle({ makeModel: "A", engineCode: "B", year: 2018 })!, answers: [], checkedAt: "2026-12-01T00:00:00Z" };
    const later = Date.parse("2027-01-05T00:00:00Z");
    expect(oemOilLookupIsFresh({ ...base, oem: null }, later)).toBe(false);
    expect(oemOilLookupIsFresh({ ...base, oem: { km: 30_000, kmMin: null, months: 24 } }, later)).toBe(true);
  });
});
