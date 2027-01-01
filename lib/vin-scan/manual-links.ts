/**
 * «Atvērt pārlūkā» saites avotiem, ko serveris vairs automātiski neprasa (`VIN_SCAN_LINK_ONLY_IDS`, 26.11 audits).
 * Tie nav rindas avotu sarakstā un neskaitās «N/M OK · pārlūks». Tīra loģika (klients + serveris).
 */
import {
  VIN_SCAN_CATALOG,
  VIN_SCAN_LINK_ONLY_IDS,
  vinScanSourceLinkOnly,
  type VinScanSourceId,
} from "@/lib/vin-scan/catalog";
import { emptyVinScanPlates, type VinScanPlates } from "@/lib/vin-scan/plates";
import { isUsWmiVin } from "@/lib/vin-scan/vin-decode";

export type VinScanManualLink = { id: VinScanSourceId; label: string; href: string };

/** Kanādas CPIC / IBC: jēga tikai Ziemeļamerikas (ASV/CA/MX) VIN. */
const NORTH_AMERICA_LINK_IDS = new Set<VinScanSourceId>(["ca_cpic", "ca_ibc"]);

export function vinScanManualLinks(vin: string, plates: VinScanPlates = emptyVinScanPlates()): VinScanManualLink[] {
  const clean = vin.trim().toUpperCase();
  if (clean.length < 11) return [];
  const northAmerica = isUsWmiVin(clean);
  const out: VinScanManualLink[] = [];
  for (const id of VIN_SCAN_LINK_ONLY_IDS) {
    if (NORTH_AMERICA_LINK_IDS.has(id) && !northAmerica) continue;
    const item = VIN_SCAN_CATALOG.find((row) => row.id === id);
    if (!item) continue;
    const href = item.openUrl(clean, plates).trim();
    if (!href) continue;
    out.push({ id, label: item.label, href });
  }
  return out;
}

/** Saglabātā momentuzņēmuma rinda no saites avota paliek redzama tikai ar reāliem datiem (piem. pārlūka imports). */
export function vinScanLinkOnlyRowVisible(id: string, status: string): boolean {
  if (!vinScanSourceLinkOnly(id)) return true;
  return status === "found";
}
