/**
 * «Pārbaudīt pārlūkā»: viena darbība pasūtījuma VIN SCAN blokā atver bezmaksas avotus pēc kārtas operatora pārlūkā.
 * Katrs avots beidzas ar vienu no trim rezultātiem: «ir ieraksti» / «nav ierakstu» / «jāpārbauda ar roku».
 * Tīra loģika bez I/O. Maksas avotu šeit nav un nevar būt (sk. `isFreeVinScanSourceId`); captcha aizpilda cilvēks.
 */
import { ORDER_VIN_SCAN_BROWSER_IMPORT_IDS, type OrderVinScanRecord } from "@/lib/order-vin-scan";
import { applyBrowserArchiveHtml } from "@/lib/order-vin-scan-browser-html";
import { browserImportErrorLv } from "@/lib/vin-scan/browser-fetch";
import { isVinScanSourceId, vinScanCatalogItem, vinScanSourceDisabled, type VinScanSourceId } from "@/lib/vin-scan/catalog";
import { isFreeVinScanSourceId } from "@/lib/vin-scan/free-sources";
import { buildVinScanIndicator, type VinScanBrowserCheck, type VinScanIndicator } from "@/lib/vin-scan/types";
import { isUsWmiVin } from "@/lib/vin-scan/vin-decode";

/** Avoti, kuru lapu skripts prot nolasīt. Secība = atvēršanas secība. mobile.de šeit nedrīkst būt. */
export const ORDER_BROWSER_CHECK_IDS = [
  "bid_cars",
  "stat_vin",
  "plc_auction",
  "bidfax",
  "poctra",
  "checkcar_vin",
  "carfax_eu",
  "nicb",
  "biluppgifter",
] as const satisfies readonly VinScanSourceId[];

/** Hosti, ko viena klikšķa pārbaude nekad neatver (arī ja kāds avots kādreiz tiktu pievienots sarakstam). */
const NEVER_OPEN_HOST_RE = /(^|\.)mobile\.de$/i;

export const BROWSER_CHECK_LABEL_LV: Record<VinScanBrowserCheck, string> = {
  found: "ir ieraksti",
  none: "nav ierakstu",
  manual: "jāpārbauda ar roku",
};

type CheckRow = Pick<VinScanIndicator, "id" | "status" | "browserCheck">;

function opensAllowedHost(id: VinScanSourceId, vin: string): boolean {
  try {
    const url = new URL(vinScanCatalogItem(id).openUrl(vin));
    return url.protocol === "https:" && !NEVER_OPEN_HOST_RE.test(url.hostname);
  } catch {
    return false;
  }
}

/** Avoti, kam vēl nav atbildes. Jau zināms «ir» / «nav» netiek pārbaudīts vēlreiz. */
export function orderBrowserCheckQueue(vin: string, rows: readonly CheckRow[]): VinScanSourceId[] {
  const clean = vin.trim().toUpperCase();
  if (clean.length !== 17) return [];
  const byId = new Map<string, CheckRow>(rows.map((row) => [row.id, row]));
  const swedish = ["carinfo", "transportstyrelsen"].some((id) => byId.get(id)?.status === "found");
  return ORDER_BROWSER_CHECK_IDS.filter((id) => {
    if (!isFreeVinScanSourceId(id) || vinScanSourceDisabled(id)) return false;
    if (!ORDER_VIN_SCAN_BROWSER_IMPORT_IDS.includes(id) || !opensAllowedHost(id, clean)) return false;
    const status = byId.get(id)?.status;
    if (status === "found" || status === "none" || status === "skipped") return false;
    // Zviedrijas reģistrs citam auto un ASV zādzību reģistrs ne-ASV VIN dod tikai troksni.
    if (id === "biluppgifter" && !swedish) return false;
    if (id === "nicb" && !isUsWmiVin(clean)) return false;
    return true;
  });
}

export type OrderBrowserCheckInput = {
  record: OrderVinScanRecord;
  id: string;
  vin: string;
  /** Skripta lēmums lapā: found / none, citādi - nezināms. */
  status: string;
  summary: string;
  html: string;
  pageUrl: string;
  httpStatus?: number;
};

