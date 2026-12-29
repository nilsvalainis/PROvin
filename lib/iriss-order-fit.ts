/**
 * Sludinājums pret pasūtījuma strukturētajiem kritērijiem. Pielaide ir tikai gadam un cenai (`iriss-criteria-tolerance.ts`).
 * `exact` - visi prasītie lauki zināmi un atbilst; `near` - gada vai cenas pielaidē; `unknown` - kāda prasītā lauka sludinājumā nav;
 * `hidden` - kāds zināms lauks neatbilst. Nezināms lauks nekad neizmet, bet arī neskaitās «der». Marku un modeli pārbauda piesaistes vārti (`fit.brandModel`).
 */

import { parseIrissPowerKwSpec, irissPowerKwMatches, irissPowerKwSpecIsList } from "@/lib/iriss-power-kw-spec";
import { IRISS_POWER_ROUNDING_KW, irissAuctionPriceCeiling, nominalLiters, roundPowerBounds, widenYears, withPriceTolerance } from "@/lib/iriss-criteria-tolerance";
import { migrateIrissCriteria, type IrissCriteriaMigrationInput } from "@/lib/iriss-criteria-migrate";
import { acceptedNormalization, normalizeBody, normalizeDrive, normalizeFuel, normalizeGearbox } from "@/lib/iriss-criteria-taxonomy";
import { parseIrissCriteriaV1, type IrissCriteriaFilter } from "@/lib/iriss-criteria-types";
import { irissOrderSearchBrandModel } from "@/lib/iriss-extra-models";
import { listingPlatformOf, normalizeCountry } from "@/lib/iriss-criteria-listing-match";
import { listingComparisonPrice, listingExtrasI, listingFinalPrice, resolveListingCosts, type ListingCostParts } from "@/lib/iriss-listings-cost";
import { currentListingSearchCosts } from "@/lib/iriss-listings-search-costs";
import { resolveListingPowerKw } from "@/lib/iriss-listings-exclude-rules";
import { listingTaxResolved } from "@/lib/iriss-listings-vat";
import { mapEngineCc } from "@/lib/iriss-listings-ecarstrade-criteria";

type Range = [number | null, number | null];

/** Kompakts un klientam drošs (bez personas datiem) - glabājas pasūtījumu saraksta indeksā. */
/** Maina, kad mainās lauku nozīme: vecā versija indeksā liek to pārbūvēt (pasūtījumi netiek rakstīti). */
export const IRISS_ORDER_FIT_VERSION = 3;

export type IrissOrderFit = {
  v: typeof IRISS_ORDER_FIT_VERSION;
  brandModel: string;
  years: Range;
  km: Range;
  kw: Range;
  /** Precīzās jaudas («150», «120, 129, 147-149»); tukšs = `kw` diapazons. */
  kwList: Range[];
  cc: Range;
  budgetTo: number | null;
  fuels: string[];
  gears: string[];
  bodies: string[];
  drives: string[];
  /** Izsoļu valstis (ISO-2, mazie burti); tukšs pasūtījumā = `IRISS_AUCTION_DEFAULT_COUNTRIES`. */
  countries: string[];
};

export type IrissFitKind = "exact" | "near" | "unknown" | "hidden";
export type IrissFitState = "ok" | "near" | "unknown" | "bad";
export const IRISS_FIT_FIELD_LV = {
  year: "gads",
  km: "nobraukums",
  kw: "jauda",
  cc: "tilpums",
  budget: "cena",
  engine: "degviela",
  body: "virsbūve",
  gear: "kārba",
  drive: "piedziņa",
  country: "valsts",
} as const;
export type IrissFitField = keyof typeof IRISS_FIT_FIELD_LV;
export type IrissFitResult = {
  kind: IrissFitKind;
  /** Tikai pasūtījumā prasītie lauki. */
  states: Partial<Record<IrissFitField, IrissFitState>>;
  /** Novirzes pielaidē: «2016», «cena +700 €». */
  notes: string[];
  /** Kāpēc paslēpts. */
  reasons: string[];
};

export type IrissFitVehicle = {
  title?: string;
  platform?: string;
  year?: string;
  firstRegistration?: string;
  mileageKm?: number | null;
  fuel?: string;
  transmission?: string;
  powerKw?: string;
  bodyType?: string;
  priceStart?: number | null;
  priceMinimal?: number | null;
  priceCurrent?: number | null;
  priceBuyNow?: number | null;
  priceEstimate?: number | null;
  /** PVN lauki kopsummai. */
  vatNote?: string;
  salesVatType?: number | null;
  taxDeduction?: boolean | null;
  isMargin?: boolean | null;
  vatRate?: number | null;
  countryCode?: string;
  sourceCountry?: string | null;
  owningCountry?: string | null;
  lastSeenAt?: string;
  location?: string;
};

