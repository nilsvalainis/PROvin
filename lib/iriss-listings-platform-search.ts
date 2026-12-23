/**
 * Auto1 / Openlane / Autobid meklēšanas URL no pasūtījuma specifikācijas.
 * Inverse pret `parseListingSearchDetailed` (zināmie testu parametri).
 */

import {
  AUTOBID_BRAND_ID_TO_NAME,
  resolveEcarstradeMake,
  resolveEcarstradeMakeById,
  resolveEcarstradeModelById,
} from "@/lib/iriss-listings-ecarstrade-catalog";
import {
  appendIrissListingSearchUrl,
  type IrissPasutijumsListingLinkFields,
} from "@/lib/iriss-listing-link-lists";
import {
  ECARSTRADE_BODY,
  ECARSTRADE_FUEL,
  ECARSTRADE_GEARBOX,
  ecarstradeSearchUrl,
  filterFromOrderFields,
  listingUrlSeats,
  type EcarstradeSearchFilter,
  type OrderSearchFields,
} from "@/lib/iriss-listings-ecarstrade-search";
import { listingModelMatches } from "@/lib/iriss-model-match";
import { widenEngine, widenMileageTo, widenPower, widenYears, withPriceTolerance } from "@/lib/iriss-criteria-tolerance";
import { parseIrissOrderBoundRange } from "@/lib/iriss-listings-orders";
import auto1MainTypes from "@/lib/iriss-auto1-main-types.json";
import type { IrissListingPlatform } from "@/lib/iriss-listings-types";

export const AUTO1_SEARCH_PATH = "https://www.auto1.com/en/app/merchant/cars";
export const OPENLANE_SEARCH_PATH = "https://www.openlane.eu/en/findcar";
export const AUTOBID_SEARCH_PATH = "https://autobid.de/en/search-results";

export type IrissAuctionSearchPlatform = "auto1" | "openline" | "autobid" | "ecarstrade";

/**
 * Parametru nosaukumi un vērtības ir no pašu platformu lapām (Auto1 vērtības no meklēšanas atbildes `aggregations`,
 * Autobid pārbaudīts dzīvē 23.12.2026, Openlane no pārlūkā izveidotām saitēm). Nezināmu vērtību nesūtām:
 * platforma svešu parametru klusi ignorē un atgriež visu katalogu.
 */
const AUTO1_FUEL: Record<string, string> = {
  [ECARSTRADE_FUEL.diesel]: "diesel",
  [ECARSTRADE_FUEL.petrol]: "petrol",
  [ECARSTRADE_FUEL.electric]: "electro",
  [ECARSTRADE_FUEL.hybridPetrol]: "hybrid",
  [ECARSTRADE_FUEL.hybridDiesel]: "hybrid",
  [ECARSTRADE_FUEL.lpg]: "gas",
  [ECARSTRADE_FUEL.gas]: "gas",
};

const OPENLANE_FUEL: Record<string, string> = {
  [ECARSTRADE_FUEL.petrol]: "100001",
  [ECARSTRADE_FUEL.diesel]: "100003",
  [ECARSTRADE_FUEL.electric]: "100004",
  [ECARSTRADE_FUEL.hybridPetrol]: "100013",
  [ECARSTRADE_FUEL.hybridDiesel]: "100013",
};

const AUTOBID_FUEL: Record<string, readonly string[]> = {
  [ECARSTRADE_FUEL.petrol]: ["2"],
  [ECARSTRADE_FUEL.diesel]: ["3"],
  [ECARSTRADE_FUEL.hybridPetrol]: ["6", "12", "14"],
  [ECARSTRADE_FUEL.hybridDiesel]: ["6", "12", "14"],
};

const AUTO1_GEAR: Record<string, string> = {
  [ECARSTRADE_GEARBOX.automatic]: "automatic",
  [ECARSTRADE_GEARBOX.semi]: "automatic",
  [ECARSTRADE_GEARBOX.manual]: "manual",
};

