/**
 * «Kas traucē»: cik no jau saglabātajiem auto atbilst pasūtījumam tagad un cik klāt, ja maina VIENU kritēriju.
 * Skaita ar to pašu `irissListingFit`, ko lieto pasūtījuma saraksts, tāpēc skaitļi sakrīt ar redzamo.
 * Auto, ko izslēdz `rejectExcludedIrissListings`, netiek skaitīti nekad (ne «tagad», ne «klāt»).
 * Ja kW ir saraksts («120, 129, 147-149»), kW izmaiņu nepiedāvā: saraksts ir tieši šīs vērtības, diapazona paplašināšana tam neko nemaina.
 * Tilpumu nepiedāvā: avoti to gandrīz nekad nedod (dati no nosaukuma), tāpēc «+200 cm³» būtu minējums.
 * Kārba un modelis nav iekļauti: kārba nekad nelien ārpus pielaides (tikai atzīme kartītē), un citu modeļu auto
 * pasūtījumam nav piesaistīti, tāpēc to maiņa no šiem datiem neko nedotu.
 */

import { rejectExcludedIrissListings, type IrissListingExcludeFields } from "@/lib/iriss-listings-exclude-rules";
import type { ListingCostParts } from "@/lib/iriss-listings-cost";
import { irissListingFit, type IrissFitVehicle, type IrissOrderFit } from "@/lib/iriss-order-fit";

/** Kritēriju sadaļa, kuru labo (pasūtījuma kritēriju logs atveras kopā). */
export type IrissOrderSection = "auto" | "budget" | "tech" | "needs";

/** Mazāk auto par šo skaitu nav pamata secinājumiem: rāda to, nevis nulles. */
export const IRISS_KAS_TRAUCE_MIN_VEHICLES = 20;
/** Ne vairāk rindu. */
export const IRISS_KAS_TRAUCE_MAX_ROWS = 5;

/** Vienas izmaiņas lielums. Maina tikai šeit. */
export const IRISS_KAS_TRAUCE_STEP = { kmTo: 25_000, years: 1, budgetTo: 2_000, kw: 10 } as const;

export type IrissKasTrauceVehicle = IrissFitVehicle & IrissListingExcludeFields & { id: string; firstSeenAt?: string };

export type IrissKasTrauceRow = {
  id: "km" | "year" | "budget" | "kw" | "fuel";
  /** Jaunā kritērija vērtība, ko redzēs Nils: «Nobraukums līdz 175 000 km». */
  label: string;
  /** Cik auto klāt. */
  gain: number;
  section: IrissOrderSection;
  field: string;
};

export type IrissKasTrauceResult = {
  /** Atbilst tagad (precīzi vai pielaidē). */
  now: number;
  /** Visi auto, no kuriem skaitīts. */
  total: number;
  /** Cik dienas aptver dati (no vecākā auto atrašanas brīža). */
  days: number;
  /** Pietiek datu secinājumiem. */
  enough: boolean;
  rows: IrissKasTrauceRow[];
};

type Range = [number | null, number | null];
type Candidate = { id: IrissKasTrauceRow["id"]; label: string; section: IrissOrderSection; field: string; fit: IrissOrderFit };

const NBSP = "\u00a0";
const group = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
const FUEL_LV: Record<string, string> = { petrol: "benzīns", diesel: "dīzelis", hybrid: "hibrīds", electric: "elektro", gas: "gāze", hydrogen: "ūdeņradis", other: "cits" };

function rangeText(r: Range, unit: string, fmt: (n: number) => string = group): string {
  const [a, b] = r;
  if (a != null && b != null) return `${fmt(a)}-${fmt(b)}${unit}`;
  return a != null ? `no ${fmt(a)}${unit}` : `līdz ${fmt(b ?? 0)}${unit}`;
}

