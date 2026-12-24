import { describe, expect, it } from "vitest";
import { irissAuctionPriceCeiling, withPriceTolerance } from "@/lib/iriss-criteria-tolerance";
import { extraModelsFromExtension, irissOrderSearchBrandModel } from "@/lib/iriss-extra-models";
import { listingMatchesOrderMakeModel } from "@/lib/iriss-listing-order-gate";
import { irissHiddenByFitLabel, irissListingFit, irissOrderFit, irissVehicleFitView, parseIrissOrderFit, type IrissFitVehicle } from "@/lib/iriss-order-fit";
import { listingPlatformSearchUrl } from "@/lib/iriss-listings-platform-search";
import { orderAuctionLinkPriceBounds } from "@/lib/marketplace/query-from-order";
import { splitIrissOrderRoomHits, type IrissOrderRoomHit } from "@/lib/iriss-order-room";

const ORDER = {
  brandModel: "Volvo XC60",
  productionYears: "2014-2017",
  maxMileage: "100000-200000",
  totalBudget: "10000-15000",
  engineType: "Dīzelis",
  transmission: "Automāts",
  bodyType: "Apvidus",
  driveType: "4x4",
  powerKw: "100-140",
};
const FIT = irissOrderFit(ORDER);
const CAR: IrissFitVehicle = {
  platform: "auto1",
  title: "Volvo XC60 2.0 D4 AWD",
  firstRegistration: "2015-05-01",
  mileageKm: 150_000,
  powerKw: "133",
  fuel: "diesel",
  transmission: "automatic",
  bodyType: "suv",
  priceMinimal: 9_000,
};
const fit = (patch: Partial<IrissFitVehicle>) => irissListingFit(FIT, { ...CAR, ...patch });

describe("cenas griesti izsolē", () => {
  it.each([
    [5000, 4000],
    [8000, 6400],
    [10000, 8000],
    [12000, 10000],
    [15000, 13000],
    [30000, 28000],
  ])("budžets %i -> %i", (budget, ceiling) => expect(irissAuctionPriceCeiling({ from: null, to: budget })).toBe(ceiling));
  it.each([
    [5000, 4400],
    [8000, 7040],
    [10000, 8800],
    [12000, 11000],
    [15000, 14300],
    [20000, 19800],
    [22000, 22000],
    [25000, 25000],
    [30000, 30000],
    [40000, 40000],
  ])("ar pielaidi budžets %i -> %i, meklēšanā un kartītē viens skaitlis", (budget, max) => {
    const order = { brandModel: "Volvo XC60", totalBudget: String(budget) };
    expect(orderAuctionLinkPriceBounds(order)).toEqual({ from: null, to: max });
    expect(new URL(listingPlatformSearchUrl("auto1", order)!).searchParams.get("priceMax")).toBe(String(max));
    const at = (price: number) => irissListingFit(irissOrderFit(order), { platform: "auto1", title: "Volvo XC60", priceMinimal: price }).kind;
    expect([at(max), at(max + 1)]).toEqual(["near", "hidden"]);
  });
  it("ar pielaidi nekad nepārsniedz budžetu", () => {
    for (let budget = 5000; budget <= 40000; budget += 250) {
      const range = { from: null, to: budget };
      const ceiling = irissAuctionPriceCeiling(range)!;
      const max = withPriceTolerance(ceiling, range)!;
      expect(max).toBeLessThanOrEqual(budget);
      expect(max).toBe(Math.min(budget, Math.round(ceiling * 1.1)));
      // Tirgus sludinājumu kartītei tas pats noteikums.
      expect(irissListingFit(irissOrderFit({ totalBudget: String(budget) }), { platform: "mobilede", priceBuyNow: budget + 1 }, budget - 100).kind).toBe("hidden");
    }
  });
  it("bez budžeta griestu nav", () => {
    const none = { from: null, to: null };
    expect(irissAuctionPriceCeiling(none)).toBeNull();
    expect(withPriceTolerance(null, none)).toBeNull();
  });
});

