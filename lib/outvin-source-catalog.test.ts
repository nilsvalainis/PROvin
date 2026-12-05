import { describe, expect, it } from "vitest";
import {
  getOutvinCatalogSlotByType,
  inferSlotAvailability,
  OUTVIN_CATALOG_SLOTS,
  vinFactoryRegion,
} from "@/lib/outvin-source-catalog";

const EU_VIN = "TESTVIN00000000001";
const US_VIN = "1HGCM82633A004352";

describe("vinFactoryRegion", () => {
  it("classifies WMI first character", () => {
    expect(vinFactoryRegion(EU_VIN)).toBe("europe");
    expect(vinFactoryRegion(US_VIN)).toBe("north_america");
    expect(vinFactoryRegion("JKTEST00000000001")).toBe("asia");
  });

  it.todo("vinFactoryRegion: tukšam VIN jāatgriež other, ne europe (includes(''))");
  it("empty string currently maps to europe (WMI includes empty)", () => {
    expect(vinFactoryRegion("")).toBe("europe");
  });
});

describe("inferSlotAvailability", () => {
  const service = OUTVIN_CATALOG_SLOTS[0]!;
  const carfax = OUTVIN_CATALOG_SLOTS[1]!;

  it("marks purchased slots", () => {
    expect(inferSlotAvailability(service, EU_VIN, true).status).toBe("purchased");
  });

  it("disables Carfax for European VIN", () => {
    const r = inferSlotAvailability(carfax, EU_VIN, false);
    expect(r.status).toBe("disabled");
    expect(r.reason).toMatch(/Eiropas/i);
  });

  it("allows Carfax for North American VIN", () => {
    expect(inferSlotAvailability(carfax, US_VIN, false).status).toBe("available");
  });
});

describe("catalog lookup", () => {
  it("finds slot by history type", () => {
    expect(getOutvinCatalogSlotByType(1)?.id).toBe("service_1");
    expect(getOutvinCatalogSlotByType(99)).toBeUndefined();
  });
});