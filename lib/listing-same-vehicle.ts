/**
 * Vai sludinājuma vēsture / cita sludinājuma lapa ir TAS PATS auto, kas pasūtījumā.
 *
 * Adify / tirgusdati.lv pēc klienta saites dažkārt atgriež cita auto vecāku sludinājumu
 * (12.2026: Opel Vivaro 2012 pasūtījumā ielika 2016. gada Vivaro datus, cenu un nobraukumu).
 * Tāpēc svešas saites datus ņem tikai, ja tie ir apstiprināti kā tas pats auto:
 * - VIN: ja abās pusēs ir VIN, tiem jāsakrīt;
 * - citādi gads (±1) un marka/modelis jāsaskan ar pasūtījuma auto (CSDD, klienta sludinājums).
 * Tīras funkcijas - lieto gan serveris (seed, fona atkārtojums), gan admin klients.
 */

import { isPlaceholderVin, isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { sameListingUrl } from "@/lib/listing-scrape";

export type VehicleFacts = {
  vin: string;
  years: number[];
  makeModel: string;
};

export type SameVehicleVerdict = "same" | "different" | "unknown";

type ListingLike = {
  ok?: boolean;
  pageTitle?: string | null;
  description?: string | null;
  options?: { label: string; value: string }[] | null;
};

type HistoryLike = {
  found: boolean;
  listingUrl?: string | null;
  rows?: { year?: number | null }[] | null;
};

type CsddDataLike = {
  vin?: string | null;
  make?: string | null;
  model?: string | null;
  year?: string | null;
  firstRegistrationIso?: string | null;
};

type CsddBlockLike = {
  vin?: string | null;
  makeModel?: string | null;
  modelYear?: string | null;
  firstRegistration?: string | null;
};

const CURRENT_YEAR_MAX = new Date().getFullYear() + 1;

function cleanVin(raw: string | null | undefined): string {
  const v = normalizeVin(raw ?? "");
  return v && isValidVin(v) && !isPlaceholderVin(v) ? v : "";
}

function yearsIn(raw: string | number | null | undefined): number[] {
  if (raw == null) return [];
  const out: number[] = [];
  for (const m of String(raw).matchAll(/(?<!\d)(19[5-9]\d|20\d\d)(?!\d)/g)) {
    const y = Number(m[1]);
    if (y <= CURRENT_YEAR_MAX) out.push(y);
  }
  return out;
}

function uniq(nums: number[]): number[] {
  return [...new Set(nums)];
}

const YEAR_LABEL = /(izlaiduma gads|gads|year|baujahr|erstzulassung|pirm[aā] re[gģ]istr)/i;
const MAKE_MODEL_LABEL = /^(marka|modelis|marka,? modelis|make|model|marke|modell)$/i;
const VIN_LABEL = /\bvin\b/i;

/** Gads, marka/modelis un VIN no sludinājuma lapas ielases. */
export function listingVehicleFacts(listing: ListingLike | null | undefined): VehicleFacts {
  if (!listing || listing.ok === false) return { vin: "", years: [], makeModel: "" };
  const opts = listing.options ?? [];
  let vin = "";
  const years: number[] = [];
  const mm: string[] = [];
  for (const { label, value } of opts) {
    const l = label.replace(/:\s*$/, "").trim();
    if (VIN_LABEL.test(l)) vin = vin || cleanVin(value);
    else if (YEAR_LABEL.test(l)) years.push(...yearsIn(value).slice(0, 1));
    else if (MAKE_MODEL_LABEL.test(l)) mm.push(value);
  }
  if (!vin) {
    const m = String(listing.description ?? "").match(/\b[A-HJ-NPR-Z0-9]{17}\b/i);
    vin = m ? cleanVin(m[0]) : "";
  }
  const makeModel = mm.join(" ").trim() || String(listing.pageTitle ?? "").trim();
  return { vin, years: uniq(years), makeModel };
}

/** Pasūtījuma auto atsauces dati: pasūtījuma VIN, CSDD (API vai bloks) un klienta paša sludinājums. */
export function orderReferenceFacts(input: {
  orderVin?: string | null;
  csdd?: CsddDataLike | null;
  csddBlock?: CsddBlockLike | null;
  clientListing?: ListingLike | null;
}): VehicleFacts {
  const listing = listingVehicleFacts(input.clientListing);
  const csdd = input.csdd ?? null;
  const block = input.csddBlock ?? null;
  const vin = cleanVin(input.orderVin) || cleanVin(csdd?.vin) || cleanVin(block?.vin);
  const years = uniq([
    ...yearsIn(csdd?.year),
    ...yearsIn(csdd?.firstRegistrationIso),
    ...yearsIn(block?.modelYear),
    ...yearsIn(block?.firstRegistration),
    ...listing.years,
  ]);
  const csddMm = [csdd?.make, csdd?.model].filter(Boolean).join(" ").trim();
  const makeModel = csddMm || String(block?.makeModel ?? "").trim() || listing.makeModel;
  return { vin, years, makeModel };
}

function tokens(raw: string): string[] {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
}

function makeModelConsistent(a: string, b: string): boolean | null {
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.length === 0 || tb.length === 0) return null;
  const setA = new Set(ta);
  const setB = new Set(tb);
  const makeOk = setB.has(ta[0]!) || setA.has(tb[0]!);
  if (!makeOk) return false;
  if (ta.length > 1 && tb.length > 1) return setB.has(ta[1]!) || setA.has(tb[1]!);
  return true;
}

