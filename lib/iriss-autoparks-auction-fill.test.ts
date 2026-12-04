import { describe, expect, it } from "vitest";
import type { IrissRelayAuctionDetail } from "@/lib/iriss-auction-detail";
import { parseIrissAuctionLink } from "@/lib/iriss-auction-link";
import { normalizeAutoparksCar } from "@/lib/iriss-autoparks";
import { emptyCarV2 } from "@/lib/iriss-autoparks-v2";
import {
  auctionFillRowFromDetail,
  auctionFillRowFromLogistics,
  mergeAuctionFillLayers,
  pickTitlePhotoFromStockCandidates,
  planAutoparksAuctionFill,
} from "@/lib/iriss-autoparks-auction-fill";

const auto1Detail: IrissRelayAuctionDetail = {
  platform: "auto1",
  key: "DE48213",
  url: "https://www.auto1.com/en/app/merchant/car/DE48213",
  title: "BMW 320d xDrive Touring",
  fields: [
    ["Fuel type", "Diesel"],
    ["Gear box", "Automatic"],
    ["Keys", "2"],
    ["First registration", "03/2021"],
    ["Odometer", "64,312 km"],
    ["Horsepower", "140 kW (190 HP)"],
    ["Cylinder capacity", "1995 ccm"],
    ["Color (Original)", "Black"],
  ],
  tables: [],
  lists: [],
  photos: [],
  jsonFields: [["vin", "WBA5A71000FH12345"]],
  item: null,
};

describe("auctionFillRowFromDetail", () => {
  it("mapē tehniskos laukus no izsoles detaļām", () => {
    const link = parseIrissAuctionLink(auto1Detail.url)!;
    const row = auctionFillRowFromDetail(auto1Detail, link, null);
    expect(row.powerKw).toBe(140);
    expect(row.displacementCm3).toBe(1995);
    expect(row.mileageKm).toBe(64312);
    expect(row.keysCount).toBe(2);
  });
});

describe("planAutoparksAuctionFill", () => {
  const car = normalizeAutoparksCar({
    id: "ap-test",
    make: "",
    model: "",
    vin: "",
    year: "",
    status: "in_transit",
  })!;
  const v2 = emptyCarV2();

  it("aizpilda tikai tukšos laukus un plāno titulbildi no bildes-izsole/1", () => {
    const layers = [
      { kind: "logistics_order" as const, fields: auctionFillRowFromLogistics({ make: "BMW", model: "320d", vin: "", title: "BMW 320d 2021", mileageKm: null, auction: "Auto1", listingParsed: null }) },
      { kind: "auction_detail" as const, fields: auctionFillRowFromDetail(auto1Detail, parseIrissAuctionLink(auto1Detail.url)!, null) },
    ];
    const picked = pickTitlePhotoFromStockCandidates([
      { id: "id:iz2", name: "2.jpg" },
      { id: "id:iz1", name: "1.jpg" },
    ]);
    const plan = planAutoparksAuctionFill(car, v2, layers, picked);
    expect(plan.bulk.updates.powerKw).toBe(140);
    expect(plan.bulk.updates.make).toBe("BMW");
    expect(plan.extras.gearbox?.value).toMatch(/Automātiskā/);
    expect(plan.titlePhoto).toMatchObject({ action: "set", label: "1.jpg", source: "stock_bildes-izsole" });
  });

  it("nepārraksta esošu titulbildi", () => {
    const v2with = emptyCarV2();
    v2with.mainPhoto = { dropboxId: "id:keep", thumbBlobPath: "/x" };
    const plan = planAutoparksAuctionFill(car, v2with, [], { id: "id:1", name: "1.jpg" });
    expect(plan.titlePhoto).toEqual({ action: "skip", reason: "jau_ir_titulbilde" });
  });
});

describe("mergeAuctionFillLayers", () => {
  it("augstāka prioritāte pārraksta zemāku plānošanā", () => {
    const { merged, byField } = mergeAuctionFillLayers([
      { kind: "logistics_order", fields: { powerKw: 99 } },
      { kind: "auction_detail", fields: { powerKw: 140 } },
    ]);
    expect(merged.powerKw).toBe(140);
    expect(byField.powerKw).toBe("auction_detail");
  });
});