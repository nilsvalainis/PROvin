import { describe, expect, it } from "vitest";
import { normalizeAutoparksCar } from "@/lib/iriss-autoparks";
import { emptyV2Web, normalizeCarV2, type V2Web } from "@/lib/iriss-autoparks-v2";
import {
  adoptSiteValues,
  buildSiteFields,
  SITE_FIELD_KEYS,
  siteClearKeys,
  siteKeepValues,
  siteColor,
  siteDiffRows,
  siteFuel,
  siteGearbox,
  siteMissing,
  sitePageKeys,
  sitePhotoOrder,
  siteState,
  siteView,
} from "@/lib/iriss-site";

const car = (o: Record<string, unknown> = {}) =>
  normalizeAutoparksCar({
    id: "ap-1",
    make: "Volvo",
    model: "XC60 D4",
    year: "2013",
    vin: "YV1DZ8256E2549564",
    plate: "SLEPTS-NR",
    color: "Tumši zila",
    location: "SLEPTA-VIETA",
    mileageKm: 176600,
    status: "for_sale",
    purchasePriceEur: 7777,
    salePriceEur: 8888,
    listPriceEur: 15990,
    equipmentLine: "AWD / SUMMUM",
    ...o,
  })!;

const v2 = (web: Partial<V2Web> = {}, o: Record<string, unknown> = {}) =>
  normalizeCarV2({
    fields: { plate: "SLEPTS-NR2" },
    tech: {
      firstRegDate: "2013-06-14",
      displacementCm3: 1984,
      powerKw: 120,
      gearbox: "Automātiskā",
      fuel: "Dīzeļdegviela",
      seats: 5,
      inspectionUntil: "15.04.2028",
      keysCount: 99,
      ownersCount: 98,
      secondWheels: "SLEPTI-RITENI",
      tradeActNo: "SLEPTS-AKTS",
    },
    purchase: { auction: "SLEPTA-IZSOLE", auctionNo: "SLEPTS-LOTS", purchasePriceEur: 7776, transportEur: 7775, vat: { mode: "gross" } },
    service: { notes: "SLEPTA-PIEZIME", problems: [{ id: "p", text: "SLEPTA-PROBLEMA" }], invoices: [{ id: "i", fileId: "f", amountEur: 7774 }] },
    expenses: [{ id: "e", text: "SLEPTS-IZDEVUMS", amountEur: 7773 }],
    priceSheet: { salePriceEur: 8887 },
    web: { ...emptyV2Web(), show: true, ...web },
    ...o,
  });

describe("vecie Autoparka ieraksti", () => {
  it("bez web lauka paliek bez tā", () => {
    expect("web" in normalizeCarV2({ tech: {} })).toBe(false);
    expect(siteState(car(), normalizeCarV2({})).visible).toBe(false);
  });
  it("web pārdzīvo normalizēšanu; bojātas vērtības - noklusējums", () => {
    const w = normalizeCarV2({ web: { show: true, photoIds: ["a", "a", 1, "b"], actionPriceEur: -5, warranty: "jā", sync: { siteId: 210, slug: "x/" } } }).web!;
    expect(w).toMatchObject({ show: true, photoIds: ["a", "b"], actionPriceEur: null, warranty: null });
    expect(w.sync).toMatchObject({ siteId: 210, slug: "x/", created: false, contentHash: "" });
    expect(normalizeCarV2({ web: w }).web).toEqual(w);
  });
});

