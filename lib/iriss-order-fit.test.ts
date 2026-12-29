import { describe, expect, it } from "vitest";
import { irissAuctionPriceCeiling, withPriceTolerance } from "@/lib/iriss-criteria-tolerance";
import { extraModelsFromExtension, irissOrderSearchBrandModel } from "@/lib/iriss-extra-models";
import { listingMatchesOrderMakeModel } from "@/lib/iriss-listing-order-gate";
import { irissFitTotal, irissFitUnknownLabel, irissHiddenByFitLabel, irissListingFit, irissOrderFit, irissVehicleFitView, parseIrissOrderFit, type IrissFitVehicle } from "@/lib/iriss-order-fit";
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
  countryCode: "DE",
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
  // Noklusējuma izmaksas 3 090 € + PVN no tām = 3 739 €; budžets ir kopsumma Latvijā (Nils 29.12.2026).
  it.each([
    [5000, 1261, 1387],
    [10000, 6261, 6887],
    [15000, 11261, 12387],
    [20000, 16261, 17887],
    [30000, 26261, 28887],
    [45000, 41261, 45000],
  ])("budžets %i -> griesti %i, ar pielaidi %i; meklēšanā un kartītē viens skaitlis", (budget, ceiling, max) => {
    const order = { brandModel: "Volvo XC60", totalBudget: String(budget) };
    expect(irissAuctionPriceCeiling({ from: null, to: budget })).toBe(ceiling);
    expect(orderAuctionLinkPriceBounds(order)).toEqual({ from: null, to: max });
    expect(new URL(listingPlatformSearchUrl("auto1", order)!).searchParams.get("priceMax")).toBe(String(max));
    const at = (price: number) => irissListingFit(irissOrderFit(order), { platform: "auto1", countryCode: "NL", title: "Volvo XC60", isMargin: true, priceMinimal: price }).kind;
    expect([at(ceiling), at(ceiling + 2), at(max), at(max + 1)]).toEqual(["exact", "near", "near", "hidden"]);
  });
  it("LIST izmaksu iestatījumi maina griestus", () => {
    expect(irissAuctionPriceCeiling({ from: null, to: 15000 }, { fee: 600, transport: 1200, commission: 1190, unplanned: 500 })).toBe(10777);
  });
  it("NETO auto ar to pašu cenu kopsummā neietilpst: pielaidē ar pārsniegumu", () => {
    const order = irissOrderFit({ totalBudget: "15000" });
    const car = { platform: "auto1", priceMinimal: 11_000, isMargin: false, taxDeduction: true };
    const r = irissListingFit(order, car);
    expect(r.states.budget).toBe("near");
    expect(irissFitTotal(car, 11_000)).toBeGreaterThan(15_000);
  });
  it("bez budžeta griestu nav", () => {
    const none = { from: null, to: null };
    expect(irissAuctionPriceCeiling(none)).toBeNull();
    expect(withPriceTolerance(null, none)).toBeNull();
  });
});