export function irissOrderFit(order: IrissCriteriaMigrationInput & { modelExtension?: string }): IrissOrderFit {
  const stored = parseIrissCriteriaV1(order.criteria)?.filters.find((f) => f.enabled) ?? null;
  const text = migrateIrissCriteria(order).filters[0]!;
  // Vecā ierakstā strukturētais lauks var būt tukšs, kaut teksts ir: tad ņem tekstu.
  const pair = (from: keyof IrissCriteriaFilter, to: keyof IrissCriteriaFilter): Range => {
    const read = (f: IrissCriteriaFilter | null): Range => [
      ((f?.[from] as { value: number | null } | undefined)?.value ?? null),
      ((f?.[to] as { value: number | null } | undefined)?.value ?? null),
    ];
    const own = read(stored);
    return own[0] != null || own[1] != null ? own : read(text);
  };
  const list = <T>(own: T[] | undefined, fallback: T[]): T[] => (own?.length ? own : fallback);
  const budget = pair("budgetFrom", "budgetTo");
  return {
    v: IRISS_ORDER_FIT_VERSION,
    brandModel: irissOrderSearchBrandModel(order.brandModel ?? "", order.modelExtension),
    years: pair("yearFrom", "yearTo"),
    km: pair("mileageFrom", "mileageTo"),
    ...powerSpec(order.powerKw, pair("kwFrom", "kwTo")),
    cc: pair("ccFrom", "ccTo"),
    budgetTo: budget[1] ?? budget[0],
    fuels: list(stored?.fuel.value, text.fuel.value).map((f) => f.group),
    // Pasūtījuma teksts «Mehānika/AT» ir abas kārbas, arī ja strukturētajā laukā palikusi viena.
    gears: [
      ...new Set([
        ...list(stored?.gearbox.value, text.gearbox.value).map((g) => g.group),
        ...(order.transmission ?? "").split(/[,;/]|\bvai\b/i).flatMap((part) => known(normalizeGearbox(part)) ?? []),
      ]),
    ],
    bodies: list(stored?.bodyTypes.value, text.bodyTypes.value),
    drives: list(stored?.drive.value, text.drive.value),
    countries: [...new Set((stored?.countries.value ?? []).flatMap((c) => normalizeCountry(c) ?? []))],
  };
}

export function parseIrissOrderFit(raw: unknown): IrissOrderFit | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  if (typeof o.brandModel !== "string" || o.v !== IRISS_ORDER_FIT_VERSION) return undefined;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const range = (v: unknown): Range => (Array.isArray(v) ? [num(v[0]), num(v[1])] : [null, null]);
  const words = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 12) : []);
  return {
    v: IRISS_ORDER_FIT_VERSION,
    brandModel: o.brandModel.slice(0, 600),
    years: range(o.years),
    km: range(o.km),
    kw: range(o.kw),
    kwList: Array.isArray(o.kwList) ? o.kwList.slice(0, 40).map(range) : [],
    cc: range(o.cc),
    budgetTo: num(o.budgetTo),
    fuels: words(o.fuels),
    gears: words(o.gears),
    bodies: words(o.bodies),
    drives: words(o.drives),
    countries: words(o.countries),
  };
}

