import type {
  VinScanAuction,
  VinScanInspection,
  VinScanListing,
  VinScanMileage,
  VinScanVehicle,
} from "@/lib/vin-scan/types";
import { vinScanRowWithoutRecalls } from "@/lib/vin-scan/no-recalls";
import { vinOriginCountryLabel } from "@/lib/vin-scan/vin-decode";
import { vinScanRowManufactureCountry, vinScanRowRegistrationCountry } from "@/lib/vin-scan/row-country";

export type VinScanResultRow = {
  id: string;
  label: string;
  status: string;
  summary?: string;
  detail?: string;
  openUrl?: string | null;
  vehicle?: VinScanVehicle;
  mileage?: VinScanMileage[];
  media?: { photoUrl?: string; photoCount?: number };
  flags?: {
    photoCount?: number;
    wanted?: boolean;
    stolen?: boolean;
    finlandLinked?: boolean;
    finlandLinkSource?: string;
    registrationCountry?: string;
    manufactureCountry?: string;
  };
  inspections?: VinScanInspection[];
  incidents?: { date?: string; summary: string }[];
  auctions?: VinScanAuction[];
  listings?: VinScanListing[];
};

export type VinScanResultCard = {
  id: string;
  label: string;
  href: string;
  vehicle: VinScanVehicle | null;
  /** Reģistrācijas valsts (reģistra avots). */
  origin: string;
  /** Ražotājvalsts (WMI) - tikai identitāte, ne vēsture. */
  made: string;
  mileage: { date: string; odometer: string }[];
  inspections: VinScanInspection[];
  incidents: { date?: string; summary: string }[];
  /** Priekšskata `detail` rindas, kas nav apskates (piem. AutoDNA «nosaukums · datums»). */
  notes: string[];
  auctions: VinScanAuction[];
  listings: VinScanListing[];
  photoUrl: string;
  photoCount: number;
  finlandLink: { linked: "jā" | "nē"; source: string } | null;
};

const DATE_LINE =
  /^(\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{4})(?:[,·]| -)?\s*(.+)$/;

function inspectionsFromDetail(detail: string): VinScanInspection[] {
  const out: VinScanInspection[] = [];
  for (const raw of detail.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const m = DATE_LINE.exec(line);
    if (!m) continue;
    const rest = m[2] ?? "";
    const km = /([\d\s]{2,})\s*km/i.exec(rest);
    const result = rest.replace(/[,·]?\s*[\d\s]{2,}\s*km/i, "").replace(/^[,·]\s*/, "").trim();
    out.push({
      date: m[1] ?? "",
      result,
      odometer: km ? `${km[1]!.replace(/\s+/g, " ").trim()} km` : "",
    });
  }
  return out;
}

function notesFromDetail(detail: string): string[] {
  const out: string[] = [];
  for (const raw of detail.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (DATE_LINE.test(line) && /\bkm\b/i.test(line)) continue;
    const parts = line.split(/\s·\s/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) out.push(parts.join(" · "));
  }
  return out;
}

export function buildVinScanResultCard(rawRow: VinScanResultRow): VinScanResultCard | null {
  const row = vinScanRowWithoutRecalls(rawRow);
  if (!row) return null;
  const parsedInspections = (row.inspections ?? []).filter((item) => item.date || item.result || item.odometer);
  const inspections = parsedInspections.length > 0 ? parsedInspections : inspectionsFromDetail(row.detail ?? "");
  const notes = inspections.length > 0 ? [] : notesFromDetail(row.detail ?? "");
  const incidents = (row.incidents ?? []).filter((item) => item.summary);
  const auctions = (row.auctions ?? []).filter(
    (item) => item.title || item.date || item.price || item.venue || item.photoUrl || item.photoCount,
  );
  const listings = (row.listings ?? []).filter((item) => item.date || item.price || item.odometer || item.photoUrl);
  const mileage = (row.mileage ?? []).filter((item) => item.date || item.odometer);
  const vehicle =
    row.vehicle && (row.vehicle.make || row.vehicle.model || row.vehicle.year) ? row.vehicle : null;
  const photoUrl = row.media?.photoUrl || auctions.find((item) => item.photoUrl)?.photoUrl || "";
  const photoCount = row.media?.photoCount || row.flags?.photoCount || 0;
  const finlandLink =
    row.flags?.finlandLinked === true || row.flags?.finlandLinked === false
      ? {
          linked: row.flags.finlandLinked ? ("jā" as const) : ("nē" as const),
          source: String(row.flags.finlandLinkSource || "").trim(),
        }
      : null;
  // 26.11: reģistrācijas valsts un ražotājvalsts (WMI) ir atsevišķi lauki.
  const origin = vinOriginCountryLabel(vinScanRowRegistrationCountry(row));
  const made = vinOriginCountryLabel(vinScanRowManufactureCountry(row));
  const hasRecords =
    mileage.length > 0 ||
    inspections.length > 0 ||
    incidents.length > 0 ||
    notes.length > 0 ||
    auctions.length > 0 ||
    listings.length > 0 ||
    Boolean(photoUrl) ||
    photoCount > 0;
  if (!hasRecords && !finlandLink && !origin && !made && (row.status !== "found" || !vehicle)) {
    return null;
  }
  return {
    id: row.id,
    label: row.label,
    href: String(row.openUrl || "").trim(),
    vehicle,
    origin,
    made,
    mileage: mileage.map((item) => ({ date: item.date, odometer: item.odometer })),
    inspections,
    incidents,
    notes,
    auctions,
    listings,
    photoUrl,
    photoCount,
    finlandLink,
  };
}

export function vinScanResultCards(rows: readonly VinScanResultRow[]): VinScanResultCard[] {
  return rows.map(buildVinScanResultCard).filter((card): card is VinScanResultCard => Boolean(card));
}