describe("irissListingFit", () => {
  it("precīzs auto", () => {
    expect(fit({})).toMatchObject({ kind: "exact", notes: [], reasons: [] });
    expect(new Set(Object.values(fit({}).states))).toEqual(new Set(["ok"]));
  });

  it.each<[string, Partial<IrissFitVehicle>, string]>([
    ["gads -1", { firstRegistration: "2013-02-01" }, "2013"],
    ["gads +1", { firstRegistration: "2018-02-01" }, "2018"],
    ["cena +10 %", { priceMinimal: 12_387 }, "cena +1 126 €"],
  ])("%s ir pielaidē", (_name, patch, note) => {
    const r = fit(patch);
    expect(r.kind).toBe("near");
    expect(r.notes).toEqual([note]);
  });

  it.each<[string, Partial<IrissFitVehicle>, string]>([
    ["gads", { firstRegistration: "2012-02-01" }, "2012"],
    ["km", { mileageKm: 200_100 }, "km +100"],
    ["jauda", { powerKw: "142" }, "142 kW"],
    ["cena", { priceMinimal: 12_388 }, "cena +1 127 €"],
    ["degviela", { fuel: "Petrol" }, "degviela"],
    ["virsbūve", { bodyType: "limo" }, "virsbūve"],
    ["kārba", { transmission: "manual" }, "kārba"],
    ["piedziņa", { title: "Volvo XC60 D4 FWD" }, "piedziņa"],
    ["2WD, ja prasa 4x4", { title: "Volvo XC60 D4 2WD" }, "piedziņa"],
  ])("stingri paslēpj: %s", (_name, patch, reason) => expect(fit(patch)).toMatchObject({ kind: "hidden", reasons: [reason] }));

  it("jaudai tikai noapaļojums ±1 kW, tilpumam nominālais litrs", () => {
    expect(fit({ powerKw: "141" }).kind).toBe("exact");
    expect(fit({ powerKw: "99" }).kind).toBe("exact");
    const f = { ...FIT, cc: [1968, 1968] as [number, number] };
    const kind = (title: string) => irissListingFit(f, { ...CAR, title }).states.cc;
    expect(kind("Volvo XC60 2,0 D")).toBe("ok");
    expect(kind("Volvo XC60 2,2 D")).toBe("bad");
    expect(kind("Volvo XC60 D4 2,7t")).toBe("unknown");
  });

  it("nezināms lauks neizmet, bet nav «der»", () => {
    const empty = irissListingFit(FIT, { platform: "ecarstrade", title: "Volvo XC60" });
    expect(empty.kind).toBe("unknown");
    expect(irissFitUnknownLabel(empty)).toBe("nav datu: gads, nobraukums, jauda, degviela, virsbūve, kārba, piedziņa, valsts");
    expect(irissFitUnknownLabel(fit({}))).toBe("");
    expect(fit({ bodyType: "" })).toMatchObject({ kind: "unknown", states: { body: "unknown" } });
    // Arī pielaidē esošs auto ar nezināmu lauku ir «nezināms», novirze paliek redzama.
    expect(fit({ bodyType: "", firstRegistration: "2013-02-01" })).toMatchObject({ kind: "unknown", notes: ["2013"] });
    expect(irissListingFit(FIT, { ...CAR, title: 5 as never, fuel: null as never }).kind).toBe("unknown");
  });

  it("tilpuma trūkums redzams, bet secību neietekmē; citi nezināmie - aiz precīzajiem", () => {
    const f = { ...FIT, cc: [1900, 2100] as [number, number] };
    const noCc = irissListingFit(f, { ...CAR, title: "Volvo XC60 D4 AWD" });
    expect(noCc).toMatchObject({ kind: "exact", states: { cc: "unknown" } });
    expect(irissFitUnknownLabel(noCc)).toBe("nav datu: tilpums");
    expect(irissListingFit(f, { ...CAR, title: "Volvo XC60 D4 AWD", bodyType: "" }).kind).toBe("unknown");
  });

  it("jauda: «150» ir līdz, «no 150» no, vienāds no un līdz - tieši (±1)", () => {
    const one = irissOrderFit({ ...ORDER, powerKw: "150" });
    expect(one.kw).toEqual([null, 150]);
    const kw = (f: typeof one, powerKw: string) => irissListingFit(f, { ...CAR, powerKw }).states.kw;
    expect(["149", "151", "148", "120"].map((p) => kw(one, p))).toEqual(["ok", "ok", "ok", "ok"]);
    expect(kw(one, "152")).toBe("bad");
    for (const raw of ["150-150", "=150"]) expect(["149", "151", "148", "152"].map((p) => kw(irissOrderFit({ ...ORDER, powerKw: raw }), p))).toEqual(["ok", "ok", "bad", "bad"]);
    // Brīvā tekstā viens skaitlis ir tieši tik.
    expect(irissOrderFit({ ...ORDER, powerKw: "", engineType: "3.0 TDI 176 kW" }).kw).toEqual([176, 176]);
    expect(irissOrderFit({ ...ORDER, powerKw: "no 150" }).kw).toEqual([150, null]);
    expect(irissOrderFit({ ...ORDER, powerKw: "110-140" }).kw).toEqual([110, 140]);
  });

  it("izsolēs tikai BE, DE, NL, LU, ja pasūtījumā valstis nav; tirgum ne", () => {
    expect(fit({ countryCode: "FR" })).toMatchObject({ kind: "hidden", reasons: ["valsts"] });
    expect(fit({ countryCode: "lu" }).states.country).toBe("ok");
    expect(fit({ countryCode: "", location: "Überherrn, DE" }).states.country).toBe("ok");
    expect(fit({ countryCode: "" }).states.country).toBe("unknown");
    expect(irissListingFit({ ...FIT, countries: ["fr"] }, { ...CAR, countryCode: "FR" }).states.country).toBe("ok");
    expect(irissListingFit(FIT, { ...CAR, platform: "mobilede", countryCode: "FR" }, { marketplacePriceTo: 20_000 }).states.country).toBeUndefined();
  });

  it("vecs indeksa ieraksts bez versijas tiek pārbūvēts", () => {
    expect(parseIrissOrderFit({ ...JSON.parse(JSON.stringify(FIT)), v: undefined })).toBeUndefined();
  });

  it("zems solījums un mazāks nobraukums der", () => {
    expect(fit({ priceMinimal: null, priceCurrent: 1_500, priceStart: 100 }).kind).toBe("exact");
    expect(fit({ mileageKm: 40_000 }).kind).toBe("exact");
  });

  it("tukšu lauku izlasa no virsraksta", () => {
    const r = irissListingFit(FIT, { ...CAR, platform: "ecarstrade", title: "Volvo XC60 2.0 D4 Diesel Automaat AWD SUV 133kW", fuel: "", transmission: "", bodyType: "", powerKw: "" });
    expect(r.states).toMatchObject({ engine: "ok", gear: "ok", body: "ok", kw: "ok", drive: "ok" });
  });

  it("pasažieru busiņš «Kombi» un apvidus kupeja der, sedans universālim ne", () => {
    const bus = { ...FIT, bodies: ["van_bus"] };
    expect(irissListingFit(bus, { ...CAR, bodyType: "combi" }).states.body).toBe("ok");
    expect(fit({ platform: "autobid", bodyType: "Sports car / Coupé" }).states.body).toBe("ok");
    expect(irissListingFit({ ...FIT, bodies: ["wagon"] }, { ...CAR, bodyType: "limo" }).states.body).toBe("bad");
  });

  it("Auto1 «limo» un Autobid «Saloon» nepierāda, ka auto nav hečbeks", () => {
    const hatch = { ...FIT, bodies: ["hatchback"] };
    expect(irissListingFit(hatch, { ...CAR, bodyType: "limo" }).states.body).toBe("unknown");
    expect(fit({ platform: "autobid", bodyType: "Saloon" }).states.body).toBe("unknown");
    expect(irissListingFit({ ...FIT, bodies: ["cabrio"] }, { ...CAR, bodyType: "limo" }).states.body).toBe("bad");
  });

  it("maigais dīzeļa hibrīds ir dīzelis, spraudnis nav", () => {
    expect(fit({ platform: "autobid", fuel: "Diesel Mildhybrid" }).states.engine).toBe("ok");
    expect(fit({ platform: "autobid", fuel: "Benzin Plugin Hybrid" }).states.engine).toBe("bad");
  });

  it("izsoļu kārbas un degvielas vārdi", () => {
    expect(fit({ transmission: "duplex" }).states.gear).toBe("ok");
    expect(fit({ platform: "autobid", transmission: "6 pakāpju pārnesumkārba" }).states.gear).toBe("bad");
    expect(fit({ platform: "autobid", transmission: "Automātiskā transmisija" }).states.gear).toBe("ok");
    // Citā platformā tas pats teksts nav pierādījums.
    expect(fit({ platform: "openline", transmission: "6 pakāpju pārnesumkārba" }).states.gear).toBe("unknown");
    expect(irissListingFit({ ...FIT, fuels: ["electric"] }, { ...CAR, fuel: "electro" }).states.engine).toBe("ok");
  });

  it("pasūtījuma «Mehānika/AT» ir abas kārbas", () => {
    expect(new Set(irissOrderFit({ ...ORDER, transmission: "Mehānika/AT" }).gears)).toEqual(new Set(["manual", "automatic"]));
    expect(FIT.gears).toEqual(["automatic"]);
  });

  it("mobile.de cenu vērtē pēc tirgus griestiem", () => {
    const car = { ...CAR, platform: "mobilede", priceMinimal: null, priceBuyNow: 13_000 };
    expect(irissListingFit(FIT, car, { marketplacePriceTo: 13_000 }).states.budget).toBe("ok");
    expect(irissListingFit(FIT, car, { marketplacePriceTo: 12_000 }).states.budget).toBe("near");
    expect(irissListingFit(FIT, car, { marketplacePriceTo: 11_000 }).states.budget).toBe("bad");
  });

  it("indeksa lauks nolasās atpakaļ bez izmaiņām", () => {
    expect(parseIrissOrderFit(JSON.parse(JSON.stringify(FIT)))).toEqual(FIT);
    expect(parseIrissOrderFit(undefined)).toBeUndefined();
  });
});

