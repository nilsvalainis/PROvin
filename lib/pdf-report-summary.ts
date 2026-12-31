/**
 * Klienta PDF - atskaites kopsavilkuma plāksnītes (pirmā lapa).
 * Tikai jau savākto datu interpretācija: negadījumi, nobraukums, īpašnieku skaits, serviss, sludinājums.
 */

import { SMALL_ODOMETER_DROP_MAX_KM } from "@/lib/odometer-small-drop";
import { countPdfDamageEvidence } from "@/lib/damage-evidence";
import { autoRecordsRowHasData } from "@/lib/auto-records-paste-parse";
import type { AsvBlockState } from "@/lib/asv-report";
import type { CcVinBlockState } from "@/lib/cc-vin-report";
import { autoRecordsServiceWorkRowIsPrintable } from "@/lib/auto-records-service-works";
import type {
  AutoRecordsBlockState,
  CitiAvotiBlockState,
  ClientManualLtabBlockPdf,
  ClientManualVendorBlockPdf,
  CsddFormFields,
  TirgusFormFields,
} from "@/lib/admin-source-blocks";
import { ltabNoClaimsConfirmed } from "@/lib/ltab-auto-logic";
import type {
  ProvinAlertBanner,
  ProvinBannerPdfInclude,
  ProvinInfoBanner,
  ProvinManualBanner,
  ProvinManualBannerSeverity,
  ProvinResolvedBanner,
} from "@/lib/provin-alert-banners";
import {
  filterManualBannersForPdf,
  isProvinBannerIncludedInPdf,
  PROVIN_BANNER_DEFAULT_LABEL,
  PROVIN_INFO_BANNER_KINDS,
  provinBannerOverrideFor,
  type ProvinBannerKind,
  resolveProvinBanners,
  summaryTileBannerKind,
} from "@/lib/provin-alert-banners";
import {
  formatOwnerCountTileFacts,
  synthesizeOwnerCountsFromPdfInput,
} from "@/lib/owner-count-synthesis";
import {
  aggregateUnifiedIncidents,
  collectUnifiedIncidentDamageDetails,
  collectUnifiedIncidentRows,
  formatUnifiedIncidentCountLabel,
  unifiedIncidentCountKind,
} from "@/lib/unified-incidents";
import {
  analyzeUnifiedMileageAnomalies,
  collectUnifiedMileageRows,
  isListingMileageSource,
  parseChartOdometerKm,
  parseOdometerKm,
  prepareUnifiedMileageDisplayRows,
  type UnifiedMileageRow,
} from "@/lib/unified-mileage";
import { countryLabelToIso2 } from "@/lib/country-names-lv";
import { pdfMileageSummaryFacts } from "@/lib/pdf-mileage-history";
import {
  formatListingBelowShortLv,
  resolveLatestConfirmedMileage,
  selectNewestChartMileageRow,
  type OdometerAnomalyOverride,
} from "@/lib/odometer-anomaly-classify";
import { formatPdfOdometerDisplay, isPdfEmptyPlaceholder } from "@/lib/pdf-odometer-display";
import { detectTotalLossFromPdfInput } from "@/lib/total-loss-detect";
import { explainMissingOwnerCount } from "@/lib/owner-count-synthesis";
import { formatAdifySignedEur, normalizeSignedEurText } from "@/lib/adify-listing-history";
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import { formatLvDayCount } from "@/lib/lv-day-plural";
import {
  parseListedForSaleDays,
  shouldShowListedForSaleCriticalBanner,
} from "@/lib/tirgus-listed-ui";

import { lossAmountTone } from "@/lib/pdf-bigcard";
import { LOSS_AMOUNT_RED_THRESHOLD_EUR } from "@/lib/loss-amount-ui";

export type PdfSummaryTileTone = "ok" | "warn" | "alert" | "neutral";

export type PdfSummaryTile = {
  /** Bāzes plāksnītes - fiksēti id; brīdinājumu un manuālās kartītes - `alert-…`, `manual-…`. */
  id: string;
  label: string;
  value: string;
  note: string;
  /** Ja ir, piezīmi drukā ar cap-height strīpiņu starp daļām (ne „+”). */
  noteSegments?: string[];
  /** Atsevišķa rinda virs `note` (piem. pašreizējā sludinājuma km virs brīdinājuma). */
  noteLead?: string;
  tone: PdfSummaryTileTone;
  /** Gara teksta kartīte - režģī aizņem abas kolonnas. */
  wide?: boolean;
  /** Nobraukums: cik rādījumu grafikā (1. lapas kartītei «Odometrs»). */
  readings?: number;
  /** Serviss: jaunākā ieraksta datums (1. lapas kartītei «Serviss»). */
  latestDate?: string;
  /** Serviss: cik ierakstu no oficiālā dīlera datiem (>0 - kartītē «Serviss» markas logo). */
  dealerRecords?: number;
  /**
   * 25.12 (Nils): krāsa, kādu kartīte drukāsies atskaitē (un rādīsies adminā): operatora izvēle vienmēr uzvar;
   * nobraukuma kritums > 100 000 km vienmēr «alert». Nav norādīts - kā `tone`.
   */
  cardTone?: PdfSummaryTileTone;
  /** Tonis pirms operatora krāsas izvēles (teksti paliek pēc aprēķina). */
  autoTone?: PdfSummaryTileTone;
};

