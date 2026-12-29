import { describe, expect, it } from "vitest";
import { listingMatchesOrderMakeModel } from "@/lib/iriss-listing-order-gate";
import { listingUrlWithSearchPriceBounds } from "@/lib/iriss-listings-fresh-price";
import { listingPlatformSearchUrl } from "@/lib/iriss-listings-platform-search";
import { filterFromOrderFields, parseListingSearchUrl, type OrderSearchFields } from "@/lib/iriss-listings-ecarstrade-search";
import { enrichListingSearchUrl, ingestFilterForListingSource, vehicleMatchesSearchFilter } from "@/lib/iriss-listings-search-filter";
import { listingModelMatches } from "@/lib/iriss-model-match";
import { buildMobileDeOrderSearchUrl } from "@/lib/marketplace/search-urls";
import { marketplaceQueryFromOrder } from "@/lib/marketplace/query-from-order";
import { emptyIrissPasutijums } from "@/lib/iriss-pasutijumi-types";

/**
 * Platformu lapu pašu parametri (saites formāts no pārlūka, vērtības izdomātas).
 * Tests nelieto mūsu lasītāju: agrāk izdomāti nosaukumi izgāja testu, bet platforma tos ignorēja.
 */
const PLATFORM_SAMPLE = {
  auto1:
    "https://www.auto1.com/en/app/merchant/cars?bodyTypes=limo%3Bcombi&channel=24h&countries=BE%3BDE&dir=asc&equipment=allWheelDrive&fuelTypes=diesel&gearTypes=manual&manufacturers=BMW%7C5er%3BSkoda%7CSuperb&mileageFrom=1000&mileageTo=2000&page=1&powerFrom=50&powerTo=60&powerUnit=kw&priceMax=2000&priceMin=1000&promotions=taxDeduction&regFrom=2001&regTo=2002&seats=7&sort=relevanceSorting",
  openline:
    "https://www.openlane.eu/en/findcar?makesModels=BMW%2C5%20Series%7CSkoda%2CSuperb&bodyTypes=Berline&fuelTypes=100003&transmissionTypes=Manual&mileages=1000%2C2000&prices=0%2C2000&registrationYears=2001%2C2002&engineSizes=1500%2C2000&kWs=50%2C60",
  autobid:
    "https://autobid.de/en/search-results?brandId-brand=1&name-model=X1&e17=3&e70=1&registrationFrom=2001&registrationTo=2002&kilometresFrom-e68_1=1000&kilometresTo-e68_2=2000&powerOutputFrom=50&powerOutputTo=60&categoryId-category=6",
  ecarstrade:
    "https://ecarstrade.com/search?mark[]=1&model[]=2&fuel[]=Diesel&regist=2001&regist_to=2002&kilom=1000&kilom_to=2000&price=1000&price_to=2000&power=50&power_to=60&power_value=kw&gearbox[]=Manual&category[]=Saloon&seats=7&seats_to=7&vat[]=reclaimable&country[]=BEL",
} as const;
type Platform = keyof typeof PLATFORM_SAMPLE;

/** Lasa tikai mūsu ielases filtrs; platformas tos neievēro (apzināti). */
const OWN_KEYS: Record<Platform, RegExp> = {
  auto1: /^$/,
  openline: /^$/,
  autobid: /^price(From|To)-price$/,
  ecarstrade: /^iriss_|^engine_(from|to)$/,
};

const FULL_ORDER: OrderSearchFields = {
  brandModel: "BMW 530",
  productionYears: "2011-2013",
  maxMileage: "50000-150000",
  totalBudget: "10000-20000",
  engineType: "Dīzelis",
  transmission: "Manuāla",
  bodyType: "Sedans",
  driveType: "4x4",
  seatCount: "7-7",
  powerKw: "140-190",
  dealVat21Required: true,
};
const params = (url: string | null) => Object.fromEntries(new URL(url!).searchParams.entries());

