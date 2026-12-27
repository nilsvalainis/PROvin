/**
 * Sludinājums pret pasūtījuma strukturētajiem kritērijiem ar pielaidi (`iriss-criteria-tolerance.ts`).
 * `exact` atbilst, `near` ir pielaidē vai ar atzīmi (kārba, piedziņa), `hidden` ir ārpus pielaides.
 * Nezināms lauks sludinājumā nekad neizmet. Marku un modeli pārbauda piesaistes vārti (`fit.brandModel`).
 */

import {
  irissAuctionPriceCeiling,
  widenEngine,
  widenMileageTo,
  widenPower,
  widenYears,
  withPriceTolerance,
} from "@/lib/iriss-criteria-tolerance";
import { migrateIrissCriteria, type IrissCriteriaMigrationInput } from "@/lib/iriss-criteria-migrate";
import { acceptedNormalization, normalizeBody, normalizeDrive, normalizeFuel, normalizeGearbox } from "@/lib/iriss-criteria-taxonomy";
import { parseIrissCriteriaV1, type IrissCriteriaFilter } from "@/lib/iriss-criteria-types";
import { irissOrderSearchBrandModel } from "@/lib/iriss-extra-models";
import { listingPlatformOf } from "@/lib/iriss-criteria-listing-match";
import { listingComparisonPrice } from "@/lib/iriss-listings-cost";
import { mapEngineCc } from "@/lib/iriss-listings-ecarstrade-criteria";

type Range = [number | null, number | null];

/** Kompakts un klientam drošs (bez personas datiem) - glabājas pasūtījumu saraksta indeksā. */
export type IrissOrderFit = {
  brandModel: string;
  years: Range;
  km: Range;
  kw: Range;
  cc: Range;
  budgetTo: number | null;
  fuels: string[];
  gears: string[];
  bodies: string[];
  drives: string[];
};

export type IrissFitKind = "exact" | "near" | "hidden";
export type IrissFitResult = {
  kind: IrissFitKind;
  /** Skaitliskās novirzes pielaidē: «km +12 000», «2016». */
  notes: string[];
  /** Lauki, kuros ir skaitliska novirze pielaidē. */
  nearIds: string[];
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
    brandModel: irissOrderSearchBrandModel(order.brandModel ?? "", order.modelExtension),
    years: pair("yearFrom", "yearTo"),
    km: pair("mileageFrom", "mileageTo"),
    kw: pair("kwFrom", "kwTo"),
    cc: pair("ccFrom", "ccTo"),
    budgetTo: budget[1] ?? budget[0],
    fuels: list(stored?.fuel.value, text.fuel.value).map((f) => f.group),
    gears: list(stored?.gearbox.value, text.gearbox.value).map((g) => g.group),
    bodies: list(stored?.bodyTypes.value, text.bodyTypes.value),
    drives: list(stored?.drive.value, text.drive.value),
  };
}

