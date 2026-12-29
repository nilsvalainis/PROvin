import { describe, expect, it } from "vitest";
import { IRISS_OUTSIDE_LIMIT, trimOutsideListings } from "@/lib/iriss-listings-outside";
import type { IrissListingVehicle } from "@/lib/iriss-listings-types";
import { irissOrderFit } from "@/lib/iriss-order-fit";

const ORDERS = [{ id: "o1", fit: irissOrderFit({ brandModel: "Volvo XC60", maxMileage: "100000" }) }];
const PHOTOS = Array.from({ length: 20 }, (_, i) => `https://example.test/foto/${i}.jpg`);
const car = (id: string, mileageKm: number, patch: Partial<IrissListingVehicle> = {}) =>
  ({ id, platform: "auto1", title: "Volvo XC60", orderIds: ["o1"], mileageKm, imageUrl: PHOTOS[0], imageUrls: PHOTOS, change: "unchanged", ...patch }) as IrissListingVehicle;
const many = (prefix: string, n: number, km: number) => Array.from({ length: n }, (_, i) => car(`${prefix}${i}`, km));
const none = new Set<string>();

describe("trimOutsideListings", () => {
  it("ārpus kritērijiem paliek ar vienu foto, derīgais neskarts", () => {
    const inside = car("in", 90_000);
    const r = trimOutsideListings([inside, car("out", 300_000)], ORDERS, none, none);
    expect(r.vehicles[0]).toBe(inside);
    expect(r.vehicles[1]).toMatchObject({ id: "out", mileageKm: 300_000, imageUrl: PHOTOS[0] });
    expect(r.vehicles[1]!.imageUrls).toBeUndefined();
  });

  it("ar roku atzīmētu, SCAN un nezināma pasūtījuma auto neaiztiek", () => {
    const list = [car("fav", 300_000), car("scan", 300_000, { orderIds: ["o1", "scan:x"] }), car("cits", 300_000, { orderIds: ["nav"] })];
    expect(trimOutsideListings(list, ORDERS, new Set(["fav"]), none).vehicles).toEqual(list);
  });

  it("jaunus pieņem līdz robežai, saglabātu un atzīmētu neizmet", () => {
    const inside = many("in", 100, 90_000);
    const outside = many("out", 200, 300_000);
    const limit = 100 * IRISS_OUTSIDE_LIMIT.share;
    const fresh = trimOutsideListings([...inside, ...outside], ORDERS, new Set(["out199"]), none);
    expect(fresh.vehicles.filter((v) => v.id.startsWith("in"))).toHaveLength(100);
    expect(fresh.vehicles.filter((v) => v.id.startsWith("out") && v.id !== "out199").length).toBeLessThanOrEqual(limit + 1);
    expect(fresh.vehicles.some((v) => v.id === "out199")).toBe(true);
    expect(fresh.vehicles.length + fresh.refused).toBe(300);
    const stored = new Set(outside.map((v) => v.id));
    expect(trimOutsideListings([...inside, ...outside], ORDERS, none, stored)).toMatchObject({ refused: 0 });
  });
});