describe("jaunās saites pret platformu īstajiem parametriem", () => {
  it.each(Object.keys(PLATFORM_SAMPLE) as Platform[])("%s: tikai platformai zināmi nosaukumi", (platform) => {
    const known = new Set(new URL(PLATFORM_SAMPLE[platform]).searchParams.keys());
    const keys = [...new URL(listingPlatformSearchUrl(platform, FULL_ORDER)!).searchParams.keys()];
    expect(keys.filter((k) => !known.has(k) && !OWN_KEYS[platform].test(k))).toEqual([]);
  });

  it("nodod visus kritērijus (pielaide tikai gadam un cenai), bez cenas un km apakšējās robežas", () => {
    expect(params(listingPlatformSearchUrl("auto1", FULL_ORDER))).toMatchObject({
      manufacturers: "BMW|5er", regFrom: "2010", regTo: "2014", mileageTo: "150000", priceMax: "17887",
      powerFrom: "139", powerTo: "191", powerUnit: "kw", fuelTypes: "diesel", gearTypes: "manual", bodyTypes: "limo",
      equipment: "allWheelDrive", seats: "7", promotions: "taxDeduction",
    });
    expect(params(listingPlatformSearchUrl("openline", FULL_ORDER))).toMatchObject({
      makesModels: "BMW,5 Series", registrationYears: "2010,2014", mileages: "0,150000", kWs: "139,191", prices: "0,17887",
      fuelTypes: "100003", transmissionTypes: "Manual", bodyTypes: "Berline",
    });
    expect(params(listingPlatformSearchUrl("autobid", FULL_ORDER))).toMatchObject({
      "brandId-brand": "1", "name-model": "530", registrationFrom: "2010", registrationTo: "2014",
      "kilometresTo-e68_2": "150000", powerOutputFrom: "139", e17: "3", e70: "1", "categoryId-category": "6",
    });
    expect(params(listingPlatformSearchUrl("ecarstrade", FULL_ORDER))).toMatchObject({
      regist: "2010", regist_to: "2014", kilom_to: "150000", power: "139", power_to: "191", seats: "7", seats_to: "7",
    });
  });

  it.each([
    ["Mercedes E220", "Mercedes-Benz|E-Klasse;Mercedes-Benz|E-Klasse All-Terrain", "Mercedes-Benz,E"],
    ["Mercedes GLE 350d", "Mercedes-Benz|GLE-Klasse", "Mercedes-Benz,GLE"],
    ["Lexus NX", "Lexus|NX-Serie", "Lexus,NX"],
    ["BMW 335", "BMW|3er", "BMW,3 Series"],
    ["BMW X3", "BMW|X3", "BMW,X3"],
    ["Renault Trafic, Opel Vivaro", "Renault|Trafic;Opel|Vivaro", "Renault,Trafic|Opel,Vivaro"],
  ])("%s -> %s", (brandModel, auto1, openlane) => {
    expect(params(listingPlatformSearchUrl("auto1", { brandModel })).manufacturers).toBe(auto1);
    expect(params(listingPlatformSearchUrl("openline", { brandModel })).makesModels).toBe(openlane);
  });

  it("Golf ir visas paaudzes, bez Plus un Sportsvan", () => {
    const m = params(listingPlatformSearchUrl("auto1", { brandModel: "VW Golf 7" })).manufacturers!;
    expect(m).toContain("Volkswagen|Golf VII");
    expect(m).not.toMatch(/Plus|Sportsvan/);
  });

  it("Autobid: vairākas markas, automāts ir 3 un 4", () => {
    const u = new URL(listingPlatformSearchUrl("autobid", { brandModel: "Renault Trafic, Opel Vivaro", transmission: "AT" })!);
    expect(u.searchParams.getAll("brandId-brand")).toEqual(["25", "41"]);
    expect(u.searchParams.has("name-model")).toBe(false);
    expect(u.searchParams.getAll("e70")).toEqual(["3", "4"]);
  });

  it("neieliek saitē piezīmes, aprīkojumu un neatpazītu tekstu", () => {
    const rec = {
      ...emptyIrissPasutijums("ord-1", "2026-12-23T00:00:00.000Z"),
      brandModel: "BMW Paraugvārds",
      agentNotes: "Paraugvārds 20000000, 010101-00000",
      equipmentRequired: "Paraugprasība",
      notes: "Paraugpiezīme",
    };
    for (const p of ["auto1", "openline", "autobid", "ecarstrade"] as const) {
      expect(decodeURIComponent(listingPlatformSearchUrl(p, rec)!)).not.toMatch(/Paraug|20000000|010101/i);
    }
    const free = { ...rec, brandModel: "Klientam (Paraugvārds) jebkas" };
    expect(decodeURIComponent(buildMobileDeOrderSearchUrl(marketplaceQueryFromOrder(free)))).not.toMatch(/Paraug|Klientam/i);
  });
});

