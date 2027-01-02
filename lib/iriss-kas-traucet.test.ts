import { describe, expect, it } from "vitest";
import { irissKasTraucet, IRISS_KAS_TRAUCE_MIN_VEHICLES, type IrissKasTrauceVehicle } from "@/lib/iriss-kas-traucet";
import { irissListingFit, irissOrderFit } from "@/lib/iriss-order-fit";
import { orderMarketplacePriceTo } from "@/lib/marketplace/query-from-order";

const FIT_INPUT = {
  brandModel: "Volvo XC60",
  productionYears: "2014-2017",
  maxMileage: "100000-200000",
  totalBudget: "10000-15000",
  engineType: "Dīzelis",
  transmission: "Automāts",
  bodyType: "Apvidus",
  powerKw: "100-140",
};
const FIT = irissOrderFit(FIT_INPUT);
const NOW = Date.parse("2026-12-24T12:00:00Z");
const DAY = 86_400_000;

let n = 0;
const car = (over: Partial<IrissKasTrauceVehicle> = {}): IrissKasTrauceVehicle => ({
  id: `p${++n}`,
  platform: "auto1",
  title: "Volvo XC60 2.0 D4 AWD",
  firstRegistration: "2015-05-01",
  mileageKm: 150_000,
  powerKw: "129",
  fuel: "diesel",
  transmission: "automatic",
  bodyType: "suv",
  priceMinimal: 9_000,
  firstSeenAt: new Date(NOW - 10 * DAY).toISOString(),
  ...over,
});
const many = (count: number, over: Partial<IrissKasTrauceVehicle> = {}) => Array.from({ length: count }, () => car(over));
const run = (vehicles: IrissKasTrauceVehicle[], fit = FIT) => irissKasTraucet({ fit, vehicles, marketplacePriceTo: orderMarketplacePriceTo, nowMs: NOW });

describe("Kas traucē: ieguvums no vienas izmaiņas", () => {
  const pool = [
    ...many(20),
    ...many(6, { mileageKm: 215_000 }),
    ...many(4, { fuel: "petrol" }),
    ...many(3, { firstRegistration: "2019-03-01" }),
    ...many(2, { priceMinimal: 13_000 }),
    // Aiztur divi kritēriji reizē: ne vienas izmaiņas dēļ neienāk.
    ...many(5, { mileageKm: 215_000, firstRegistration: "2019-03-01" }),
  ];

  it("skaita tagad atbilstošos ar to pašu atbilstības funkciju, ko lieto saraksts", () => {
    const view = run(pool);
    const listNow = pool.filter((v) => irissListingFit(FIT, v, { marketplacePriceTo: orderMarketplacePriceTo(FIT.budgetTo) }).kind !== "hidden").length;
    expect(view.now).toBe(listNow);
    expect(view.now).toBe(20);
    expect(view.total).toBe(pool.length);
  });

  it("rāda tikai izmaiņas, kas ko dod, lielākais ieguvums augšā", () => {
    const rows = run(pool).rows;
    expect(rows.map((r) => [r.id, r.gain])).toEqual([
      ["km", 6],
      ["fuel", 4],
      ["year", 3],
      ["budget", 2],
    ]);
    expect(rows[0]!.label).toBe("Nobraukums līdz 225\u00a0000\u00a0km");
    expect(rows[1]!.label).toBe("Degviela: arī benzīns");
    expect(rows[2]!.label).toBe("Gadi 2013-2018");
    expect(rows[3]!.label).toBe("Budžets līdz 17\u00a0000\u00a0€");
  });

  it("katrs ieguvums sakrīt ar to, ko saraksts rādītu pēc kritērija maiņas", () => {
    const view = run(pool);
    const km = view.rows.find((r) => r.id === "km")!;
    const widened = { ...FIT, km: [FIT.km[0], 225_000] as [number | null, number | null] };
    const after = pool.filter((v) => irissListingFit(widened, v, { marketplacePriceTo: orderMarketplacePriceTo(widened.budgetTo) }).kind !== "hidden").length;
    expect(after - view.now).toBe(km.gain);
  });

  it("nenorāda kritēriju, kura nav, un nerāda nulles", () => {
    const rows = run(pool).rows;
    expect(rows.some((r) => r.id === "kw" || (r.id as string) === "cc")).toBe(false);
    expect(rows.every((r) => r.gain > 0)).toBe(true);
  });

  it("ne vairāk kā 5 rindas", () => {
    const big = [
      ...many(20, { title: "Volvo XC60 2.0 D4" }),
      ...many(7, { mileageKm: 215_000, title: "Volvo XC60 2.0 D4" }),
      ...many(6, { fuel: "petrol", title: "Volvo XC60 2.0 D4" }),
      ...many(5, { firstRegistration: "2019-03-01", title: "Volvo XC60 2.0 D4" }),
      ...many(4, { priceMinimal: 13_000, title: "Volvo XC60 2.0 D4" }),
      ...many(3, { powerKw: "146", title: "Volvo XC60 2.0 D4" }),
      ...many(2, { fuel: "hybrid", title: "Volvo XC60 2.0 D4" }),
    ];
    const view = run(big);
    expect(view.rows).toHaveLength(5);
    expect(view.rows.map((r) => r.gain)).toEqual([7, 6, 5, 4, 3]);
  });

  it("lauks, uz kuru ved rinda, ir pasūtījuma sadaļa", () => {
    const rows = run(pool).rows;
    expect(rows.find((r) => r.id === "km")).toMatchObject({ section: "auto", field: "mileage" });
    expect(rows.find((r) => r.id === "budget")).toMatchObject({ section: "budget", field: "budget" });
    expect(rows.find((r) => r.id === "fuel")).toMatchObject({ section: "tech", field: "fuel" });
  });
});

