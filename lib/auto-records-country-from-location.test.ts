import { describe, expect, it } from "vitest";

import { extractCountryFromLocation } from "@/lib/auto-records-paste-parse";

describe("extractCountryFromLocation: valsts tikai, ja tā ir zināma valsts", () => {
  it("28.12: adreses pēdējais vārds, kas nav valsts, nedod valsti («Estate»)", () => {
    expect(extractCountryFromLocation("Hither Green Industrial Estate")).toBe("");
    expect(extractCountryFromLocation("Unit 4, Hither Green Industrial Estate")).toBe("");
    expect(extractCountryFromLocation("Autohaus Musterstadt GmbH, Bonn")).toBe("");
    expect(extractCountryFromLocation("BMW AG")).toBe("");
    expect(extractCountryFromLocation("Service centre de")).toBe("");
  });

  it("zināma valsts pēc komata, pēdējie divi vārdi vai kods", () => {
    expect(extractCountryFromLocation("Bonn, Germany")).toBe("Vācija");
    expect(extractCountryFromLocation("London, United Kingdom")).toBe(extractCountryFromLocation("GB"));
    expect(extractCountryFromLocation("London, United Kingdom")).not.toBe("");
    expect(extractCountryFromLocation("Riga, LV")).toBe("Latvija");
    expect(extractCountryFromLocation("Utrecht Netherlands")).toBe("Nīderlande");
    expect(extractCountryFromLocation("47 521 km DE")).toBe("Vācija");
    expect(extractCountryFromLocation("—")).toBe("");
    expect(extractCountryFromLocation("12 345")).toBe("");
  });
});