describe("rādīšana", () => {
  const hit = (id: string, patch: Partial<IrissOrderRoomHit>) => ({ ...CAR, year: "", id, change: "unchanged", ...patch }) as unknown as IrissOrderRoomHit;
  const hits = [hit("nezināms", { bodyType: "" }), hit("tuvu", { firstRegistration: "2013-05-01" }), hit("ārā", { mileageKm: 400_000 }), hit("precīzs", {})];

  it("precīzie, tad pielaidē, tad ar nezināmiem laukiem; neatbilstošie paslēpti", () => {
    const r = splitIrissOrderRoomHits(FIT, hits, () => false);
    expect(r.shown.map((h) => h.id)).toEqual(["precīzs", "tuvu", "nezināms"]);
    expect(r.hidden.map((h) => h.id)).toEqual(["ārā"]);
  });

  it("ar roku statusotu vai piesaistītu nekad neslēpj", () => {
    expect(splitIrissOrderRoomHits(FIT, hits, (h) => h.id === "ārā").hidden).toEqual([]);
    expect(splitIrissOrderRoomHits(FIT, [hit("ārā", { mileageKm: 400_000, manualLink: true })], () => false).hidden).toEqual([]);
  });

  it("kopējā sarakstā paliek, ja der vismaz vienam pasūtījumam", () => {
    const strict = { id: "a", fit: irissOrderFit({ ...ORDER, maxMileage: "50000" }) };
    const ok = { id: "b", fit: FIT };
    const view = (orders: { id: string; fit?: typeof FIT }[], keep = false) => irissVehicleFitView(CAR, orders, () => null, () => keep);
    expect(view([strict, ok])).toEqual({ hidden: false, rank: 0, hiddenOrderIds: ["a"] });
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
