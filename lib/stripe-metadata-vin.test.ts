import { describe, expect, it } from "vitest";
import { stripeMetadataVin } from "@/lib/stripe-metadata-vin";

const VIN = "1HGCM82633A004352";

describe("stripeMetadataVin", () => {
  it("normalizē mazos burtus un atstarpes", () => {
    expect(stripeMetadataVin(`  ${VIN.toLowerCase()}  `)).toBe(VIN);
    expect(stripeMetadataVin(`vin: ${VIN.slice(0, 8)} ${VIN.slice(8)}`)).toBe(VIN);
  });

  it("tukšam atgriež null", () => {
    expect(stripeMetadataVin("")).toBeNull();
    expect(stripeMetadataVin(null)).toBeNull();
  });
});