/** Nobraukuma kritums, virs kura kartīte vienmēr sarkana (Nils 25.12). */
export const PDF_ODOMETER_ALWAYS_RED_DROP_KM = 100000;

export type PdfSummaryInput = {
  csddForm?: CsddFormFields | null;
  autoRecordsBlock?: AutoRecordsBlockState | null;
  oneautoBlock?: import("@/lib/oneauto-block").OneautoBlockState | null;
  ccVinBlock?: CcVinBlockState | null;
  asvBlock?: AsvBlockState | null;
  manualVendorBlocks?: ClientManualVendorBlockPdf[] | null;
  manualLtabBlock?: ClientManualLtabBlockPdf | null;
  citiAvoti?: CitiAvotiBlockState | null;
  tirgusForm?: TirgusFormFields | null;
  listingUrl?: string | null;
  odometerAnomalyOverrides?: OdometerAnomalyOverride[] | null;
};

export const PDF_REPORT_SUMMARY_TITLE = "ATSKAITES KOPSAVILKUMS";

function pluralLv(count: number, one: string, many: string): string {
  const isOne = count % 10 === 1 && count % 100 !== 11;
  return `${count} ${isOne ? one : many}`;
}

function buildIncidentsTile(input: PdfSummaryInput): PdfSummaryTile {
  const rows = collectUnifiedIncidentRows({
    manualVendorBlocks: input.manualVendorBlocks ?? null,
    manualLtabBlock: input.manualLtabBlock ?? null,
    ccVinBlock: input.ccVinBlock ?? null,
    asvBlock: input.asvBlock ?? null,
  });
  const agg = aggregateUnifiedIncidents(
    rows,
    collectUnifiedIncidentDamageDetails(input.manualVendorBlocks ?? null),
  );
  const count = agg.uniqueCount;
  const loss = detectTotalLossFromPdfInput(input);
  if (count === 0) {
    if (loss.found) {
      return {
        id: "incidents",
        label: "Bojājumu vēsture",
        value: "Pilnīgs zaudējums",
        note: "Avotos fiksēts pilnīgs zaudējums",
        tone: "alert",
      };
    }
    // j26: izsoļu / reģistru bojājumi bez summas - nekad „nav negadījumu”.
    const damageCount = countPdfDamageEvidence(input);
    // LTAB «nav negadījumu» ir pārbaudīts fakts (OCTA Latvijā), ne tikai datu trūkums.
    const ltabNoClaims = ltabNoClaimsConfirmed(input.manualLtabBlock);
    if (damageCount > 0) {
      return {
        id: "incidents",
        label: "Bojājumu vēsture",
        value: `Bojājumi: ${damageCount}`,
        note: ltabNoClaims
          ? "Izsoļu / reģistru bojājumi bez summas · LTAB: OCTA negadījumu nav"
          : "Izsoļu / reģistru bojājumi bez summas",
        tone: "warn",
      };
    }
    return {
      id: "incidents",
      label: "Bojājumu vēsture",
      value: "Nav ierakstu",
      note: ltabNoClaims ? "Avotos nav fiksētu negadījumu · LTAB: negadījumi nav reģistrēti" : "Avotos nav fiksētu negadījumu",
      tone: "ok",
    };
  }
  const newest = agg.clusters[0];
  const withDamage = agg.clusters.filter((c) => c.damage && c.damage.zoneIds.length > 0).length;
  const noteParts: string[] = [];
  if (loss.found) noteParts.push("Pilnīgs zaudējums");
  if (newest?.date && !isPdfEmptyPlaceholder(newest.date)) noteParts.push(`Jaunākais: ${newest.date}`);
  if (withDamage > 0) noteParts.push(`${withDamage} ar bojājumu zonām`);
  return {
    id: "incidents",
    label: "Bojājumu vēsture",
    value: formatUnifiedIncidentCountLabel(count, unifiedIncidentCountKind(agg.clusters)),
    note: noteParts.join(" · "),
    tone: incidentsTone(loss.found, agg.clusters.map((c) => c.displayAmount)),
  };
}

/**
 * 18.12 (Nils): bojājumu kartītes tonis pēc summas - līdz 1 000 € oranžs («warn»), no 1 000 € bordo («alert»;
 * LOSS_AMOUNT_RED_THRESHOLD_EUR). Pilnīgs zaudējums - vienmēr bordo. Bez summas - oranžs.
 */
export function incidentsTone(totalLoss: boolean, amounts: readonly string[]): "warn" | "alert" {
  if (totalLoss) return "alert";
  return amounts.some((a) => lossAmountTone(a, LOSS_AMOUNT_RED_THRESHOLD_EUR) === "alert") ? "alert" : "warn";
}

/** Kritums, no kura rāda «iepriekš …» (mazākas atšķirības - rādījumu precizitāte, nevis kritums). */
const MILEAGE_EARLIER_HIGHER_MIN_KM = SMALL_ODOMETER_DROP_MAX_KM + 1;

