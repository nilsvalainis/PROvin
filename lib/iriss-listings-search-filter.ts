import {
  bodiesMatchGroups,
  drivesMatchGroups,
  fuelsMatchGroups,
  gearboxesMatchGroups,
  listingPlatformOf,
  modelExtensionsMatchTitle,
} from "@/lib/iriss-criteria-listing-match";
import { ecarstradeModelsForMake, resolveEcarstradeMake, resolveMakesFromBrand } from "@/lib/iriss-listings-ecarstrade-catalog";
import {
  fillMakeModelFromBrand,
  parseListingSearchUrl,
  type EcarstradeSearchFilter,
} from "@/lib/iriss-listings-ecarstrade-search";
import { listingComparisonPrice } from "@/lib/iriss-listings-cost";
import { auto1SearchUrl, openlaneSearchUrl } from "@/lib/iriss-listings-platform-search";
import { listingModelMatches } from "@/lib/iriss-model-match";
import { isIrissScanOrderId } from "@/lib/iriss-scan-listings";
import type { IrissListingPlatform } from "@/lib/iriss-listings-types";

export type ListingSearchVehicle = {
  title?: string;
  manufacturer?: string;
  year?: string;
  firstRegistration?: string;
  mileageKm?: number | null;
  fuel?: string;
  transmission?: string;
  powerKw?: string;
  bodyType?: string;
  color?: string;
  doorCount?: string;
  priceStart?: number | null;
  priceCurrent?: number | null;
  priceBuyNow?: number | null;
  priceMinimal?: number | null;
  priceEstimate?: number | null;
  platform?: string;
};