export type OrderBrowserCheckResult = { ok: true; record: OrderVinScanRecord; check: VinScanBrowserCheck } | { ok: false };

function withRow(record: OrderVinScanRecord, id: string, row: VinScanIndicator): OrderVinScanRecord {
  const has = record.indicators.some((r) => r.id === id);
  return { ...record, indicators: has ? record.indicators.map((r) => (r.id === id ? row : r)) : [...record.indicators, row] };
}

/**
 * Viena avota rezultāts ierakstā. Lapas HTML vērtē tas pats parseris, kas «Atvērt + importēt»; ja tas neko droši
 * nenolasa un arī skripts neko nepateica, rezultāts ir «jāpārbauda ar roku» - nekad klusējot «nav ierakstu».
 */
export function applyOrderBrowserCheck(input: OrderBrowserCheckInput): OrderBrowserCheckResult {
  const { record, id } = input;
  const vin = input.vin.trim().toUpperCase();
  if (!(ORDER_BROWSER_CHECK_IDS as readonly string[]).includes(id) || !isVinScanSourceId(id)) return { ok: false };
  if (record.vin.trim().toUpperCase() !== vin) return { ok: false };

  let reason = "";
  if (input.html.trim()) {
    const applied = applyBrowserArchiveHtml({ record, id, html: input.html, pageUrl: input.pageUrl, vin, httpStatus: input.httpStatus });
    if (applied.ok) {
      const row = applied.record.indicators.find((r) => r.id === id);
      if (row && (row.status === "found" || row.status === "none")) {
        return { ok: true, check: row.status, record: withRow(applied.record, id, { ...row, browserCheck: row.status }) };
      }
      reason = row?.summary ?? "";
    } else if (applied.error !== "page_not_ready") {
      // Cita auto lapa vai nederīgs saturs: skripta «ir» / «nav» te nav ticams.
      return manual(record, id, vin, browserImportErrorLv(applied.error));
    }
  }
  const summary = input.summary.trim().slice(0, 300);
  if (input.status === "found" || input.status === "none") {
    const prev = record.indicators.find((r) => r.id === id) ?? buildVinScanIndicator(id, vin, { status: "unknown", summary: "" });
    const fallback = input.status === "found" ? "Atrasts (pārlūkā)" : "Nav datu (pārlūkā)";
    return {
      ok: true,
      check: input.status,
      record: withRow(record, id, { ...prev, status: input.status, summary: summary || fallback, browserCheck: input.status }),
    };
  }
  return manual(record, id, vin, reason || summary);
}

function manual(record: OrderVinScanRecord, id: VinScanSourceId, vin: string, reason: string): OrderBrowserCheckResult {
  const prev = record.indicators.find((r) => r.id === id);
  // Jau atrasti dati (piem. servera skenēšana paspēja pirmā) netiek pārrakstīti.
  if (prev && (prev.status === "found" || prev.status === "none")) return { ok: true, check: prev.status, record };
  // `browser_only`, nevis `manual`: kopsavilkumā tas nedrīkst skaitīties pie «nav datu».
  const base = prev ?? buildVinScanIndicator(id, vin, { status: "unknown", summary: "" });
  return {
    ok: true,
    check: "manual",
    record: withRow(record, id, { ...base, status: "browser_only", summary: reason || "Avots neatbildēja", browserCheck: "manual" }),
  };
}

export type OrderBrowserCheckTally = { found: number; none: number; manual: number };

export function tallyBrowserChecks(rows: readonly { browserCheck?: VinScanBrowserCheck }[]): OrderBrowserCheckTally {
  const out: OrderBrowserCheckTally = { found: 0, none: 0, manual: 0 };
  for (const row of rows) if (row.browserCheck) out[row.browserCheck] += 1;
  return out;
}

/** «ir ieraksti 1 · nav ierakstu 4 · jāpārbauda ar roku 2»; bez rezultātiem - tukšs. */
export function browserCheckTallyLine(t: OrderBrowserCheckTally): string {
  return (["found", "none", "manual"] as const)
    .filter((k) => t[k] > 0)
    .map((k) => `${BROWSER_CHECK_LABEL_LV[k]} ${t[k]}`)
    .join(" · ");
}
