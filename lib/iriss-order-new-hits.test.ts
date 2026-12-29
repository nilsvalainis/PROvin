import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import type { IrissListingHitStatus } from "@/lib/iriss-listing-match-client";
import { irissOrderFit } from "@/lib/iriss-order-fit";
import { countIrissNewHitsByOrder, irissOrderServerView, type IrissOrderHitContext } from "@/lib/iriss-order-new-hits";
import type { IrissOrderRoomHitSource } from "@/lib/iriss-order-room";
import type { IrissPasutijumsListRow } from "@/lib/iriss-pasutijumi-types";

const VIN = "YV1ABCDEFGH123456";
const fit = irissOrderFit({ brandModel: "Volvo XC60", maxMileage: "150000" });
const row = { id: "o1", brandModel: "Volvo XC60", fit, offerRefs: [{ vin: VIN, brandModel: "" }] } as unknown as IrissPasutijumsListRow;
const car = (id: string, patch: Partial<IrissOrderRoomHitSource> = {}) =>
  ({ id, platform: "auto1", externalId: id, detailUrl: "", title: "Volvo XC60 D4", orderIds: ["o1"], mileageKm: 90_000, change: "unchanged", ...patch }) as IrissOrderRoomHitSource;
const entry = (listingId: string, status: IrissListingHitStatus) => ({ orderId: "o1", listingId, status, matchedAt: "", statusAt: "" });

const ctx: IrissOrderHitContext = {
  vehicles: [
    car("jauns"),
    car("bez-ieraksta"),
    car("nezinams", { mileageKm: null }),
    car("ara", { mileageKm: 300_000 }),
    car("pazudis", { change: "gone" }),
    car("cits-modelis", { title: "Volvo V40" }),
    car("skatits"),
    car("interesants"),
    car("noraidits"),
    car("fav"),
    car("atlikts"),
    car("piedavats", { vin: VIN }),
    car("cits-pasutijums", { orderIds: ["o2"] }),
  ],
  orderOv: {},
  entries: [
    ...["jauns", "ara", "pazudis", "fav", "atlikts", "piedavats"].map((id) => entry(id, "jauns")),
    entry("skatits", "skatits"),
    entry("interesants", "interesants"),
    entry("noraidits", "noraidits"),
  ],
  dismissed: [{ id: "atlikts", platform: "auto1", externalId: "atlikts", at: "" }] as never,
  marks: { fav: ["fav"], notes: {} },
};

describe("«N jauni sludinājumi» sarakstā", () => {
  it("skaita tieši to, ko pasūtījumā rāda cilne «Jauni»", () => {
    const { view } = irissOrderServerView({ id: "o1", fit, offers: [{ vin: VIN, brandModel: "" }] }, ctx);
    const inTab = view.shown.filter((h) => view.bucketOf(h) === "new").map((h) => h.id);
    expect(new Set(inTab)).toEqual(new Set(["jauns", "bez-ieraksta", "nezinams"]));
    expect(countIrissNewHitsByOrder([row], ctx)).toEqual({ o1: inTab.length });
  });

  it("dzēstam pasūtījumam un pasūtījumam bez auto skaita nav", () => {
    expect(countIrissNewHitsByOrder([{ ...row, deletedAt: "2026-12-01" }, { ...row, id: "o9" }], ctx)).toEqual({});
  });

  it("auto ar piezīmi ārpus kritērijiem nav paslēpts", () => {
    const { view } = irissOrderServerView({ id: "o1", fit, offers: [] }, { ...ctx, marks: { fav: [], notes: { ara: "zvanīt" } } });
    expect(view.hidden).toEqual([]);
  });
});