describe("irissListingFit", () => {
  it("precīzs auto", () => expect(fit({})).toEqual({ kind: "exact", notes: [], nearIds: [], reasons: [] }));

  it.each<[string, Partial<IrissFitVehicle>, string]>([
    ["gads -1", { firstRegistration: "2013-02-01" }, "2013"],
    ["gads +1", { firstRegistration: "2018-02-01" }, "2018"],
    ["km +15 %", { mileageKm: 230_000 }, "km +30 000"],
    ["jauda +10 %", { powerKw: "154" }, "154 kW"],
    ["cena +10 %", { priceMinimal: 14_300 }, "cena +1 300 €"],
  ])("%s ir pielaidē", (_name, patch, note) => {
    const r = fit(patch);
    expect(r.kind).toBe("near");
    expect(r.notes).toEqual([note]);
  });

  it.each<[string, Partial<IrissFitVehicle>]>([
    ["gads", { firstRegistration: "2012-02-01" }],
    ["km", { mileageKm: 230_001 }],
    ["jauda", { powerKw: "155" }],
    ["cena", { priceMinimal: 14_301 }],
    ["degviela", { fuel: "Petrol" }],
    ["virsbūve", { bodyType: "limo" }],
  ])("ārpus pielaides: %s", (_name, patch) => expect(fit(patch).kind).toBe("hidden"));

  it("tilpums ±0,2 l", () => {
    const f = { ...FIT, cc: [1900, 2100] as [number, number] };
    expect(irissListingFit(f, { ...CAR, title: "Volvo XC60 2,2 D" })).toMatchObject({ kind: "near", notes: ["2,2 l"] });
    expect(irissListingFit(f, { ...CAR, title: "Volvo XC60 2.4 D5" }).kind).toBe("hidden");
    expect(irissListingFit(f, { ...CAR, title: "Volvo XC60 D4 2,7t" }).kind).toBe("exact");
  });

  it("kārba un piedziņa neizmet, tikai pārceļ aiz precīzajiem", () => {
    expect(fit({ transmission: "manual" }).kind).toBe("near");
    expect(fit({ title: "Volvo XC60 D4 FWD" }).kind).toBe("near");
  });

  it("nezināms lauks, zems solījums un mazāks nobraukums neizmet", () => {
    expect(irissListingFit(FIT, { platform: "ecarstrade", title: "Volvo XC60" }).kind).toBe("exact");
    expect(fit({ priceMinimal: null, priceCurrent: 1_500, priceStart: 100 }).kind).toBe("exact");
    expect(fit({ mileageKm: 40_000 }).kind).toBe("exact");
    expect(irissListingFit(FIT, { ...CAR, title: 5 as never, fuel: null as never }).kind).toBe("exact");
  });

  it("pasažieru busiņš «Kombi» un apvidus kupeja der, sedans universālim ne", () => {
    const bus = { ...FIT, bodies: ["van_bus"] };
    expect(irissListingFit(bus, { ...CAR, bodyType: "combi" }).kind).toBe("exact");
    expect(fit({ platform: "autobid", bodyType: "Sports car / Coupé" }).kind).toBe("exact");
    expect(irissListingFit({ ...FIT, bodies: ["wagon"] }, { ...CAR, bodyType: "limo" }).kind).toBe("hidden");
  });

  it("maigais dīzeļa hibrīds ir dīzelis, spraudnis nav", () => {
    expect(fit({ platform: "autobid", fuel: "Diesel Mildhybrid" }).kind).toBe("exact");
    expect(fit({ platform: "autobid", fuel: "Benzin Plugin Hybrid" }).kind).toBe("hidden");
  });

  it("mobile.de cenu vērtē pēc tirgus griestiem", () => {
    const car = { ...CAR, platform: "mobilede", priceMinimal: null, priceBuyNow: 13_000 };
    expect(irissListingFit(FIT, car, 13_000).kind).toBe("exact");
    expect(irissListingFit(FIT, car, 11_000).kind).toBe("hidden");
  });

  it("indeksa lauks nolasās atpakaļ bez izmaiņām", () => {
    expect(parseIrissOrderFit(JSON.parse(JSON.stringify(FIT)))).toEqual(FIT);
    expect(parseIrissOrderFit(undefined)).toBeUndefined();
  });
});

