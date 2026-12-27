import { describe, expect, it } from "vitest";
import type { IrissListingVehicle } from "@/lib/iriss-listings-types";
import { visibleIrissNewHitEntries } from "@/lib/iriss-new-hits-visible";
import { buildIrissOrderRoomHits, splitIrissOrderRoomHits } from "@/lib/iriss-order-room";
import { irissOrderFit } from "@/lib/iriss-order-fit";
import { countIrissNewHitsByOrder } from "@/lib/iriss-pasutijumi-list-view";
import { emptyIrissPasutijums } from "@/lib/iriss-pasutijumi-types";

const rec = { ...emptyIrissPasutijums("o1", "2026-12-24T08:00:00.000Z"), brandModel: "Volvo V60", productionYears: "2018-2021", maxMileage: "150000", totalBudget: "23000", engineType: "Dīzelis" };
const order = { id: "o1", brandModel: rec.brandModel, fit: irissOrderFit(rec) };
const car = (id: string, over: Partial<IrissListingVehicle> = {}) =>
  ({ id, platform: "auto1", externalId: id, orderIds: ["o1"], manufacturer: "Volvo", title: "Volvo V60 D4", year: "2019", firstRegistration: "2019-05", mileageKm: 110000, fuel: "Dīzelis", priceCurrent: 17900, change: "new", ...over }) as IrissListingVehicle;
const entry = (listingId: string, status = "jauns") => ({ orderId: "o1", listingId, status });

describe("«N jauni» pasūtījumu sarakstā", () => {
  const vehicles = [car("der"), car("pielaide", { mileageKm: 158000 }), car("arpus", { year: "2012", firstRegistration: "2012-01" }), car("cits-modelis", { title: "Volvo XC90 D5" })];
  // «izslegts»: ieraksts ir, bet auto kešā vairs nav (piem., Volvo 140 kW izslēgšanas noteikums).
  const entries = ["der", "pielaide", "arpus", "cits-modelis", "izslegts"].map((id) => entry(id));

  it("skaita tikai pasūtījumā redzamos: tas pats skaits kā «Sludinājumi»", () => {
    const visible = visibleIrissNewHitEntries(entries, vehicles, [order]);
    expect(visible.map((e) => e.listingId)).toEqual(["der", "pielaide"]);
    const room = splitIrissOrderRoomHits(rec, buildIrissOrderRoomHits(vehicles, "o1", {}, undefined, rec.brandModel), () => false).shown;
    expect(countIrissNewHitsByOrder(visible)).toEqual({ o1: room.length });
  });

  it("atlikto un jau skatīto neskaita; ar roku piesaistītu skaita arī ārpus kritērijiem", () => {
    const dismissed = [{ id: "der", platform: "auto1", externalId: "der", vin: "", dismissedAt: "2026-12-24T08:00:00.000Z" }] as never;
    expect(visibleIrissNewHitEntries(entries, vehicles, [order], { dismissed }).map((e) => e.listingId)).toEqual(["pielaide"]);
    expect(visibleIrissNewHitEntries([entry("der", "skatits")], vehicles, [order])).toEqual([]);
    expect(visibleIrissNewHitEntries([entry("arpus")], vehicles, [order], { orderOv: { arpus: ["o1"] } })).toHaveLength(1);
  });
});