function groupKmLv(n: number): string {
  return `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0")}\u00a0km`;
}

/** «CSDD» / «DK» - īss avots: CSDD pēc nosaukuma, citiem valsts ISO kods, citādi avota nosaukums. */
function mileageRowShortSource(row: UnifiedMileageRow): string {
  if (/\bcsdd\b/i.test(row.sourceLabel)) return "CSDD";
  const firstCountry = (row.country ?? "").split("/")[0]!.trim();
  const iso = firstCountry ? countryLabelToIso2(firstCountry) : null;
  return iso || row.sourceLabel.trim();
}

/**
 * 26.11 (WDD2122931A366915): baneris rādīja tikai pēdējo CSDD rādījumu 287 469 km, lai gan agrāk
 * fiksēts 357 628 km (DK 13.08.2026). Atgriež augstāko agrāko rādījumu, ja tas ir lielāks par jaunāko.
 * Sludinājumi un grafikā izslēgtie izlēcēji neskaitās.
 */
export function findEarlierHigherMileage(
  rows: UnifiedMileageRow[],
  newest: UnifiedMileageRow,
): { row: UnifiedMileageRow; km: number; newestKm: number; dropKm: number } | null {
  const newestKm = parseOdometerKm(newest.odometer);
  if (newestKm == null) return null;
  const exclude = analyzeUnifiedMileageAnomalies(rows).chartExcludeSourceOrders;
  let best: { row: UnifiedMileageRow; km: number } | null = null;
  for (const r of rows) {
    if (r === newest || exclude.has(r.sourceOrder) || isListingMileageSource(r)) continue;
    if (r.sortableTime === Number.NEGATIVE_INFINITY || r.sortableTime > newest.sortableTime) continue;
    const km = parseOdometerKm(r.odometer);
    if (km == null) continue;
    if (!best || km > best.km) best = { row: r, km };
  }
  if (!best || best.km - newestKm < MILEAGE_EARLIER_HIGHER_MIN_KM) return null;
  return { ...best, newestKm, dropKm: best.km - newestKm };
}

/** «03.2026» no DD.MM.YYYY / YYYY-MM-DD / MM.YYYY; citādi pilns datums. */
function monthYearShort(d: string): string {
  const t = d.trim();
  let m = t.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (m) return `${m[2]!.padStart(2, "0")}.${m[3]}`;
  m = t.match(/(\d{4})-(\d{2})/);
  if (m) return `${m[2]}.${m[1]}`;
  m = t.match(/^(\d{1,2})\.(\d{4})$/);
  if (m) return `${m[1]!.padStart(2, "0")}.${m[2]}`;
  return t;
}

/**
 * 1. lapas kartītes īsā rinda: «-39 509 km · 327 400 km (DK, 03.2026) → 287 891 km (CSDD)».
 * Skaitļi no `pdfMileageSummaryFacts` kritumiem (tie paši, kas sadaļā); lielākais kritums + skaits pārējiem.
 */
export function pdfMileageDropCardLine(
  rows: UnifiedMileageRow[],
  drops: { sourceOrder: number; fromKm: number; toKm: number; dropKm: number; fromDate: string; toDate: string }[],
): { main: string; more: number } | null {
  if (drops.length === 0) return null;
  const big = [...drops].sort((a, b) => b.dropKm - a.dropKm)[0]!;
  const toRow = rows.find((r) => r.sourceOrder === big.sourceOrder);
  const fromRow = rows.find(
    (r) => r !== toRow && parseOdometerKm(r.odometer) === big.fromKm && r.sortableTime <= (toRow?.sortableTime ?? Infinity),
  );
  const side = (row: UnifiedMileageRow | undefined, km: number, date: string, withDate: boolean) => {
    const src = row ? mileageRowShortSource(row) : "";
    const inner = [src, withDate ? monthYearShort(date) : ""].filter(Boolean).join(", ");
    return `${groupKmLv(km)}${inner ? ` (${inner})` : ""}`;
  };
  const main = `-${groupKmLv(big.dropKm)} · ${side(fromRow, big.fromKm, big.fromDate, true)} \u2192 ${side(toRow, big.toKm, big.toDate, false)}`;
  return { main, more: drops.length - 1 };
}

