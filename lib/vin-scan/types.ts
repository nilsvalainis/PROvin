import { vinScanCatalogItem, type VinScanSourceId } from "@/lib/vin-scan/catalog";
import type { JojCcVinFacts } from "@/lib/vin-scan/joj-labels";
import { emptyVinScanPlates, type VinScanPlates } from "@/lib/vin-scan/plates";
import type { VinSourceFetchResult } from "@/lib/vin-sources/types";

/** found: ir dati. none: atbildēja, ieraksta nav. unknown: tīkls/captcha.
 *  blocked: avots bloķē serveri. timeout: noildze. config_missing: nav atslēgas.
 *  browser_only: forma / POST tikai pārlūkā. manual: maksas solis. skipped: izlaists. needs_input: vajag numuru vai VIN. */
export const VIN_SCAN_STATUSES = [
  "found",
  "none",
  "unknown",
  "blocked",
  "timeout",
  "config_missing",
  "browser_only",
  "manual",
  "skipped",
  "needs_input",
] as const;
export type VinScanStatus = (typeof VIN_SCAN_STATUSES)[number];

export type VinScanVehicle = {
  make: string;
  model: string;
  year: string;
};

export type VinScanMileage = {
  date: string;
  odometer: string;
  source: string;
};

export type VinScanMedia = {
  photoUrl?: string;
  photoCount?: number;
  /** Izsoļu JPEG URL (stat.vin / Copart / JoJ), visi lots. */
  photoUrls?: string[];
};

export type VinScanInspection = {
  date: string;
  result?: string;
  odometer?: string;
  /** kfzgutachten.at: numurzīme un modelis atsevišķi (Citi avoti «Austrija» importam). */
  plate?: string;
  model?: string;
};

export type VinScanRecall = {
  title: string;
  date?: string;
};

export type VinScanIncident = {
  date?: string;
  summary: string;
};

export type VinScanAuction = {
  title?: string;
  date?: string;
  price?: string;
  venue?: string;
  lot?: string;
  /** Nobraukums šajā izsolē, piem. "185 389 km". */
  odometer?: string;
  /** Primārais bojājums, piem. "Front End". */
  damage?: string;
  photoUrl?: string;
  photoCount?: number;
  photoUrls?: string[];
};

export type VinScanListing = {
  date: string;
  price?: string;
  odometer?: string;
  photoUrl?: string;
};

/** Google (precīzs VIN) organisks rezultāts. Neuzticams ārējs teksts: rāda tikai kā tekstu, saite tikai http/https. */
export type VinScanWebHit = {
  title: string;
  domain: string;
  url: string;
  snippet: string;
  date?: string;
};

export type VinScanFlags = {
  wanted?: boolean;
  stolen?: boolean;
  recallCount?: number;
  photoCount?: number;
  registrationCountry?: string;
  /** Ražotājvalsts no WMI / VIN atšifrējuma (ISO2). Nav valsts, kur auto bijis (26.11). */
  manufactureCountry?: string;
  /** Vairākas valstis, kur auto bijis (CARFAX.eu ierakstu sadalījums u.c.), ISO divburtu kodi. */
  countries?: string[];
  /** Reģistrēta ķīla / parāds (DK Bilbogen). Apgrūtinājums, ne negadījums (26.11). */
  lien?: boolean;
  napJudgement?: string;
  finlandLinked?: boolean;
  finlandLinkSource?: string;
};

/** found - ir ieraksti, none - nav ierakstu, manual - jāpārbauda ar roku. */
export type VinScanBrowserCheck = "found" | "none" | "manual";

export type VinScanIndicator = {
  id: VinScanSourceId;
  label: string;
  country: string;
  status: VinScanStatus;
  summary: string;
  detail: string;
  openUrl: string | null;
  vehicle?: VinScanVehicle;
  mileage?: VinScanMileage[];
  media?: VinScanMedia;
  flags?: VinScanFlags;
  inspections?: VinScanInspection[];
  recalls?: VinScanRecall[];
  incidents?: VinScanIncident[];
  auctions?: VinScanAuction[];
  listings?: VinScanListing[];
  /** Google (precīzs VIN) trāpījumi; netiek likti AI kontekstā / PDF. */
  webHits?: VinScanWebHit[];
  jojFacts?: JojCcVinFacts;
  /** Kad šī rinda skenēta (ISO). Nav - momentuzņēmuma `scannedAt`. */
  scannedAt?: string;
  /** Avots izlaists, jo pēc kārtas daudz kļūdu (circuit breaker). Netiek ierakstīts avotu veselībā. */
  breakerOpen?: boolean;
  /** Pasūtījuma «Pārbaudīt pārlūkā» rezultāts šim avotam (paliek pēc lapas pārlādes). */
  browserCheck?: VinScanBrowserCheck;
};

export type VinScanParse = {
  status: VinScanStatus;
  summary: string;
  detail?: string;
  vehicle?: VinScanVehicle;
  mileage?: Omit<VinScanMileage, "source">[];
  media?: VinScanMedia;
  flags?: VinScanFlags;
  openUrl?: string | null;
  inspections?: VinScanInspection[];
  recalls?: VinScanRecall[];
  incidents?: VinScanIncident[];
  auctions?: VinScanAuction[];
  listings?: VinScanListing[];
  webHits?: VinScanWebHit[];
  jojFacts?: JojCcVinFacts;
};