const OPENLANE_GEAR: Record<string, string> = {
  [ECARSTRADE_GEARBOX.automatic]: "Automatic",
  [ECARSTRADE_GEARBOX.semi]: "Automatic",
  [ECARSTRADE_GEARBOX.manual]: "Manual",
};

/** Autobid `e70`: 1 manuālā, 3 un 4 automāts. */
const AUTOBID_GEAR: Record<string, readonly string[]> = {
  [ECARSTRADE_GEARBOX.automatic]: ["3", "4"],
  [ECARSTRADE_GEARBOX.semi]: ["3", "4"],
  [ECARSTRADE_GEARBOX.manual]: ["1"],
};

const AUTO1_BODY: Record<string, readonly string[]> = {
  [ECARSTRADE_BODY.suv]: ["suv"],
  [ECARSTRADE_BODY.estate]: ["combi"],
  [ECARSTRADE_BODY.saloon]: ["limo"],
  [ECARSTRADE_BODY.convertible]: ["cabrio", "roadster", "coupe/cabrio"],
  [ECARSTRADE_BODY.coupe]: ["coupe"],
  // Pasažieru Trafic / Vivaro Auto1 sauc par «combi».
  [ECARSTRADE_BODY.van]: ["van", "bus", "commercial", "combi"],
  [ECARSTRADE_BODY.small]: ["smallCar"],
};

const OPENLANE_BODY: Record<string, string> = {
  [ECARSTRADE_BODY.suv]: "SUV",
  [ECARSTRADE_BODY.estate]: "Break",
  [ECARSTRADE_BODY.saloon]: "Berline",
  [ECARSTRADE_BODY.van]: "MPV",
  [ECARSTRADE_BODY.small]: "Hatchback",
};

const AUTOBID_BODY: Record<string, string> = {
  [ECARSTRADE_BODY.estate]: "17",
  [ECARSTRADE_BODY.saloon]: "6",
};

const AUTO1_MAIN_TYPES = auto1MainTypes as Record<string, string[]>;

function appendQuery(parts: string[], key: string, value: string): void {
  if (!value) return;
  parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
}