function buildMileageTile(input: PdfSummaryInput): PdfSummaryTile {
  const rows = prepareUnifiedMileageDisplayRows(
    collectUnifiedMileageRows({
      csddForm: input.csddForm ?? undefined,
      autoRecordsBlock: input.autoRecordsBlock ?? undefined,
      oneautoBlock: input.oneautoBlock ?? undefined,
      ccVinBlock: input.ccVinBlock ?? null,
      asvBlock: input.asvBlock ?? null,
      manualVendorBlocks: input.manualVendorBlocks ?? undefined,
      citiAvotiBlock: input.citiAvoti ?? null,
      tirgusForm: input.tirgusForm ?? null,
      listingUrl: input.listingUrl ?? null,
    }),
  );
  if (rows.length === 0) {
    return {
      id: "mileage",
      label: "Nobraukums",
      value: "Nav ierakstu",
      note: "Odometra ieraksti nav atrasti",
      tone: "neutral",
    };
  }
  // 03.12 (PDF v4): tie paši fakti kā sadaļā «Nobraukuma vēsture» (kritumi, pēdējais rādījums, rādījumu skaits).
  const facts = pdfMileageSummaryFacts(rows, input.odometerAnomalyOverrides);
  const newest =
    facts.last ?? selectNewestChartMileageRow(rows) ?? [...rows].sort((a, b) => b.sortableTime - a.sortableTime)[0]!;
  const value = newest.odometer.trim()
    ? formatPdfOdometerDisplay(newest.odometer, true)
    : "Nav ierakstu";
  const chartCount = facts.readingCount;
  const rollback = facts.dropCount > 0;
  // 24.11 (Nils A): sludinājumā mazāk nekā agrāk fiksēts - nav „bez pretrunām”, bet fakts brīdinājuma tonī.
  const listingBelow = rollback ? [] : [...facts.model.activeListingBelow].sort((a, b) => b.dropKm - a.dropKm);
  const note = rollback
    ? pluralLv(facts.dropCount, "nobraukuma kritums", "nobraukuma kritumi")
    : listingBelow.length > 0
      ? formatListingBelowShortLv(listingBelow[0]!.dropKm, listingBelow[0]!.toDate)
      : `${pluralLv(chartCount, "rādījums", "rādījumi")} bez pretrunām`;
  const listing = [...rows]
    .filter((r) => isListingMileageSource(r) && parseOdometerKm(r.odometer) != null)
    .sort((a, b) => a.sortableTime - b.sortableTime)
    .at(-1);
  const listingKm = listing ? parseOdometerKm(listing.odometer) : null;
  const headerKm = parseOdometerKm(newest.odometer);
  const currentListingLine =
    listing && listingKm != null && headerKm != null && Math.abs(listingKm - headerKm) > 50
      ? `sludinājumā ${formatPdfOdometerDisplay(listing.odometer, true)}`
      : null;
  // 24.11: ja ir „sludinājumā mazāk” fakts, pašreizējā sludinājuma km nepazūd - rinda virs brīdinājuma.
  const noteSegments = listingBelow.length === 0 && currentListingLine ? [currentListingLine] : undefined;
  // Ja jaunākais sludinājums pats ir „mazāk” ieraksts, otru rindu nedublē.
  const listingIsBelowRow = listingBelow.some((a) => a.toKm === listingKm);
  const noteLead = listingBelow.length > 0 && currentListingLine && !listingIsBelowRow ? currentListingLine : undefined;
  // 26.11: agrāk augstāks rādījums - fakts ar abiem rādījumiem un kritumu (bez verdikta), sarkanā tonī.
  // Ja operators kritumu atzīmējis kā kļūdu (override), rollback nav aktīvs - rindu nerāda.
  // 03.12 (Nils): viena īsa rinda - lielākais kritums (km, no → uz ar avotu un mēnesi) + «un vēl N».
  // Rādījumu skaits un sludinājums paliek tikai nobraukuma sadaļā.
  const shortDrop = rollback ? pdfMileageDropCardLine(rows, facts.model.drops) : null;
  if (shortDrop) {
    const segments = [shortDrop.main, ...(shortDrop.more > 0 ? [`un vēl ${shortDrop.more}`] : [])];
    return {
      id: "mileage",
      label: "Nobraukums",
      value,
      note: segments.join(" · "),
      noteSegments: segments,
      tone: "alert",
      cardTone: mileageRollbackCardTone(input),
      readings: chartCount,
    };
  }
  return {
    id: "mileage",
    label: "Nobraukums",
    value,
    note,
    noteSegments,
    noteLead,
    tone: rollback ? "alert" : listingBelow.length > 0 ? "warn" : "ok",
    cardTone: rollback ? mileageRollbackCardTone(input) : undefined,
    readings: chartCount,
  };
}

/** Skaidrai korekcijai: kritums lielāks par šo (km). */
export const PDF_ODOMETER_CLEAR_ROLLBACK_MIN_KM = 20000;

/**
 * Neatkarīgs ne-bojājumu odometra avots (reģistrs / TA / oficiālais dīleris / serviss). Vēstures agregatori
 * (AutoDNA, carVertical, CARFAX - tur km bieži no bojājumu ierakstiem ar apaļiem skaitļiem), izsoles un sludinājumi
 * neskaitās.
 */
export function isPdfIndependentOdometerSource(label: string): boolean {
  const s = label.trim();
  if (!s || /sludinājum|listing|autodna|carvertical|carfax|izsol|auction/i.test(s)) return false;
  return /\bcsdd\b|dīler|dealer|oneauto|servis|reģistr|registr|mnt\.ee|lkf|traficom|nummerplade|car-?pass|histovec|vegvesen|dvsa|\bmot\b|\brsv\b|tehnisk|apskat|t[üu]v|dekra/i.test(s);
}

