import { describe, expect, it } from "vitest";
import {
  dealerCheckVinIndexKey,
  dealerCheckVinLookupKeys,
  legacyDealerCheckVinKey,
  resolveDealerCheckIdFromIndex,
} from "@/lib/dealer-check-vin-index";

const VIN = "1HGCM82633A004352";

describe("dealerCheckVinIndex", () => {
  it("kanons = normalizeVin", () => {
    expect(dealerCheckVinIndexKey(`vin: ${VIN.slice(0, 8)} ${VIN.slice(8)}`)).toBe(VIN);
  });

  it("legacy atšķiras, ja ir iekšējās atstarpes", () => {
    const spaced = `${VIN.slice(0, 8)} ${VIN.slice(8)}`;
    expect(legacyDealerCheckVinKey(spaced)).toBe(spaced.trim().toUpperCase());
    expect(dealerCheckVinIndexKey(spaced)).toBe(VIN);
    expect(dealerCheckVinLookupKeys(spaced)).toEqual([VIN, legacyDealerCheckVinKey(spaced)]);
  });

  it("resolve atrod pēc kanona un mantotās atslēgas", () => {
    const byVin = { [legacyDealerCheckVinKey(`${VIN.slice(0, 8)} ${VIN.slice(8)}`)]: "dc_legacy" };
    expect(resolveDealerCheckIdFromIndex(byVin, VIN)).toBe("dc_legacy");
    expect(resolveDealerCheckIdFromIndex(byVin, `  ${VIN}  `)).toBe("dc_legacy");
  });
});