describe("Kas traucē: radari un izslēgtie auto", () => {
  const CC_KW = { ...FIT, cc: [1_900, 2_000] as [number | null, number | null], kw: [120, 140] as [number | null, number | null] };

  it("tilpumu nepiedāvā, arī ja pasūtījumā tas ir un auto ar citu tilpumu ir ārpusē", () => {
    const pool = [...many(20, { title: "Volvo XC60 2.0 D4" }), ...many(6, { title: "Volvo XC60 2.4 D5" })];
    expect(run(pool, CC_KW).rows.some((r) => (r.id as string) === "cc")).toBe(false);
  });

  it("ja kW ir saraksts, kW izmaiņu nepiedāvā, bet pārējie kritēriji paliek", () => {
    const list = irissOrderFit({ ...FIT_INPUT, powerKw: "120, 129, 147-149" });
    expect(list.kwList.length).toBeGreaterThan(0);
    const pool = [...many(20, { powerKw: "129" }), ...many(6, { powerKw: "146" }), ...many(4, { powerKw: "129", mileageKm: 215_000 })];
    const rows = run(pool, list).rows;
    expect(rows.some((r) => r.id === "kw")).toBe(false);
    expect(rows.find((r) => r.id === "km")?.gain).toBe(4);
  });

  it("auto, ko izslēdz rejectExcludedIrissListings, neskaita ne tagad, ne klāt", () => {
    // Volvo 133 kW neparādās nekur; Volvo 110 kW ar 1969 cm3 arī ne, ar 1984 cm3 paliek.
    const excluded = [
      ...many(3, { powerKw: "133", mileageKm: 215_000 }),
      ...many(3, { powerKw: "110", engineCc: 1969, firstRegistration: "2016-05-01", mileageKm: 215_000 }),
    ];
    const kept = many(2, { powerKw: "110", engineCc: 1984, firstRegistration: "2014-05-01", mileageKm: 215_000 });
    const pool = [...many(20), ...excluded, ...kept];
    const view = run(pool);
    expect(view.total).toBe(22);
    expect(view.rows.find((r) => r.id === "km")?.gain).toBe(2);
  });

});

describe("Kas traucē: godīgs datu apjoms", () => {
  it("ar par maz auto nerāda ieguvumus, bet norāda skaitu un periodu", () => {
    const few = [...many(IRISS_KAS_TRAUCE_MIN_VEHICLES - 6), ...many(5, { mileageKm: 215_000 })];
    const view = run(few);
    expect(view.enough).toBe(false);
    expect(view.rows).toEqual([]);
    expect(view.total).toBe(few.length);
    expect(view.days).toBe(10);
  });

  it("periods ir no vecākā auto atrašanas brīža, vismaz viena diena", () => {
    const old = car({ firstSeenAt: new Date(NOW - 100 * DAY).toISOString() });
    expect(run([old, ...many(25)]).days).toBe(100);
    expect(run(many(25, { firstSeenAt: new Date(NOW - 1000).toISOString() })).days).toBe(1);
    expect(run(many(25, { firstSeenAt: "" })).days).toBe(0);
  });

  it("ja viss jau der, rindu nav un tas nav kļūda", () => {
    const view = run(many(30));
    expect(view).toMatchObject({ enough: true, now: 30, total: 30, rows: [] });
  });

  it("tukšs saraksts nekrīt", () => {
    expect(run([])).toMatchObject({ now: 0, total: 0, enough: false, rows: [] });
  });
});