/**
 * 18.12 (Nils): vāka «Pēdējais odometra rādījums» un ODOMETRS kartītes tonis. Tie paši aktīvie kritumi kā sadaļā
 * «Nobraukuma vēsture» (`classifyOdometerAnomalies` → «rollback» pēc operatora labojumiem; ievades kļūdas, datuma
 * precizitāte, sludinājuma km un noraidītie kritumi neskaitās). Atgriež lielāko kritumu vai `null`.
 *
 * `clear` - SKAIDRA korekcija (vāks bordo + birka): kritums > 20 000 km UN abus rādījumus (pirms un pēc krituma)
 * apstiprina vismaz 2 neatkarīgi ne-bojājumu avoti (reģistrs / TA / dīleris / serviss). Kodā nav cita droša
 * «skaidra / neskaidra» sadalījuma, tāpēc konservatīvi (Nils 18.12): citādi tikai oranža ODOMETRS kartīte, vāks melns.
 */
export function resolvePdfOdometerRollback(input: PdfSummaryInput): { dropKm: number; date: string; clear: boolean } | null {
  const rows = prepareUnifiedMileageDisplayRows(
    collectUnifiedMileageRows({
      csddForm: input.csddForm ?? undefined,
      autoRecordsBlock: input.autoRecordsBlock ?? undefined,
      oneautoBlock: input.oneautoBlock ?? undefined,
      ccVinBlock: input.ccVinBlock ?? null,
      asvBlock: input.asvBlock ?? null,
      manualVendorBlocks: input.manualVendorBlocks ?? undefined,
      citiAvotiBlock: input.citiAvoti ?? null,
      tirgusForm: input.tirgusForm ?? null,
      listingUrl: input.listingUrl ?? null,
    }),
  );
  if (rows.length < 2) return null;
  const drops = pdfMileageSummaryFacts(rows, input.odometerAnomalyOverrides).model.drops;
  if (drops.length === 0) return null;
  const big = [...drops].sort((a, b) => b.dropKm - a.dropKm)[0]!;
  if (!(big.dropKm > 0)) return null;
  const labelsOf = (r: UnifiedMileageRow | undefined): string[] =>
    !r ? [] : "sourceLabels" in r && Array.isArray((r as { sourceLabels?: string[] }).sourceLabels) ? (r as { sourceLabels: string[] }).sourceLabels : [r.sourceLabel];
  const toRow = rows.find((r) => r.sourceOrder === big.sourceOrder);
  const fromRow =
    rows.find((r) => r !== toRow && parseOdometerKm(r.odometer) === big.fromKm && r.date === big.fromDate) ??
    rows.find((r) => r !== toRow && parseOdometerKm(r.odometer) === big.fromKm);
  const fromTrusted = labelsOf(fromRow).filter(isPdfIndependentOdometerSource);
  const toTrusted = labelsOf(toRow).filter(isPdfIndependentOdometerSource);
  const independent = new Set([...fromTrusted, ...toTrusted].map((l) => l.trim().toLowerCase()));
  const clear = big.dropKm > PDF_ODOMETER_CLEAR_ROLLBACK_MIN_KM && fromTrusted.length > 0 && toTrusted.length > 0 && independent.size >= 2;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(big.toDate.trim());
  const date = iso ? `${iso[3]}.${iso[2]}.${iso[1]}` : big.toDate.trim();
  return { dropKm: big.dropKm, date, clear };
}

/** Kartītes ODOMETRS krāsa pie krituma: skaidrs vai > 100 000 km - sarkana, citādi oranža (18.12 + 25.12). */
function mileageRollbackCardTone(input: PdfSummaryInput): PdfSummaryTileTone {
  const r = resolvePdfOdometerRollback(input);
  return r && (r.clear || r.dropKm > PDF_ODOMETER_ALWAYS_RED_DROP_KM) ? "alert" : "warn";
}

/**
 * Jaunākais APSTIPRINĀTAIS odometra rādījums 1. lapas augšdaļai - tā pati izvēle kā faktu lapā
 * («Jaunākais rādījums»). Sludinājuma km par rādījumu neskaitās: ja apstiprināta nav, `null`.
 */
export function resolvePdfLatestOdometerReading(
  input: PdfSummaryInput,
): { odometer: string; date: string; sourceLabel: string } | null {
  const latest = resolveLatestConfirmedMileage(collectPdfSummaryMileageRows(input));
  const newest = latest?.row;
  if (!latest || !newest || !newest.odometer.trim() || parseChartOdometerKm(newest.odometer) == null) return null;
  return {
    odometer: formatPdfOdometerDisplay(newest.odometer, true),
    date: newest.date.trim(),
    sourceLabel: latest.sourceLabel,
  };
}

/** Jaunākais sludinājumā norādītais km (pārdevēja norāde, NAV rādījums) - tikai ar atzīmi «sludinājumā». */
export function resolvePdfListingOdometer(
  input: PdfSummaryInput,
): { odometer: string; date: string; sourceLabel: string } | null {
  const rows = prepareUnifiedMileageDisplayRows(collectPdfSummaryMileageRows(input));
  const listing = rows
    .filter((r) => isListingMileageSource(r) && parseOdometerKm(r.odometer) != null)
    .sort((a, b) => a.sortableTime - b.sortableTime)
    .at(-1);
  if (!listing) return null;
  return {
    odometer: formatPdfOdometerDisplay(listing.odometer, true),
    date: listing.date.trim(),
    sourceLabel: listing.sourceLabel,
  };
}

