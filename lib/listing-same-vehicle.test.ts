import { describe, expect, it } from "vitest";
import {
  checkHistoryVehicle,
  compareVehicleFacts,
  isConfirmedSameVehicleListing,
  listingVehicleFacts,
  orderReferenceFacts,
} from "@/lib/listing-same-vehicle";

/** Izdomāti VIN un saites. */
const VIN_A = "W0L0ZZZ0X0SYN0001";
const VIN_B = "W0L0ZZZ0X0SYN0002";
const CLIENT = "https://www.ss.com/msg/lv/transport/cars/opel/vivaro/klients.html";
const OTHER = "https://www.ss.com/msg/lv/transport/cars/opel/vivaro/cits.html";

const listing = (options: { label: string; value: string }[], description: string | null = null) => ({
  ok: true,
  pageTitle: "Opel Vivaro",
  description,
  options,
});

describe("listing-same-vehicle", () => {
  it("nolasa gadu, marku un VIN no sludinājuma", () => {
    const f = listingVehicleFacts(
      listing([
        { label: "Marka", value: "Opel Vivaro" },
        { label: "Izlaiduma gads", value: "2012" },
        { label: "VIN kods", value: VIN_A },
      ]),
    );
    expect(f).toEqual({ vin: VIN_A, years: [2012], makeModel: "Opel Vivaro" });
  });

  it("VIN abās pusēs izšķir", () => {
    const ref = orderReferenceFacts({ orderVin: VIN_A });
    expect(compareVehicleFacts(ref, { vin: VIN_A, years: [], makeModel: "" })).toBe("same");
    expect(compareVehicleFacts(ref, { vin: VIN_B, years: [2012], makeModel: "" })).toBe("different");
  });

  it("gads ±1 un marka/modelis", () => {
    const ref = orderReferenceFacts({ csdd: { make: "OPEL", model: "VIVARO", year: "2012" } });
    expect(compareVehicleFacts(ref, { vin: "", years: [2013], makeModel: "Opel Vivaro" })).toBe("same");
    expect(compareVehicleFacts(ref, { vin: "", years: [2016], makeModel: "Opel Vivaro" })).toBe("different");
    expect(compareVehicleFacts(ref, { vin: "", years: [2012], makeModel: "Audi A4" })).toBe("different");
    expect(compareVehicleFacts(ref, { vin: "", years: [], makeModel: "Opel Vivaro" })).toBe("unknown");
  });

  it("svešas saites vēsturi pieņem tikai ar apstiprinājumu; pašas saites - ja nav pretrunas", () => {
    const hist = (year: number | null, listingUrl: string | null) => ({ found: true, listingUrl, rows: [{ year }] });
    const unknownRef = orderReferenceFacts({ orderVin: VIN_A });
    const ref2012 = orderReferenceFacts({
      orderVin: VIN_A,
      clientListing: listing([{ label: "Izlaiduma gads", value: "2012" }]),
    });
    expect(checkHistoryVehicle(hist(2016, OTHER), CLIENT, unknownRef).accepted).toBe(false);
    expect(checkHistoryVehicle(hist(2016, OTHER), CLIENT, ref2012)).toMatchObject({ accepted: false, otherVehicle: true });
    expect(checkHistoryVehicle(hist(2012, OTHER), CLIENT, ref2012).accepted).toBe(true);
    expect(checkHistoryVehicle(hist(null, null), CLIENT, unknownRef).accepted).toBe(true);
    expect(checkHistoryVehicle(hist(2016, CLIENT), CLIENT, ref2012).accepted).toBe(false);
    expect(checkHistoryVehicle({ found: false }, CLIENT, ref2012)).toMatchObject({ accepted: false, otherVehicle: false });
  });

  it("cita sludinājuma lapa der tikai, ja apstiprināts tas pats auto", () => {
    const ref = orderReferenceFacts({ orderVin: VIN_A, csddBlock: { makeModel: "OPEL VIVARO", modelYear: "2012" } });
    expect(isConfirmedSameVehicleListing(ref, listing([{ label: "Izlaiduma gads", value: "2016" }]))).toBe(false);
    expect(isConfirmedSameVehicleListing(ref, listing([]))).toBe(false);
    expect(isConfirmedSameVehicleListing(ref, listing([{ label: "Izlaiduma gads", value: "2012" }]))).toBe(true);
    expect(
      isConfirmedSameVehicleListing(ref, listing([{ label: "Izlaiduma gads", value: "2012" }], `VIN ${VIN_B}`)),
    ).toBe(false);
  });
});