export type VinScanContext = {
  vin: string;
  plates: VinScanPlates;
  listingUrl: string;
  /** Precīzs 1. reģistrācijas datums (DD.MM.YYYY), ja zināms - kfzgutachten.at meklēšanai. */
  firstRegDate?: string;
  /**
   * Labākais auto (marka/modelis/gads) no tā paša skenējuma reģistriem (CSDD, tjekbil u.c.), ne vPIC.
   * ES Safety Gate to gaida paralēli meklēšanai. null - neviens reģistrs auto nenosauca.
   */
  vehicleHint?: () => Promise<VinScanVehicle | null>;
  /**
   * Precīzs 1. reģ. datums no tā paša skenējuma CSDD rindas (kfzgutachten.at gaida, ja `firstRegDate` nav).
   * "" - CSDD nav skenēts vai datuma nav.
   */
  firstRegHint?: () => Promise<string>;
  /** CSDD zonde paziņo savu 1. reģ. datumu (ISO vai DD.MM.YYYY). */
  reportFirstReg?: (date: string) => void;
  /**
   * 03.12: operators skaidri spieda viena avota «Pārskenēt» - releji (mnt.ee, bid.cars, CARFAX.eu,
   * kfzgutachten.at) neatdod 24 h keša atbildi, bet lasa avotu no jauna.
   */
  noCache?: boolean;
  /** Reģistra zonde (mnt.ee, lkf.ee) nodod pilno avota rezultātu - pasūtījuma bloka atjaunošanai. */
  onVinSourceResult?: (result: VinSourceFetchResult) => void;
};

export function buildVinScanIndicator(
  id: VinScanSourceId,
  vin: string,
  parsed: VinScanParse,
  plates?: VinScanPlates,
): VinScanIndicator {
  const meta = vinScanCatalogItem(id);
  return {
    id,
    label: meta.label,
    country: meta.country,
    status: parsed.status,
    summary: parsed.summary,
    detail: parsed.detail?.trim() ?? "",
    openUrl: parsed.openUrl?.trim() || meta.openUrl(vin, plates ?? emptyVinScanPlates()),
    vehicle: parsed.vehicle,
    mileage: (parsed.mileage ?? []).map((row) => ({ ...row, source: meta.label })),
    media: parsed.media,
    flags: parsed.flags,
    inspections: parsed.inspections,
    recalls: parsed.recalls,
    incidents: parsed.incidents,
    auctions: parsed.auctions,
    listings: parsed.listings,
    ...(parsed.webHits ? { webHits: parsed.webHits } : {}),
    jojFacts: parsed.jojFacts,
  };
}

export function countVinScanStatuses(items: readonly { status: VinScanStatus }[]): Record<VinScanStatus, number> {
  const counts: Record<VinScanStatus, number> = {
    found: 0,
    none: 0,
    unknown: 0,
    blocked: 0,
    timeout: 0,
    config_missing: 0,
    browser_only: 0,
    manual: 0,
    skipped: 0,
    needs_input: 0,
  };
  for (const item of items) counts[item.status] += 1;
  return counts;
}

/** Unknown that needs a browser, not a solver/network kļūda. */
export function vinScanNeedsBrowser(status: string, summary = ""): boolean {
  if (
    status === "found" ||
    status === "none" ||
    status === "skipped" ||
    status === "needs_input" ||
    status === "manual" ||
    status === "browser_only" ||
    status === "config_missing"
  ) {
    return false;
  }
  if (status === "blocked") return true;
  return /atver pārlūkā|atver saiti|prasa pārlūku|prasa pilnvaru|lapa nav atpazīta/i.test(summary);
}

export type VinScanCountBreakdown = {
  total: number;
  ok: number;
  error: number;
  browser: number;
};

export function vinScanCountBreakdown(
  items: readonly { status: string; summary?: string }[],
): VinScanCountBreakdown {
  let ok = 0;
  let error = 0;
  let browser = 0;
  for (const item of items) {
    if (item.status === "found" || item.status === "none") {
      ok += 1;
      continue;
    }
    if (
      item.status === "skipped" ||
      item.status === "needs_input" ||
      item.status === "manual" ||
      item.status === "config_missing"
    ) {
      continue;
    }
    if (item.status === "browser_only" || vinScanNeedsBrowser(item.status, item.summary ?? "")) {
      browser += 1;
      continue;
    }
    if (item.status === "unknown" || item.status === "error" || item.status === "timeout" || item.status === "blocked") {
      error += 1;
    }
  }
  return { total: items.length, ok, error, browser };
}

export function formatVinScanCountLine(counts: VinScanCountBreakdown): string {
  const bits = [`${counts.ok}/${counts.total} OK`];
  if (counts.error) bits.push(`${counts.error} kļūda`);
  if (counts.browser) bits.push(`${counts.browser} pārlūks`);
  return bits.join(" · ");
}