function collectPdfSummaryMileageRows(input: PdfSummaryInput) {
  return collectUnifiedMileageRows({
    csddForm: input.csddForm ?? undefined,
    autoRecordsBlock: input.autoRecordsBlock ?? undefined,
    oneautoBlock: input.oneautoBlock ?? undefined,
    ccVinBlock: input.ccVinBlock ?? null,
    asvBlock: input.asvBlock ?? null,
    manualVendorBlocks: input.manualVendorBlocks ?? undefined,
    citiAvotiBlock: input.citiAvoti ?? null,
    tirgusForm: input.tirgusForm ?? null,
    listingUrl: input.listingUrl ?? null,
  });
}

function buildOwnerCountTile(input: PdfSummaryInput): PdfSummaryTile {
  const syn = synthesizeOwnerCountsFromPdfInput(input);
  if (syn.totalCount === 0) {
    const empty = explainMissingOwnerCount(input);
    return {
      id: "owners",
      label: "Īpašnieku skaits",
      value: empty.value,
      note: empty.note,
      tone: "neutral",
    };
  }
  const facts = formatOwnerCountTileFacts(syn.chosen);
  return {
    id: "owners",
    label: "Īpašnieku skaits",
    value: facts.value,
    note: facts.note,
    tone: "ok",
  };
}

const LISTING_EMPTY = "Nav datu";

function listingTextMissing(raw: string | null | undefined): boolean {
  const t = (raw ?? "").replace(/\u00a0/g, " ").trim();
  if (!t || isPdfEmptyPlaceholder(t)) return true;
  return /^nav datu\.?$/i.test(t);
}

function listingPublishedDate(form: TirgusFormFields | null | undefined): string {
  const created = (form?.listingCreated ?? "").trim();
  if (!listingTextMissing(created)) return created;
  const dated = (form?.priceHistory ?? [])
    .map((row) => ({ date: row.date.trim(), ms: parseDotOrIsoDateToMs(row.date) }))
    .filter((row) => row.date && row.ms > 0)
    .sort((a, b) => a.ms - b.ms);
  return dated[0]?.date ?? "";
}

/** Jaunākā cena mīnus pirmā. `priceDrop` ir jau saglabātais Adify / operatora teksts. */
function listingPriceChangeLabel(form: TirgusFormFields | null | undefined): string {
  const drop = (form?.priceDrop ?? "").trim();
  if (!listingTextMissing(drop)) return normalizeSignedEurText(drop);
  const rows = (form?.priceHistory ?? []).filter(
    (row) => Number.isFinite(row.price) && Boolean(row.date?.trim()),
  );
  if (rows.length === 0) return "";
  const dated = rows
    .map((row) => ({ row, ms: parseDotOrIsoDateToMs(row.date) }))
    .filter((item) => item.ms > 0)
    .sort((a, b) => a.ms - b.ms);
  if (dated.length > 0) {
    const oldest = dated[0]!.row.price;
    const newest = dated[dated.length - 1]!.row.price;
    return formatAdifySignedEur(newest - oldest);
  }
  return formatAdifySignedEur(rows[0]!.price - rows[rows.length - 1]!.price);
}

function buildListingTile(input: PdfSummaryInput): PdfSummaryTile {
  const form = input.tirgusForm ?? null;
  const days = form ? parseListedForSaleDays(form.listedForSale) : null;
  const published = listingPublishedDate(form);
  const price = listingPriceChangeLabel(form);
  const longListing = Boolean(form && shouldShowListedForSaleCriticalBanner(form.listedForSale));
  if (days == null && !published && !price) {
    return {
      id: "listing",
      label: "Sludinājuma vēsture",
      value: LISTING_EMPTY,
      note: "",
      tone: "neutral",
    };
  }
  const note = [
    published ? `Publicēts: ${published}` : `Publicēts: ${LISTING_EMPTY}`,
    price ? `Cenas izmaiņa: ${price}` : `Cenas izmaiņa: ${LISTING_EMPTY}`,
  ].join(" · ");
  return {
    id: "listing",
    label: "Sludinājuma vēsture",
    value: days != null ? formatLvDayCount(days) : LISTING_EMPTY,
    note,
    tone: longListing ? "alert" : "neutral",
  };
}

const SERVICE_SECTION_RE = /apkop|servis|service|remont|dīler|dealer|eļļ/i;
/** Sadaļas, kuru km rindas noteikti nav apkopes (apskates, valstu reģistri). */
const NON_SERVICE_SECTION_RE = /apskat|inspekc|inspection|contr[oô]le technique|hauptuntersuchung|histovec|reģistr|csdd|traficom|car-?pass/i;
const INSPECTION_ROW_RE = /apskat|inspekc|inspection|contr[oô]le technique|hauptuntersuchung/i;