describe("pasūtījuma lauku lasīšana", () => {
  it.each([
    ["no 2017", 2017, null],
    ["2017+", 2017, null],
    ["līdz 2015", null, 2015],
    ["2016", 2016, 2016],
    ["2010-2010", 2010, 2010],
    ["2012-2015", 2012, 2015],
  ])("gadi «%s»", (raw, from, to) => {
    const f = filterFromOrderFields({ productionYears: raw });
    expect([f.yearFrom, f.yearTo]).toEqual([from, to]);
  });

  it("garumzīmes un saīsinājumi", () => {
    expect(filterFromOrderFields({ engineType: "Hibrīds" }).fuels).toEqual(["Hybrid (petrol/electric)"]);
    expect(filterFromOrderFields({ transmission: "Automāts, Manuāla" }).gearboxes).toEqual(["Automatic", "Manual"]);
    expect(filterFromOrderFields({ transmission: "AT" }).gearboxes).toEqual(["Automatic"]);
    expect(filterFromOrderFields({ transmission: "Mehānika/AT" }).gearboxes).toEqual(["Manual", "Automatic"]);
  });

  it("sēdvietu diapazons un jauda", () => {
    const f = filterFromOrderFields({ seatCount: "6-8", powerKw: "no 150" });
    expect([f.seatsFrom, f.seatsTo, f.powerFromKw, f.powerToKw]).toEqual([6, 8, 150, null]);
    // Parastās 5 vietas saitē neliekam.
    expect(listingPlatformSearchUrl("auto1", { brandModel: "BMW X3", seatCount: "5-5" })).not.toContain("seats");
  });

  it("mobile.de: «no 150» kW nav tieši 150", () => {
    const q = marketplaceQueryFromOrder({ brandModel: "Cupra Born", powerKw: "no 150" });
    expect([q.powerFromKw, q.powerToKw]).toEqual([150, null]);
  });
});

describe("listingModelMatches", () => {
  it.each([
    ["Mercedes-Benz E-Klasse E 220 d Avantgarde", "E-Class"],
    ["Mercedes-Benz E 220 CDI - Diesel - Automatic - 170 hp - 150.220 km", "E-Class"],
    ["Mercedes-Benz GLE-Klasse GLE 350 d 4Matic", "GLE-Class"],
    ["Mercedes-Benz GLE 350d 4Matic", "GLE 350"],
    ["BMW 5er 540i xDrive", "5 Series"],
    ["BMW 5 Serie 540i", "5 Series"],
    ["BMW M550i", "5 Series"],
    ["Lexus NX-Serie 300h", "NX series"],
    ["Lexus NX 300h", "NX series"],
    ["VW Golf Variant 2,0 TDI", "Golf"],
    ["Nissan Qashqai+2 2.0", "Qashqai+2"],
  ])("«%s» ir %s", (title, model) => expect(listingModelMatches(title, model)).toBe(true));

  it.each([
    ["Mercedes-Benz CLE 220 d", "E-Class"],
    ["Mercedes-Benz EQE 350+", "E-Class"],
    ["Mercedes-Benz C 300 e T-Modell", "E-Class"],
    ["Mercedes-Benz GLC 350 e 4Matic", "E-Class"],
    ["Mercedes-Benz GLC 350 d", "GLE-Class"],
    ["Mercedes-Benz GLE 300 d", "GLE 350"],
    ["BMW X5 xDrive30d", "5 Series"],
    ["BMW i5 eDrive40", "5 Series"],
    ["BMW X3 - Diesel - 190 hp - 56.514 km", "5 Series"],
    ["BMW X1 - Diesel - 190 hp - 100.120 km", "1 Series"],
    ["BMW 320d", "5 Series"],
    ["Volvo XC90 D5", "XC60"],
    ["Volvo V60 D4", "XC60"],
    ["Lexus RX 300h", "NX series"],
    ["VW Golf Plus 1,6 TDI", "Golf"],
    ["Volkswagen Golf VI Plus 1.4", "Golf"],
    ["Volkswagen Golf VII Sportsvan 2.0 TDI", "Golf"],
    ["Nissan Qashqai 2.0 dCi", "Qashqai+2"],
  ])("«%s» nav %s", (title, model) => expect(listingModelMatches(title, model)).toBe(false));
});