describe("sūtāmais ieraksts", () => {
  it("pilns auto mājaslapas vārdnīcā", () => {
    expect(buildSiteFields(car(), v2({ bodyType: "suv", actionPriceEur: 14990, warranty: true, tradeIn: false, colorLabel: "Ocean Blue", descriptionLv: "Viens īpašnieks" }))).toEqual({
      make: "Volvo",
      model: "XC60 D4",
      year: 2013,
      month: 6,
      ta_year: 2028,
      ta_month: 4,
      engine: 2,
      engine_type: "diesel",
      kw: 120,
      gearbox: "automatic",
      mileage: 176600,
      seats: 5,
      color: "blue",
      krasas_kods: "Ocean Blue",
      vin: "YV1DZ8256E2549564",
      type: "suv",
      price: 15990,
      new_price: 14990,
      pvn_cena: 1,
      freeall: 1,
      tradein: 0,
      short_name: "AWD / SUMMUM",
      description_lv: "Viens īpašnieks",
    });
  });
  it("iepirkuma cena, izmaksas, piezīmes, numurzīme, atslēgas un klienti tajā nenonāk", () => {
    const f = buildSiteFields(car({ clientOrder: true }), v2({ descriptionLv: "x", bodyType: "suv" }));
    expect(Object.keys(f).every((k) => (SITE_FIELD_KEYS as readonly string[]).includes(k))).toBe(true);
    const text = JSON.stringify(f);
    expect(text).not.toMatch(/SLEPT|777\d|888\d|\b9[89]\b/);
    for (const k of ["sold", "status", "plate", "iriss_id", "plink"]) expect(f).not.toHaveProperty(k);
  });
  it("bez cenu lapas cenas sūta bez cenas, nevis iekšējo pārdošanas cenu", () => {
    expect(buildSiteFields(car({ listPriceEur: null }), v2())).not.toHaveProperty("price");
  });
  it("tukšus laukus nesūta; neizvēlētu Garantiju un Trade-In arī ne", () => {
    const f = buildSiteFields(car({ equipmentLine: "", color: "", mileageKm: null }), v2({}, { tech: {}, purchase: {} }));
    expect(f).toEqual({ make: "Volvo", model: "XC60 D4", year: 2013, vin: "YV1DZ8256E2549564", price: 15990 });
  });
  it("PVN pēc režīma Dokumentos, ar roku izvēlētais uzvar", () => {
    const p = (mode: string, vatIncluded: boolean | null = null) => buildSiteFields(car(), v2({ vatIncluded }, { purchase: { vat: { mode } } })).pvn_cena;
    expect([p("net"), p("gross"), p("margin"), p(""), p("margin", true)]).toEqual([1, 1, 0, undefined, 1]);
  });
  it("aprakstu, kas paņemts no lapas un nav mainīts, atpakaļ nesūta", () => {
    const sync = { siteId: 1, descBase: "No lapas" } as V2Web["sync"];
    expect(buildSiteFields(car(), v2({ descriptionLv: "No lapas", sync }))).not.toHaveProperty("description_lv");
    expect(buildSiteFields(car(), v2({ descriptionLv: "No lapas!", sync })).description_lv).toBe("No lapas!");
  });
  it("ar roku rakstīts lapas teksts un krāsa paliek, kamēr Autoparkā tos nemaina", () => {
    const keep = siteKeepValues({ short_name: ["S-LINE / QUATTRO", "AWD / SUMMUM"], color: ["", "orange"], price: ["1", "2"] });
    expect(keep).toEqual({ short_name: "AWD / SUMMUM" });
    const sync = { siteId: 1, keep } as unknown as V2Web["sync"];
    expect(buildSiteFields(car(), v2({ sync }))).not.toHaveProperty("short_name");
    expect(buildSiteFields(car({ equipmentLine: "AWD / JAUNS" }), v2({ sync })).short_name).toBe("AWD / JAUNS");
  });
  it("notīra tikai agrāk sūtītu akcijas cenu un krāsas apzīmējumu", () => {
    expect(siteClearKeys({}, ["new_price", "description_lv", "price"])).toEqual(["new_price"]);
    expect(siteClearKeys({ new_price: 5 }, ["new_price"])).toEqual([]);
  });
});

describe("vārdnīcas", () => {
  it.each([
    ["Dīzeļdegviela", "diesel"],
    ["Diesel", "diesel"],
    ["Benzīns", "petrol"],
    ["Benzīns/gāze", "petrolgas"],
    ["Benzīns/elektrība", "hybrid"],
    ["Elektrība", "electric"],
    ["Degviela", ""],
  ])("degviela %s", (a, b) => expect(siteFuel(a)).toBe(b));
  it.each([
    ["Automāts 7 ātrumi", "automatic"],
    ["Manuālā", "manual"],
    ["Mehāniskā", "manual"],
    ["Schaltgetriebe", "manual"],
    ["DSG", "automatic"],
    ["unknown", ""],
  ])("kārba %s", (a, b) => expect(siteGearbox(a)).toBe(b));
  it.each([
    ["Gaiši zila", "lightblue"],
    ["Tumši zila", "blue"],
    ["Tumši sarkana", "darkred"],
    ["Sarkana", "red"],
    ["Pelēka", "gray"],
    ["Melna", "black"],
    ["Zaļa", "green"],
    ["Oranža", "orange"],
    ["Smilškrāsa", ""],
  ])("krāsa %s", (a, b) => expect(siteColor(a)).toBe(b));
});