/**
 * «same» - apstiprināts tas pats auto; «different» - pierādīti cits auto; «unknown» - nav ar ko salīdzināt.
 * Gadu pielaide ±1 (izlaiduma gads pret pirmo reģistrāciju).
 */
export function compareVehicleFacts(ref: VehicleFacts, cand: VehicleFacts): SameVehicleVerdict {
  if (ref.vin && cand.vin) return ref.vin === cand.vin ? "same" : "different";
  let yearOk: boolean | null = null;
  if (ref.years.length > 0 && cand.years.length > 0) {
    yearOk = ref.years.some((r) => cand.years.some((c) => Math.abs(r - c) <= 1));
  }
  if (yearOk === false) return "different";
  const mm = ref.makeModel && cand.makeModel ? makeModelConsistent(ref.makeModel, cand.makeModel) : null;
  if (mm === false) return "different";
  return yearOk === true ? "same" : "unknown";
}

export type HistoryVehicleCheck = {
  /** Vēsture, ko drīkst lietot (null - nelietot). */
  accepted: boolean;
  /** Vēsture pieder citam auto (nevis vienkārši nav datu). */
  otherVehicle: boolean;
  /** Vēsture ir par citu sludinājuma saiti, nevis klienta doto. */
  foreignUrl: boolean;
};

/**
 * Klienta saites vēsture der, ja vien tā nav pierādīti cita auto. Ja vēsture norāda uz CITU sludinājumu,
 * tā der tikai tad, ja apstiprināts, ka tas ir tas pats auto.
 */
export function checkHistoryVehicle(
  snapshot: HistoryLike | null | undefined,
  clientListingUrl: string,
  ref: VehicleFacts,
): HistoryVehicleCheck {
  if (!snapshot?.found) return { accepted: false, otherVehicle: false, foreignUrl: false };
  const histUrl = String(snapshot.listingUrl ?? "").trim();
  const foreignUrl = Boolean(histUrl) && !sameListingUrl(histUrl, clientListingUrl);
  const years = uniq((snapshot.rows ?? []).flatMap((r) => (typeof r.year === "number" ? yearsIn(r.year) : [])));
  const verdict = compareVehicleFacts(ref, { vin: "", years, makeModel: "" });
  if (verdict === "different") return { accepted: false, otherVehicle: true, foreignUrl };
  if (foreignUrl && verdict !== "same") return { accepted: false, otherVehicle: true, foreignUrl };
  return { accepted: true, otherVehicle: false, foreignUrl };
}

/** Cita sludinājuma lapas ielase der aprakstam tikai, ja apstiprināts, ka tas ir tas pats auto. */
export function isConfirmedSameVehicleListing(ref: VehicleFacts, listing: ListingLike | null | undefined): boolean {
  return compareVehicleFacts(ref, listingVehicleFacts(listing)) === "same";
}