function candidates(fit: IrissOrderFit, fuelGroups: readonly string[]): Candidate[] {
  const step = IRISS_KAS_TRAUCE_STEP;
  const out: Candidate[] = [];
  const [yFrom, yTo] = fit.years;
  if (yFrom != null || yTo != null) {
    const years: Range = [yFrom == null ? null : yFrom - step.years, yTo == null ? null : yTo + step.years];
    out.push({ id: "year", label: `Gadi ${rangeText(years, "", String)}`, section: "auto", field: "year", fit: { ...fit, years } });
  }
  const kmTo = fit.km[1];
  if (kmTo != null) {
    const to = kmTo + step.kmTo;
    out.push({ id: "km", label: `Nobraukums līdz ${group(to)}${NBSP}km`, section: "auto", field: "mileage", fit: { ...fit, km: [fit.km[0], to] } });
  }
  if (fit.budgetTo != null) {
    const to = fit.budgetTo + step.budgetTo;
    out.push({ id: "budget", label: `Budžets līdz ${group(to)}${NBSP}€`, section: "budget", field: "budget", fit: { ...fit, budgetTo: to } });
  }
  const [kFrom, kTo] = fit.kw;
  if (fit.kwList.length === 0 && (kFrom != null || kTo != null)) {
    const kw: Range = [kFrom == null ? null : Math.max(0, kFrom - step.kw), kTo == null ? null : kTo + step.kw];
    out.push({ id: "kw", label: `Jauda ${rangeText(kw, `${NBSP}kW`)}`, section: "tech", field: "kw", fit: { ...fit, kw } });
  }
  if (fit.fuels.length > 0) {
    for (const g of fuelGroups) {
      if (fit.fuels.includes(g)) continue;
      out.push({ id: "fuel", label: `Degviela: arī ${FUEL_LV[g] ?? g}`, section: "tech", field: "fuel", fit: { ...fit, fuels: [...fit.fuels, g] } });
    }
  }
  return out;
}

/**
 * `vehicles`: pasūtījumam piesaistītie auto, kurus operators nav noraidījis (arī tie, kas ārpus pielaides).
 * `marketplacePriceTo`: tā pati funkcija, ko lieto saraksts (`orderMarketplacePriceTo`).
 */
export function irissKasTraucet(input: {
  fit: IrissOrderFit;
  vehicles: readonly IrissKasTrauceVehicle[];
  marketplacePriceTo: (budgetTo: number | null) => number | null;
  nowMs: number;
  /** LIST «Izmaksu pieņēmumi»; nav dots = tie paši noklusējumi, ko lieto `irissListingFit`. */
  costs?: Partial<ListingCostParts>;
}): IrissKasTrauceResult {
  const { fit, marketplacePriceTo, nowMs, costs } = input;
  const vehicles = rejectExcludedIrissListings(input.vehicles);
  const hidden = (f: IrissOrderFit, v: IrissKasTrauceVehicle) => irissListingFit(f, v, { marketplacePriceTo: marketplacePriceTo(f.budgetTo), costs }).kind === "hidden";
  const fitNow = vehicles.filter((v) => !hidden(fit, v));
  const outside = vehicles.filter((v) => hidden(fit, v));

  const firstSeen = vehicles.map((v) => Date.parse(v.firstSeenAt ?? "")).filter((t) => Number.isFinite(t));
  const days = firstSeen.length ? Math.max(1, Math.ceil((nowMs - Math.min(...firstSeen)) / 86_400_000)) : 0;
  const enough = vehicles.length >= IRISS_KAS_TRAUCE_MIN_VEHICLES;
  const base: IrissKasTrauceResult = { now: fitNow.length, total: vehicles.length, days, enough, rows: [] };
  if (!enough || outside.length === 0) return base;

  const rows: IrissKasTrauceRow[] = [];
  for (const c of candidates(fit, Object.keys(FUEL_LV))) {
    const gain = outside.filter((v) => !hidden(c.fit, v)).length;
    if (gain > 0) rows.push({ id: c.id, label: c.label, gain, section: c.section, field: c.field });
  }
  rows.sort((a, b) => b.gain - a.gain);
  return { ...base, rows: rows.slice(0, IRISS_KAS_TRAUCE_MAX_ROWS) };
}