function groupInt(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function firstYear(v: IrissFitVehicle): number | null {
  const m = (v.firstRegistration ?? "").match(/(?:19|20)\d{2}/) ?? (v.year ?? "").match(/(?:19|20)\d{2}/);
  const n = m ? Number(m[0]) : NaN;
  return n >= 1980 && n <= 2035 ? n : null;
}

function positive(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number.parseInt(String(v ?? "").replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Tilpums no virsraksta: «2,0 TDI», «2.4 D5». Tonnas («2,7t») un kWh nav tilpums. */
function titleEngineCc(title: string): number | null {
  const m = title.match(/(?<![\d.,])([0-7])[.,](\d)(?![\d.,]|\s?(?:t|to|kwh|m)\b)/i);
  const cc = m ? mapEngineCc(`${m[1]}.${m[2]}`) : null;
  return cc != null && cc >= 800 ? cc : null;
}

/** Autobid «Diesel Mildhybrid» ir dīzelis: maigais hibrīds der arī pamata degvielai. */
function fuelFits(raw: string, group: string | null, wanted: readonly string[]): boolean {
  if (group == null) return false;
  if (wanted.includes(group)) return true;
  if (!/mild|mhev|48\s?v/i.test(raw)) return false;
  const base = /diesel|d[iī]zel/i.test(raw) ? "diesel" : /benz|petrol|gasoline/i.test(raw) ? "petrol" : "";
  return base === "" ? wanted.includes("petrol") || wanted.includes("diesel") : wanted.includes(base);
}

/**
 * Izsoles vienu un to pašu modeli liek dažādās grupās: Trafic «Kombi» ir pasažieru busiņš, GLE / Enyaq Coupé ir apvidus auto.
 * Pasūtījuma virsbūve -> pieņemamās sludinājuma grupas. Pārējās (sedans, universālis, hečbeks, kabriolets) ir stingras.
 */
const VAN_BODIES = ["mpv", "van_bus", "wagon"];
const BODY_ACCEPTS: Record<string, readonly string[]> = { mpv: VAN_BODIES, van_bus: VAN_BODIES, suv: ["suv", "pickup", "coupe"], pickup: ["pickup", "suv"] };

/**
 * Auto1 «limo» un Autobid «Saloon» ir arī Yaris, Auris, Corolla Cross un Enyaq: tas nav pierādījums, ka auto nav hečbeks
 * (Autobid - arī apvidus auto). Tādu vērtē kā nezināmu, ne kā neatbilstošu.
 */
const VAGUE_SEDAN: Record<string, readonly string[]> = { auto1: ["hatchback"], autobid: ["hatchback", "suv"] };

/** «2WD» neliecina, kura ass velk, bet pilnpiedziņa tā nav. */
const TWO_WHEEL_RE = /\b(?:2wd|4x2)\b/i;

/** Nils 29.12.2026: izsolēs tikai Beļģija, Vācija, Nīderlande, Luksemburga, ja pasūtījumā valstis nav norādītas. */
export const IRISS_AUCTION_DEFAULT_COUNTRIES: readonly string[] = ["be", "de", "nl", "lu"];

/** Auto atrašanās valsts: `countryCode`, citādi «Pilsēta, DE». */
function vehicleCountry(v: IrissFitVehicle): string | null {
  const code = text(v.countryCode).trim() || (text(v.location).match(/,\s*([A-Za-z]{2})\s*$/)?.[1] ?? "");
  return code ? normalizeCountry(code) : null;
}

/**
 * Jaudas teksts kā kopīgajā parsētājā: viens skaitlis un saraksts ir tieši šīs vērtības, diapazons paliek diapazons.
 * Ja strukturētais lauks ar tekstu nesakrīt (cits avots), lieto strukturēto.
 */
function powerSpec(raw: string | undefined, range: Range): { kw: Range; kwList: Range[] } {
  const spec = parseIrissPowerKwSpec(raw);
  const same = spec != null && ((spec.bounds[0] === range[0] && spec.bounds[1] === range[1]) || (range[0] == null && range[1] === spec.bounds[1] && spec.ranges.length === 1));
  if (!spec || !same || !irissPowerKwSpecIsList(spec)) return { kw: range, kwList: [] };
  return { kw: spec.bounds, kwList: spec.ranges };
}

const isMarketplace = (platform: string | undefined) => platform === "mobilede" || platform === "autoscout24";

/** Bojāts glabātais lauks (ne teksts) ir «nezināms», ne kļūda. */
function text(v: unknown): string {
  return typeof v === "string" ? v : "";
}

type Group = { confidence: Parameters<typeof acceptedNormalization>[0]; group: string | null };
const known = (n: Group): string | null => (acceptedNormalization(n.confidence, n.group) ? n.group : null);

function outside(value: number, [from, to]: Range): boolean {
  return (from != null && value < from) || (to != null && value > to);
}

export type IrissFitOptions = {
  /** Tirgus (mobile.de / AutoScout24) sludinājuma cenas griesti. */
  marketplacePriceTo?: number | null;
  /** LIST «Izmaksu pieņēmumi»; nav dots = `currentListingSearchCosts()`. */
  costs?: Partial<ListingCostParts>;
};

export function irissListingFit(fit: IrissOrderFit, vehicle: IrissFitVehicle, options: IrissFitOptions = {}): IrissFitResult {
  const v: IrissFitVehicle = {
    ...vehicle,
    title: text(vehicle.title),
    year: text(vehicle.year),
    firstRegistration: text(vehicle.firstRegistration),
    fuel: text(vehicle.fuel),
    transmission: text(vehicle.transmission),
    bodyType: text(vehicle.bodyType),
  };
  const states: IrissFitResult["states"] = {};
  const notes: string[] = [];
  const reasons: string[] = [];
  const platform = listingPlatformOf(v.platform);
  /** `wide` nav dots = stingrs lauks. */
  const range = (id: IrissFitField, value: number | null, exact: Range, note: (value: number) => string, wide: Range = exact) => {
    if (exact[0] == null && exact[1] == null) return;
    if (value == null) states[id] = "unknown";
    else if (outside(value, wide)) {
      states[id] = "bad";
      reasons.push(note(value));
    } else if (outside(value, exact)) {
      states[id] = "near";
      notes.push(note(value));
    } else states[id] = "ok";
  };
  const group = (id: IrissFitField, asked: boolean, value: string | null, ok: boolean) => {
    if (!asked) return;
    states[id] = value == null ? "unknown" : ok ? "ok" : "bad";
    if (states[id] === "bad") reasons.push(IRISS_FIT_FIELD_LV[id]);
  };

  range("year", firstYear(v), fit.years, String, widenYears(...fit.years));
  const kmTo = fit.km[1];
  range("km", positive(v.mileageKm), [null, kmTo], (n) => `km +${groupInt(n - (kmTo ?? 0))}`);
  const kw = resolveListingPowerKw({ powerKw: String(v.powerKw ?? ""), title: v.title });
  if (fit.kwList.length > 0) {
    states.kw = kw == null ? "unknown" : irissPowerKwMatches(kw, fit.kwList, IRISS_POWER_ROUNDING_KW) ? "ok" : "bad";
    if (states.kw === "bad") reasons.push(`${kw} kW`);
  } else range("kw", kw, roundPowerBounds(...fit.kw), (n) => `${n} kW`);
  const liters = (n: number | null) => (n == null ? null : nominalLiters(n));
  range("cc", liters(titleEngineCc(v.title ?? "")), [liters(fit.cc[0]), liters(fit.cc[1])], (n) => `${(n / 10).toFixed(1).replace(".", ",")} l`);
  if (fit.budgetTo != null) {
    const costs = options.costs ?? currentListingSearchCosts();
    const budget = { from: null, to: fit.budgetTo };
    const marketplace = isMarketplace(v.platform);
    const ceiling = marketplace ? (options.marketplacePriceTo ?? null) : irissAuctionPriceCeiling(budget, costs);
    const price = irissFitPrice(v);
    // Izsolē griesti ir Maržas auto; NETO / AR PVN auto ar to pašu cenu Latvijā var maksāt vairāk, tāpēc skatās arī kopsummu.
    const over = price == null ? 0 : marketplace ? price - (ceiling ?? price) : Math.max(price - (ceiling ?? price), irissFitTotal(v, price, costs) - fit.budgetTo);
    const max = withPriceTolerance(ceiling, budget);
    const note = `cena +${groupInt(over)} €`;
    states.budget = price == null ? "unknown" : max != null && price > max ? "bad" : over > 0 ? "near" : "ok";
    if (states.budget === "bad") reasons.push(note);
    if (states.budget === "near") notes.push(note);
  }

  // Lauks tukšs (eCarsTrade, Openlane): to pašu bieži pasaka virsraksts («Automaat», «TDI», «Avant»).
  const read = (field: string | undefined, normalize: (raw: string, platform?: string) => Group): [string | null, string] => {
    const own = known(normalize(field ?? "", platform));
    return own != null ? [own, field ?? ""] : [known(normalize(v.title ?? "", platform)), v.title ?? ""];
  };
  const [fuel, fuelRaw] = read(v.fuel, normalizeFuel);
  group("engine", fit.fuels.length > 0, fuel, fuelFits(fuelRaw, fuel, fit.fuels));
  const [bodyRaw] = read(v.bodyType, normalizeBody);
  const vague = bodyRaw === "sedan" && !fit.bodies.includes("sedan") && fit.bodies.some((w) => VAGUE_SEDAN[v.platform ?? ""]?.includes(w));
  const body = vague ? null : bodyRaw;
  group("body", fit.bodies.length > 0, body, fit.bodies.some((w) => (BODY_ACCEPTS[w] ?? [w]).includes(body ?? "")));
  const [gear] = read(v.transmission, normalizeGearbox);
  group("gear", fit.gears.length > 0, gear, fit.gears.includes(gear ?? ""));
  const driveText = `${v.title ?? ""} ${v.bodyType ?? ""}`;
  const drive = known(normalizeDrive(driveText, platform)) ?? (TWO_WHEEL_RE.test(driveText) && fit.drives.every((d) => d === "awd") ? "2wd" : null);
  group("drive", fit.drives.length > 0, drive, fit.drives.includes(drive ?? ""));
  if (!isMarketplace(v.platform)) {
    const country = vehicleCountry(v);
    const wanted = fit.countries.length > 0 ? fit.countries : IRISS_AUCTION_DEFAULT_COUNTRIES;
    group("country", true, country, wanted.includes(country ?? ""));
  }

  // Tilpumu avoti gandrīz nekad nedod: «nav datu» paliek redzams, bet secību neietekmē (Nils 29.12).
  const has = (state: IrissFitState) => Object.entries(states).some(([id, s]) => s === state && (state !== "unknown" || id !== "cc"));
  return { kind: has("bad") ? "hidden" : has("unknown") ? "unknown" : has("near") ? "near" : "exact", states, notes, reasons };
}

/** Salīdzināšanas cena: tā pati, ko rāda kartīte. */
export function irissFitPrice(v: IrissFitVehicle): number | null {
  return listingComparisonPrice({
    platform: v.platform,
    priceCurrent: v.priceCurrent ?? null,
    priceStart: v.priceStart ?? null,
    priceMinimal: v.priceMinimal ?? null,
    priceBuyNow: v.priceBuyNow ?? null,
    priceEstimate: v.priceEstimate ?? null,
  });
}

/** Kopsumma Latvijā: cena + izmaksas + PVN pēc auto PVN veida (tā pati formula, kas kartītē). */
export function irissFitTotal(v: IrissFitVehicle, price: number, costs: Partial<ListingCostParts> = currentListingSearchCosts()): number {
  const tax = listingTaxResolved({ ...v, platform: v.platform ?? "" } as Parameters<typeof listingTaxResolved>[0]);
  return listingFinalPrice(tax, price, listingExtrasI(resolveListingCosts(costs)));
}

/** «nav datu: virsbūve, kārba». Cenu nemin: kartītē tai ir sava rinda. */
export function irissFitUnknownLabel(fit: Pick<IrissFitResult, "states">): string {
  const names = (Object.keys(fit.states) as IrissFitField[]).filter((id) => fit.states[id] === "unknown" && id !== "budget").map((id) => IRISS_FIT_FIELD_LV[id]);
  return names.length > 0 ? `nav datu: ${names.join(", ")}` : "";
}

/** Secība: atbilst visi zināmie lauki, tad gada / cenas pielaidē, tad ar nezināmiem laukiem. */
export function irissFitRank(kind: IrissFitKind): number {
  return kind === "exact" ? 0 : kind === "near" ? 1 : kind === "unknown" ? 2 : 3;
}

/** Statuss, ko operators uzlicis ar roku: tādu auto nekad neslēpj. («Skatīts» sistēma liek arī pati.) */
export function irissHitStatusIsManual(status: string | undefined): boolean {
  return status === "interesants" || status === "piedavats" || status === "noraidits";
}

/** «Paslēpti 12 auto ārpus kritērijiem». */
export function irissHiddenByFitLabel(n: number): string {
  return n % 10 === 1 && n % 100 !== 11 ? `Paslēpts ${n} auto ārpus kritērijiem` : `Paslēpti ${n} auto ārpus kritērijiem`;
}

export type IrissVehicleFitView = {
  /** Neviens klienta pasūtījums nav pielaidē. */
  hidden: boolean;
  /** Labākā pasūtījuma vieta secībā (`irissFitRank`); bez zināmiem kritērijiem 0. */
  rank: number;
  /** Pasūtījumi, kuriem šis auto ir ārpus pielaides. */
  hiddenOrderIds: string[];
};

/** Kopējam sarakstam: auto pret visiem piesaistītajiem pasūtījumiem. `keep`: ar roku statusots vai piesaistīts. */
export function irissVehicleFitView(
  vehicle: IrissFitVehicle,
  orders: readonly { id: string; fit?: IrissOrderFit }[],
  marketplacePriceTo: (budgetTo: number | null) => number | null,
  keep: (orderId: string) => boolean,
): IrissVehicleFitView {
  const hiddenOrderIds: string[] = [];
  let rank = 3;
  for (const o of orders) {
    const kind = o.fit ? irissListingFit(o.fit, vehicle, { marketplacePriceTo: marketplacePriceTo(o.fit.budgetTo) }).kind : "exact";
    rank = Math.min(rank, irissFitRank(kind));
    if (kind === "hidden" && !keep(o.id)) hiddenOrderIds.push(o.id);
  }
  return { hidden: orders.length > 0 && hiddenOrderIds.length === orders.length, rank: orders.length > 0 ? rank : 0, hiddenOrderIds };
}