export function parseIrissOrderFit(raw: unknown): IrissOrderFit | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  if (typeof o.brandModel !== "string") return undefined;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const range = (v: unknown): Range => (Array.isArray(v) ? [num(v[0]), num(v[1])] : [null, null]);
  const words = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 12) : []);
  return {
    brandModel: o.brandModel.slice(0, 600),
    years: range(o.years),
    km: range(o.km),
    kw: range(o.kw),
    cc: range(o.cc),
    budgetTo: num(o.budgetTo),
    fuels: words(o.fuels),
    gears: words(o.gears),
    bodies: words(o.bodies),
    drives: words(o.drives),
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
function fuelFits(raw: string, wanted: readonly string[], platform: string | undefined): boolean {
  const n = normalizeFuel(raw, platform);
  if (!acceptedNormalization(n.confidence, n.group) || !n.group) return true;
  if (wanted.includes(n.group)) return true;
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

function bodyFits(v: IrissFitVehicle, wanted: readonly string[], platform: string | undefined): boolean {
  const own = normalizeBody(v.bodyType ?? "", platform);
  const group = acceptedNormalization(own.confidence, own.group) && own.group ? own.group : null;
  if (!group) return true;
  return wanted.some((w) => (BODY_ACCEPTS[w] ?? [w]).includes(group));
}

const isMarketplace = (platform: string | undefined) => platform === "mobilede" || platform === "autoscout24";

/** Bojāts glabātais lauks (ne teksts) ir «nezināms», ne kļūda. */
function text(v: unknown): string {
  return typeof v === "string" ? v : "";
}

export function irissListingFit(fit: IrissOrderFit, vehicle: IrissFitVehicle, marketplacePriceTo?: number | null): IrissFitResult {
  const v: IrissFitVehicle = {
    ...vehicle,
    title: text(vehicle.title),
    year: text(vehicle.year),
    firstRegistration: text(vehicle.firstRegistration),
    fuel: text(vehicle.fuel),
    transmission: text(vehicle.transmission),
    bodyType: text(vehicle.bodyType),
  };
  const notes: string[] = [];
  const nearIds: string[] = [];
  const reasons: string[] = [];
  const platform = listingPlatformOf(v.platform);
  const check = (id: string, value: number | null, exact: Range, wide: Range, note: (value: number) => string) => {
    if (value == null) return;
    if ((wide[0] != null && value < wide[0]) || (wide[1] != null && value > wide[1])) {
      reasons.push(note(value));
      return;
    }
    if ((exact[0] != null && value < exact[0]) || (exact[1] != null && value > exact[1])) {
      notes.push(note(value));
      nearIds.push(id);
    }
  };

  check("year", firstYear(v), fit.years, widenYears(...fit.years), String);
  const kmTo = fit.km[1];
  check("km", positive(v.mileageKm), [null, kmTo], [null, widenMileageTo(kmTo)], (n) => `km +${groupInt(n - (kmTo ?? 0))}`);
  check("kw", positive(v.powerKw), fit.kw, widenPower(...fit.kw), (n) => `${n} kW`);
  check("cc", titleEngineCc(v.title ?? ""), fit.cc, widenEngine(...fit.cc), (n) => `${(n / 1000).toFixed(1).replace(".", ",")} l`);
  const ceiling = isMarketplace(v.platform) ? (marketplacePriceTo ?? null) : irissAuctionPriceCeiling({ from: null, to: fit.budgetTo });
  const price = listingComparisonPrice({
    platform: v.platform,
    priceCurrent: v.priceCurrent ?? null,
    priceStart: v.priceStart ?? null,
    priceMinimal: v.priceMinimal ?? null,
    priceBuyNow: v.priceBuyNow ?? null,
    priceEstimate: v.priceEstimate ?? null,
  });
  check("price", price, [null, ceiling], [null, withPriceTolerance(ceiling, { from: null, to: fit.budgetTo })], (n) => `cena +${groupInt(n - (ceiling ?? 0))} €`);

  if (fit.fuels.length > 0 && !fuelFits(v.fuel ?? "", fit.fuels, platform)) reasons.push("degviela");
  if (fit.bodies.length > 0 && !bodyFits(v, fit.bodies, platform)) reasons.push("virsbūve");

  // Kārba un piedziņa neizmet: kartītē ir atzīme, secībā aiz precīzajiem.
  const gear = normalizeGearbox(v.transmission ?? "", platform);
  const gearOff = fit.gears.length > 0 && acceptedNormalization(gear.confidence, gear.group) && gear.group != null && !fit.gears.includes(gear.group);
  const drive = normalizeDrive(`${v.title ?? ""} ${v.bodyType ?? ""}`, platform);
  const driveOff = fit.drives.length > 0 && acceptedNormalization(drive.confidence, drive.group) && drive.group != null && !fit.drives.includes(drive.group);

  const kind: IrissFitKind = reasons.length > 0 ? "hidden" : notes.length > 0 || gearOff || driveOff ? "near" : "exact";
  return { kind, notes, nearIds, reasons };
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
  /** Vismaz viens pasūtījums atbilst precīzi (vai kritēriji nav zināmi). */
  exact: boolean;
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
  let exact = false;
  for (const o of orders) {
    const kind = o.fit ? irissListingFit(o.fit, vehicle, marketplacePriceTo(o.fit.budgetTo)).kind : "exact";
    if (kind === "exact") exact = true;
    if (kind === "hidden" && !keep(o.id)) hiddenOrderIds.push(o.id);
  }
  return { hidden: orders.length > 0 && hiddenOrderIds.length === orders.length, exact, hiddenOrderIds };
}