/**
 * Citu avotu sadaļas km rindas, kas tiešām ir apkopes. 19.12 (Tiguan, Histovec): sešas Francijas tehniskās apskates
 * kartītē rādījās kā «Serviss 6 ieraksti», lai gan servisa datu nav. Apskašu un reģistru sadaļas bez servisa vārdiem neskaita
 * un izlaiž dienas ar apskati; ar roku ievadītas rindas bez paskaidrojuma skaita (citādi vāks teiktu «Nav ierakstu»); negadījumi nav serviss.
 */
function citiAvotiServiceRows(input: PdfSummaryInput) {
  return (input.citiAvoti?.sections ?? []).flatMap((s) => {
    if (s.sellerProvided) return [];
    const timeline = s.vehicleHistoryTimeline ?? [];
    const text = [s.label, s.comments, ...timeline.map((t) => t.description)].filter(Boolean).join("\n");
    if (!SERVICE_SECTION_RE.test(text) && NON_SERVICE_SECTION_RE.test(text)) return [];
    const inspections = new Set(timeline.filter((t) => INSPECTION_ROW_RE.test(t.description)).map((t) => t.date.trim()));
    return (s.serviceHistory ?? []).filter((r) => autoRecordsRowHasData(r) && !inspections.has(r.date.trim()));
  });
}

/**
 * Dīlera servisa ierakstu skaits kartītē «Serviss» (un faktu lapā). Darbu saraksts un nobraukuma rindas apraksta tās
 * pašas vizītes - nesaskaitīt abus (Business audits 23.11: 17 + 15 = «32 ieraksti», bet dīlera sadaļā «Vizītes 15»).
 */
export function dealerServiceRecordCount(ar: AutoRecordsBlockState | null | undefined): number {
  const works = (ar?.serviceWorks ?? []).filter(autoRecordsServiceWorkRowIsPrintable).length;
  return works > 0 ? works : (ar?.serviceHistory ?? []).filter(autoRecordsRowHasData).length;
}

function buildServiceTile(input: PdfSummaryInput): PdfSummaryTile {
  const ar = input.autoRecordsBlock;
  const dealer = dealerServiceRecordCount(ar);
  const citiRows = citiAvotiServiceRows(input);
  const others = citiRows.length;
  const total = dealer + others;
  const latest = [
    ...(ar?.serviceWorks ?? []).filter(autoRecordsServiceWorkRowIsPrintable).map((r) => r.date),
    ...(ar?.serviceHistory ?? []).filter(autoRecordsRowHasData).map((r) => r.date),
    ...citiRows.map((r) => r.date),
  ]
    .map((date) => ({ date: date.trim(), ms: parseDotOrIsoDateToMs(date) }))
    .filter((d) => d.date && d.ms > 0)
    .sort((a, b) => b.ms - a.ms)[0]?.date;
  return {
    latestDate: latest,
    dealerRecords: dealer,
    id: "service",
    label: "Servisa vēsture",
    value: total === 0 ? "Nav ierakstu" : pluralLv(total, "ieraksts", "ieraksti"),
    note: total === 0 ? "Apkopju ieraksti nav atrasti" : "Ražotāja, dīlera un citu avotu apkopes",
    tone: total === 0 ? "neutral" : "ok",
  };
}

function tileToneToSeverity(tone: PdfSummaryTileTone): ProvinManualBannerSeverity {
  if (tone === "alert") return "red";
  if (tone === "warn") return "yellow";
  return "grey";
}

const LEGACY_KIND_BY_TILE: Record<string, ProvinBannerKind | undefined> = {
  incidents: "incidents",
  mileage: "odometer",
};

/**
 * Operatora krāsas izvēle kartītei (25.12, Nils): vispirms kartītes paša saraksts (`summary:*`), tad vecais
 * brīdinājums (`incidents` / `odometer`). Tikai sarkans/dzeltens; pelēks vai nav labojuma - `null`.
 */
export function pdfTileColorChoice(
  manuals: ProvinManualBanner[] | null | undefined,
  tileId: string,
): "alert" | "warn" | null {
  const sev = (k: ProvinBannerKind | undefined) => (k ? provinBannerOverrideFor(manuals, k)?.severity : undefined);
  const own = sev(summaryTileBannerKind(tileId as "incidents" | "mileage" | "owners" | "service" | "listing"));
  const pick = own === "red" || own === "yellow" ? own : sev(LEGACY_KIND_BY_TILE[tileId]);
  return pick === "red" ? "alert" : pick === "yellow" ? "warn" : null;
}

function applyTileColorChoice(tile: PdfSummaryTile, manuals: ProvinManualBanner[] | null | undefined): PdfSummaryTile {
  const choice = pdfTileColorChoice(manuals, tile.id);
  return choice ? { ...tile, autoTone: tile.autoTone ?? tile.tone, tone: choice, cardTone: choice } : tile;
}

function applySummaryTileOverride(tile: PdfSummaryTile, override: ProvinManualBanner | null): PdfSummaryTile {
  if (!override) return tile;
  const title = (override.title ?? "").trim();
  const value = (override.value ?? "").trim();
  const note = override.text.trim();
  return {
    ...tile,
    label: title || tile.label,
    value: value || tile.value,
    note: note || tile.note,
    noteLead: note ? undefined : tile.noteLead,
    tone:
      override.severity === "red" ? "alert" : override.severity === "yellow" ? "warn" : tile.tone === "ok" ? "ok" : "neutral",
  };
}