describe("redzamība un trūkstošais", () => {
  it("pārdots un arhīvs lapā nerādās, rezervēts un drīzumā - ar atzīmi", () => {
    expect(siteState(car({ status: "sold" }), v2()).visible).toBe(false);
    expect(siteState(car({ archivedAt: "2026-12-01" }), v2()).visible).toBe(false);
    expect(siteState(car({ status: "reserved" }), v2())).toEqual({ visible: true, soon: false, reserved: true });
    expect(siteState(car(), v2({}, { tech: {} }))).toEqual({ visible: true, soon: true, reserved: false });
    expect(siteState(car(), v2({ show: false })).visible).toBe(false);
  });
  it("nosauc trūkstošo", () => {
    expect(siteMissing({ make: "Volvo" }, { photos: 0, description: false })).toEqual(
      ["Modelis", "Gads", "Nobraukums", "Cena", "Virsbūves tips", "Degviela", "Ātrumkārba", "Krāsa", "Apraksts", "Bildes"],
    );
  });
  it("kas lapā jau ir aizpildīts, nav «Trūkst»; kas nav nekur, paliek", () => {
    const sync = (o: Record<string, unknown>) => ({ siteId: 5, sentKeys: [], descBase: "", keep: {}, pageKeys: [], ...o }) as unknown as V2Web["sync"];
    const bare = { tech: {}, purchase: {} };
    // Sasaistīts, Autoparkā krāsas un apraksta nav, bet lapā ir.
    const linked = siteView(car({ color: "" }), v2({ sync: sync({ descBase: "Lapas apraksts", pageKeys: ["color", "description_lv"] }) }, bare), true);
    expect(linked.missing).not.toContain("Krāsa");
    expect(linked.missing).not.toContain("Apraksts");
    expect(linked.onPage).toEqual(expect.arrayContaining(["color", "description_lv"]));
    // Lapas paturētā krāsa (Autoparka vērtība tai pašai sakrīt ar paturēto) nekļūst par «Trūkst».
    const kept = siteView(car(), v2({ sync: sync({ keep: { color: "blue" } }) }, bare), true);
    expect(kept.missing).not.toContain("Krāsa");
    // Sasaistīts, bet lapā šo lauku nav: paliek.
    const bareLink = siteView(car({ color: "" }), v2({ sync: sync({}) }, bare), true);
    expect(bareLink.missing).toEqual(expect.arrayContaining(["Krāsa", "Apraksts"]));
    // Nav sasaistīts: arī ar pēdējo nosūtīto sarakstu nekas netiek pieņemts.
    const loose = siteView(car({ color: "" }), v2({ sync: sync({ siteId: 0, descBase: "x", sentKeys: ["color"] }) }, bare), true);
    expect(loose.missing).toEqual(expect.arrayContaining(["Krāsa", "Apraksts"]));
  });
  it("lapas aizpildītie lauki sasaistes brīdī: tikai ar netukšu lapas vērtību", () => {
    expect(sitePageKeys({ color: ["blue", ""], description_lv: ["", "x"], mileage: ["1", "2"], foo: ["a", "b"] })).toEqual(["mileage", "color"].sort((a, b) => SITE_FIELD_KEYS.indexOf(a as never) - SITE_FIELD_KEYS.indexOf(b as never)));
    expect(sitePageKeys(null)).toEqual([]);
  });
  it("skatā nav iekšējo nospiedumu un iepirkuma datu", () => {
    const text = JSON.stringify(siteView(car(), v2(), false));
    expect(text).not.toMatch(/SLEPT|777\d|888\d|contentHash/);
  });
});

describe("bildes un sasaiste", () => {
  it("bez izvēles visas, galvenā pirmā; ar izvēli - secība, pazudušās izlaiž", () => {
    expect(sitePhotoOrder(null, ["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
    expect(sitePhotoOrder(["c", "z", "a"], ["a", "b", "c"], "b")).toEqual(["c", "a"]);
    expect(sitePhotoOrder(null, Array.from({ length: 60 }, (_, i) => `p${i}`))).toHaveLength(40);
  });
  it("pirmā sasaiste aizpilda tikai tukšos", () => {
    const cur = { type: "sedan", krasas_kods: "RAL", new_price: 14000, pvn_cena: 1, freeall: 1, tradein: 0, description: "Lapas apraksts" };
    expect(adoptSiteValues({ ...emptyV2Web(), bodyType: "suv", warranty: false }, cur, "")).toMatchObject({
      bodyType: "suv",
      colorLabel: "RAL",
      actionPriceEur: 14000,
      vatIncluded: true,
      warranty: false,
      tradeIn: false,
      descriptionLv: "Lapas apraksts",
    });
  });
  it("atšķirības cilvēkam saprotami; krāsa, kas lapā jau ir, paliek un netiek rādīta", () => {
    expect(siteDiffRows({ price: ["15990.00", "14990"], pvn_cena: ["0", "1"], color: ["black", "blue"], plink: ["a", "b"] })).toEqual([
      { label: "Cena", from: "15 990 €", to: "14 990 €" },
      { label: "PVN iekļauts", from: "Nē", to: "Jā" },
    ]);
  });
});