function norm(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function includesToken(hay: string, needle: string): boolean {
  const h = norm(hay);
  const n = norm(needle);
  if (!h || !n) return false;
  return h.includes(n) || n.includes(h);
}

function calendarYear(raw: string | undefined): number | null {
  const m = (raw ?? "").match(/(?:19|20)\d{2}/);
  if (!m) return null;
  const n = Number.parseInt(m[0], 10);
  return n >= 1980 && n <= 2035 ? n : null;
}

/** Pirmā reģistrācija (06/2021, 03.2018) ir ET gads. Tukšs gads nav atbilstība. */
function yearOf(v: ListingSearchVehicle): number | null {
  return calendarYear(v.firstRegistration) ?? calendarYear(v.year);
}

function powerOf(v: ListingSearchVehicle): number | null {
  const n = Number.parseInt(String(v.powerKw ?? "").replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function priceOf(v: ListingSearchVehicle): number | null {
  return listingComparisonPrice({
    platform: v.platform,
    priceCurrent: v.priceCurrent ?? null,
    priceStart: v.priceStart ?? null,
    priceMinimal: v.priceMinimal ?? null,
    priceBuyNow: v.priceBuyNow ?? null,
    priceEstimate: v.priceEstimate ?? null,
  });
}

function doorsOf(v: ListingSearchVehicle): number | null {
  const n = Number.parseInt(String(v.doorCount ?? "").replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function inRange(value: number | null, from: number | null, to: number | null): boolean {
  if (from == null && to == null) return true;
  if (value == null) return true;
  if (from != null && value < from) return false;
  if (to != null && value > to) return false;
  return true;
}

function matchesAny(hay: string, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  if (!hay.trim()) return true;
  return tokens.some((t) => includesToken(hay, t));
}

export function makeMatchesHay(hay: string, name: string): boolean {
  if (includesToken(hay, name)) return true;
  const mark = resolveEcarstradeMake(name);
  if (mark && includesToken(hay, mark.name)) return true;
  const fromHay = resolveEcarstradeMake(hay);
  if (fromHay && (fromHay.name.toLowerCase() === name.toLowerCase() || (mark && fromHay.id === mark.id))) return true;
  for (const part of hay.split(/[\s,/|+]+/)) {
    const fromPart = resolveEcarstradeMake(part);
    if (!fromPart) continue;
    if (fromPart.name.toLowerCase() === name.toLowerCase()) return true;
    if (mark && fromPart.id === mark.id) return true;
  }
  return false;
}

function driveMatches(hay: string, drives: EcarstradeSearchFilter["drives"]): boolean {
  return drivesMatchGroups(hay, drives);
}

/** Krāsa paliek nolasīta un attēlota. Filtrs pēc krāsas vairs neatmet auto. */
function colorMatches(raw: string, wanted: string[], excluded: string[]): boolean {
  void raw;
  void wanted;
  void excluded;
  return true;
}

function excludeMatches(hay: string, tokens: string[]): boolean {
  if (tokens.length === 0 || !hay.trim()) return true;
  return !tokens.some((t) => includesToken(hay, t));
}

/** Vismaz viens saites modelis. Kataloga nosaukumiem tā pati loģika kā piesaistes vārtiem; brīvam tekstam («Gran Tourer») satura meklēšana. */
function matchesAnyFilterModel(hay: string, filter: EcarstradeSearchFilter): boolean {
  const names = filter.modelName.split(", ").map((s) => s.trim()).filter(Boolean);
  if (names.length === 0) return true;
  const catalog = new Set(filter.makeIds.flatMap((id) => ecarstradeModelsForMake(id).map((m) => m.name)));
  return names.some((name) => (catalog.has(name) ? listingModelMatches(hay, name) : includesToken(hay, name)));
}

/** Sistēmas puses filtrs pret nolasīto auto (eCarsTrade API daļu parametru ignorē). */
export function vehicleMatchesSearchFilter(v: ListingSearchVehicle, filter: EcarstradeSearchFilter): boolean {
  const hay = `${v.manufacturer ?? ""} ${v.title ?? ""}`;
  if (hay.trim() && filter.makeNames.length > 0 && !filter.makeNames.some((name) => makeMatchesHay(hay, name))) return false;
  if (hay.trim() && filter.makeIds.length === 1 && !matchesAnyFilterModel(hay, filter)) return false;
  if (filter.yearFrom != null || filter.yearTo != null) {
    const year = yearOf(v);
    if (year == null || !inRange(year, filter.yearFrom, filter.yearTo)) return false;
  }
  if (!inRange(v.mileageKm ?? null, filter.mileageFrom, filter.mileageTo)) return false;
  // Cenas «no» neizmet: izsolē pašreizējais solījums sākas zemu (Nils 23.12.2026).
  if (!inRange(priceOf(v), null, filter.priceTo)) return false;
  if (!inRange(powerOf(v), filter.powerFromKw, filter.powerToKw)) return false;
  if (!inRange(doorsOf(v), filter.doorsFrom, filter.doorsTo)) return false;
  const platform = listingPlatformOf(v.platform);
  if (!fuelsMatchGroups(v.fuel ?? "", filter.fuels, platform)) return false;
  if (!gearboxesMatchGroups(v.transmission ?? "", filter.gearboxes, platform)) return false;
  if (!bodiesMatchGroups(`${v.bodyType ?? ""} ${v.title ?? ""}`, filter.bodies, platform)) return false;
  if (!driveMatches(`${v.title ?? ""} ${v.bodyType ?? ""}`, filter.drives)) return false;
  if (!colorMatches(v.color ?? "", filter.colors, filter.excludeColors)) return false;
  if (!excludeMatches(hay, filter.excludeTokens)) return false;
  if (!modelExtensionsMatchTitle(hay, filter.modelExtensions ?? [])) return false;
  // `iriss_need` paliek URL; kartītes virsrakstā aprīkojuma parasti nav, tādēļ nometšanu nē.
  return true;
}

export function listingSourceHasMakeParams(sourceUrl: string): boolean {
  return parseListingSearchUrl(sourceUrl).makeIds.length > 0;
}

/** Vecās «Izveidot» saites: parametri, ko platforma neievēro -> tās pašas robežas ar īstajiem nosaukumiem. */
const LEGACY_AUTOBID_KEYS: Record<string, string> = {
  "yearFrom-year": "registrationFrom",
  "yearTo-year": "registrationTo",
  "mileageFrom-mileage": "kilometresFrom-e68_1",
  "mileageTo-mileage": "kilometresTo-e68_2",
};
const LEGACY_ECARSTRADE_KEYS: Record<string, string> = {
  year_from: "regist",
  year_to: "regist_to",
  mileage_from: "kilom",
  mileage_to: "kilom_to",
};

function renameParams(url: URL, keys: Record<string, string>): boolean {
  let changed = false;
  for (const [from, to] of Object.entries(keys)) {
    const value = url.searchParams.get(from);
    if (value == null) continue;
    if (!url.searchParams.has(to)) url.searchParams.set(to, value);
    url.searchParams.delete(from);
    changed = true;
  }
  return changed;
}

/**
 * Nolasīšanas brīdī (pasūtījumā saglabātā saite paliek neskarta): vecais Auto1 `manufacturer=` un
 * Openlane `makes=` platformās neko nefiltrē un atgriež visu katalogu.
 */
function repairLegacySearchUrl(platform: IrissListingPlatform | "mobile", url: URL, sourceUrl: string): string {
  const p = url.searchParams;
  if (platform === "auto1" && !p.has("manufacturers") && p.has("manufacturer")) {
    return auto1SearchUrl(parseListingSearchUrl(sourceUrl)) ?? sourceUrl;
  }
  if (platform === "openline" && !p.has("makesModels") && p.has("makes")) {
    return openlaneSearchUrl(parseListingSearchUrl(sourceUrl)) ?? sourceUrl;
  }
  if (platform === "autobid") {
    let changed = renameParams(url, LEGACY_AUTOBID_KEYS);
    const gear = p.get("gearboxId-gearbox");
    if (gear) {
      if (!p.has("e70")) for (const id of /^man/i.test(gear) ? ["1"] : ["3", "4"]) p.append("e70", id);
      p.delete("gearboxId-gearbox");
      changed = true;
    }
    return changed ? url.toString() : sourceUrl;
  }
  if (platform === "ecarstrade") return renameParams(url, LEGACY_ECARSTRADE_KEYS) ? url.toString() : sourceUrl;
  return sourceUrl;
}

/**
 * Tukši Auto1/Openlane/Autobid meklējumi (tikai `channel=24h` / tukšs findcar) nolasot
 * visu inventāru noildz. Ievieto marku no brandModel, ja URL to jau nesatur.
 */
export function enrichListingSearchUrl(
  platform: IrissListingPlatform | "mobile",
  sourceUrl: string,
  brandModel: string,
): string {
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    return sourceUrl;
  }
  if (listingSourceHasMakeParams(sourceUrl)) return repairLegacySearchUrl(platform, url, sourceUrl);
  const filter = fillMakeModelFromBrand(parseListingSearchUrl(sourceUrl), brandModel);
  if (filter.makeIds.length === 0) return sourceUrl;
  const names = filter.makeNames.map((n) => n.trim()).filter(Boolean);
  if (names.length === 0) {
    names.push(...resolveMakesFromBrand(brandModel).makes.map((m) => m.name));
  }
  if (names.length === 0) return sourceUrl;

  const generated = platform === "auto1" ? auto1SearchUrl(filter) : platform === "openline" ? openlaneSearchUrl(filter) : null;
  if (generated) {
    const fresh = new URL(generated).searchParams;
    const keys = platform === "auto1" ? ["manufacturers", "powerFrom", "powerTo", "powerUnit"] : ["makesModels", "kWs"];
    for (const key of keys) {
      const value = fresh.get(key);
      if (value) url.searchParams.set(key, value);
    }
    return url.toString();
  }
  if (platform === "autobid") {
    url.searchParams.set("name-brand", names[0]!);
    if (filter.modelName && names.length === 1) url.searchParams.set("name-model", filter.modelName);
    return url.toString();
  }
  if (platform === "mobile") {
    url.searchParams.set("make", names[0]!);
    if (filter.powerFromKw != null) url.searchParams.set("minPowerAsArray", String(filter.powerFromKw));
    if (filter.powerToKw != null) url.searchParams.set("maxPowerAsArray", String(filter.powerToKw));
    return url.toString();
  }
  return sourceUrl;
}

export function filterForListingSource(sourceUrl: string, brandModel: string): EcarstradeSearchFilter {
  return fillMakeModelFromBrand(parseListingSearchUrl(sourceUrl), brandModel);
}

/**
 * eCarsTrade future_api bieži ignorē gadu. Kataloga nosaukumi (`2 Series`, `Estate Car`)
 * nav virsrakstos (`220d`), tāpēc marku/modeli/virsbūvi šeit vairs nesalīdzina.
 * Gads (pirmā reģistrācija), km, cena, degviela un kārba paliek: ārpus kritērija nav atbilstība.
 */
export function ingestFilterForListingSource(
  platform: IrissListingPlatform | "mobile",
  sourceUrl: string,
  brandModel: string,
): EcarstradeSearchFilter {
  const full = filterForListingSource(sourceUrl, brandModel);
  if (platform !== "ecarstrade") return full;
  return {
    ...full,
    makeIds: [],
    makeNames: [],
    modelId: null,
    modelIds: [],
    modelName: "",
    powerFromKw: null,
    powerToKw: null,
    bodies: [],
    colors: [],
    engineFromCc: null,
    engineToCc: null,
    doorsFrom: null,
    doorsTo: null,
    seatsFrom: null,
    seatsTo: null,
    vat: [],
    emissionFrom: "",
    includeTokens: [],
    unmapped: [],
  };
}

/**
 * Klienta pasūtījuma saite: ielasē paliek tikai marka, modelis un izslēgumi. Pārējo pret pasūtījuma kritērijiem ar pielaidi
 * vērtē rādīšanas brīdī (`irissListingFit`), lai ārpus pielaides esošais ir «paslēpts», nevis pazudis.
 */
export function ingestFilterForOrderSource(
  platform: IrissListingPlatform | "mobile",
  sourceUrl: string,
  brandModel: string,
): EcarstradeSearchFilter {
  return {
    ...ingestFilterForListingSource(platform, sourceUrl, brandModel),
    yearFrom: null,
    yearTo: null,
    mileageFrom: null,
    mileageTo: null,
    priceFrom: null,
    priceTo: null,
    powerFromKw: null,
    powerToKw: null,
    fuels: [],
    gearboxes: [],
    bodies: [],
    drives: [],
    doorsFrom: null,
    doorsTo: null,
  };
}

/**
 * Radara nosaukums ir brīvs teksts («Volvo 2.0D 5 cil. (radars A)»), nevis modelis: ja tajā vai saitē nav kataloga modeļa,
 * modeli nefiltrē, citādi radars klusi izmet visus auto.
 */
function withoutRadarNameModel(filter: EcarstradeSearchFilter): EcarstradeSearchFilter {
  return filter.modelName && filter.modelId == null && filter.modelIds.length === 0 ? { ...filter, modelName: "" } : filter;
}

export function applyListingEntryFilter<T extends ListingSearchVehicle>(
  vehicles: readonly T[],
  src: { platform: IrissListingPlatform | "mobile"; sourceUrl: string; orderBrandModel: string; matchBrandModel?: string; orderId?: string },
): T[] {
  const isOrder = src.orderId != null && !isIrissScanOrderId(src.orderId);
  const build = isOrder ? ingestFilterForOrderSource : ingestFilterForListingSource;
  const filter = build(src.platform, src.sourceUrl, src.matchBrandModel ?? src.orderBrandModel);
  return applySearchFilterToVehicles(vehicles, isOrder ? filter : withoutRadarNameModel(filter));
}

/** Ir kāds reāls kritērijs. Tukšs URL nedrīkst pielīmēt visu inventāru. */
export function listingSearchFilterHasBounds(filter: EcarstradeSearchFilter): boolean {
  return (
    filter.makeNames.length > 0 ||
    filter.makeIds.length > 0 ||
    filter.yearFrom != null ||
    filter.yearTo != null ||
    filter.mileageFrom != null ||
    filter.mileageTo != null ||
    filter.priceFrom != null ||
    filter.priceTo != null ||
    filter.powerFromKw != null ||
    filter.powerToKw != null ||
    filter.fuels.length > 0 ||
    filter.gearboxes.length > 0 ||
    filter.bodies.length > 0 ||
    filter.colors.length > 0 ||
    filter.drives.length > 0 ||
    filter.includeTokens.length > 0 ||
    (filter.modelExtensions?.length ?? 0) > 0 ||
    filter.excludeTokens.length > 0 ||
    filter.excludeColors.length > 0 ||
    filter.doorsFrom != null ||
    filter.doorsTo != null
  );
}

export function applySearchFilterToVehicles<T extends ListingSearchVehicle>(
  vehicles: readonly T[],
  filter: EcarstradeSearchFilter,
): T[] {
  if (!listingSearchFilterHasBounds(filter)) return [...vehicles];
  return vehicles.filter((v) => vehicleMatchesSearchFilter(v, filter));
}

export function listingSearchNeedsMake(platform: IrissListingPlatform | "mobile"): boolean {
  return platform === "auto1" || platform === "openline" || platform === "autobid";
}

export { filterToSearchFilter } from "@/lib/iriss-criteria-shared/to-search-filter";
