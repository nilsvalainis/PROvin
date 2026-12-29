import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { splitOutsideListingVehicles } from "@/lib/iriss-sludinajumi-page-data";
import type { IrissListingOrderBrief } from "@/lib/iriss-listings-orders";
import type { IrissListingVehicle } from "@/lib/iriss-listings-types";
import { irissOrderFit } from "@/lib/iriss-order-fit";

const ORDERS = [{ id: "o1", clientName: "Jānis Paraugs", brandModel: "Volvo XC60", listStatus: "active", fit: irissOrderFit({ brandModel: "Volvo XC60", maxMileage: "100000" }) }] as IrissListingOrderBrief[];
const car = (id: string, mileageKm: number, orderIds = ["o1"]) => ({ id, platform: "auto1", externalId: id, title: "Volvo XC60", orderIds, mileageKm }) as IrissListingVehicle;

describe("splitOutsideListingVehicles", () => {
  it("lapā uzreiz paliek derīgie, ar roku atzīmētie un monitoringa auto; pārējie atnāk fonā", () => {
    const list = [car("der", 90_000), car("ara", 300_000), car("interesants", 300_000), car("skatits", 300_000), car("piesaistits", 300_000), car("paslepts", 300_000), car("piezime", 300_000), car("radars", 300_000, ["o1", "scan:r1"])];
    const r = splitOutsideListingVehicles(list, ORDERS, {
      orderOv: { piesaistits: ["o1"] },
      matchOrderIds: {},
      matchEntries: [{ listingId: "interesants", status: "interesants" }, { listingId: "skatits", status: "skatits" }],
      dismissed: [{ id: "paslepts", platform: "auto1", externalId: "paslepts", at: "" }] as never,
      markedIds: ["piezime"],
    });
    expect(r.shown.map((v) => v.id)).toEqual(["der", "interesants", "piesaistits", "paslepts", "piezime", "radars"]);
    expect(r.outside.map((v) => v.id)).toEqual(["ara", "skatits"]);
  });
});