/** Kopsavilkuma plāksnītes secībā, kādā tās drukājas. Operators var slēpt un pārrakstīt katru. */
export function buildPdfReportSummaryTiles(
  input: PdfSummaryInput,
  opts?: {
    pdfBannerInclude?: ProvinBannerPdfInclude | null;
    manualBanners?: ProvinManualBanner[] | null;
    /** 1. lapas augšdaļa (24.11): «Nav datu» kartīte paliek redzama pelēkā tekstā. */
    keepEmpty?: boolean;
  },
): PdfSummaryTile[] {
  const computed = [
    buildIncidentsTile(input),
    buildMileageTile(input),
    buildOwnerCountTile(input),
    buildServiceTile(input),
    buildListingTile(input),
  ];
  const include = opts?.pdfBannerInclude;
  const manuals = opts?.manualBanners;
  return computed.flatMap((tile) => {
    const kind = summaryTileBannerKind(tile.id as "incidents" | "mileage" | "owners" | "service" | "listing");
    if (!isProvinBannerIncludedInPdf(kind, include)) return [];
    const applied = applyTileColorChoice(applySummaryTileOverride(tile, provinBannerOverrideFor(manuals, kind)), manuals);
    if (!opts?.keepEmpty && applied.id !== "incidents" && isPdfEmptyPlaceholder(applied.value)) return [];
    return [applied];
  });
}

export function summaryTilesAsResolvedBanners(
  tiles: PdfSummaryTile[],
  manualBanners?: ProvinManualBanner[] | null,
): ProvinResolvedBanner[] {
  return tiles.map((tile) => {
    const kind = summaryTileBannerKind(tile.id as "incidents" | "mileage" | "owners" | "service" | "listing");
    const override = provinBannerOverrideFor(manualBanners, kind);
    const computedSeverity = tileToneToSeverity(tile.cardTone ?? tile.tone);
    const choice = pdfTileColorChoice(manualBanners, tile.id);
    const card = { label: tile.label, value: tile.value, note: tile.note };
    const applied = applySummaryTileOverride(tile, override);
    return {
      kind,
      text: applied.note || applied.value,
      severity: choice ? tileToneToSeverity(choice) : override?.severity ?? computedSeverity,
      card: { label: applied.label, value: applied.value, note: applied.note },
      defaults: { text: tile.note || tile.value, severity: computedSeverity, card },
      override,
      edited: Boolean(
        override &&
          (override.severity !== computedSeverity ||
            (override.title ?? "").trim() ||
            (override.value ?? "").trim() ||
            override.text.trim()),
      ),
    };
  });
}

/** Īsāks teksts iztiek bez atsevišķas paskaidrojuma rindas - tas kļūst par kartītes vērtību. */
const MANUAL_CARD_VALUE_MAX_CHARS = 42;

function manualSeverityToTone(severity: ProvinManualBannerSeverity): PdfSummaryTileTone {
  if (severity === "red") return "alert";
  if (severity === "yellow") return "warn";
  return "neutral";
}

const INFO_KINDS = new Set<string>(PROVIN_INFO_BANNER_KINDS);

/**
 * Brīdinājumu, informatīvās un manuālās kartītes - tāds pats formāts kā bāzes plāksnītēm.
 * `manualBanners` gaida pilnu sarakstu: patstāvīgie ieraksti filtrējas pēc „Rādīt PDF”,
 * ieraksti ar `kind` ir aprēķināto brīdinājumu labojumi.
 */
export function buildPdfSummaryBannerTiles(input: {
  manualBanners?: ProvinManualBanner[];
  alertBanners?: ProvinAlertBanner[];
  infoBanners?: ProvinInfoBanner[];
}): PdfSummaryTile[] {
  const out: PdfSummaryTile[] = [];

  for (const b of filterManualBannersForPdf(input.manualBanners ?? [])) {
    const text = b.text.trim();
    const explicitValue = (b.value ?? "").trim();
    const value = explicitValue || (text.length <= MANUAL_CARD_VALUE_MAX_CHARS ? text : "");
    const note = value === text ? "" : text;
    out.push({
      id: `manual-${b.id}`,
      label: (b.title ?? "").trim() || PROVIN_BANNER_DEFAULT_LABEL[b.severity],
      value,
      note,
      tone: manualSeverityToTone(b.severity),
      wide: value === "",
    });
  }

  const resolved = resolveProvinBanners({
    alertBanners: input.alertBanners,
    infoBanners: input.infoBanners,
    manualBanners: input.manualBanners,
  });
  for (const b of resolved) {
    if (!b.card) continue;
    out.push({
      id: `${INFO_KINDS.has(b.kind) ? "info" : "alert"}-${b.kind.replace(/:/g, "-")}`,
      label: b.card.label,
      value: b.card.value,
      note: b.card.note,
      tone: manualSeverityToTone(b.severity),
      wide: b.card.value === "",
    });
  }

  return out;
}