function uniq(values: readonly string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

type MakeModels = { make: string; models: string[] };

/** Marka ar SAVIEM kataloga modeļiem. Neatpazīts brīvais teksts saitē neiet (tur mēdz būt klienta dati). */
function makeModels(filter: EcarstradeSearchFilter): MakeModels[] {
  const ids = filter.modelIds.length ? filter.modelIds : filter.modelId != null ? [filter.modelId] : [];
  return filter.makeIds.flatMap((makeId) => {
    const make = resolveEcarstradeMakeById(makeId)?.name;
    if (!make) return [];
    return [{ make, models: uniq(ids.map((id) => resolveEcarstradeModelById(makeId, id)?.name ?? "")) }];
  });
}

/** SUV pie zināma modeļa ir liekvārdība, un izsoles to pašu modeli mēdz ielikt citā grupā. */
function urlBodies(filter: EcarstradeSearchFilter): string[] {
  const hasModel = filter.modelIds.length > 0 || filter.modelId != null;
  return filter.bodies.filter((b) => !(hasModel && b === ECARSTRADE_BODY.suv));
}

/** Visas vērtības zināmas -> saraksts; kāda nezināma -> bez filtra (citādi pazustu derīgi auto). */
function mapAll(values: readonly string[], map: Record<string, string | readonly string[]>): string[] {
  const out: string[] = [];
  for (const v of values) {
    const hit = map[v];
    if (!hit) return [];
    out.push(...(typeof hit === "string" ? [hit] : hit));
  }
  return uniq(out);
}

/** `no,līdz`, 0 = bez robežas (Openlane). */
function openlaneRange(from: number | null, to: number | null): string {
  return from == null && to == null ? "" : `${from ?? 0},${to ?? 0}`;
}

/** Izsoļu markas pilnais nosaukums (Auto1 un Openlane raksta «Mercedes-Benz»). */
function auctionMakeName(make: string): string {
  return make === "Mercedes" ? "Mercedes-Benz" : make;
}

/** BMW «540» -> «5 Series», MB «GLE 350» / «E-Class» -> «GLE» / «E», Lexus «NX series» -> «NX». */
function openlaneModelName(make: string, model: string): string {
  if (make === "BMW") {
    const series = /^(\d)\d{2}(?!\d)/.exec(model);
    if (series) return `${series[1]} Series`;
  }
  if (make === "Mercedes") return model.replace(/-Classe?$/, "").replace(/^([A-Z]{1,3}) \d{2,3}\b.*$/, "$1");
  return model.replace(/ series$/, "");
}

/** Auto1 `manufacturers=Marka|MainType`. MainType («5er», «E-Klasse», «Golf VII») ņem no Auto1 kataloga. */
function auto1Manufacturers(pairs: readonly MakeModels[]): string {
  const out: string[] = [];
  for (const { make, models } of pairs) {
    const name = auctionMakeName(make);
    const known = Object.keys(AUTO1_MAIN_TYPES).find((k) => k.toLowerCase() === name.toLowerCase());
    const types = known ? AUTO1_MAIN_TYPES[known]! : [];
    const hits = models.map((model) => types.filter((t) => auto1TypeMatches(make, t, model)));
    // Kāds modelis Auto1 katalogā nav atrasts: tikai marka, modeli atlasa mūsu filtrs.
    if (hits.length === 0 || hits.some((h) => h.length === 0)) out.push(known ?? name);
    else out.push(...uniq(hits.flat()).map((t) => `${known}|${t}`));
  }
  return out.join(";");
}

function auto1TypeMatches(make: string, mainType: string, model: string): boolean {
  if (make === "BMW") {
    const series = /^(\d)\d{2}(?!\d)/.exec(model);
    if (series) return mainType === `${series[1]}er`;
  }
  if (make === "Mercedes") {
    const cls = /^([A-Z]{1,3}) \d{2,3}\b/.exec(model)?.[1];
    if (cls) return new RegExp(`^${cls}-Klasse( |$)`).test(mainType);
    if (model === "ML-Class") return mainType === "M-Klasse";
  }
  return listingModelMatches(mainType, model);
}

export function auto1SearchUrl(filter: EcarstradeSearchFilter): string | null {
  const pairs = makeModels(filter);
  if (!pairs.length) return null;
  const parts: string[] = [];
  appendQuery(parts, "channel", "24h");
  appendQuery(parts, "countries", "BE;DE;LU;NL");
  appendQuery(parts, "manufacturers", auto1Manufacturers(pairs));
  if (filter.yearFrom != null) appendQuery(parts, "regFrom", String(filter.yearFrom));
  if (filter.yearTo != null) appendQuery(parts, "regTo", String(filter.yearTo));
  if (filter.mileageFrom != null) appendQuery(parts, "mileageFrom", String(filter.mileageFrom));
  if (filter.mileageTo != null) appendQuery(parts, "mileageTo", String(filter.mileageTo));
  if (filter.priceFrom != null) appendQuery(parts, "priceMin", String(filter.priceFrom));
  if (filter.priceTo != null) appendQuery(parts, "priceMax", String(filter.priceTo));
  if (filter.powerFromKw != null || filter.powerToKw != null) appendQuery(parts, "powerUnit", "kw");
  if (filter.powerFromKw != null) appendQuery(parts, "powerFrom", String(filter.powerFromKw));
  if (filter.powerToKw != null) appendQuery(parts, "powerTo", String(filter.powerToKw));
  appendQuery(parts, "fuelTypes", mapAll(filter.fuels, AUTO1_FUEL).join(";"));
  const gears = mapAll(filter.gearboxes, AUTO1_GEAR);
  if (gears.length === 1) appendQuery(parts, "gearTypes", gears[0]!);
  appendQuery(parts, "bodyTypes", mapAll(urlBodies(filter), AUTO1_BODY).join(";"));
  if (filter.drives.length === 1 && filter.drives[0] === "awd") appendQuery(parts, "equipment", "allWheelDrive");
  const seats = listingUrlSeats(filter);
  if (seats) appendQuery(parts, "seats", Array.from({ length: Math.min(8, seats.to) - seats.from + 1 }, (_, i) => String(seats.from + i)).join(";"));
  if (filter.vat.length === 1 && filter.vat[0] === "reclaimable") appendQuery(parts, "promotions", "taxDeduction");
  return `${AUTO1_SEARCH_PATH}?${parts.join("&")}`;
}

export function openlaneSearchUrl(filter: EcarstradeSearchFilter): string | null {
  const pairs = makeModels(filter);
  if (!pairs.length) return null;
  const parts: string[] = [];
  const makesModels = pairs.flatMap(({ make, models }) => {
    const names = uniq(models.map((m) => openlaneModelName(make, m)));
    return names.length ? names.map((m) => `${auctionMakeName(make)},${m}`) : [auctionMakeName(make)];
  });
  appendQuery(parts, "makesModels", makesModels.join("|"));
  appendQuery(parts, "bodyTypes", mapAll(urlBodies(filter), OPENLANE_BODY).join(","));
  appendQuery(parts, "fuelTypes", mapAll(filter.fuels, OPENLANE_FUEL).join(","));
  const gears = mapAll(filter.gearboxes, OPENLANE_GEAR);
  if (gears.length === 1) appendQuery(parts, "transmissionTypes", gears[0]!);
  appendQuery(parts, "mileages", openlaneRange(filter.mileageFrom, filter.mileageTo));
  appendQuery(parts, "prices", openlaneRange(filter.priceFrom, filter.priceTo));
  appendQuery(parts, "registrationYears", openlaneRange(filter.yearFrom, filter.yearTo));
  appendQuery(parts, "engineSizes", openlaneRange(filter.engineFromCc, filter.engineToCc));
  appendQuery(parts, "kWs", openlaneRange(filter.powerFromKw, filter.powerToKw));
  return `${OPENLANE_SEARCH_PATH}?${parts.join("&")}`;
}

function autobidBrandIdForMake(name: string): string | null {
  const id = resolveEcarstradeMake(name)?.id;
  if (id == null) return null;
  const ids = Object.keys(AUTOBID_BRAND_ID_TO_NAME).filter((k) => resolveEcarstradeMake(AUTOBID_BRAND_ID_TO_NAME[k]!)?.id === id);
  return ids.sort((a, b) => Number(a) - Number(b))[0] ?? null;
}

/** Autobid `name-model` ir virsraksta fragments: «E», «540», «GLE 350», «NX». */
function autobidModelText(model: string): string {
  return model.replace(/-Classe?$/, "").replace(/ series$/, "");
}

export function autobidSearchUrl(filter: EcarstradeSearchFilter): string | null {
  const pairs = makeModels(filter);
  const brandIds = pairs.map((p) => autobidBrandIdForMake(p.make));
  if (!pairs.length || brandIds.some((id) => !id)) return null;
  const parts: string[] = [];
  for (const id of brandIds) appendQuery(parts, "brandId-brand", id!);
  // Teksta lauks ir viens. Vairākiem modeļiem to atstāj tukšu, modeļus atlasa mūsu filtrs un vārti.
  const models = pairs.flatMap((p) => p.models);
  if (pairs.length === 1 && models.length === 1 && !/ Series$/.test(models[0]!)) appendQuery(parts, "name-model", autobidModelText(models[0]!));
  if (filter.yearFrom != null) appendQuery(parts, "registrationFrom", String(filter.yearFrom));
  if (filter.yearTo != null) appendQuery(parts, "registrationTo", String(filter.yearTo));
  if (filter.mileageFrom != null) appendQuery(parts, "kilometresFrom-e68_1", String(filter.mileageFrom));
  if (filter.mileageTo != null) appendQuery(parts, "kilometresTo-e68_2", String(filter.mileageTo));
  // Autobid filtrē tikai STARTA cenu, tāpēc budžetu platformai nesūtām; šos divus lasa mūsu ielases filtrs.
  if (filter.priceFrom != null) appendQuery(parts, "priceFrom-price", String(filter.priceFrom));
  if (filter.priceTo != null) appendQuery(parts, "priceTo-price", String(filter.priceTo));
  if (filter.powerFromKw != null) appendQuery(parts, "powerOutputFrom", String(filter.powerFromKw));
  if (filter.powerToKw != null) appendQuery(parts, "powerOutputTo", String(filter.powerToKw));
  for (const id of mapAll(filter.fuels, AUTOBID_FUEL)) appendQuery(parts, "e17", id);
  const gears = mapAll(filter.gearboxes, AUTOBID_GEAR);
  if (!(gears.includes("1") && gears.length > 1)) for (const id of gears) appendQuery(parts, "e70", id);
  for (const id of mapAll(urlBodies(filter), AUTOBID_BODY)) appendQuery(parts, "categoryId-category", id);
  return `${AUTOBID_SEARCH_PATH}?${parts.join("&")}`;
}

/** Pasūtījuma saite meklē ar pielaidi, citādi platforma pielaidē esošos auto nemaz neatdotu. Km «no» neliek. */
function widenOrderFilter(filter: EcarstradeSearchFilter, totalBudget: string): EcarstradeSearchFilter {
  const [yearFrom, yearTo] = widenYears(filter.yearFrom, filter.yearTo);
  const [powerFromKw, powerToKw] = widenPower(filter.powerFromKw, filter.powerToKw);
  const [engineFromCc, engineToCc] = widenEngine(filter.engineFromCc, filter.engineToCc);
  return {
    ...filter,
    yearFrom,
    yearTo,
    powerFromKw,
    powerToKw,
    engineFromCc,
    engineToCc,
    mileageFrom: null,
    mileageTo: widenMileageTo(filter.mileageTo),
    priceFrom: null,
    priceTo: withPriceTolerance(filter.priceTo, parseIrissOrderBoundRange(totalBudget)),
  };
}

export function listingPlatformSearchUrl(
  platform: IrissAuctionSearchPlatform,
  fields: OrderSearchFields,
): string | null {
  const filter = widenOrderFilter(filterFromOrderFields(fields), fields.totalBudget ?? "");
  if (platform === "auto1") return auto1SearchUrl(filter);
  if (platform === "openline") return openlaneSearchUrl(filter);
  if (platform === "autobid") return autobidSearchUrl(filter);
  return ecarstradeSearchUrl(filter);
}

const PLATFORM_LINK_KEY: Record<IrissAuctionSearchPlatform, keyof IrissPasutijumsListingLinkFields> = {
  auto1: "listingLinkAuto1",
  openline: "listingLinkOpenline",
  autobid: "listingLinkAutobid",
  ecarstrade: "listingLinkEcarstrade",
};

export function applyGeneratedPlatformSearchLink<T extends IrissPasutijumsListingLinkFields & OrderSearchFields>(
  rec: T,
  platform: IrissAuctionSearchPlatform,
): { record: T; url: string | null } {
  const url = listingPlatformSearchUrl(platform, rec);
  if (!url) return { record: rec, url: null };
  const key = PLATFORM_LINK_KEY[platform];
  const next = appendIrissListingSearchUrl(rec[key], url);
  if (next === rec[key] || (next.length === rec[key].length && next.every((u, i) => u === rec[key][i]))) {
    return { record: rec, url };
  }
  return { record: { ...rec, [key]: next }, url };
}

export function isIrissAuctionSearchPlatform(v: string): v is IrissAuctionSearchPlatform {
  return v === "auto1" || v === "openline" || v === "autobid" || v === "ecarstrade";
}

export function listingPlatformFromAdminKey(platform: IrissListingPlatform | "ecarstrade"): IrissAuctionSearchPlatform | null {
  if (platform === "auto1" || platform === "openline" || platform === "autobid" || platform === "ecarstrade") {
    return platform;
  }
  return null;
}
