/**
 * Pārbaude pirms maksas pirkuma adminā: vai VIN vispār ir šis auto.
 *
 * 22.12.2026 (W212): klienta VIN bija ar kļūdu. Bezmaksas avoti to neapstiprināja, «Digital Servicebook» tomēr rakstīja
 * «Auto atpazīts» (tas skatās tikai VIN sākumu - pierādīts ar izdomātiem VIN), un maksas pieprasījumi aizgāja tukšumā.
 *
 * Tikai brīdinājums ar papildu apstiprinājumu, nekad bloķēšana. Eiropas VIN kontrolcipars nav obligāts - to šeit
 * neizmanto ne kā pierādījumu, ne kā kļūdu.
 */
import type { WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";
import type { VinScanIndicator } from "@/lib/vin-scan/types";
import { decodeVinLocal } from "@/lib/vin-scan/vin-decode";

/**
 * Avoti, kur «atrasts» nozīmē ierakstu tieši šim pilnajam VIN. Šeit apzināti NAV: `dsb` un `vin_decode` (atpazīst VIN
 * sākumu), ražotāju atsaukumu lapas un Safety Gate (modelis), NICB / policijas saraksti, sludinājuma vēsture (saite).
 */
const FULL_VIN_SOURCES: ReadonlySet<string> = new Set([
  "csdd", "tjekbil", "esyn", "mnt_ee", "lkf_ee", "nummerplade", "carinfo", "rdw", "vegvesen", "biluppgifter", "traficom",
  "cz_rsv", "dvsa_mot", "kfz_at", "stat_vin", "joj_copart_iaai", "thecarapi_eu", "bid_cars", "carfax_eu", "checkcar_vin",
  "autodna_precheck", "plc_auction", "bidfax", "poctra", "autoistorija_lt",
]);

/** Tik avotiem jāatbild «nav», pirms «neviens nav apstiprinājis» ko nozīmē (daļēja skenēšana neko nepierāda). */
const MIN_NEGATIVE_SOURCES = 4;

/** Markas, kuru VIN sākumu (WMI) citas markas auto nelieto. Kopīgi ražotās (Opel/Renault/Fiat/Toyota furgoni) - nē. */
const DISTINCT_BRANDS: readonly { id: string; re: RegExp }[] = [
  { id: "BMW", re: /\b(?:bmw|mini)\b/i },
  { id: "Mercedes-Benz", re: /\b(?:mercedes|smart|maybach)/i },
  { id: "Audi", re: /\baudi\b/i },
  { id: "Volkswagen", re: /\b(?:volkswagen|vw)\b/i },
  { id: "Škoda", re: /[šs]koda/i },
  { id: "SEAT", re: /\b(?:seat|cupra)\b/i },
  { id: "Porsche", re: /\bporsche\b/i },
  { id: "Volvo", re: /\bvolvo\b/i },
  { id: "Land Rover", re: /\b(?:land\s*rover|range\s*rover)\b/i },
  { id: "Tesla", re: /\btesla\b/i },
];

function distinctBrand(text: string | null | undefined): string | null {
  const hits = DISTINCT_BRANDS.filter((b) => b.re.test(text ?? ""));
  return hits.length === 1 ? hits[0]!.id : null;
}

export type VinPurchaseCheck = {
  /** confirmed - vismaz viens avots zina šo pilno VIN; warn - pretruna vai neviens; unknown - vēl nav, ar ko spriest. */
  state: "confirmed" | "warn" | "unknown";
  reasons: string[];
};

type Input = {
  vin: string | null | undefined;
  /** Pasūtījuma VIN SCAN (tikai, ja tas ir šim VIN un pabeigts). */
  scan?: { vin?: string; status?: string; indicators?: readonly VinScanIndicator[] } | null;
  blocks?: WorkspaceSourceBlocks | null;
  /** Auto nosaukums no pasūtījuma / sludinājuma (ne no VIN atšifrējuma). */
  carNames?: readonly (string | null | undefined)[];
};

function indicatorConfirms(row: VinScanIndicator): boolean {
  if (!FULL_VIN_SOURCES.has(row.id)) return false;
  if (row.status === "found") return true;
  // Reģistrs pazīst auto, bet apskašu tajā nav (esyn u.c.).
  return row.id === "esyn" && row.status === "none" && Boolean(row.vehicle?.make?.trim());
}

function manufacturerRejectsVin(blocks: WorkspaceSourceBlocks | null | undefined, vin: string): boolean {
  const ingest = blocks?.auto_records?.oneautoIngest;
  if (!ingest || normalizeVin(ingest.lastFetchedVin ?? "") !== vin) return false;
  const rows = [ingest.results?.oe_service_history, ingest.results?.oe_vin_lookup].filter(Boolean);
  return rows.some((r) => r!.ok === false && /invalid_vin/i.test(String(r!.error ?? "")));
}

function blocksConfirm(blocks: WorkspaceSourceBlocks | null | undefined, vin: string): boolean {
  if (!blocks) return false;
  const csdd = blocks.csdd;
  if (csdd?.registrationNumber?.trim() && normalizeVin(csdd.vin ?? "") === vin) return true;
  const ingest = blocks.auto_records?.oneautoIngest;
  if (ingest && normalizeVin(ingest.lastFetchedVin ?? "") === vin && ingest.results?.oe_service_history?.ok === true) return true;
  return [blocks.autodna, blocks.carvertical, blocks.carfax].some((b) => (b?.serviceHistory ?? []).some((r) => r.odometer?.trim()));
}

export function assessVinBeforePurchase(input: Input): VinPurchaseCheck {
  const vin = normalizeVin(input.vin ?? "");
  if (!isValidVin(vin)) return { state: "unknown", reasons: [] };
  const reasons: string[] = [];

  const csddVin = normalizeVin(input.blocks?.csdd?.vin ?? "");
  if (isValidVin(csddVin) && csddVin !== vin) reasons.push(`CSDD šim auto ir cits VIN: ${csddVin}`);

  const vinBrand = distinctBrand(decodeVinLocal(vin).make);
  const csddName = csddVin === vin ? "" : (input.blocks?.csdd?.makeModel ?? "");
  const named = [csddName, ...(input.carNames ?? [])].map(distinctBrand).find((b) => b && vinBrand && b !== vinBrand);
  if (vinBrand && named) reasons.push(`VIN sākums ir ${vinBrand}, pasūtījumā ${named}`);

  const scan = input.scan && normalizeVin(input.scan.vin ?? "") === vin && input.scan.status === "done" ? input.scan : null;
  const rows = scan?.indicators ?? [];
  const confirmed = blocksConfirm(input.blocks, vin) || rows.some(indicatorConfirms);
  if (!confirmed) {
    const negatives = rows.filter((r) => FULL_VIN_SOURCES.has(r.id) && r.status === "none").length;
    if (manufacturerRejectsVin(input.blocks, vin)) reasons.push("ražotāja sistēma šādu VIN neatrod");
    if (negatives >= MIN_NEGATIVE_SOURCES) reasons.push("pilnu VIN nav apstiprinājis neviens avots");
  }
  if (reasons.length > 0) return { state: "warn", reasons };
  return { state: confirmed ? "confirmed" : "unknown", reasons: [] };
}

/** Adminam: viena rinda pie maksas pogām; tukšs - nav ko brīdināt. */
export function vinPurchaseWarningText(check: VinPurchaseCheck): string {
  if (check.state !== "warn") return "";
  return `Pārbaudi VIN pirms pirkuma: ${check.reasons.join("; ")}. Salīdzini ar apliecību vai auto foto.`;
}

/** Pirkuma apstiprinājuma teksts: brīdinājums pirms parastā jautājuma. */
export function paidConfirmText(base: string, warning: string | null | undefined): string {
  return warning ? `${warning}\n\n${base}` : base;
}