describe("ielases filtrs un vārti sakrīt", () => {
  const passes = (url: string, brandModel: string, title: string, manufacturer: string) =>
    vehicleMatchesSearchFilter({ title, manufacturer }, ingestFilterForListingSource("auto1", url, brandModel)) &&
    listingMatchesOrderMakeModel({ title, manufacturer }, brandModel);
  const a1 = (m: string) => `https://www.auto1.com/en/app/merchant/cars?channel=24h&manufacturers=${encodeURIComponent(m)}`;

  it("E klase, 5. un 6. sērija vienā saitē, NX", () => {
    expect(passes(a1("Mercedes-Benz|E-Klasse"), "Mercedes E220", "Mercedes-Benz E-Klasse E 220 d", "Mercedes-Benz")).toBe(true);
    expect(passes(a1("Mercedes-Benz|E-Klasse"), "Mercedes E220", "Mercedes-Benz CLE 220 d", "Mercedes-Benz")).toBe(false);
    expect(passes(a1("BMW|6er;BMW|5er"), "BMW 550", "BMW 5er 550i", "BMW")).toBe(true);
    expect(passes(a1("BMW|6er;BMW|5er"), "BMW 550", "BMW X5 4.8i", "BMW")).toBe(false);
    expect(passes(a1("Lexus|NX-Serie"), "Lexus NX", "Lexus NX-Serie 300h", "Lexus")).toBe(true);
  });

  it("vārti: GLE 350d bez atstarpes", () => {
    expect(listingMatchesOrderMakeModel({ manufacturer: "Mercedes-Benz", title: "GLE 350d 4Matic Coupe" }, "Mercedes-Benz GLE 350D")).toBe(true);
  });
});

describe("saglabātā saite nolasīšanas brīdī", () => {
  it("vecā Auto1 / Openlane / Autobid / eCarsTrade saite iegūst īstos parametrus", () => {
    const a = params(enrichListingSearchUrl("auto1", "https://www.auto1.com/en/app/merchant/cars?channel=24h&manufacturer=VOLVO&model=XC70&firstRegistrationFrom=2012-01-01&firstRegistrationTo=2015-12-31&maxMileage=300000&fuelTypes=DIESEL&gearboxes=AUTOMATIC&driveTypes=ALL_WHEEL", "Volvo XC70"));
    expect(a).toMatchObject({ manufacturers: "Volvo|XC70", regFrom: "2012", regTo: "2015", mileageTo: "300000", fuelTypes: "diesel", gearTypes: "automatic", equipment: "allWheelDrive" });
    const o = params(enrichListingSearchUrl("openline", "https://www.openlane.eu/en/findcar?makes=volvo&models=xc70&yearFrom=2012&fuels=diesel", "Volvo XC70"));
    expect(o).toEqual({ makesModels: "Volvo,XC70", fuelTypes: "100003", registrationYears: "2012,0" });
    const b = new URL(enrichListingSearchUrl("autobid", "https://autobid.de/en/search-results?brandId-brand=49&name-model=XC70&yearFrom-year=2012&mileageTo-mileage=300000&gearboxId-gearbox=Automatic", "Volvo XC70"));
    expect(b.searchParams.get("registrationFrom")).toBe("2012");
    expect(b.searchParams.get("kilometresTo-e68_2")).toBe("300000");
    expect(b.searchParams.getAll("e70")).toEqual(["3", "4"]);
    const e = params(enrichListingSearchUrl("ecarstrade", "https://ecarstrade.com/search?mark[]=68&model[]=1509&year_from=2012&mileage_to=300000", "Volvo XC70"));
    expect(e).toMatchObject({ regist: "2012", kilom_to: "300000" });
  });

  it("svaigie cenas griesti iet arī platformas īstajā parametrā, grīda ne; ar roku veidotā saite citādi nemainās", () => {
    const a = params(listingUrlWithSearchPriceBounds("https://www.auto1.com/en/app/merchant/cars?manufacturers=Audi%7CQ5&priceMin=1000&priceMax=9999", { from: 6000, to: 8000 }));
    expect(a).toEqual({ manufacturers: "Audi|Q5", minPrice: "6000", maxPrice: "8000", priceMax: "8000" });
    const o = params(listingUrlWithSearchPriceBounds("https://www.openlane.eu/en/findcar?makesModels=Audi%2CQ5&prices=0%2C9999", { from: 6000, to: 8000 }));
    expect(o).toEqual({ makesModels: "Audi,Q5", priceFrom: "6000", priceTo: "8000", prices: "0,8000" });
    for (const u of [a, o]) expect(u).not.toHaveProperty("priceMin");
    const f = parseListingSearchUrl(listingUrlWithSearchPriceBounds("https://ecarstrade.com/search?mark[]=5&price=9999", { from: 6000, to: 8000 }));
    expect([f.priceFrom, f.priceTo]).toEqual([6000, 8000]);
  });
});