describe("rādīšana", () => {
  const hit = (id: string, patch: Partial<IrissOrderRoomHit>) => ({ ...CAR, year: "", id, change: "unchanged", ...patch }) as unknown as IrissOrderRoomHit;
  const hits = [hit("tuvu", { mileageKm: 210_000 }), hit("ārā", { mileageKm: 400_000 }), hit("precīzs", {})];

  it("precīzie vispirms, ārpus pielaides paslēpti", () => {
    const r = splitIrissOrderRoomHits(ORDER, hits, () => false);
    expect(r.shown.map((h) => h.id)).toEqual(["precīzs", "tuvu"]);
    expect(r.hidden.map((h) => h.id)).toEqual(["ārā"]);
  });

  it("ar roku statusotu vai piesaistītu nekad neslēpj", () => {
    expect(splitIrissOrderRoomHits(ORDER, hits, (h) => h.id === "ārā").hidden).toEqual([]);
    expect(splitIrissOrderRoomHits(ORDER, [hit("ārā", { mileageKm: 400_000, manualLink: true })], () => false).hidden).toEqual([]);
  });

  it("kopējā sarakstā paliek, ja der vismaz vienam pasūtījumam", () => {
    const strict = { id: "a", fit: irissOrderFit({ ...ORDER, maxMileage: "50000" }) };
    const ok = { id: "b", fit: FIT };
    const view = (orders: { id: string; fit?: typeof FIT }[], keep = false) => irissVehicleFitView(CAR, orders, () => null, () => keep);
    expect(view([strict, ok])).toEqual({ hidden: false, exact: true, hiddenOrderIds: ["a"] });
    expect(view([strict]).hidden).toBe(true);
    expect(view([strict], true).hidden).toBe(false);
    expect(view([]).hidden).toBe(false);
    expect(view([{ id: "c" }]).hidden).toBe(false);
  });

  it("skaitļa locījums", () => {
    expect(irissHiddenByFitLabel(1)).toBe("Paslēpts 1 auto ārpus kritērijiem");
    expect(irissHiddenByFitLabel(11)).toBe("Paslēpti 11 auto ārpus kritērijiem");
  });
});

describe("papildu modeļi no «Komplektācijas»", () => {
  it.each([
    ["Renault Trafic", ", Vivaro, Primastar garā bāze", ["Opel Vivaro", "Nissan Primastar"]],
    ["VW Sharan", "Alhambra", ["Seat Alhambra"]],
    ["BMW 550", "N62B44 automāts, 645 (4,8L)", ["BMW 645"]],
    ["Audi Q5", "Audi A4 Allroad", ["Audi A4 Allroad"]],
  ])("%s + «%s»", (brand, ext, models) => expect(extraModelsFromExtension(brand, ext)).toEqual(models));

  it.each([
    ["VW Golf", "Highline"],
    ["VW Golf", "4 MOTION"],
    ["BMW X3", "F25 Msport, Xline, Xdrive"],
    ["BMW 335", "M Sportpaket"],
    ["BMW X5", "M57 e70, 200 kW"],
    ["Volvo XC90", "Executive Gaiša/brūna āda"],
    ["Skoda Enyaq", "80X (PVN21%)"],
    ["Seat Ateca", "4x4"],
    ["BMW 220", "B48 7 vietas"],
    ["Mercedes E220", "AMG Line, 220 d"],
  ])("%s + «%s» paliek komplektācija", (brand, ext) => expect(extraModelsFromExtension(brand, ext)).toEqual([]));

  it("vārti laiž papildu modeli, citus ne", () => {
    const brand = irissOrderSearchBrandModel("Renault Traffic", "Vivaro, Primastar");
    const ok = (manufacturer: string, title: string) => listingMatchesOrderMakeModel({ manufacturer, title }, brand);
    expect(ok("Renault", "Renault Trafic 2.0 dCi")).toBe(true);
    expect(ok("Opel", "Opel Vivaro 2.0 CDTI")).toBe(true);
    expect(ok("Nissan", "Nissan Primastar 2.0")).toBe(true);
    expect(ok("Opel", "Opel Movano 2.3")).toBe(false);
    expect(ok("Renault", "Renault Master 2.3")).toBe(false);
  });
});
