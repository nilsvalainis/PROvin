/**
 * Strukturēti avotu bloki admin portfelī → sintēze uz PDF / km / VIN heuristiku.
 */

import { datedTopEmissions } from "@/lib/csdd-inspection-emissions";
import { CSDD_MILEAGE_COUNTRY_UNKNOWN_LABEL } from "@/lib/csdd-mileage-country-unknown";
import { VENDOR_DEREGISTRATION_EVENT_RE } from "@/lib/deregistration-text";
import { cleanCarinfoEventText } from "@/lib/vin-sources/carinfo-event-text";
import { normalizeEquipmentHighlightMap } from "@/lib/pdf-equipment-groups";
import { reconcileRegistryBlockCountries, registryBlockDisplayView } from "@/lib/registry-country-reconcile";
import { carinfoBlockMarketCountry, carinfoDisplayTitleForMarket } from "@/lib/vin-sources/carinfo-market";
import { contradictionFeedbackSnapshotField, parseContradictionFeedback } from "@/lib/contradiction-feedback";
import { dropFutureDatedRows, isImpossibleFutureDate } from "@/lib/future-date-guard";
import { VENDOR_REGISTERED_RE } from "@/lib/lifecycle-owner-change-text";
import type { TirgusPriceHistoryRow } from "@/lib/adify-listing-history";
import { formatAdifyDeltaLabel, formatAdifyPriceLabel } from "@/lib/adify-listing-history";
import {
  CARVERTICAL_TIMELINE_TITLE,
  carVerticalTimelineRowHasData,
  carVerticalTimelineRowInPdf,
  normalizeCarVerticalTimelineRow,
  vendorTimelineRowDefaultInPdf,
  vendorTimelineRowAutoPdfCandidate,
  type CarVerticalDamageDetailRow,
  type CarVerticalTimelineRow,
} from "@/lib/carvertical-pdf-parse";
import { stripRecallText, withoutRecallNotices } from "@/lib/recall-text-law";
import { mergeCarfaxDamageDetails, mergeCarfaxDamageTimeline, mergeCarfaxIncidentRows } from "@/lib/carfax-damage-merge";
import {
  isVendorTimelineListingRecord,
  VENDOR_TIMELINE_LISTING_AI_NOTE,
} from "@/lib/vendor-timeline-listing";
import {
  AUTODNA_LV_HOME_URL,
  AUTORECORDS_BASE_URL,
  CARINFO_HOME_URL,
  CARVERTICAL_REPORTS_URL,
  CHECKCAR_VIN_HOME_URL,
} from "@/lib/admin-vin-urls";
import { emptyOneautoBlock, parseOneautoBlockRaw, type OneautoBlockState } from "@/lib/oneauto-block";
import {
  CARFAX_ADMIN_LABEL,
  CARFAX_HOME_URL,
  carfaxPdfFactTexts,
  carfaxReportHasContent,
  carfaxReportToPlainText,
  carfaxReportToVendorRows,
  normalizeCarfaxReport,
  type CarfaxReport,
} from "@/lib/carfax-report";
import { repairCarfaxReport } from "@/lib/carfax-report-parse";
import { translateStoredTraficomText } from "@/lib/traficom-report-parse";
import { normalizeCarfaxPurchaseRequest, type CarfaxPurchaseRequest } from "@/lib/carfax-inbox-logic";
import { parseSpeckrOrderSnapshotRaw } from "@/lib/speckr-order";
import {
  emptyOneautoIngest,
  foldOneautoBlockIntoAutoRecords,
  parseOneautoIngestRaw,
  type AutoRecordsOneautoIngest,
} from "@/lib/oneauto-to-auto-records";

export type { OneautoBlockState } from "@/lib/oneauto-block";
export {
  emptyOneautoBlock,
  oneautoBlockHasContent,
  oneautoBlockHasPrintableContent,
  oneautoBlockToPlainText,
} from "@/lib/oneauto-block";
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import { deepSanitizeDraftStrings } from "@/lib/admin-draft-sanitize";
import { sanitizeVinRegistryClientText, stripInternalOperatorRefs, stripRegistryPersonNames } from "@/lib/vin-registry-client-text";
import { isoDay } from "@/lib/vin-sources/dk-json";
import {
  formatDkLienLine,
  formatLienAmount,
  LEGACY_LIEN_INCIDENT_RE,
  liensFromTjekbilRaw,
  type DkLien,
} from "@/lib/vin-sources/dk-liens";
import { mergePdfVisibility, type PdfVisibilitySettings } from "@/lib/pdf-visibility";
import {
  mergeProvinBannerPdfInclude,
  mergeProvinManualBanners,
  type ProvinBannerPdfInclude,
  type ProvinManualBanner,
} from "@/lib/provin-alert-banners";
import { appendAiContextRawSection, clipAiContextRaw } from "@/lib/admin-ai-context-raw";
import {
  ADMIN_LISTING_PASTE_RAW_MAX_LEN,
  ADMIN_MILEAGE_PASTE_RAW_MAX_LEN,
  ADMIN_PDF_IMPORT_RAW_MAX_LEN,
  ADMIN_RAW_UNPROCESSED_MAX_LEN,
} from "@/lib/admin-raw-field-limits";
import {
  countAutoRecordsPhotos,
  normalizeAutoRecordsPhotoGroups,
  syncAutoRecordsPhotoGroupsAndFlat,
} from "@/lib/auto-records-photo-types";
import type { AutoRecordsPhotoGroup, AutoRecordsPhotoMeta } from "@/lib/auto-records-photo-types";
import { incidentPhotosFromUnknown, type IncidentPhotoGroup, type IncidentPhotoMeta } from "@/lib/incident-photo-types";
import {
  CC_VIN_ADMIN_LABEL,
  CC_VIN_PDF_SOURCE_LABEL,
  ccVinBlockHasContent,
  ccVinBlockToPlainText,
  emptyCcVinBlock,
  normalizeCcVinBlock,
  type CcVinBlockState,
} from "@/lib/cc-vin-report";
import { seedCcVinDefaultComment } from "@/lib/admin-cc-vin-comment-presets";
import {
  ASV_ADMIN_LABEL,
  asvBlockHasContent,
  asvBlockToPlainText,
  emptyAsvBlock,
  normalizeAsvBlock,
  type AsvBlockState,
} from "@/lib/asv-report";
import { normalizeAutodnaPreviousSearches, type AutodnaPreviousSearch } from "@/lib/autodna-previous-searches";
import {
  countListingAnalysisPhotos,
  listingCoverFromRaw,
  normalizeListingAnalysisPhotoGroups,
  syncListingAnalysisPhotoGroupsAndFlat,
} from "@/lib/listing-analysis-photo-types";
import type { ListingAnalysisPhotoGroup, ListingAnalysisPhotoMeta, ListingCoverPhotoMeta } from "@/lib/listing-analysis-photo-types";
import {
  flattenSourceBlockPhotoGroups,
  LISTING_HISTORY_MAX_PHOTOS,
  sourceBlockPhotosHaveContent,
  syncedListingHistoryPhotos,
  syncedSourceBlockPhotos,
  type SourceBlockPhotoGroup,
  type SourceBlockPhotoMeta,
} from "@/lib/source-block-photo-types";
import { parseVehicleAiFromWorkspaceRecord } from "@/lib/vehicle-ai-extraction-parse";
import type { VehicleAIExtraction, VehicleAiExtractionMeta } from "@/lib/vehicle-ai-extraction-types";
import {
  parseTechnicalRiskMap,
  technicalRiskMapSnapshotField,
  type TechnicalRiskMap,
} from "@/lib/admin-ai-technical-risk-map-types";
import {
  odometerAnomalyOverridesSnapshotField,
  parseOdometerAnomalyOverrides,
  type OdometerAnomalyOverride,
} from "@/lib/odometer-anomaly-classify";
import {
  dealerMajorWorkOverridesSnapshotField,
  parseDealerMajorWorkOverrides,
  type DealerMajorWorkOverride,
} from "@/lib/dealer-major-works-override-persist";
import { dealerSignalsSnapshotField, parseDealerSignals } from "@/lib/dealer-signals-persist";
import { normalizeDealerPhotos } from "@/lib/dealer-photos";
import type { AutoRecordsServiceRow } from "./auto-records-paste-parse";
import {
  autoRecordsRowHasData,
  formatAutoRecordsDateForOutput,
  normalizeAutoRecordsOdometer,
  sortAutoRecordsDescending,
} from "./auto-records-paste-parse";
import {
  autoRecordsServiceWorkRowHasData,
  autoRecordsServiceWorkRowsToPlainText,
  emptyAutoRecordsServiceWorkRow,
  normalizeAutoRecordsServiceWorkRows,
  PROVIN_SERVICE_WORKS_TABLE_TITLE,
  type AutoRecordsServiceWorkRow,
} from "@/lib/auto-records-service-works";
import { normalizeCountryNameLv } from "@/lib/country-names-lv";
import { normalizeLossAmountEurDisplay, normalizeLtabIncidentRow } from "@/lib/loss-amount-format";
import { isValidLtabPlate } from "@/lib/ltab-query-target";
import {
  LTAB_NOT_POSSIBLE_NO_LV_PLATE_LV,
  ltabCertificateHasContent,
  ltabCertificateToPlainText,
  parseLtabCertificateRaw,
  type LtabCertificate,
} from "@/lib/ltab-report-extract";
import {
  emptyOutvinDealerReport,
  outvinDealerReportHasContent,
  outvinDealerReportToPlainText,
  parseOutvinVehicleInfoRaw,
  type OutvinDealerReport,
} from "@/lib/outvin-dealer-types";
import {
  outvinBundleHasStructuredContent,
  outvinDealerServiceRowHasData,
  parseOutvinDataBundleRaw,
  type OutvinDataBundle,
} from "@/lib/outvin-data-bundle";
import { getAutoRecordsOutvinBundle } from "@/lib/outvin-admin-sync";
import { normalizeOilIntervalChart } from "@/lib/oil-change-interval-chart";
import { outvinBundleToDealerReport } from "@/lib/outvin-purchase-map";
import { backfillCsddExtendedFromRaw } from "@/lib/csdd-paste-parse";
import type {
  CsddOwnerChangeRow,
  CsddPreviousInspectionBlock,
  CsddTechnicalInspectionRow,
  CsddInspectionDefectRow,
} from "@/lib/csdd-extended-parse";
import { parseCsddMeasurementsCarryStored, type CsddMeasurementsCarry } from "@/lib/csdd-measurements-carry";
import {
  cleanCsddInspectionNotes,
  emptyCsddPreviousInspectionBlock,
  previousInspectionBlockHasData,
  resolveInspectionEmissions,
  sortCsddInspectionRows,
} from "@/lib/csdd-extended-parse";
import {
  oneautoServiceScheduleFromResults,
  oneautoServiceScheduleToPlainText,
} from "@/lib/oneauto-service-schedule";

export { type OutvinDealerReport } from "@/lib/outvin-dealer-types";
export type { AutoRecordsServiceRow } from "./auto-records-paste-parse";
export type { AutoRecordsServiceWorkRow } from "@/lib/auto-records-service-works";

export const SOURCE_BLOCK_KEYS = [
  "csdd",
  "autodna",
  "carvertical",
  "carfax",
  "auto_records",
  "oneauto",
  "cc_vin",
  "asv",
  "tjekbil",
  "finnik",
  "mnt_ee",
  "lkf_ee",
  "carinfo",
  "traficom_fi",
  "ltab",
  "tirgus",
  "citi_avoti",
  "listing_analysis",
] as const;

/** Publiskie valsts reģistru avoti ar automātisko ielādi pēc VIN (viens bloka tips). */
export const VIN_REGISTRY_BLOCK_KEYS = ["tjekbil", "mnt_ee", "lkf_ee", "carinfo"] as const;
export type VinRegistryBlockKey = (typeof VIN_REGISTRY_BLOCK_KEYS)[number];

/** Tā pati reģistra forma, bet bez VIN API (Finnik / Traficom PDF vai ielīmēts teksts / Copilot). */
export const REGISTRY_STYLE_BLOCK_KEYS = [...VIN_REGISTRY_BLOCK_KEYS, "finnik", "traficom_fi"] as const;

export function isVinRegistryBlockKey(v: string): v is VinRegistryBlockKey {
  return (VIN_REGISTRY_BLOCK_KEYS as readonly string[]).includes(v);
}

export type SourceBlockKey = (typeof SOURCE_BLOCK_KEYS)[number];

/** Režģa standarta bloki (rindas + komentāri; bez CSDD, citi_avoti, Sludinājuma analīzes). */
export type StandardSourceBlockKey = Exclude<
  SourceBlockKey,
  "csdd" | "listing_analysis" | "citi_avoti" | "cc_vin" | "oneauto"
>;

export const STANDARD_SOURCE_BLOCK_KEYS: StandardSourceBlockKey[] = [
  "tirgus",
  "autodna",
  "carvertical",
  "auto_records",
  "ltab",
];

export const SOURCE_BLOCK_LABELS: Record<SourceBlockKey, string> = {
  csdd: "CSDD",
  tirgus: "Tirgus dati",
  autodna: "AutoDNA",
  carvertical: "CarVertical",
  carfax: CARFAX_ADMIN_LABEL,
  auto_records: "OFICIĀLĀ DĪLERA DATI",
  oneauto: "ONEAUTO",
  cc_vin: CC_VIN_ADMIN_LABEL,
  asv: ASV_ADMIN_LABEL,
  tjekbil: "DĀNIJAS REĢISTRI",
  finnik: "NĪDERLANDES REĢISTRI",
  mnt_ee: "MNT.EE - Igaunijas reģistrs",
  lkf_ee: "LKF.EE - Igaunijas OCTA",
  carinfo: "ZVIEDRIJAS REĢISTRI",
  traficom_fi: "SOMIJAS REĢISTRI",
  ltab: "LTAB",
  citi_avoti: "CITI AVOTI",
  listing_analysis: "Sludinājuma analīze",
};

/**
 * Avotu nosaukumi ✨ kontekstā: admin „Izsoļu portālu arhīvs” (internal id: cc_vin) modelim ir
 * „IZSOĻU PORTĀLU ARHĪVS” (kā PDF). Admin UI paliek SOURCE_BLOCK_LABELS.
 */
export function aiSourceBlockLabel(key: SourceBlockKey, blocks?: WorkspaceSourceBlocks | null): string {
  if (key === "carinfo" && blocks?.carinfo) {
    // 03.12: car.info Dānijas u.c. tirgus lapa - AI nedrīkst to lasīt kā «ZVIEDRIJAS REĢISTRI».
    const title = carinfoDisplayTitleForMarket(carinfoBlockMarketCountry(blocks.carinfo));
    if (title) return title;
  }
  return key === "cc_vin" ? CC_VIN_PDF_SOURCE_LABEL : SOURCE_BLOCK_LABELS[key];
}

/**
 * Admina kartītes nosaukums: car.info ar citas valsts (piem. Dānijas) tirgus lapu nav «ZVIEDRIJAS REĢISTRI» (26.12).
 * Pārējiem avotiem - kā SOURCE_BLOCK_LABELS.
 */
export function adminSourceBlockLabel(key: SourceBlockKey, blocks?: Pick<WorkspaceSourceBlocks, "carinfo"> | null): string {
  const title = key === "carinfo" ? carinfoDisplayTitleForMarket(carinfoBlockMarketCountry(blocks?.carinfo)) : "";
  return title || SOURCE_BLOCK_LABELS[key];
}

/** Tas pats telefonam: «DĀNIJA (car.info)». */
export function adminSourceBlockPhoneLabel(
  key: SourceBlockKey,
  blocks?: Pick<WorkspaceSourceBlocks, "carinfo"> | null,
): string {
  const title = key === "carinfo" ? carinfoDisplayTitleForMarket(carinfoBlockMarketCountry(blocks?.carinfo)) : "";
  if (title) return `${carinfoBlockMarketCountry(blocks?.carinfo).toLocaleUpperCase("lv")} (car.info)`;
  return SOURCE_BLOCK_PHONE_LABELS[key] ?? SOURCE_BLOCK_LABELS[key];
}

/** Ātrās saites avotiem — tikai admin panelis (ne PDF). */
/** Telefonā īsāki avotu nosaukumi, lai galvene ietilpst vienā rindā (Nils 21.10). PDF un dators nemainās. */
export const SOURCE_BLOCK_PHONE_LABELS: Partial<Record<SourceBlockKey, string>> = {
  auto_records: "DĪLERA DATI",
  tjekbil: "DĀNIJA",
  finnik: "NĪDERLANDE",
  mnt_ee: "MNT.EE IGAUNIJA",
  lkf_ee: "LKF.EE OCTA",
  carinfo: "ZVIEDRIJA",
  traficom_fi: "SOMIJA",
};

export const SOURCE_BLOCK_EXTERNAL_URL: Record<SourceBlockKey, string> = {
  csdd: "https://e.csdd.lv/tadati/",
  ltab: "https://services.ltab.lv/lv/VehicleInsAndAcc",
  tirgus: "https://tirgusdati.lv/app/listings/history",
  autodna: AUTODNA_LV_HOME_URL,
  carvertical: CARVERTICAL_REPORTS_URL,
  carfax: CARFAX_HOME_URL,
  auto_records: AUTORECORDS_BASE_URL.replace(/\/$/, ""),
  oneauto: "https://www.oneautoapi.com/home/api/",
  cc_vin: CHECKCAR_VIN_HOME_URL,
  asv: "https://www.vinaudit.com",
  tjekbil: "https://www.tjekbil.dk",
  finnik: "https://finnik.nl",
  mnt_ee: "https://eteenindus.mnt.ee/public/soidukTaustakontroll.jsf",
  lkf_ee: "https://lkf.ee/et/kahjukontroll",
  carinfo: CARINFO_HOME_URL.replace(/\/$/, ""),
  traficom_fi: "https://www.traficom.fi",
  citi_avoti: "https://www.provin.lv",
  listing_analysis: "https://www.ss.lv",
};

/** Virsraksta krāsa admin UI (Tailwind). */
export const SOURCE_BLOCK_ADMIN_TITLE_COLOR: Record<SourceBlockKey, string> = {
  csdd: "text-emerald-900",
  ltab: "text-red-900",
  tirgus: "text-blue-900",
  autodna: "text-sky-700",
  carvertical: "text-yellow-600",
  carfax: "text-slate-900",
  auto_records: "text-orange-500",
  oneauto: "text-indigo-800",
  cc_vin: "text-violet-700",
  asv: "text-blue-800",
  tjekbil: "text-rose-700",
  finnik: "text-orange-800",
  mnt_ee: "text-cyan-700",
  lkf_ee: "text-indigo-700",
  carinfo: "text-teal-700",
  traficom_fi: "text-blue-600",
  citi_avoti: "text-stone-700",
  listing_analysis: "text-green-700",
};

/** Avotu virsraksta teksta izmērs admin UI (11px, saskaņots ar laukiem). */
export const SOURCE_BLOCK_ADMIN_TITLE_SIZE_CLASS = "text-[11px]";

/** PDF „Komentāri” — strukturēti apstiprinājumi (CSDD, AutoDNA, CarVertical, AUTO RECORDS). */
export type SourcePdfChecklist = {
  incidents: boolean;
  mileageHistory: boolean;
  mileageLine: boolean;
};

export const SOURCE_PDF_CHECKLIST_KEYS = ["incidents", "mileageHistory", "mileageLine"] as const;
export type SourcePdfChecklistKey = (typeof SOURCE_PDF_CHECKLIST_KEYS)[number];

export const SOURCE_PDF_CHECKLIST_META: Record<
  SourcePdfChecklistKey,
  { label: string; pdfSuffix: string }
> = {
  incidents: { label: "Ieraksti par negadījumiem", pdfSuffix: "nav" },
  mileageHistory: { label: "Informācija par nobraukuma vēsturi", pdfSuffix: "nav" },
  mileageLine: { label: "Nobraukuma līkne", pdfSuffix: "korekta" },
};

export function emptySourcePdfChecklist(): SourcePdfChecklist {
  return { incidents: false, mileageHistory: false, mileageLine: false };
}

export function normalizeSourcePdfChecklist(raw: unknown): SourcePdfChecklist {
  if (!raw || typeof raw !== "object") return emptySourcePdfChecklist();
  const o = raw as Record<string, unknown>;
  return {
    incidents: o.incidents === true,
    mileageHistory: o.mileageHistory === true,
    mileageLine: o.mileageLine === true,
  };
}

export function sourcePdfChecklistHasAny(c: SourcePdfChecklist | undefined): boolean {
  if (!c) return false;
  return c.incidents || c.mileageHistory || c.mileageLine;
}

/** Rindas PDF „Komentāri” tekstam (ar atstarpi ap defisu, kā klienta piemērā). */
export function formatSourcePdfChecklistForPdf(c: SourcePdfChecklist | undefined): string {
  if (!sourcePdfChecklistHasAny(c) || !c) return "";
  const lines: string[] = [];
  for (const key of SOURCE_PDF_CHECKLIST_KEYS) {
    if (!c[key]) continue;
    const m = SOURCE_PDF_CHECKLIST_META[key];
    lines.push(`${m.label} - ${m.pdfSuffix}`);
  }
  return lines.join("\n");
}

export function mergePdfChecklistAndComments(
  checklist: SourcePdfChecklist | undefined,
  comments: string,
): string {
  const c = formatSourcePdfChecklistForPdf(checklist);
  const t = comments.trim();
  if (!c) return t;
  if (!t) return c;
  return `${c}\n\n${t}`;
}

/** Vienota nobraukuma rinda: LV ierakstiem valsts = „Latvija”. */
export type CsddMileageRow = {
  date: string;
  odometer: string;
  country: string;
};

/** Nobraukuma vēsture LV — Datums | Odometrs (migrācijai no vecā JSON). */
export type CsddMileageHistoryRow = {
  date: string;
  odometer: string;
};

/** Nobraukums ārvalstīs — migrācijai. */
export type CsddMileageAbroadRow = {
  date: string;
  odometer: string;
};

/**
 * CSDD forma: neapstrādātais teksts (tikai admin) + tehniskie pamatdati + nobraukuma tabula.
 * PDF atspoguļo tikai strukturētos laukus (ne raw).
 */
/** CSDD raw — max garums (kā citi_avoti). */
export const CSDD_RAW_UNPROCESSED_MAX_LEN = ADMIN_RAW_UNPROCESSED_MAX_LEN;

export type CsddFormFields = {
  /** Tikai admin — ielīmētais teksts; netiek drukāts PDF. */
  rawUnprocessedData: string;
  makeModel: string;
  registrationNumber: string;
  /** HTML date (YYYY-MM-DD) vai teksts no CSDD. Pirmā reģistrācija (agrākā jebkurā valstī), ne Latvijā. */
  firstRegistration: string;
  /** Pirmā reģistrācija Latvijā (īpašnieku vēstures rinda). Nekad neaizpilda `firstRegistration`. */
  firstRegistrationLatvia: string;
  nextInspectionDate: string;
  prevInspectionDate: string;
  engineDisplacementCm3: string;
  enginePowerKw: string;
  fuelType: string;
  emissionStandard: string;
  /** CSDD `TL_VEIDS` / paste „Transportlīdzekļa veids”, bieži ar COC kategoriju iekavās (N1, M1). */
  vehicleType: string;
  grossMassKg: string;
  curbMassKg: string;
  /** CSDD „Sēdvietu skaits”, ja reģistrā vai izdrukā ir zināms. */
  seatCount: string;
  roadTaxEur: string;
  registrationStatus: string;
  opacityCoefficient: string;
  particulateMatter: string;
  /** No CSDD raw — iepriekšējā reģistrācijas valsts. */
  previousRegistrationCountry: string;
  /** Īpašnieku skaits Latvijā (skaitlis no reģistrācijas sadaļas). */
  ownerCountLatvia: string;
  /** VIN no CSDD reģistra (API `VIN`) vai izdrukas; salīdzina ar pasūtījuma VIN. */
  vin: string;
  /** Izlaiduma gads (API `GADS` vai izdrukas „Izlaiduma gads”). */
  modelYear: string;
  /** Krāsa (API `KRASA`). */
  color: string;
  /** Elektromotora jauda kW (API `ELEKTRO_JAUDA`). */
  electricPowerKw: string;
  /** Otrā elektromotora jauda kW (API `ELEKTRO_JAUDA2`). */
  electricPowerKw2: string;
  /** COC kategorija (M1, N1 …; API `COC_KATEGORIJA`). */
  cocCategory: string;
  /** COC tips (API `COC_TIPS`). */
  cocType: string;
  /** Tipa apstiprinājuma numurs (API `COC_TEHN_APST_NUM`). */
  cocApprovalNumber: string;
  /** COC variants (API `COC_VARIANTS`). */
  cocVariant: string;
  /** COC versija (API `COC_VERSIJA`). */
  cocVersion: string;
  /** OCTA polise derīga līdz, ISO (API `POL_BEIGAS`). */
  insuranceValidUntil: string;
  /** Tehnisko apskašu vēsture — parsēts no raw. */
  technicalInspectionHistory: CsddTechnicalInspectionRow[];
  /** Īpašnieku maiņu notikumi Latvijā. */
  ownerRegistrationEvents: CsddOwnerChangeRow[];
  /** „Iepriekšējās apskates dati” admin blokā — avots: „Detalizētais vērtējums” + tehniskie dati. */
  prevInspectionBlock: CsddPreviousInspectionBlock;
  /** Manuālas brīdinājumu rindas — „Iepriekšējās apskates dati”. */
  prevInspectionWarnings: CsddInspectionWarningRow[];
  /** Manuālas brīdinājumu rindas — „Tehnisko apskašu vēsture”. */
  technicalInspectionWarnings: CsddInspectionWarningRow[];
  /** Hronoloģiski sakārtots (jaunākais augšā): Datums | Odometrs | Valsts. */
  mileageHistory: CsddMileageRow[];
  /** Eksperta piezīmes — PDF CSDD apakšsadaļā (kā citiem avotiem). */
  comments: string;
  /** Papildu konteksts tikai AI — nav PDF. */
  aiContextRaw: string;
  /** PDF apstiprinājumi — drukājas kopā ar komentāriem. */
  pdfChecklist?: SourcePdfChecklist;
  photos: SourceBlockPhotoMeta[];
  photoGroups: SourceBlockPhotoGroup[];
  hidePhotoWatermarks?: boolean;
  /**
   * Pēdējā CSDD reģistra (API) atbilde. Ja tā ir, API lauki ir prioritāri:
   * RAW un PDF tos nepārraksta (sk. `lib/csdd-field-lock.ts`).
   */
  registry?: CsddRegistrySnapshot;
  /** API lauki, kuros operators apzināti paturējis citu vērtību (manuāli vai „Pieņemt PDF vērtību”). */
  apiUnlocked?: string[];
  /** RAW/PDF vērtības, kas atšķiras no API (rāda konflikta ikonu). */
  conflicts?: Record<string, CsddFieldConflict>;
  /**
   * Iepriekšējā RAW tehniskie mērījumi (e.csdd «Tehniskie dati» + bremzes), kad RAW aizvietoja cits avots
   * (maksas izziņa / PDF). Sk. `lib/csdd-measurements-carry.ts`.
   */
  measurementsCarry?: CsddMeasurementsCarry;
  /** Tikai PDF brīdī (netiek saglabāts): operators izslēdza «Īpašnieki un nobraukums» (`csdd:ownersHistory`). */
  pdfHideOwnerBlock?: boolean;
};

/** CSDD API atbildes momentuzņēmums (tie paši lauki, ko atgriež `epak.tl_tehn_dati`). */
export type CsddRegistrySnapshot = {
  nr1: string;
  fetchedAt: string;
  data: {
    registrationNumber: string;
    vin: string;
    make: string;
    model: string;
    year: string;
    fuel: string;
    powerKw: string;
    electricPowerKw: string;
    electricPowerKw2: string;
    displacementCm3: string;
    firstRegistrationIso: string;
    color: string;
    vehicleKind: string;
    cocCategory: string;
    cocType: string;
    cocApprovalNumber: string;
    cocVariant: string;
    cocVersion: string;
    grossMassKg: string;
    curbMassKg: string;
    insuranceEndIso: string;
    inspectionValidUntilIso: string;
  };
};

export type CsddFieldConflict = {
  /** Vērtība, ko piedāvāja RAW / PDF (vai kas bija laukā pirms API ielases). */
  value: string;
  source: "raw" | "pdf" | "manual";
};

/** Tehniskie + apskates lauki (secība = Admin / PDF). */
export const CSDD_FORM_STRUCTURED_FIELDS: {
  key: keyof CsddFormFields;
  label: string;
}[] = [
  { key: "makeModel", label: "Marka, modelis:" },
  { key: "vehicleType", label: "Transportlīdzekļa veids:" },
  { key: "registrationNumber", label: "Reģistrācijas numurs:" },
  { key: "vin", label: "VIN:" },
  { key: "modelYear", label: "Izlaiduma gads:" },
  { key: "firstRegistration", label: "Pirmā reģistrācija:" },
  { key: "firstRegistrationLatvia", label: "Pirmā reģistrācija Latvijā:" },
  { key: "nextInspectionDate", label: "Nākamās apskates datums:" },
  { key: "prevInspectionDate", label: "Iepriekšējās apskates datums:" },
  { key: "insuranceValidUntil", label: "OCTA polise derīga līdz:" },
  { key: "color", label: "Krāsa:" },
  { key: "engineDisplacementCm3", label: "Motora tilpums (cm³):" },
  { key: "enginePowerKw", label: "Motora maksimālā jauda (kW):" },
  { key: "electricPowerKw", label: "Elektromotora jauda (kW):" },
  { key: "electricPowerKw2", label: "Otrā elektromotora jauda (kW):" },
  { key: "fuelType", label: "Degvielas veids:" },
  { key: "cocCategory", label: "Kategorija (COC):" },
  { key: "cocType", label: "Tips (COC):" },
  { key: "cocApprovalNumber", label: "Tipa apstiprinājuma numurs:" },
  { key: "cocVariant", label: "Variants (COC):" },
  { key: "cocVersion", label: "Versija (COC):" },
  { key: "emissionStandard", label: "Emisiju standarts:" },
  { key: "grossMassKg", label: "Pilna masa (kg):" },
  { key: "seatCount", label: "Sēdvietu skaits:" },
  { key: "curbMassKg", label: "Pašmasa (kg):" },
  { key: "roadTaxEur", label: "Ekspluatācijas nodoklis (EUR):" },
  { key: "registrationStatus", label: "Reģistrācijas statuss:" },
  { key: "opacityCoefficient", label: "Dūmainības koeficients (m⁻¹):" },
  { key: "particulateMatter", label: "Atgāzu cietās daļiņas:" },
  { key: "previousRegistrationCountry", label: "Iepriekšējās reģistrācijas valsts:" },
  { key: "ownerCountLatvia", label: "Īpašnieku skaits Latvijā:" },
];

/** CSDD tehnisko apskašu vēstures bloka virsraksts (admin + PDF). */
export const CSDD_TECHNICAL_INSPECTION_HISTORY_TITLE = "Tehnisko apskašu vēsture";

/** CSDD „Iepriekšējās apskates dati” (admin + PDF). */
export const CSDD_PREVIOUS_INSPECTION_TITLE = "Iepriekšējās apskates dati";

export type CsddInspectionWarningSeverity = "gray" | "yellow" | "red";

export type CsddInspectionWarningRow = {
  text: string;
  severity: CsddInspectionWarningSeverity;
};

export function emptyCsddInspectionWarningRow(): CsddInspectionWarningRow {
  return { text: "", severity: "yellow" };
}

export function csddInspectionWarningRowHasData(r: CsddInspectionWarningRow): boolean {
  return Boolean(r.text.trim());
}

export function filterCsddInspectionWarnings(rows: CsddInspectionWarningRow[] | undefined): CsddInspectionWarningRow[] {
  return (rows ?? []).filter(csddInspectionWarningRowHasData);
}

/** @deprecated Lietot CSDD_FORM_STRUCTURED_FIELDS */
export const CSDD_FORM_SHORT_FIELDS = CSDD_FORM_STRUCTURED_FIELDS;

export type { TirgusPriceHistoryRow };

/** Tirgus dati — admin un PDF etiķetes (precīzi). */
export type TirgusFormFields = {
  listedForSale: string;
  listingCreated: string;
  priceDrop: string;
  comments: string;
  /** Papildu konteksts tikai AI — nav PDF. */
  aiContextRaw: string;
  /** Adify / sludinājuma cenu vēsture (jaunākais augšā). */
  priceHistory: TirgusPriceHistoryRow[];
  /** Sludinājumā norādītais odometrs (kopējam nobraukuma grafikam). */
  listingMileageOdometer: string;
  /** Odometra datums — SS.LV vienmēr pirmā publicēšana (`listingCreated`). */
  listingMileageDate: string;
  /** Odometra valsts — SS.LV vienmēr Latvija. */
  listingMileageCountry: string;
  photos: SourceBlockPhotoMeta[];
  photoGroups: SourceBlockPhotoGroup[];
  hidePhotoWatermarks?: boolean;
};

export const TIRGUS_LABEL_LISTED = "Auto pārdošanā (dienas):";
export const TIRGUS_LABEL_CREATED = "Izveidots:";
export const TIRGUS_LABEL_PRICE_DROP = "Cenas izmaiņas (eiro):";
export const TIRGUS_LABEL_LISTING_ODOMETER = "Odometrs, km:";
export const TIRGUS_LABEL_LISTING_ODO_DATE = "Datums";
export const TIRGUS_LABEL_LISTING_ODO_COUNTRY = "Valsts";
/** Senā atsauce; jaunajā UI izmanto LISTING_ANALYSIS_COMMENT_LABEL. */
export const TIRGUS_LABEL_COMMENTS = "Komentāri:";

export function emptyTirgusFields(): TirgusFormFields {
  return {
    listedForSale: "",
    listingCreated: "",
    priceDrop: "",
    comments: "",
    aiContextRaw: "",
    priceHistory: [],
    listingMileageOdometer: "",
    listingMileageDate: "",
    listingMileageCountry: "",
    photos: [],
    photoGroups: [],
    hidePhotoWatermarks: false,
  };
}

export function tirgusPriceHistoryHasRows(rows: TirgusPriceHistoryRow[] | null | undefined): boolean {
  return (rows ?? []).some((r) => Number.isFinite(r?.price) && Boolean(r?.date?.trim()));
}

export function parseTirgusPriceHistoryRaw(raw: unknown): TirgusPriceHistoryRow[] {
  if (!Array.isArray(raw)) return [];
  const out: TirgusPriceHistoryRow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const price = typeof o.price === "number" && Number.isFinite(o.price) ? o.price : Number(o.price);
    const date = String(o.date ?? "").trim();
    if (!date || !Number.isFinite(price)) continue;
    const mileage =
      typeof o.mileage === "number" && Number.isFinite(o.mileage) ? o.mileage : o.mileage == null ? null : Number(o.mileage);
    const year =
      typeof o.year === "number" && Number.isFinite(o.year) ? o.year : o.year == null ? null : Number(o.year);
    const delta = typeof o.delta === "number" && Number.isFinite(o.delta) ? o.delta : Number(o.delta) || 0;
    out.push({
      date: date.slice(0, 32),
      price,
      mileage: mileage != null && Number.isFinite(mileage) ? mileage : null,
      year: year != null && Number.isFinite(year) ? year : null,
      delta,
    });
    if (out.length >= 80) break;
  }
  return out;
}

export function tirgusFormHasContent(f: TirgusFormFields | null | undefined): boolean {
  if (!f) return false;
  return (
    wsStr(f.listedForSale).trim().length > 0 ||
    wsStr(f.listingCreated).trim().length > 0 ||
    wsStr(f.priceDrop).trim().length > 0 ||
    wsStr(f.comments).trim().length > 0 ||
    wsStr(f.listingMileageOdometer).trim().length > 0 ||
    wsStr(f.listingMileageDate).trim().length > 0 ||
    wsStr(f.listingMileageCountry).trim().length > 0 ||
    tirgusPriceHistoryHasRows(f.priceHistory) ||
    sourceBlockPhotosHaveContent(f)
  );
}

export function tirgusFormToPlainText(f: TirgusFormFields): string {
  const lines: string[] = [];
  if (f.listedForSale.trim()) lines.push(`${TIRGUS_LABEL_LISTED} ${f.listedForSale.trim()}`);
  if (f.listingCreated.trim()) lines.push(`${TIRGUS_LABEL_CREATED} ${f.listingCreated.trim()}`);
  if (f.priceDrop.trim()) lines.push(`${TIRGUS_LABEL_PRICE_DROP} ${f.priceDrop.trim()}`);
  if (f.listingMileageOdometer.trim()) {
    lines.push(
      [
        TIRGUS_LABEL_LISTING_ODOMETER,
        f.listingMileageOdometer.trim(),
        f.listingMileageDate.trim(),
        f.listingMileageCountry.trim(),
      ]
        .filter(Boolean)
        .join(" "),
    );
  }
  if (tirgusPriceHistoryHasRows(f.priceHistory)) {
    lines.push("Cenas izmaiņas šajā sludinājumā:");
    for (const row of f.priceHistory) {
      const delta = formatAdifyDeltaLabel(row.delta);
      lines.push(
        [formatAdifyPriceLabel(row.price) + (delta ? ` ${delta}` : ""), row.date, row.mileage ? `${row.mileage} km` : ""].filter(Boolean).join(" · "),
      );
    }
  }
  if (f.comments.trim()) {
    lines.push(`${LISTING_ANALYSIS_COMMENT_LABEL}\n${f.comments.trim()}`);
  }
  return lines.join("\n");
}

export function emptyCsddFields(): CsddFormFields {
  return {
    rawUnprocessedData: "",
    makeModel: "",
    registrationNumber: "",
    firstRegistration: "",
    firstRegistrationLatvia: "",
    nextInspectionDate: "",
    prevInspectionDate: "",
    engineDisplacementCm3: "",
    enginePowerKw: "",
    fuelType: "",
    emissionStandard: "",
    vehicleType: "",
    grossMassKg: "",
    curbMassKg: "",
    seatCount: "",
    roadTaxEur: "",
    registrationStatus: "",
    opacityCoefficient: "",
    particulateMatter: "",
    previousRegistrationCountry: "",
    ownerCountLatvia: "",
    vin: "",
    modelYear: "",
    color: "",
    electricPowerKw: "",
    electricPowerKw2: "",
    cocCategory: "",
    cocType: "",
    cocApprovalNumber: "",
    cocVariant: "",
    cocVersion: "",
    insuranceValidUntil: "",
    technicalInspectionHistory: [],
    ownerRegistrationEvents: [],
    prevInspectionBlock: emptyCsddPreviousInspectionBlock(),
    prevInspectionWarnings: [],
    technicalInspectionWarnings: [],
    mileageHistory: [],
    comments: "",
    aiContextRaw: "",
    pdfChecklist: undefined,
    photos: [],
    photoGroups: [],
    hidePhotoWatermarks: false,
  };
}

/** Automātiski piešķirama tikai no „Nobraukuma vēsture LV” parsera — nav noklusējuma tukšiem laukiem. */
export const CSDD_MILEAGE_COUNTRY_LV = "Latvija";

/** Tukšai valstij PDF/admin lasītajā skatā (datu laukā glabājas ""). */
export { CSDD_MILEAGE_COUNTRY_UNKNOWN_LABEL };

/** Vienotās tabulas virsraksts (admin + PDF). */
export const CSDD_MILEAGE_UNIFIED_TITLE = "NOBRAUKUMA VĒSTURE";

/** AutoDNA / CarVertical — negadījumu apakšsekcija (saskaņots ar LTAB loģiku). */
export const NEGADIJUMU_VESTURE_TITLE = "BOJĀJUMU VĒSTURE";

/** tjekbil / mnt / car.info — reģistra notikumi ar datumu un nobraukumu (PDF vēstures kopsavilkums). */
export const VIN_REGISTRY_TIMELINE_TITLE = "REĢISTRA HRONOLOĢIJA";

/**
 * Nobraukuma tabulu kolonnu semantika: «Datums», «Odometrs (km)», «Valsts».
 * Vienoti visiem avotu blokiem ar šo tabulu (CSDD, AUTO RECORDS, AutoDNA, CarVertical).
 * Lieto `data-provin-field` + `data-provin-block` + `data-row-index` (un zem `data-provin-mileage-table`).
 */
export const PROVIN_MILEAGE_TABLE_FIELD = {
  datums: "nobraukuma_vesture_datums",
  odometrsKm: "nobraukuma_vesture_odometrs",
  valsts: "nobraukuma_vesture_valsts",
} as const;

/** Nobraukuma tabulas konteinera `data-provin-mileage-table` vērtība (DOM atlasei). */
export const PROVIN_MILEAGE_TABLE_DOM_KIND = "nobraukuma_vesture";

/** AutoDNA / CarVertical — visi lauki (ieskaitot nobraukumu un negadījumus). */
export const PROVIN_VENDOR_FIELD = {
  nobraukumaDatums: PROVIN_MILEAGE_TABLE_FIELD.datums,
  nobraukumaOdometrs: PROVIN_MILEAGE_TABLE_FIELD.odometrsKm,
  nobraukumaValsts: PROVIN_MILEAGE_TABLE_FIELD.valsts,
  negadijumuSkaits: "negadijumu_skaits",
  csngDatums: "csng_datums",
  zaudejumuSumma: "zaudejumu_summa",
} as const;

export function emptyCsddMileageRow(): CsddMileageRow {
  return { date: "", odometer: "", country: "" };
}

export function csddMileageRowHasData(r: CsddMileageRow): boolean {
  return Boolean(r.date.trim() || r.odometer.trim());
}

/** Odometrs no ielīmēta teksta — noņem atstarpes, „km”, atstāj ciparus. */
export function normalizeOdometerFromPaste(raw: string): string {
  const t = raw.replace(/\s+/g, " ").trim().replace(/\s*km\s*$/i, "").trim();
  const digits = t.replace(/[^\d]/g, "");
  return digits || t;
}

/** Jaunākie augšā (dilstošā secībā pēc datuma). */
export function sortMileageHistoryDescending(rows: CsddMileageRow[]): CsddMileageRow[] {
  return [...rows].sort((a, b) => mileageDateSortKey(b.date) - mileageDateSortKey(a.date));
}

/** No masīva gala saglabā tukšas melnraksta rindas (admin „+ Rinda”; `mergeSourceBlocksWithDefaults`). */
function splitTrailingEmptyBy<T>(rows: T[], hasData: (r: T) => boolean): { head: T[]; trailing: T[] } {
  let end = rows.length;
  while (end > 0 && !hasData(rows[end - 1]!)) end--;
  return { head: rows.slice(0, end), trailing: rows.slice(end) };
}

/**
 * Viena hronoloģiska vēsture: apvieno LV + ārvalstu masīvus.
 * 1) Ja vienāds datums+odometrs vairākos ierakstos → saglabā to ar **konkrētu valsti**, nevis „Latvija”, ja tāda ir.
 * 2) Pēc tam precīzi dublikāti (datums+odometrs+valsts) tiek noņemti.
 * 3) Vienmērīgi tukšās rindas masīva **galā** paliek (rediģēšanai), nevis tiek atmestas.
 */
export function finalizeMileageHistory(rows: CsddMileageRow[]): CsddMileageRow[] {
  const { head, trailing } = splitTrailingEmptyBy(rows, csddMileageRowHasData);
  const withData = head.filter(csddMileageRowHasData);
  if (withData.length === 0) return trailing;
  const merged = mergeDuplicateDateKmPreferNonLv(withData);
  const seen = new Set<string>();
  const deduped: CsddMileageRow[] = [];
  for (const r of merged) {
    const k = mileageDedupKey(r);
    if (seen.has(k)) continue;
    seen.add(k);
    deduped.push(r);
  }
  return [...sortMileageHistoryDescending(deduped), ...trailing];
}

/** Atslēga: datums + odometrs (bez valsts) — saplūdināšanai, ja abi bloki dod vienu un to pašu dienu/km. */
function mileageDedupKeyDateKm(r: CsddMileageRow): string {
  const ts = mileageDateSortKey(r.date);
  const km = normalizeOdometerFromPaste(r.odometer);
  if (ts !== 0) return `${ts}|${km}`;
  return `0|${r.date.trim().replace(/\s+/g, "")}|${km}`;
}

function mergeDuplicateDateKmPreferNonLv(rows: CsddMileageRow[]): CsddMileageRow[] {
  const map = new Map<string, CsddMileageRow[]>();
  for (const r of rows) {
    const k = mileageDedupKeyDateKm(r);
    const arr = map.get(k) ?? [];
    arr.push(r);
    map.set(k, arr);
  }
  const out: CsddMileageRow[] = [];
  for (const group of map.values()) {
    if (group.length === 1) {
      out.push(group[0]!);
      continue;
    }
    const specific = group.find(
      (r) => r.country.trim() && r.country.trim() !== CSDD_MILEAGE_COUNTRY_LV,
    );
    if (specific) out.push(specific);
    else out.push(group[0]!);
  }
  return out;
}

/** Unikālā atslēga: datums + odometrs + valsts. */
function mileageDedupKey(r: CsddMileageRow): string {
  const ts = mileageDateSortKey(r.date);
  const km = normalizeOdometerFromPaste(r.odometer);
  const c = r.country.trim();
  if (ts !== 0) return `${ts}|${km}|${c}`;
  return `0|${r.date.trim().replace(/\s+/g, "")}|${km}|${c}`;
}

function mileageDateSortKey(s: string): number {
  return parseDotOrIsoDateToMs(s);
}

/** Strukturētie lauki PDF atskaitei (bez raw). */
export function csddFormHasContent(f: CsddFormFields): boolean {
  return (
    CSDD_FORM_STRUCTURED_FIELDS.some(({ key }) => wsStr(f[key]).trim().length > 0) ||
    (f.mileageHistory ?? []).some(csddMileageRowHasData) ||
    (f.technicalInspectionHistory ?? []).some((r) => r.date.trim()) ||
    (f.ownerRegistrationEvents ?? []).some((r) => r.date.trim() || r.label.trim()) ||
    previousInspectionBlockHasData(f.prevInspectionBlock) ||
    wsStr(f.comments).trim().length > 0 ||
    sourcePdfChecklistHasAny(f.pdfChecklist) ||
    sourceBlockPhotosHaveContent(f)
  );
}

/** Teksts km/VIN heuristiku (`extractKmCandidates`, u.c.) — ietver arī raw. */
export function csddFormToPlainText(f: CsddFormFields): string {
  const lines: string[] = [];
  // 23.12: augšējie mērījumu lauki ir bez datuma - AI dūmainību no iepriekšējās apskates pierakstīja pēdējai.
  const emissions = datedTopEmissions(f);
  for (const { key, label } of CSDD_FORM_STRUCTURED_FIELDS) {
    if (key === "opacityCoefficient" || key === "particulateMatter") {
      const e = key === "opacityCoefficient" ? emissions.smoke : emissions.particles;
      if (e) lines.push(`${label} ${e.value}${e.date ? ` (apskate ${e.date}${e.isLast ? "" : ", NE pēdējā apskate"})` : ""}`);
      continue;
    }
    const v = String((f[key] as string | undefined) ?? "").trim();
    if (v) lines.push(`${label} ${v}`);
  }
  const mh = (f.mileageHistory ?? []).filter(csddMileageRowHasData);
  if (mh.length > 0) {
    lines.push(CSDD_MILEAGE_UNIFIED_TITLE);
    for (const row of mh) {
      lines.push(
        [row.date, row.odometer, row.country]
          .map((c) => c.replace(/\s+/g, " ").trim())
          .join("\t"),
      );
    }
  }
  const prev = f.prevInspectionBlock;
  if (previousInspectionBlockHasData(prev)) {
    lines.push(CSDD_PREVIOUS_INSPECTION_TITLE);
    if (prev.inspectionDateText.trim()) lines.push(`Apskates datums: ${prev.inspectionDateText.trim()}`);
    if (prev.inspectionType.trim()) lines.push(`Pārbaudes veids: ${prev.inspectionType.trim()}`);
    if (prev.odometer.trim()) lines.push(`Odometra rādījums: ${prev.odometer.trim()}`);
    if (prev.ratingLabel.trim()) lines.push(`Novērtējums: ${prev.ratingLabel.trim()}`);
    const prevEmissions = resolveInspectionEmissions(prev);
    if (prevEmissions.smokeCoefficient) lines.push(`Dūmainības koeficients: ${prevEmissions.smokeCoefficient}`);
    if (prevEmissions.particleNumber) lines.push(`Atgāzu cietās daļiņas: ${prevEmissions.particleNumber}`);
    if (prev.notes.trim()) lines.push(`Piezīmes: ${prev.notes.trim()}`);
    for (const d of prev.defects ?? []) {
      if (!d.code.trim() && !d.description.trim()) continue;
      lines.push(`${d.code}\t${d.rating}\t${d.description}`.trim());
    }
  }
  const ta = (f.technicalInspectionHistory ?? []).filter((r) => r.date.trim());
  if (ta.length > 0) {
    lines.push(CSDD_TECHNICAL_INSPECTION_HISTORY_TITLE);
    for (const row of ta) {
      lines.push(
        [row.date, row.inspectionType, row.ratingLabel ? `Novērtējums ${row.ratingLabel}` : ""]
          .filter(Boolean)
          .join(" · "),
      );
      const rowEmissions = resolveInspectionEmissions(row);
      if (rowEmissions.smokeCoefficient) lines.push(`Dūmainības koeficients: ${rowEmissions.smokeCoefficient}`);
      if (rowEmissions.particleNumber) lines.push(`Atgāzu cietās daļiņas: ${rowEmissions.particleNumber}`);
      if (row.notes.trim()) lines.push(`Piezīmes: ${row.notes.trim()}`);
      for (const d of row.defects ?? []) {
        if (!d.code.trim() && !d.description.trim()) continue;
        lines.push(`${d.code}\t${d.rating}\t${d.description}`.trim());
      }
    }
  }
  const owners = (f.ownerRegistrationEvents ?? []).filter((r) => r.date.trim() || r.label.trim());
  if (owners.length > 0) {
    lines.push("Īpašnieku maiņas Latvijā:");
    for (const row of owners) {
      lines.push(`${row.date} - ${row.label}`);
    }
  }
  const checklistTxt = formatSourcePdfChecklistForPdf(f.pdfChecklist);
  if (checklistTxt) lines.push(checklistTxt);
  if ((f.comments ?? "").trim()) {
    lines.push(`${LISTING_ANALYSIS_COMMENT_LABEL}\n${(f.comments ?? "").trim()}`);
  }
  if ((f.rawUnprocessedData ?? "").trim()) lines.push((f.rawUnprocessedData ?? "").trim());
  return lines.join("\n");
}

/** PROVIN SELECT PDF — strukturētie CSDD lauki bez `rawUnprocessedData`. */
export function csddFormToConsultationPdfStructuredText(f: CsddFormFields): string {
  const lines: string[] = [];
  for (const { key, label } of CSDD_FORM_STRUCTURED_FIELDS) {
    const v = (f[key] as string).trim();
    if (v) lines.push(`${label} ${v}`);
  }
  const mh = f.mileageHistory.filter(csddMileageRowHasData);
  if (mh.length > 0) {
    lines.push(CSDD_MILEAGE_UNIFIED_TITLE);
    for (const row of mh) {
      lines.push(
        [row.date, row.odometer, row.country]
          .map((c) => c.replace(/\s+/g, " ").trim())
          .join("\t"),
      );
    }
  }
  const checklistTxt = formatSourcePdfChecklistForPdf(f.pdfChecklist);
  if (checklistTxt) lines.push(checklistTxt);
  return lines.join("\n");
}

export type SourceDataRow = {
  date: string;
  km: string;
  amount: string;
};

export type StandardSourceBlockState = {
  rows: SourceDataRow[];
  comments: string;
};

/** Oficiālā dīlera dati — ielīmēts RAW + parsētā servisa vēsture (PDF: tabula bez raw). */
export type AutoRecordsBlockState = {
  rawUnprocessedData: string;
  serviceHistory: AutoRecordsServiceRow[];
  /**
   * Servisa / remontu tabula: datums + odometrs + veiktie darbi.
   * Copilot to aizpilda no PDF; operators var labot kā nobraukuma tabulu.
   */
  serviceWorks: AutoRecordsServiceWorkRow[];
  /** Strukturētie Outvin API dati (legacy; UI netiek rādīts). */
  outvin?: OutvinDataBundle;
  /** Oficiālā dīlera atskaite — transporta info (VIN, tips u.c.), negadījumi, nozagts, komplektācija. */
  outvinReport?: OutvinDealerReport;
  /** Kā citiem avotiem — piezīmes zem tabulas. */
  comments: string;
  /**
   * Servisa / apkopes vēstures faktu saraksts (datums + odometrs + darbi).
   * Admin lauks „Servisa vēsture”; Copilot aizpilda no AutoDNA u.c. PDF.
   */
  serviceHistoryNotes: string;
  /**
   * Eļļas maiņas intervālu analīze (cik bieži mainīta, nobīdes no OEM).
   * Admin lauks „Eļļas maiņas intervāli”; AI rēķina no visiem avotiem.
   */
  oilChangeIntervalNotes: string;
  /** Strukturēts intervālu grafiks (tabula + OEM); ja nav, rindas no servisa tabulas. */
  oilIntervalChart?: import("@/lib/oil-change-interval-chart").OilIntervalChartState;
  /** Fotogrāfiju vizuālie pierādījumi — PDF režģī (kā Sludinājuma analīzē). */
  photos: AutoRecordsPhotoMeta[];
  /** Fotogrāfiju grupas ar manuāli ievadāmiem virsrakstiem. */
  photoGroups: AutoRecordsPhotoGroup[];
  hidePhotoWatermarks?: boolean;
  /** Papildu konteksts tikai AI — nav PDF. */
  aiContextRaw: string;
  pdfChecklist?: SourcePdfChecklist;
  /** OneAuto API ielādes metadati (produkti, raw rezultāti). Nav atsevišķa PDF sadaļa. */
  oneautoIngest?: AutoRecordsOneautoIngest;
  /** Speckr Tesla VIN specs — tikai manuāla maksas ielāde admin blokā. */
  speckrSnapshot?: import("@/lib/speckr-order").SpeckrOrderSnapshot;
  /** Dīlera atskaites foto: atsauces uz pasūtījuma galeriju bildēm (Blur / Titulbilde / Sūtīt klientam). */
  dealerPhotos?: import("@/lib/dealer-photos").DealerPhotosState;
  /**
   * 03.12: admina manuālā «Komplektācija» izcelšana (zvaigzne) - `equipmentHighlightKey(kods, apraksts)` -> «on» / «off».
   * Pārraksta automātisko svarīgāko opciju izvēli PDF (lib/pdf-equipment-groups.ts).
   */
  equipmentHighlights?: import("@/lib/pdf-equipment-groups").EquipmentHighlightMap;
  /** 22.12: aprīkojuma nosaukumu tulkojumi šim PDF (no keša / AI). Tikai PDF ievadē - melnrakstā nesaglabā. */
  equipmentTranslations?: Record<string, string>;
};

export type { OutvinDataBundle } from "@/lib/outvin-data-bundle";

/** LTAB / OCTA — viena negadījuma rinda (horizontāli). */
export type LtabIncidentRow = {
  incidentNo: string;
  csngDate: string;
  lossAmount: string;
};

export type LtabBlockState = {
  rows: LtabIncidentRow[];
  comments: string;
  /** PDF importa RAW (tikai admin; nav obligāti klienta PDF). */
  pdfImportRaw?: string;
  /** Papildu konteksts tikai AI — nav PDF. */
  aiContextRaw: string;
  /** LTAB OCTA izziņas strukturētā kopija (galvene + CSNg tabula). */
  certificate?: LtabCertificate;
  photos: SourceBlockPhotoMeta[];
  photoGroups: SourceBlockPhotoGroup[];
  hidePhotoWatermarks?: boolean;
};

/** AutoDNA / CarVertical — nobraukums (kā AUTO RECORDS) + negadījumi (kā LTAB). */
export type VendorAvotuBlockState = {
  serviceHistory: AutoRecordsServiceRow[];
  incidents: LtabIncidentRow[];
  comments: string;
  /** CarVertical odometra žurnāla RAW (tikai admin; nav obligāti PDF). */
  mileagePasteRaw?: string;
  /** CarVertical — transportlīdzekļa ierakstu laikposms. */
  vehicleHistoryTimeline?: CarVerticalTimelineRow[];
  /** CarVertical — bojājumu detaļas (PDF grafiks + admin). */
  damageDetails?: CarVerticalDamageDetailRow[];
  pdfChecklist?: SourcePdfChecklist;
  /** AutoDNA «Iepriekšējie meklējumi» (IP maskēts, karte no PDF) - klienta PDF kartīte. */
  previousSearches?: AutodnaPreviousSearch[];
  /** Papildu konteksts tikai AI — nav PDF. */
  aiContextRaw: string;
  photos: SourceBlockPhotoMeta[];
  photoGroups: SourceBlockPhotoGroup[];
  hidePhotoWatermarks?: boolean;
};

/** Publiskā reģistra nobraukuma rinda: datums + km + valsts (+ ieraksta izcelsme avotā). */
export type VinRegistryMileageRow = {
  date: string;
  odometer: string;
  country: string;
  origin: string;
};

/** Publiskā reģistra negadījums: datums + summa (ja pieejama) + valsts. */
export type VinRegistryIncidentRow = {
  date: string;
  amount: string;
  country: string;
  note: string;
};

/** Publiskā reģistra hronoloģijas rinda: datums + notikums (+ km, ja ir). */
export type VinRegistryTimelineRow = {
  date: string;
  odometer: string;
  country: string;
  event: string;
};

/**
 * tjekbil.dk / mnt.ee / lkf.ee / car.info — vienota struktūra ar automātisko ielādi pēc VIN.
 * Nobraukums, hronoloģija un īsie fakti nonāk klienta PDF (vēstures kopsavilkums).
 */
export type VinRegistryBlockState = {
  mileage: VinRegistryMileageRow[];
  incidents: VinRegistryIncidentRow[];
  /** Visas reģistra darbības pa datumiem (īpašnieki, apskates, līzings, apdrošināšana). */
  timeline: VinRegistryTimelineRow[];
  /** Īpašnieku skaits un reģistrācijas darbību apkopojums. */
  ownersSummary: string;
  /** TAXI, īre bez vadītāja, autoskola, līzings u.tml. ieraksti. */
  statusRecords: string;
  /** Neapstrādātie dati avota valodā (JSON / lapas teksts / ielīmētais šablons). */
  rawUnprocessedData: string;
  /** Piezīmes: automātiski atrastās anomālijas, brīdinājumi, sarkanie karogi. */
  autoNotes: string;
  comments: string;
  /** Papildu konteksts tikai AI. */
  aiContextRaw: string;
  /** Pēdējās automātiskās ielādes laiks (ISO) un avota atbildes statuss. */
  fetchedAt?: string;
  fetchMessage?: string;
  /**
   * 03.12: automātikas ierakstīto lauku nospiedumi (lauks -> īss hash). Ja lauka vērtība vairs neatbilst
   * nospiedumam, to ir labojis operators - avota «Pārskenēt» to nepārraksta.
   */
  autoFingerprint?: Partial<Record<VinRegistryAutoField, string>>;
  /** Pēdējā bloka atjaunošana pēc avota «Pārskenēt» (ISO). */
  refreshedAt?: string;
  /** Lauki, ko pēdējā atjaunošana atstāja, jo tos bija labojis operators. */
  refreshKeptFields?: VinRegistryAutoField[];
  photos: SourceBlockPhotoMeta[];
  photoGroups: SourceBlockPhotoGroup[];
  hidePhotoWatermarks?: boolean;
};

/** Reģistra bloka lauki, ko aizpilda automātika (avota ielase). Pārējie (komentārs, AI, foto) ir operatora. */
export const VIN_REGISTRY_AUTO_FIELDS = [
  "mileage",
  "incidents",
  "timeline",
  "ownersSummary",
  "statusRecords",
  "rawUnprocessedData",
  "autoNotes",
] as const;
export type VinRegistryAutoField = (typeof VIN_REGISTRY_AUTO_FIELDS)[number];

function parseVinRegistryAutoFingerprint(raw: unknown): Partial<Record<VinRegistryAutoField, string>> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const out: Partial<Record<VinRegistryAutoField, string>> = {};
  for (const k of VIN_REGISTRY_AUTO_FIELDS) {
    const v = o[k];
    if (typeof v === "string" && /^[0-9a-z]{1,16}$/.test(v)) out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

function parseVinRegistryKeptFields(raw: unknown): VinRegistryAutoField[] {
  if (!Array.isArray(raw)) return [];
  return VIN_REGISTRY_AUTO_FIELDS.filter((k) => raw.includes(k));
}

/** Viens papildu avots „Citi avoti” — struktūra kā AutoDNA / CarVertical + RAW žurnāls. */
export type CitiAvotiSectionState = VendorAvotuBlockState & {
  /** Neapstrādātie / iekopētie dati no avota (admin žurnāls). */
  rawUnprocessedData?: string;
  /** Opc. nosaukums (PDF / tabulas avota kolonnā). */
  label?: string;
  /**
   * Stabils sadaļas id lauku PDF ķekšiem (`citi_avoti.<id>:…`, 02.12). Vecām sadaļām nav - tad ķekšu atslēga
   * ir sadaļas numurs; dzēšot sadaļu, atlikušajām numurs tiek iesaldēts kā id (`freezeCitiSectionPdfIds`).
   */
  pdfId?: string;
};

/** Citi avoti — vairākas identiskas avotu sekcijas. */
export type CitiAvotiBlockState = {
  sections: CitiAvotiSectionState[];
};

/** Sludinājuma analīze — brīvā teksta lauki; iekopētais apraksts netiek drukāts PDF (tikai pārdošanas konteksts). */
export type ListingAnalysisBlockState = {
  sellerPortrait: string;
  photoAnalysis: string;
  /** Fotogrāfiju vizuālie pierādījumi — PDF režģī zem „Fotogrāfiju analīze”. */
  photos: ListingAnalysisPhotoMeta[];
  /** Fotogrāfiju grupas ar manuāli ievadāmiem virsrakstiem (datums, avots u.c.). */
  photoGroups: ListingAnalysisPhotoGroup[];
  hidePhotoWatermarks?: boolean;
  /**
   * PDF augšas bilde uzreiz zem baneriem.
   * `null` nozīmē, ka operators to noņēma (merge nedrīkst atjaunot veco).
   */
  coverPhoto?: ListingCoverPhotoMeta | null;
  /** Papildus pārdevēja / uzņēmuma nosaukums — admin + AI meklēšanai; nav PDF. */
  extraSellerName: string;
  /** Iekopēts neapstrādāts sludinājuma teksts — tikai adminā, nav PDF. */
  listingPasteRaw: string;
  /** Eksperta / AI sagatavots konteksts — PDF. */
  listingSalesContext: string;
  /** Papildu konteksts tikai AI — nav PDF. */
  aiContextRaw: string;
  /**
   * 31.12 (Nils): pārdevēja iesniegtie ieraksti (servisa grāmatiņas foto, rēķini) - oficiāli nepierādīti. PDF pelēki un
   * tikai salīdzināšanai; nobraukuma aprēķinos, kritumos, laika joslā un «Servisa vēsture» tie neskaitās.
   * Lauka nav, ja sadaļa nav lietota (vecs pārlūks nedrīkst to klusi nodzēst - sk. pickRicherListingAnalysisBlock).
   */
  sellerRecords?: SellerRecordRow[];
  /** Secinājumi par pārdevēja ierakstiem - PDF zem tabulas. */
  sellerRecordsNote?: string;
};

export type SellerRecordRow = { date: string; odometer: string; country: string; works: string };

export function emptySellerRecordRow(): SellerRecordRow {
  return { date: "", odometer: "", country: "", works: "" };
}

export function sellerRecordRowHasData(r: SellerRecordRow | null | undefined): boolean {
  return Boolean(r && (r.date.trim() || r.odometer.trim() || r.works.trim()));
}

function sellerRecordFields(raw: { sellerRecords?: unknown; sellerRecordsNote?: unknown } | null | undefined): Pick<
  ListingAnalysisBlockState,
  "sellerRecords" | "sellerRecordsNote"
> {
  const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
  return {
    ...(Array.isArray(raw?.sellerRecords)
      ? {
          sellerRecords: raw.sellerRecords.slice(0, 100).map((x) => {
            const r = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
            return { date: clip(r.date, 40), odometer: clip(r.odometer, 40), country: clip(r.country, 80), works: clip(r.works, 1000) };
          }),
        }
      : {}),
    ...(typeof raw?.sellerRecordsNote === "string" ? { sellerRecordsNote: clip(raw.sellerRecordsNote, 50_000) } : {}),
  };
}

/** Pārdevēja iesniegto datu atruna - PDF un adminā. */
export const SELLER_RECORDS_NOTE_LV =
  "Datus iesniedza automašīnas pārdevējs. Tie nav oficiāli apstiprināti un ir izmantoti tikai datu salīdzināšanai.";
export const SELLER_RECORDS_AI_NOTE =
  "PĀRDEVĒJA IESNIEGTI DATI, oficiāli NEAPSTIPRINĀTI. Lietot tikai salīdzināšanai ar oficiālajiem avotiem. Nerakstīt kā pierādītu faktu, bet «pēc pārdevēja iesniegtajiem dokumentiem ...».";

/**
 * CARFAX - patstāvīgs avota bloks (Nila norādījums 25.11: nav AutoDNA / CarVertical daļa).
 * Galvenais ir strukturētā atskaite (`report`), ko aizpilda PDF parsētājs vai nākotnes automātika
 * (sk. `lib/carfax-report.ts`). Rindas (`serviceHistory`, `incidents`, `vehicleHistoryTimeline`,
 * `damageDetails`) ir atvasinātas no `report` un nonāk kopējās nobraukuma / negadījumu / laikjoslas
 * tabulās ar avotu «CARFAX». Lauku nosaukumi sakrīt ar #1204 saglabāto formu - vecie dati lasās bez
 * pārrakstīšanas (sk. `parseCarfaxBlockRaw`).
 */
export type CarfaxBlockState = {
  report?: CarfaxReport;
  /** CARFAX ASV (carfax.com) atskaite - glabā atsevišķi, lai neaizstātu CARFAX Europe `report`. */
  usReport?: CarfaxReport;
  /** Pēdējais «Pirkt CARFAX» klikšķis - pasta ielase zina, kuram pasūtījumam gaidīt PDF. */
  purchase?: CarfaxPurchaseRequest;
  serviceHistory: AutoRecordsServiceRow[];
  incidents: LtabIncidentRow[];
  vehicleHistoryTimeline?: CarVerticalTimelineRow[];
  damageDetails?: CarVerticalDamageDetailRow[];
  comments: string;
  /** Papildu konteksts tikai AI - nav PDF. */
  aiContextRaw: string;
  photos: SourceBlockPhotoMeta[];
  photoGroups: SourceBlockPhotoGroup[];
  hidePhotoWatermarks?: boolean;
};

export type WorkspaceSourceBlocks = {
  csdd: CsddFormFields;
  tirgus: TirgusFormFields;
  autodna: VendorAvotuBlockState;
  carvertical: VendorAvotuBlockState;
  carfax: CarfaxBlockState;
  auto_records: AutoRecordsBlockState;
  oneauto: OneautoBlockState;
  cc_vin: CcVinBlockState;
  asv: AsvBlockState;
  tjekbil: VinRegistryBlockState;
  finnik: VinRegistryBlockState;
  mnt_ee: VinRegistryBlockState;
  lkf_ee: VinRegistryBlockState;
  carinfo: VinRegistryBlockState;
  traficom_fi: VinRegistryBlockState;
  ltab: LtabBlockState;
  citi_avoti: CitiAvotiBlockState;
  listing_analysis: ListingAnalysisBlockState;
};

export function emptyDataRow(): SourceDataRow {
  return { date: "", km: "", amount: "" };
}

export function emptyStandardBlock(): StandardSourceBlockState {
  return { rows: [emptyDataRow()], comments: "" };
}

export function emptyAutoRecordsServiceRow(): AutoRecordsServiceRow {
  return { date: "", odometer: "", country: "" };
}

export function emptyAutoRecordsBlock(): AutoRecordsBlockState {
  return {
    rawUnprocessedData: "",
    serviceHistory: [emptyAutoRecordsServiceRow()],
    serviceWorks: [emptyAutoRecordsServiceWorkRow()],
    comments: "",
    serviceHistoryNotes: "",
    oilChangeIntervalNotes: "",
    photos: [],
    photoGroups: [],
    hidePhotoWatermarks: false,
    aiContextRaw: "",
    oneautoIngest: emptyOneautoIngest(),
  };
}

export function emptyLtabRow(): LtabIncidentRow {
  return { incidentNo: "", csngDate: "", lossAmount: "" };
}

export function emptyLtabBlock(): LtabBlockState {
  return {
    rows: [emptyLtabRow()],
    comments: "",
    pdfImportRaw: "",
    aiContextRaw: "",
    photos: [],
    photoGroups: [],
    hidePhotoWatermarks: false,
  };
}

export function emptyCarfaxBlock(): CarfaxBlockState {
  return {
    serviceHistory: [],
    incidents: [],
    comments: "",
    aiContextRaw: "",
    photos: [],
    photoGroups: [],
    hidePhotoWatermarks: false,
  };
}

export function emptyVendorAvotuBlock(): VendorAvotuBlockState {
  return {
    serviceHistory: [emptyAutoRecordsServiceRow()],
    incidents: [emptyLtabRow()],
    comments: "",
    aiContextRaw: "",
    photos: [],
    photoGroups: [],
    hidePhotoWatermarks: false,
  };
}

/** Droša normalizācija — null / daļējs JSON neizraisa `.map()` / `.trim()` kļūdas. */
export function coerceVendorAvotuBlock(b: unknown): VendorAvotuBlockState {
  if (!b || typeof b !== "object") return emptyVendorAvotuBlock();
  return repairVendorBlock(b as VendorAvotuBlockState);
}

export function emptyVinRegistryMileageRow(): VinRegistryMileageRow {
  return { date: "", odometer: "", country: "", origin: "" };
}

export function emptyVinRegistryIncidentRow(): VinRegistryIncidentRow {
  return { date: "", amount: "", country: "", note: "" };
}

export function emptyVinRegistryTimelineRow(): VinRegistryTimelineRow {
  return { date: "", odometer: "", country: "", event: "" };
}

export function emptyVinRegistryBlock(): VinRegistryBlockState {
  return {
    mileage: [emptyVinRegistryMileageRow()],
    incidents: [emptyVinRegistryIncidentRow()],
    timeline: [emptyVinRegistryTimelineRow()],
    ownersSummary: "",
    statusRecords: "",
    rawUnprocessedData: "",
    autoNotes: "",
    comments: "",
    aiContextRaw: "",
    photos: [],
    photoGroups: [],
    hidePhotoWatermarks: false,
  };
}

export function vinRegistryMileageRowHasData(r: VinRegistryMileageRow | null | undefined): boolean {
  if (!r) return false;
  return Boolean(wsStr(r.date).trim() || wsStr(r.odometer).trim() || wsStr(r.country).trim());
}

export function vinRegistryIncidentRowHasData(r: VinRegistryIncidentRow | null | undefined): boolean {
  if (!r) return false;
  return Boolean(wsStr(r.date).trim() || wsStr(r.amount).trim() || wsStr(r.country).trim() || wsStr(r.note).trim());
}

export function vinRegistryTimelineRowHasData(r: VinRegistryTimelineRow | null | undefined): boolean {
  if (!r) return false;
  return Boolean(wsStr(r.date).trim() || wsStr(r.event).trim() || wsStr(r.odometer).trim());
}

/** Jaunākais ieraksts augšā (kā pārējās nobraukuma tabulās). */
export function sortVinRegistryMileage(rows: VinRegistryMileageRow[]): VinRegistryMileageRow[] {
  return [...rows].sort((a, b) => {
    const diff = parseDotOrIsoDateToMs(b.date) - parseDotOrIsoDateToMs(a.date);
    if (diff !== 0) return diff;
    return Number(b.odometer.replace(/\D/g, "") || 0) - Number(a.odometer.replace(/\D/g, "") || 0);
  });
}

export function sortVinRegistryTimeline(rows: VinRegistryTimelineRow[]): VinRegistryTimelineRow[] {
  return [...rows].sort((a, b) => {
    const diff = parseDotOrIsoDateToMs(b.date) - parseDotOrIsoDateToMs(a.date);
    if (diff !== 0) return diff;
    return Number(b.odometer.replace(/\D/g, "") || 0) - Number(a.odometer.replace(/\D/g, "") || 0);
  });
}

export function vinRegistryBlockHasContent(b: VinRegistryBlockState | null | undefined): boolean {
  if (!b) return false;
  return (
    (b.mileage ?? []).some(vinRegistryMileageRowHasData) ||
    (b.incidents ?? []).some(vinRegistryIncidentRowHasData) ||
    (b.timeline ?? []).some(vinRegistryTimelineRowHasData) ||
    wsStr(b.ownersSummary).trim().length > 0 ||
    wsStr(b.statusRecords).trim().length > 0 ||
    wsStr(b.rawUnprocessedData).trim().length > 0 ||
    wsStr(b.autoNotes).trim().length > 0 ||
    wsStr(b.comments).trim().length > 0 ||
    sourceBlockPhotosHaveContent(b)
  );
}

export function vinRegistryBlockToPlainText(
  b: VinRegistryBlockState | null | undefined,
  opts?: { omitRaw?: boolean },
): string {
  const safe = repairVinRegistryBlock(b ?? undefined);
  const lines: string[] = [];

  const mileage = sortVinRegistryMileage((safe.mileage ?? []).filter(vinRegistryMileageRowHasData));
  if (mileage.length > 0) {
    lines.push(CSDD_MILEAGE_UNIFIED_TITLE);
    for (const r of mileage) {
      lines.push([r.date, r.odometer, r.country, r.origin].map((c) => wsStr(c).trim()).filter(Boolean).join("\t"));
    }
  }

  const incidents = (safe.incidents ?? []).filter(vinRegistryIncidentRowHasData);
  if (incidents.length > 0) {
    lines.push(NEGADIJUMU_VESTURE_TITLE);
    for (const r of incidents) {
      lines.push([r.date, r.amount, r.country, r.note].map((c) => wsStr(c).trim()).filter(Boolean).join("\t"));
    }
  }

  const timeline = sortVinRegistryTimeline((safe.timeline ?? []).filter(vinRegistryTimelineRowHasData));
  if (timeline.length > 0) {
    lines.push(VIN_REGISTRY_TIMELINE_TITLE);
    for (const r of timeline) {
      lines.push(
        [r.date, r.odometer, r.country, r.event].map((c) => wsStr(c).trim()).filter(Boolean).join("\t"),
      );
    }
  }

  if (safe.ownersSummary.trim()) {
    lines.push(`Īpašnieku skaits un reģistrācijas darbības\n${safe.ownersSummary.trim()}`);
  }
  if (safe.statusRecords.trim()) {
    lines.push(`Statusi (TAXI, īre, autoskola, līzings)\n${safe.statusRecords.trim()}`);
  }
  if (safe.autoNotes.trim()) lines.push(`Piezīmes / brīdinājumi\n${stripInternalOperatorRefs(safe.autoNotes.trim())}`);
  if (safe.comments.trim()) lines.push(`Komentāri\n${safe.comments.trim()}`);
  if (!opts?.omitRaw && safe.rawUnprocessedData.trim()) {
    lines.push(`RAW (avota valodā)\n${safe.rawUnprocessedData.trim().slice(0, 8000)}`);
  }
  return lines.join("\n");
}

/** Vecā tjekbil.dk formāta negadījuma rinda: „Apskate nav izturēta[, …] - <trūkumi>”. */
const LEGACY_FAILED_INSPECTION_INCIDENT_RE = /^\s*apskate\s+nav\s+izturēta/i;
const FAILED_INSPECTION_EVENT_RE = /apskate/i;
const FAILED_INSPECTION_RESULT_RE = /nav\s+izturēt|neizturēt/i;

/**
 * 21.11: neizturēta tehniskā apskate nav negadījums. Saglabātajos pasūtījumos (pirms labojuma) tjekbil.dk
 * to ielika negadījumu tabulā - pārnesam uz laika joslu kā TA notikumu ar trūkumiem, negadījumos neatstājam.
 */
export function moveFailedInspectionIncidentsToTimeline<
  I extends VinRegistryIncidentRow,
  T extends VinRegistryTimelineRow,
>(incidents: readonly I[], timeline: readonly T[]): { incidents: I[]; timeline: VinRegistryTimelineRow[] } {
  const legacy = incidents.filter((r) => LEGACY_FAILED_INSPECTION_INCIDENT_RE.test(wsStr(r.note)));
  if (legacy.length === 0) return { incidents: [...incidents], timeline: [...timeline] };
  const nextTimeline: VinRegistryTimelineRow[] = timeline.map((r) => ({ ...r }));
  for (const inc of legacy) {
    const note = wsStr(inc.note).trim();
    const sep = note.indexOf(" - ");
    const result = (sep >= 0 ? note.slice(0, sep) : note).replace(/^\s*apskate\s+/i, "").trim();
    const faults = sep >= 0 ? note.slice(sep + 3).trim() : "";
    const date = wsStr(inc.date).trim();
    const same = nextTimeline.find(
      (t) =>
        wsStr(t.date).trim() === date &&
        FAILED_INSPECTION_EVENT_RE.test(wsStr(t.event)) &&
        FAILED_INSPECTION_RESULT_RE.test(wsStr(t.event)),
    );
    if (same) {
      if (faults && !/trūkumi:/i.test(same.event)) same.event = `${same.event} · Trūkumi: ${faults}`;
      continue;
    }
    nextTimeline.push({
      date,
      odometer: "",
      country: wsStr(inc.country),
      event: `Tehniskā apskate: ${result || "nav izturēta"}${faults ? ` · Trūkumi: ${faults}` : ""}`,
    });
  }
  return {
    incidents: incidents.filter((r) => !LEGACY_FAILED_INSPECTION_INCIDENT_RE.test(wsStr(r.note))),
    timeline: nextTimeline,
  };
}

/**
 * 26.11: Bilbogen ķīla / parāds nav negadījums. Saglabātajos pasūtījumos (pirms labojuma) tjekbil.dk to ielika
 * negadījumu tabulā ar sabojātu datumu („2022-24-10”) - pārnesam uz statusu rindām. Pilnās ziņas (dokumenta
 * veids, parāda summa, ķīlas ņēmējs) ņemam no saglabātā RAW, ja tas ir; citādi no pašas rindas.
 */
export function moveLienIncidentsToStatusRecords<I extends VinRegistryIncidentRow>(
  incidents: readonly I[],
  statusRecords: string,
  rawUnprocessedData: string,
): { incidents: I[]; statusRecords: string } {
  const legacy = incidents.filter((r) => LEGACY_LIEN_INCIDENT_RE.test(wsStr(r.note)));
  if (legacy.length === 0) return { incidents: [...incidents], statusRecords };
  const rest = incidents.filter((r) => !LEGACY_LIEN_INCIDENT_RE.test(wsStr(r.note)));
  const current = wsStr(statusRecords);
  if (/ķīla\s*\/\s*parāds/i.test(current)) return { incidents: rest, statusRecords: current };
  const fromRaw = liensFromTjekbilRaw(wsStr(rawUnprocessedData));
  const liens: DkLien[] =
    fromRaw && fromRaw.length > 0
      ? fromRaw
      : legacy.map((r) => {
          const note = wsStr(r.note);
          const sep = note.indexOf(" - ");
          return {
            date: isoDay(wsStr(r.date)),
            type: "",
            amount: formatLienAmount(wsStr(r.amount)),
            holder: sep >= 0 ? note.slice(sep + 3).trim() : "",
          };
        });
  const lines = liens.map(formatDkLienLine);
  return { incidents: rest, statusRecords: [current.trim(), ...lines].filter(Boolean).join("\n") };
}

/** Saglabātais ISO datums ar mēnesi > 12 („2022-24-10”) -> derīgs ISO vai "". Citu formātu tekstu neaiztiek. */
export function repairRegistryIsoDate(raw: string): string {
  const s = wsStr(raw);
  const m = /^\s*(\d{4})-(\d{2})-(\d{2})\s*$/.exec(s);
  if (!m) return s;
  const fixed = isoDay(s);
  return fixed || "";
}

export function repairVinRegistryBlock(b: VinRegistryBlockState | undefined): VinRegistryBlockState {
  const e = emptyVinRegistryBlock();
  if (!b || typeof b !== "object") return e;
  const mileage = (Array.isArray(b.mileage) ? b.mileage : []).map((r) => ({
    date: repairRegistryIsoDate(wsStr(r?.date).slice(0, 40)),
    odometer: wsStr(r?.odometer).slice(0, 40),
    country: wsStr(r?.country).slice(0, 120),
    origin: wsStr(r?.origin).slice(0, 200),
  }));
  const liens = moveLienIncidentsToStatusRecords(
    (Array.isArray(b.incidents) ? b.incidents : []).map((r) => ({
      date: repairRegistryIsoDate(wsStr(r?.date).slice(0, 40)),
      amount: wsStr(r?.amount).slice(0, 120),
      country: wsStr(r?.country).slice(0, 120),
      note: wsStr(r?.note).slice(0, 600),
    })),
    wsStr(b.statusRecords),
    wsStr(b.rawUnprocessedData),
  );
  const moved = moveFailedInspectionIncidentsToTimeline(
    liens.incidents,
    (Array.isArray(b.timeline) ? b.timeline : []).map((r) => ({
      date: repairRegistryIsoDate(wsStr(r?.date).slice(0, 40)),
      odometer: wsStr(r?.odometer).slice(0, 40),
      country: wsStr(r?.country).slice(0, 120),
      event: wsStr(r?.event),
    })),
  );
  const incidents = moved.incidents;
  const timeline = moved.timeline.map((r) => ({
    ...r,
    event: sanitizeVinRegistryClientText(r.event).slice(0, 1500),
  }));
  return {
    mileage: mileage.length > 0 ? mileage : e.mileage,
    incidents: incidents.length > 0 ? incidents : e.incidents,
    timeline: timeline.length > 0 ? timeline : e.timeline,
    ownersSummary: sanitizeVinRegistryClientText(wsStr(b.ownersSummary)).slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN),
    statusRecords: sanitizeVinRegistryClientText(liens.statusRecords).slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN),
    rawUnprocessedData: wsStr(b.rawUnprocessedData).slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN),
    autoNotes: sanitizeVinRegistryClientText(wsStr(b.autoNotes)).slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN),
    comments: wsStr(b.comments).slice(0, 12000),
    aiContextRaw: clipAiContextRaw(b.aiContextRaw),
    ...(wsStr(b.fetchedAt).trim() ? { fetchedAt: wsStr(b.fetchedAt).slice(0, 40) } : {}),
    ...(wsStr(b.fetchMessage).trim() ? { fetchMessage: wsStr(b.fetchMessage).slice(0, 400) } : {}),
    ...(() => {
      const fp = parseVinRegistryAutoFingerprint(b.autoFingerprint);
      return fp ? { autoFingerprint: fp } : {};
    })(),
    ...(wsStr(b.refreshedAt).trim() ? { refreshedAt: wsStr(b.refreshedAt).slice(0, 40) } : {}),
    ...(() => {
      const kept = parseVinRegistryKeptFields(b.refreshKeptFields);
      return kept.length ? { refreshKeptFields: kept } : {};
    })(),
    ...syncedSourceBlockPhotos(b),
  };
}

export function parseVinRegistryBlockRaw(raw: unknown): VinRegistryBlockState {
  if (!raw || typeof raw !== "object") return emptyVinRegistryBlock();
  return repairVinRegistryBlock(raw as VinRegistryBlockState);
}

export function emptyCitiAvotiSection(): CitiAvotiSectionState {
  return { ...emptyVendorAvotuBlock(), rawUnprocessedData: "", label: "" };
}

export function emptyCitiAvotiBlock(): CitiAvotiBlockState {
  return { sections: [emptyCitiAvotiSection()] };
}

export function citiAvotiSectionLabel(section: CitiAvotiSectionState, index: number, total: number): string {
  const custom = section.label?.trim();
  if (custom) return custom;
  if (total > 1) return `Avots ${index + 1}`;
  return SOURCE_BLOCK_LABELS.citi_avoti;
}

export function citiAvotiSectionPdfTitle(section: CitiAvotiSectionState, index: number, total: number): string {
  const label = citiAvotiSectionLabel(section, index, total);
  if (label === SOURCE_BLOCK_LABELS.citi_avoti) return SOURCE_BLOCK_LABELS.citi_avoti;
  return `${SOURCE_BLOCK_LABELS.citi_avoti} - ${label}`;
}

export function citiAvotiSectionHasContent(section: CitiAvotiSectionState): boolean {
  return vendorAvotuBlockHasContent(section) || Boolean(section.rawUnprocessedData?.trim());
}

export function emptyListingAnalysisBlock(): ListingAnalysisBlockState {
  return {
    sellerPortrait: "",
    photoAnalysis: "",
    photos: [],
    photoGroups: [],
    hidePhotoWatermarks: false,
    extraSellerName: "",
    listingPasteRaw: "",
    listingSalesContext: "",
    aiContextRaw: "",
  };
}

export function listingAnalysisHasContent(b: ListingAnalysisBlockState): boolean {
  return (
    wsStr(b.sellerPortrait).trim().length > 0 ||
    wsStr(b.photoAnalysis).trim().length > 0 ||
    (b.photos?.length ?? 0) > 0 ||
    countListingAnalysisPhotos(b.photoGroups) > 0 ||
    wsStr(b.extraSellerName).trim().length > 0 ||
    wsStr(b.listingPasteRaw).trim().length > 0 ||
    wsStr(b.listingSalesContext).trim().length > 0 ||
    (b.sellerRecords ?? []).some(sellerRecordRowHasData) ||
    wsStr(b.sellerRecordsNote).trim().length > 0
  );
}

export const LISTING_ANALYSIS_SUBSECTIONS = {
  sellerPortrait: "Pārdevēja portrets",
  photoAnalysis: "Fotogrāfiju analīze",
  listingSalesContext: "Pārdošanas sludinājuma konteksts",
} as const;

/** 31.12: aizpilda ar roku no pārdevēja dokumentiem - nav ✨ lauks, tāpēc nav LISTING_ANALYSIS_SUBSECTIONS. */
export const LISTING_SELLER_RECORDS_TITLE = "Pārdevēja iesniegtie dokumenti";

/** Papildus pārdevēja nosaukums — admin AI analīzei; nav PDF. */
export const LISTING_ANALYSIS_EXTRA_SELLER_LABEL = "Papildus Pārdevēja Nosaukums";

/** Lauks A — ievade analīzei; nav PDF. */
export const LISTING_ANALYSIS_LISTING_PASTE_LABEL = "Sludinājuma apraksts (iekopēšanai)";

/** Tirgus dati integrēti „Sludinājuma analīzē” (PDF + admin). */
export const LISTING_HISTORY_SUBSECTION_TITLE = "Sludinājuma vēsture";

/** Vienots komentāru lauka apzīmējums „Sludinājuma analīzē” un apakšsadaļās. */
export const LISTING_ANALYSIS_COMMENT_LABEL = "Komentāri";

export function listingAnalysisToPlainText(b: ListingAnalysisBlockState): string {
  const L = LISTING_ANALYSIS_SUBSECTIONS;
  const parts: string[] = [];
  const extra = wsStr(b.extraSellerName).trim();
  const portrait = wsStr(b.sellerPortrait).trim();
  const photos = wsStr(b.photoAnalysis).trim();
  if (extra) parts.push(`${LISTING_ANALYSIS_EXTRA_SELLER_LABEL}\n${extra}`);
  if (portrait) parts.push(`${L.sellerPortrait}\nKomentāri\n${portrait}`);
  if (photos) parts.push(`${L.photoAnalysis}\nKomentāri\n${photos}`);
  const records = (b.sellerRecords ?? []).filter(sellerRecordRowHasData);
  const recordsNote = wsStr(b.sellerRecordsNote).trim();
  if (records.length > 0 || recordsNote) {
    const lines = records.map((r) => [r.date, r.odometer ? `${r.odometer} km` : "", r.country, r.works].filter(Boolean).join(" - "));
    parts.push([LISTING_SELLER_RECORDS_TITLE, SELLER_RECORDS_AI_NOTE, ...lines, recordsNote ? `Komentāri\n${recordsNote}` : ""].filter(Boolean).join("\n"));
  }
  return parts.join("\n\n");
}

function parseListingAnalysisRaw(raw: Record<string, unknown>): ListingAnalysisBlockState {
  const clip = (v: unknown) => String(v ?? "").slice(0, ADMIN_LISTING_PASTE_RAW_MAX_LEN);
  const clipComment = (v: unknown) => String(v ?? "").slice(0, 50_000);
  const sellerPortrait = clipComment(raw.sellerPortrait);
  const photoAnalysis = clipComment(raw.photoAnalysis);
  const extraSellerName = clipComment(raw.extraSellerName);
  const listingPasteRaw = clip(raw.listingPasteRaw);
  let listingSalesContext = clipComment(raw.listingSalesContext);
  const legacyListingDescription = clipComment(raw.listingDescription);
  if (!listingSalesContext && legacyListingDescription) {
    listingSalesContext = legacyListingDescription;
  }
  const synced = syncListingAnalysisPhotoGroupsAndFlat(
    normalizeListingAnalysisPhotoGroups(raw.photoGroups, raw.photos),
  );
  const coverPhoto = listingCoverFromRaw(raw.coverPhoto);
  return {
    sellerPortrait,
    photoAnalysis,
    photos: synced.photos,
    photoGroups: synced.photoGroups,
    hidePhotoWatermarks: raw.hidePhotoWatermarks === true,
    ...(coverPhoto === undefined ? {} : { coverPhoto }),
    extraSellerName,
    listingPasteRaw,
    listingSalesContext,
    aiContextRaw: clipAiContextRaw(raw.aiContextRaw),
    ...sellerRecordFields(raw),
  };
}

export function collectWorkspaceSourceBlockPhotoIds(blocks: WorkspaceSourceBlocks): string[] {
  const ids: string[] = [];
  const take = (b?: { photoGroups?: SourceBlockPhotoGroup[] | null }, max?: number) => {
    for (const p of flattenSourceBlockPhotoGroups(b?.photoGroups, max)) ids.push(p.id);
  };
  take(blocks.csdd);
  take(blocks.autodna);
  take(blocks.carvertical);
  take(blocks.carfax);
  take(blocks.tjekbil);
  take(blocks.finnik);
  take(blocks.mnt_ee);
  take(blocks.lkf_ee);
  take(blocks.carinfo);
  take(blocks.traficom_fi);
  take(blocks.ltab);
  take(blocks.tirgus, LISTING_HISTORY_MAX_PHOTOS);
  for (const section of blocks.citi_avoti.sections ?? []) take(section);
  return ids;
}

export function createDefaultSourceBlocks(): WorkspaceSourceBlocks {
  return {
    csdd: emptyCsddFields(),
    tirgus: emptyTirgusFields(),
    autodna: emptyVendorAvotuBlock(),
    carvertical: emptyVendorAvotuBlock(),
    carfax: emptyCarfaxBlock(),
    auto_records: emptyAutoRecordsBlock(),
    oneauto: emptyOneautoBlock(),
    cc_vin: seedCcVinDefaultComment(emptyCcVinBlock()),
    asv: emptyAsvBlock(),
    tjekbil: emptyVinRegistryBlock(),
    finnik: emptyVinRegistryBlock(),
    mnt_ee: emptyVinRegistryBlock(),
    lkf_ee: emptyVinRegistryBlock(),
    carinfo: emptyVinRegistryBlock(),
    traficom_fi: emptyVinRegistryBlock(),
    ltab: emptyLtabBlock(),
    citi_avoti: emptyCitiAvotiBlock(),
    listing_analysis: emptyListingAnalysisBlock(),
  };
}

export function rowHasData(r: SourceDataRow): boolean {
  return Boolean(r.date.trim() || r.km.trim() || r.amount.trim());
}

export function standardBlockHasContent(b: StandardSourceBlockState): boolean {
  return b.rows.some(rowHasData) || b.comments.trim().length > 0;
}

export function standardBlockToPlainText(b: StandardSourceBlockState): string {
  const lines = b.rows.filter(rowHasData).map((r) => `${r.date.trim()}\t${r.km.trim()}\t${r.amount.trim()}`);
  const c = wsStr(b.comments).trim();
  return [...lines, ...(c ? [c] : [])].join("\n");
}

export function autoRecordsBlockHasContent(b: AutoRecordsBlockState): boolean {
  return (
    (b.serviceHistory ?? []).some(autoRecordsRowHasData) ||
    (b.serviceWorks ?? []).some(autoRecordsServiceWorkRowHasData) ||
    wsStr(b.rawUnprocessedData).trim().length > 0 ||
    wsStr(b.comments).trim().length > 0 ||
    wsStr(b.serviceHistoryNotes).trim().length > 0 ||
    wsStr(b.oilChangeIntervalNotes).trim().length > 0 ||
    (b.photos?.length ?? 0) > 0 ||
    countAutoRecordsPhotos(b.photoGroups) > 0 ||
    outvinDealerReportHasContent(b.outvinReport) ||
    outvinBundleHasStructuredContent(b.outvin ?? getAutoRecordsOutvinBundle(b))
  );
}

export function autoRecordsBlockToPlainText(b: AutoRecordsBlockState): string {
  const lines: string[] = [];
  const mileageRows = (b.serviceHistory ?? []).filter(autoRecordsRowHasData);
  if (mileageRows.length > 0) {
    lines.push("Nobraukuma / servisa vēsture (tabula):");
    for (const r of mileageRows) {
      lines.push(
        [
          formatAutoRecordsDateForOutput(r.date),
          normalizeAutoRecordsOdometer(r.odometer) || r.odometer.replace(/\D/g, ""),
          r.country.replace(/\s+/g, " ").trim(),
        ].join("\t"),
      );
    }
  }

  const outvinReport =
    b.outvinReport && outvinDealerReportHasContent(b.outvinReport)
      ? b.outvinReport
      : (() => {
          const bundle = b.outvin ?? getAutoRecordsOutvinBundle(b);
          return bundle && outvinBundleHasStructuredContent(bundle)
            ? outvinBundleToDealerReport(bundle)
            : undefined;
        })();
  if (outvinReport && outvinDealerReportHasContent(outvinReport)) {
    lines.push("Oficiālā dīlera dati:");
    lines.push(outvinDealerReportToPlainText(outvinReport));
  }

  const outvinBundle = b.outvin ?? getAutoRecordsOutvinBundle(b);
  const dealerLog = (outvinBundle?.dealerServiceLog ?? []).filter(outvinDealerServiceRowHasData);
  if (dealerLog.length > 0) {
    lines.push("Dīlera servisa žurnāls:");
    for (const r of dealerLog) {
      const notes = r.serviceNotes?.trim();
      lines.push(
        [
          formatAutoRecordsDateForOutput(r.date),
          normalizeAutoRecordsOdometer(r.odometer) || r.odometer.replace(/\D/g, ""),
          r.country.replace(/\s+/g, " ").trim(),
          notes,
        ]
          .filter(Boolean)
          .join("\t"),
      );
    }
  }

  const checklistTxt = formatSourcePdfChecklistForPdf(b.pdfChecklist);
  if (checklistTxt) lines.push(checklistTxt);
  const serviceWorksTxt = autoRecordsServiceWorkRowsToPlainText(b.serviceWorks ?? []);
  if (serviceWorksTxt) {
    lines.push(`${PROVIN_SERVICE_WORKS_TABLE_TITLE}\n${serviceWorksTxt}`);
  }
  if ((b.serviceHistoryNotes ?? "").trim()) {
    lines.push(`Servisa vēsture\n${(b.serviceHistoryNotes ?? "").trim()}`);
  }
  if ((b.oilChangeIntervalNotes ?? "").trim()) {
    lines.push(`Eļļas maiņas intervāli\n${(b.oilChangeIntervalNotes ?? "").trim()}`);
  }
  if ((b.comments ?? "").trim()) lines.push(`Komentāri\n${(b.comments ?? "").trim()}`);
  // Nils 02.12.2026: AI kontekstam visa ražotāja apkopju grafika tabula (kompakti).
  const schedule = oneautoServiceScheduleFromResults(b.oneautoIngest?.results);
  if (schedule) lines.push(oneautoServiceScheduleToPlainText(schedule));
  if ((b.rawUnprocessedData ?? "").trim()) lines.push((b.rawUnprocessedData ?? "").trim());
  return lines.join("\n\n");
}

export function ltabRowHasData(r: LtabIncidentRow): boolean {
  return Boolean(r.incidentNo.trim() || r.csngDate.trim() || r.lossAmount.trim());
}

export function ltabBlockHasContent(b: LtabBlockState): boolean {
  return (
    (b.rows ?? []).some(ltabRowHasData) ||
    wsStr(b.comments).trim().length > 0 ||
    ltabCertificateHasContent(b.certificate) ||
    sourceBlockPhotosHaveContent(b)
  );
}

/**
 * Teksts apdrošināšanas / OCTA heuristiku: katrā rindā datums + EUR, lai `parseClaimRowsFromLineBasedText` varētu nolasīt.
 */
export function ltabBlockToPlainText(b: LtabBlockState): string {
  const lines = (b.rows ?? []).filter(ltabRowHasData).map((r) => {
    const d = r.csngDate.trim();
    const rawAmt = r.lossAmount.trim();
    const amt =
      rawAmt && !/EUR|€/i.test(rawAmt) ? `${rawAmt.replace(/\s+/g, " ")} EUR` : rawAmt.replace(/\s+/g, " ");
    const n = r.incidentNo.trim();
    const core = [d, amt].filter(Boolean).join("\t");
    return n ? `${core}\t${n}`.trim() : core;
  });
  const c = wsStr(b.comments).trim();
  const cert = b.certificate ? ltabCertificateToPlainText(b.certificate) : "";
  return [...(cert ? [cert] : []), ...lines, ...(c ? [c] : [])].join("\n");
}

export function mergeVendorHistoryTimeline(
  existing: CarVerticalTimelineRow[] | undefined,
  incoming: CarVerticalTimelineRow[] | undefined,
): CarVerticalTimelineRow[] {
  const have = (existing ?? []).map(normalizeCarVerticalTimelineRow).filter(carVerticalTimelineRowHasData);
  const seen = new Set(
    have.map((r) => `${r.date}|${r.description.replace(/\s+/g, " ").trim().toLowerCase()}`),
  );
  const out = [...have];
  for (const raw of incoming ?? []) {
    const norm = normalizeCarVerticalTimelineRow(raw);
    const row = { ...norm, includeInPdf: vendorTimelineRowDefaultInPdf(norm.description) };
    if (!carVerticalTimelineRowHasData(row)) continue;
    const key = `${row.date}|${row.description.replace(/\s+/g, " ").trim().toLowerCase()}`;
    if (seen.has(key)) {
      // 03.12: atkārtota PDF ielase papildina esošajai rindai vietu / detaļas (operatora izvēli «PDF» nemaina).
      const idx = out.findIndex(
        (r) => `${r.date}|${r.description.replace(/\s+/g, " ").trim().toLowerCase()}` === key,
      );
      const cur = idx >= 0 ? out[idx] : undefined;
      if (cur && ((!cur.location && row.location) || (!cur.details && row.details))) {
        out[idx] = {
          ...cur,
          ...(!cur.location && row.location ? { location: row.location } : {}),
          ...(!cur.details && row.details ? { details: row.details } : {}),
        };
      }
      continue;
    }
    seen.add(key);
    out.push(row);
  }
  return out;
}

export function vendorAvotuBlockHasContent(b: VendorAvotuBlockState | null | undefined): boolean {
  const safe = coerceVendorAvotuBlock(b);
  return (
    (safe.serviceHistory ?? []).some(autoRecordsRowHasData) ||
    (safe.incidents ?? []).some(ltabRowHasData) ||
    (safe.vehicleHistoryTimeline ?? []).some(carVerticalTimelineRowHasData) ||
    (safe.damageDetails ?? []).some((r) => r.date.trim() || r.lossAmount.trim()) ||
    wsStr(safe.comments).trim().length > 0 ||
    sourcePdfChecklistHasAny(safe.pdfChecklist) ||
    (safe.previousSearches ?? []).length > 0 ||
    sourceBlockPhotosHaveContent(safe)
  );
}

export function vendorAvotuBlockToPlainText(b: VendorAvotuBlockState | null | undefined): string {
  const safe = coerceVendorAvotuBlock(b);
  const lines: string[] = [];
  // 25.11: nākotnes datumi (23.11 likums) nav fakts - AI kontekstā (AutoDNA / CarVertical / CARFAX rindas) neiet.
  const mh = dropFutureDatedRows((safe.serviceHistory ?? []).filter(autoRecordsRowHasData), { source: "vendor_ai_context" });
  if (mh.length > 0) {
    lines.push(CSDD_MILEAGE_UNIFIED_TITLE);
    for (const r of mh) {
      const odometer = wsStr(r?.odometer);
      const country = wsStr(r?.country).replace(/\s+/g, " ").trim();
      lines.push(
        [
          formatAutoRecordsDateForOutput(wsStr(r?.date)),
          normalizeAutoRecordsOdometer(odometer) || odometer.replace(/\D/g, ""),
          country,
        ].join("\t"),
      );
    }
  }
  const inc = (safe.incidents ?? []).filter((r) => ltabRowHasData(r) && !isImpossibleFutureDate(wsStr(r?.csngDate)));
  if (inc.length > 0) {
    lines.push(NEGADIJUMU_VESTURE_TITLE);
    for (const r of inc) {
      lines.push(
        [wsStr(r?.incidentNo).trim(), wsStr(r?.csngDate).trim(), wsStr(r?.lossAmount).trim()].join("\t"),
      );
    }
  }
  const timeline = dropFutureDatedRows((safe.vehicleHistoryTimeline ?? []).filter(carVerticalTimelineRowHasData), {
    source: "vendor_ai_context",
  });
  if (timeline.length > 0) {
    lines.push(CARVERTICAL_TIMELINE_TITLE);
    for (const r of timeline) {
      const listingNote = isVendorTimelineListingRecord(r.description)
        ? `\t[${VENDOR_TIMELINE_LISTING_AI_NOTE}]`
        : "";
      // 03.12: km, vieta (apskates stacija / serviss) un pārējie notikuma lauki - lai AI nesaka «vieta nav norādīta».
      const extra = [
        r.odometer?.trim() ? `${r.odometer.trim()} km` : "",
        r.location?.trim() ? `Vieta: ${r.location.trim()}` : "",
        r.details?.trim() ? r.details.trim() : "",
      ].filter(Boolean);
      lines.push(`${[r.date, r.country, r.description, ...extra].join("\t")}${listingNote}`);
    }
  }
  const damageDetails = (safe.damageDetails ?? []).filter(
    (r) => (r.date ?? "").trim() || (r.lossAmount ?? "").trim() || (r.damagedSides ?? "").trim() || (r.damageGroups ?? "").trim(),
  );
  if (damageDetails.length > 0) {
    // 03.12: bojājumu zonas / detaļu grupas līdz šim AI kontekstā negāja (tikai PDF grafikā).
    lines.push("Bojājumu detaļas (datums · valsts · summa · zonas · detaļu grupas)");
    for (const r of damageDetails) {
      lines.push(
        [
          (r.date ?? "").trim(),
          (r.country ?? "").trim(),
          (r.lossAmount ?? "").trim(),
          (r.damagedSides ?? "").trim() ? `Zonas: ${(r.damagedSides ?? "").trim()}` : "",
          (r.damageGroups ?? "").trim() ? `Detaļu grupas: ${(r.damageGroups ?? "").trim()}` : "",
        ]
          .filter(Boolean)
          .join("\t"),
      );
    }
  }
  const checklistTxt = formatSourcePdfChecklistForPdf(safe.pdfChecklist);
  if (checklistTxt) lines.push(checklistTxt);
  const comments = wsStr(safe.comments).trim();
  if (comments) lines.push(`Komentāri\n${comments}`);
  return lines.join("\n");
}

export function citiAvotiHasContent(b: CitiAvotiBlockState): boolean {
  return (b.sections ?? []).some(citiAvotiSectionHasContent);
}

function citiAvotiSectionToPlainText(section: CitiAvotiSectionState): string {
  const parts: string[] = [];
  const raw = section.rawUnprocessedData?.trim();
  if (raw) parts.push(`RAW datu žurnāls\n${raw}`);
  const vendor = vendorAvotuBlockToPlainText(section);
  if (vendor) parts.push(vendor);
  return appendAiContextRawSection(parts.join("\n\n"), section.aiContextRaw);
}

export function citiAvotiToPlainText(b: CitiAvotiBlockState): string {
  const sections = b.sections ?? [];
  const total = sections.length;
  const parts: string[] = [];
  for (const [i, section] of sections.entries()) {
    if (!citiAvotiSectionHasContent(section)) continue;
    const body = citiAvotiSectionToPlainText(section);
    if (!body) continue;
    const head = citiAvotiSectionPdfTitle(section, i, total);
    parts.push(total > 1 ? `【${head}】\n${body}` : body);
  }
  return parts.join("\n\n");
}

/** Zaudējumu summas avoti (AutoDNA, CarVertical) — ne AUTO RECORDS. CARFAX ir patstāvīgs bloks (sk. `carfax*`). */
const LOSS_VENDOR_KEYS = ["autodna", "carvertical"] as const satisfies readonly StandardSourceBlockKey[];

/* ---------- CARFAX (patstāvīgs avots) ---------- */

export function carfaxBlockHasContent(b: CarfaxBlockState | null | undefined): boolean {
  if (!b || typeof b !== "object") return false;
  return (
    carfaxReportHasContent(b.report) ||
    carfaxReportHasContent(b.usReport) ||
    (b.serviceHistory ?? []).some(autoRecordsRowHasData) ||
    (b.incidents ?? []).some(ltabRowHasData) ||
    (b.vehicleHistoryTimeline ?? []).some(carVerticalTimelineRowHasData) ||
    wsStr(b.comments).trim().length > 0 ||
    sourceBlockPhotosHaveContent(b)
  );
}

/** Pilns CARFAX teksts (rindas + strukturētā atskaite) AI kontekstam un vecajam plakanajam laukam. */
export function carfaxBlockToPlainText(b: CarfaxBlockState | null | undefined): string {
  if (!b || typeof b !== "object") return "";
  const rows = vendorAvotuBlockToPlainText({
    serviceHistory: b.serviceHistory ?? [],
    incidents: b.incidents ?? [],
    comments: b.comments ?? "",
    aiContextRaw: "",
    photos: [],
    photoGroups: [],
    ...(b.vehicleHistoryTimeline ? { vehicleHistoryTimeline: b.vehicleHistoryTimeline } : {}),
  });
  return [rows, carfaxReportToPlainText(b.report), carfaxReportToPlainText(b.usReport)].filter(Boolean).join("\n");
}

/** CARFAX ieraksts kopējām tabulām (nobraukums, negadījumi, laikjosla) - avots «CARFAX», bez AutoDNA / CarVertical apstrādes. */
/**
 * 04.12 (Nils): saglabātais CARFAX bloks klienta izvadei - pārtulkoti notikumi / pārbaudes / tehniskie dati, apvienotas
 * salauztās rindas, pareiza īpašnieku numerācija (sk. `repairCarfaxReport`). Saglabātās rindas ar neskartu tekstu
 * (operatora labojumi) paliek; vecās CARFAX atvasinātās rindas tiek nomainītas ar jaunajām. Admin skatā dati nemainās.
 */
export function carfaxBlockForClient(raw: CarfaxBlockState): CarfaxBlockState {
  const b = carfaxBlockWithRepairedReports(raw);
  // 22.12: EU un ASV PDF no pasta - tas pats bojājums klienta PDF vienreiz (glabātais pasūtījums nemainās).
  return {
    ...b,
    ...(b.incidents ? { incidents: mergeCarfaxIncidentRows(b.incidents) } : {}),
    ...(b.damageDetails ? { damageDetails: mergeCarfaxDamageDetails(b.damageDetails) } : {}),
    ...(b.vehicleHistoryTimeline ? { vehicleHistoryTimeline: mergeCarfaxDamageTimeline(b.vehicleHistoryTimeline) } : {}),
  };
}

function carfaxBlockWithRepairedReports(b: CarfaxBlockState): CarfaxBlockState {
  const rawReport = b.report && carfaxReportHasContent(b.report) ? b.report : null;
  const rawUs = b.usReport && carfaxReportHasContent(b.usReport) ? b.usReport : null;
  if (!rawReport && !rawUs) return b;
  const report = rawReport ? repairCarfaxReport(rawReport) : b.report;
  const usReport = rawUs ? repairCarfaxReport(rawUs) : b.usReport;
  const keyOf = (r: CarVerticalTimelineRow) => `${r.date.trim()}|${r.description.trim().toLowerCase()}`;
  const stored = b.vehicleHistoryTimeline ?? [];
  const stale = new Set<string>();
  const fresh: CarVerticalTimelineRow[] = [];
  for (const [raw, rep] of [[rawReport, report], [rawUs, usReport]] as const) {
    if (!raw || !rep) continue;
    for (const r of carfaxReportToVendorRows(raw).vehicleHistoryTimeline) stale.add(keyOf(r));
    fresh.push(...carfaxReportToVendorRows(rep).vehicleHistoryTimeline);
  }
  const storedByKey = new Map(stored.map((r) => [keyOf(r), r]));
  const kept = stored.filter((r) => !stale.has(keyOf(r)));
  const keptKeys = new Set(kept.map(keyOf));
  const rebuilt = fresh.filter((r) => !keptKeys.has(keyOf(r))).map((r) => storedByKey.get(keyOf(r)) ?? r);
  return { ...b, report, usReport, vehicleHistoryTimeline: [...kept, ...rebuilt] };
}

function toPdfCarfaxSourceEntry(bRaw: CarfaxBlockState): ClientManualVendorBlockPdf | null {
  if (!carfaxBlockHasContent(bRaw)) return null;
  const b = carfaxBlockForClient(bRaw);
  const timelineAll = (b.vehicleHistoryTimeline ?? []).filter(carVerticalTimelineRowHasData);
  const timeline = timelineAll.filter(carVerticalTimelineRowInPdf);
  const autoCandidates = timelineAll.filter(vendorTimelineRowAutoPdfCandidate);
  const listingCountryHints = listingCountryHintsFromTimeline(timelineAll);
  const ownerChangeHints = timelineAll
    .filter((r) => r.date.trim() && VENDOR_REGISTERED_RE.test(r.description.trim()))
    .map((r) => ({ date: r.date, country: r.country, description: r.description }));
  // EU atskaite priekšā; ja ir tikai CARFAX ASV - tās fakti (īpašnieki, title zīmoli).
  const facts = carfaxPdfFactTexts(carfaxReportHasContent(b.report) ? b.report : b.usReport);
  return {
    title: SOURCE_BLOCK_LABELS.carfax,
    mileageRows: (b.serviceHistory ?? []).filter(autoRecordsRowHasData),
    incidentRows: (b.incidents ?? []).filter(ltabRowHasData),
    comments: (b.comments ?? "").trim(),
    ...syncedSourceBlockPhotos(b),
    ...(facts.ownersSummary ? { ownersSummary: facts.ownersSummary } : {}),
    ...(facts.statusRecords ? { statusRecords: facts.statusRecords } : {}),
    ...(facts.autoNotes ? { autoNotes: facts.autoNotes } : {}),
    ...(timeline.length > 0 ? { vehicleHistoryTimeline: timeline } : {}),
    ...(autoCandidates.length > 0 ? { pdfAutoTimelineCandidates: autoCandidates } : {}),
    ...(listingCountryHints.length > 0 ? { listingCountryHints } : {}),
    ...(ownerChangeHints.length > 0 ? { ownerChangeHints } : {}),
    ...((b.damageDetails ?? []).length > 0 ? { damageDetails: b.damageDetails } : {}),
  };
}

/** Klienta PDF «CARFAX» sadaļa - sava zona ar savām tabulām (ne AutoDNA / CarVertical sadaļa). */
export type ClientCarfaxBlockPdf = {
  report: CarfaxReport | null;
  mileageRows: AutoRecordsServiceRow[];
  incidentRows: LtabIncidentRow[];
  damageDetails: CarVerticalDamageDetailRow[];
  /** Laikposma rindas ar PDF ķeksi. */
  timeline: CarVerticalTimelineRow[];
  comments: string;
  photos?: SourceBlockPhotoMeta[];
  photoGroups?: SourceBlockPhotoGroup[];
};

export function toPdfCarfaxBlock(bRaw: CarfaxBlockState | null | undefined): ClientCarfaxBlockPdf | null {
  if (!bRaw || !carfaxBlockHasContent(bRaw)) return null;
  const b = carfaxBlockForClient(bRaw);
  const report =
    b.report && carfaxReportHasContent(b.report)
      ? b.report
      : b.usReport && carfaxReportHasContent(b.usReport)
        ? b.usReport
        : null;
  return {
    report,
    mileageRows: (b.serviceHistory ?? []).filter(autoRecordsRowHasData),
    incidentRows: (b.incidents ?? []).filter(ltabRowHasData),
    damageDetails: (b.damageDetails ?? []).filter((d) => d.date.trim() || d.damagedSides.trim() || d.damageGroups.trim()),
    timeline: (b.vehicleHistoryTimeline ?? []).filter(carVerticalTimelineRowInPdf),
    comments: (b.comments ?? "").trim(),
    ...syncedSourceBlockPhotos(b),
  };
}

export function mergeVendorBlocksPlain(blocks: WorkspaceSourceBlocks): string {
  const parts: string[] = [];
  for (const k of LOSS_VENDOR_KEYS) {
    const t = vendorAvotuBlockToPlainText(blocks[k]);
    if (!t) continue;
    parts.push(`【${SOURCE_BLOCK_LABELS[k]}】\n${t}`);
  }
  const cfx = carfaxBlockToPlainText(blocks.carfax);
  if (cfx) parts.push(`【${SOURCE_BLOCK_LABELS.carfax}】\n${cfx}`);
  const ar = autoRecordsBlockToPlainText(blocks.auto_records).trim();
  if (ar) parts.push(`【${SOURCE_BLOCK_LABELS.auto_records}】\n${ar}`);
  const cc = ccVinBlockToPlainText(blocks.cc_vin).trim();
  if (cc) parts.push(`【${SOURCE_BLOCK_LABELS.cc_vin}】\n${cc}`);
  const asv = asvBlockToPlainText(blocks.asv).trim();
  if (asv) parts.push(`【${SOURCE_BLOCK_LABELS.asv}】\n${asv}`);
  return parts.join("\n\n");
}

export function blocksToLegacyFlatFields(blocks: WorkspaceSourceBlocks): {
  csdd: string;
  ltab: string;
  tirgus: string;
  citi: string;
} {
  const vendorPlain = mergeVendorBlocksPlain(blocks);
  const citiPlain = citiAvotiToPlainText(blocks.citi_avoti).trim();
  const citiParts: string[] = [];
  if (vendorPlain) citiParts.push(vendorPlain);
  if (citiPlain) citiParts.push(`【${SOURCE_BLOCK_LABELS.citi_avoti}】\n${citiPlain}`);
  return {
    csdd: csddFormToPlainText(blocks.csdd),
    ltab: ltabBlockToPlainText(blocks.ltab),
    tirgus: tirgusFormToPlainText(blocks.tirgus),
    citi: citiParts.join("\n\n"),
  };
}

export type ClientManualVendorBlockPdf = {
  title: string;
  mileageRows: AutoRecordsServiceRow[];
  incidentRows: LtabIncidentRow[];
  comments: string;
  pdfChecklist?: SourcePdfChecklist;
  vehicleHistoryTimeline?: CarVerticalTimelineRow[];
  /**
   * Sludinājuma / izsoles laikposma rindas arī tad, ja PDF karodziņš ir izslēgts.
   * Tikai valstu maiņas loģikai: odometra valsts no sludinājuma nav fiziska pārvietošanās.
   */
  listingCountryHints?: Array<{ date: string; country: string; odometer?: string }>;
  /**
   * AutoDNA / CarVertical „Reģistrēts” / „Pirmā reģistrācija” rindas arī ar izslēgtu PDF ķeksi - tikai lai
   * ārvalstu īpašnieka maiņa reģistrācijas mēnesī netiktu rādīta kā maiņa (tas ir 1. īpašnieks). Netiek drukātas.
   */
  ownerChangeHints?: Array<{ date: string; country: string; description: string }>;
  /**
   * 09.12: avota «noņemšana no uzskaites» rindas arī ar izslēgtu PDF ķeksi - reģistrācijas ilgumam un pēdējā
   * īpašnieka beigām (`resolveLatviaDeregistration`). Netiek drukātas.
   */
  deregistrationHints?: Array<{ date: string; country: string; description: string; details?: string }>;
  /**
   * 18.12 (Nils, BMW 530d): izslēgtas, bet nekad ar roku neaiztiktas laikposma rindas (bojājumu ieraksti, rindas ar km).
   * Laika josla tās rāda pēc noklusējuma - bojājumus vienmēr, km rindas tikai, ja tās ir nobraukuma krituma
   * rādījums vai tā salīdzinājuma punkts. Citur (AI, tabulas) netiek lietotas.
   */
  pdfAutoTimelineCandidates?: CarVerticalTimelineRow[];
  damageDetails?: CarVerticalDamageDetailRow[];
  /** AutoDNA «Iepriekšējie meklējumi» kartīte. */
  previousSearches?: AutodnaPreviousSearch[];
  /** AutoDNA / CarVertical iekopētais RAW — zonu hidratācijai, netiek drukāts. */
  sourceRaw?: string;
  /**
   * car.info: lapas tirgus valsts, ja tā nav Zviedrija (piem. «Dānija»), un klientam redzamais nosaukums
   * («DĀNIJAS REĢISTRI (car.info)»). `title` paliek iekšējais atslēgas nosaukums.
   */
  marketCountry?: string;
  displayTitle?: string;
  /** Publisko reģistru (tjekbil / mnt / lkf / car.info) īsie fakti PDF. */
  ownersSummary?: string;
  statusRecords?: string;
  autoNotes?: string;
  photos?: SourceBlockPhotoMeta[];
  photoGroups?: SourceBlockPhotoGroup[];
};

/** Strukturēts LTAB bloks PDF — atsevišķi panelī pēc AutoDNA / CV / Auto-Records (kā admin režģī). */
export type ClientManualLtabBlockPdf = {
  rows: LtabIncidentRow[];
  comments: string;
  /** Neitrāls (pelēks) statuss, kad izziņas nav, piem. «LTAB pārbaude nav iespējama - nav Latvijas numura». */
  statusNote?: string;
  certificate?: LtabCertificate;
  photos?: SourceBlockPhotoMeta[];
  photoGroups?: SourceBlockPhotoGroup[];
};

function listingCountryHintsFromTimeline(
  rows: CarVerticalTimelineRow[] | undefined,
): NonNullable<ClientManualVendorBlockPdf["listingCountryHints"]> {
  const out: NonNullable<ClientManualVendorBlockPdf["listingCountryHints"]> = [];
  for (const r of rows ?? []) {
    if (!carVerticalTimelineRowHasData(r) || !isVendorTimelineListingRecord(r.description)) continue;
    out.push({
      date: r.date,
      country: r.country,
      ...(r.odometer?.trim() ? { odometer: r.odometer } : {}),
    });
  }
  return out;
}

export function toPdfManualVendorBlocks(blocks: WorkspaceSourceBlocks): ClientManualVendorBlockPdf[] {
  return buildPdfManualVendorBlocks(blocks).map(withoutVendorRecalls);
}

/** 01.01.2027 (Nils): atsaukumu rindas klientam nav (arī jau saglabātajos blokos); ar roku rakstītos komentārus neaiztiek. */
function withoutVendorRecalls(b: ClientManualVendorBlockPdf): ClientManualVendorBlockPdf {
  const out = { ...b };
  for (const k of ["ownersSummary", "statusRecords", "autoNotes"] as const) {
    const text = b[k];
    if (!text) continue;
    const clean = stripRecallText(text, "third_party");
    if (clean.trim()) out[k] = clean;
    else delete out[k];
  }
  if (b.vehicleHistoryTimeline) {
    const rows = withoutRecallNotices(b.vehicleHistoryTimeline);
    if (rows.length > 0) out.vehicleHistoryTimeline = rows;
    else delete out.vehicleHistoryTimeline;
  }
  if (b.pdfAutoTimelineCandidates) out.pdfAutoTimelineCandidates = withoutRecallNotices(b.pdfAutoTimelineCandidates);
  return out;
}

function buildPdfManualVendorBlocks(blocks: WorkspaceSourceBlocks): ClientManualVendorBlockPdf[] {
  const out: ClientManualVendorBlockPdf[] = [];
  for (const k of LOSS_VENDOR_KEYS) {
    const b = blocks[k];
    if (!vendorAvotuBlockHasContent(b)) continue;
    out.push({
      title: SOURCE_BLOCK_LABELS[k],
      mileageRows: (b.serviceHistory ?? []).filter(autoRecordsRowHasData),
      incidentRows: (b.incidents ?? []).filter(ltabRowHasData),
      comments: (b.comments ?? "").trim(),
      ...syncedSourceBlockPhotos(b),
      ...(sourcePdfChecklistHasAny(b.pdfChecklist) ? { pdfChecklist: b.pdfChecklist } : {}),
      ...(() => {
        const timeline = (b.vehicleHistoryTimeline ?? []).filter(carVerticalTimelineRowInPdf);
        const listingCountryHints = listingCountryHintsFromTimeline(b.vehicleHistoryTimeline);
        const ownerChangeHints = (b.vehicleHistoryTimeline ?? [])
          .filter((r) => r.date.trim() && VENDOR_REGISTERED_RE.test(r.description.trim()))
          .map((r) => ({ date: r.date, country: r.country, description: r.description }));
        const deregistrationHints = (b.vehicleHistoryTimeline ?? [])
          .filter((r) => r.date.trim() && VENDOR_DEREGISTRATION_EVENT_RE.test(`${r.description ?? ""} ${r.details ?? ""}`))
          .map((r) => ({
            date: r.date,
            country: r.country,
            description: r.description,
            ...(r.details ? { details: r.details } : {}),
          }));
        const autoCandidates = (b.vehicleHistoryTimeline ?? []).filter(vendorTimelineRowAutoPdfCandidate);
        return {
          ...(timeline.length > 0 ? { vehicleHistoryTimeline: timeline } : {}),
          ...(autoCandidates.length > 0 ? { pdfAutoTimelineCandidates: autoCandidates } : {}),
          ...(listingCountryHints.length > 0 ? { listingCountryHints } : {}),
          ...(ownerChangeHints.length > 0 ? { ownerChangeHints } : {}),
          ...(deregistrationHints.length > 0 ? { deregistrationHints } : {}),
        };
      })(),
      ...((b.damageDetails ?? []).length > 0 ? { damageDetails: b.damageDetails } : {}),
      ...(k === "autodna" && (b.previousSearches ?? []).length > 0 ? { previousSearches: b.previousSearches } : {}),
      ...(() => {
        const sourceRaw = [b.mileagePasteRaw, b.aiContextRaw, b.comments]
          .map((s) => (s ?? "").trim())
          .filter(Boolean)
          .join("\n\n");
        return sourceRaw ? { sourceRaw } : {};
      })(),
    });
  }
  // CARFAX - patstāvīgs avots; kopējās tabulās tikai ar savu nosaukumu «CARFAX».
  const carfaxEntry = toPdfCarfaxSourceEntry(blocks.carfax);
  if (carfaxEntry) out.push(carfaxEntry);
  for (const k of REGISTRY_STYLE_BLOCK_KEYS) {
    const b = blocks[k];
    if (!vinRegistryBlockHasContent(b)) continue;
    // Personu vārdi (Traficom „Pirmais īpašnieks: …”, car.info „īpašnieka maiņa: …”) PDF nenonāk.
    const ownersSummary = stripInternalOperatorRefs(sanitizeVinRegistryClientText(stripRegistryPersonNames(b.ownersSummary ?? "")));
    const liens = moveLienIncidentsToStatusRecords(b.incidents ?? [], b.statusRecords ?? "", b.rawUnprocessedData ?? "");
    const statusRecords = stripInternalOperatorRefs(
      sanitizeVinRegistryClientText(stripRegistryPersonNames(translateStoredTraficomText(liens.statusRecords))),
    );
    const autoNotes = stripInternalOperatorRefs(
      sanitizeVinRegistryClientText(stripRegistryPersonNames(translateStoredTraficomText(b.autoNotes ?? ""))),
    );
    // 26.11 (Mercedes SE→DK→LV): citas valsts rindas, ko jau rāda tās valsts reģistrs, un DK līzinga/OCTA troksnis.
    const moved = moveFailedInspectionIncidentsToTimeline(liens.incidents, b.timeline ?? []);
    const view = registryBlockDisplayView(blocks, k, { ...b, timeline: moved.timeline, statusRecords });
    const timeline = view.timeline.filter(vinRegistryTimelineRowHasData);
    const carinfoMarket = k === "carinfo" ? carinfoBlockMarketCountry(b) : "";
    const carinfoDisplay = carinfoMarket ? carinfoDisplayTitleForMarket(carinfoMarket) : "";
    out.push({
      title: SOURCE_BLOCK_LABELS[k],
      ...(carinfoDisplay ? { marketCountry: carinfoMarket, displayTitle: carinfoDisplay } : {}),
      mileageRows: (view.mileage ?? []).filter(vinRegistryMileageRowHasData).map((r) => ({
        date: r.date,
        odometer: r.odometer,
        country: r.country,
      })),
      incidentRows: moved.incidents.filter(vinRegistryIncidentRowHasData).map((r) => ({
        csngDate: r.date,
        lossAmount: r.amount,
        incidentNo: r.country,
      })),
      comments: (b.comments ?? "").trim(),
      ...syncedSourceBlockPhotos(b),
      ...(ownersSummary ? { ownersSummary } : {}),
      ...(view.statusRecords.trim() ? { statusRecords: view.statusRecords } : {}),
      ...(autoNotes ? { autoNotes } : {}),
      ...(timeline.length > 0
        ? {
            vehicleHistoryTimeline: timeline.map((r) => ({
              date: r.date,
              country: r.country,
              // 04.12: car.info angļu frāzes / «Read more» latviski pirms personu vārdu filtra.
              description: stripRegistryPersonNames(cleanCarinfoEventText(r.event)),
              ...(wsStr(r.odometer).trim() ? { odometer: r.odometer } : {}),
              includeInPdf: true,
            })),
          }
        : {}),
    });
  }
  const citiSections = blocks.citi_avoti.sections ?? [];
  const citiTotal = citiSections.length;
  for (const [i, citi] of citiSections.entries()) {
    if (!citiAvotiSectionHasContent(citi)) continue;
    out.push({
      title: citiAvotiSectionPdfTitle(citi, i, citiTotal),
      mileageRows: (citi.serviceHistory ?? []).filter(autoRecordsRowHasData),
      incidentRows: (citi.incidents ?? []).filter(ltabRowHasData),
      comments: (citi.comments ?? "").trim(),
      ...syncedSourceBlockPhotos(citi),
      ...(sourcePdfChecklistHasAny(citi.pdfChecklist) ? { pdfChecklist: citi.pdfChecklist } : {}),
      ...(() => {
        const timeline = (citi.vehicleHistoryTimeline ?? []).filter(carVerticalTimelineRowInPdf);
        const listingCountryHints = listingCountryHintsFromTimeline(citi.vehicleHistoryTimeline);
        const autoCandidates = (citi.vehicleHistoryTimeline ?? []).filter(vendorTimelineRowAutoPdfCandidate);
        return {
          ...(timeline.length > 0 ? { vehicleHistoryTimeline: timeline } : {}),
          ...(autoCandidates.length > 0 ? { pdfAutoTimelineCandidates: autoCandidates } : {}),
          ...(listingCountryHints.length > 0 ? { listingCountryHints } : {}),
        };
      })(),
      ...((citi.damageDetails ?? []).length > 0 ? { damageDetails: citi.damageDetails } : {}),
      ...((citi.mileagePasteRaw ?? citi.rawUnprocessedData ?? "").trim()
        ? { sourceRaw: (citi.mileagePasteRaw || citi.rawUnprocessedData || "").trim() }
        : {}),
    });
  }
  return out;
}

/**
 * LTAB meklē tikai pēc LV numurzīmes. Ja CSDD dati ir, bet derīgas LV numurzīmes nav (ārzemju / noņemts auto),
 * klienta PDF LTAB bloks saka to skaidri, nevis paliek tukšs.
 */
export function ltabNotPossibleNoLvPlate(csdd: CsddFormFields | null | undefined): boolean {
  if (!csdd) return false;
  const reg = csdd.registry?.data;
  const hasCsddData = Boolean(reg || (csdd.registrationStatus ?? "").trim() || (csdd.vin ?? "").trim());
  if (!hasCsddData) return false;
  const plate = (reg?.registrationNumber ?? "").trim() || (csdd.registrationNumber ?? "").trim();
  return !plate || !isValidLtabPlate(plate);
}

export function toPdfLtabManualBlock(
  b: LtabBlockState,
  opts?: { csdd?: CsddFormFields | null },
): ClientManualLtabBlockPdf | null {
  if (!ltabBlockHasContent(b)) {
    if (opts && ltabNotPossibleNoLvPlate(opts.csdd)) {
      return { rows: [], comments: "", statusNote: LTAB_NOT_POSSIBLE_NO_LV_PLATE_LV };
    }
    return null;
  }
  return {
    rows: b.rows.filter(ltabRowHasData),
    comments: b.comments.trim(),
    ...syncedSourceBlockPhotos(b),
    ...(ltabCertificateHasContent(b.certificate) ? { certificate: b.certificate } : {}),
  };
}

function mapUnknownArrayToAutoRecordsRows(rowsIn: unknown[]): AutoRecordsServiceRow[] {
  return rowsIn.map((row) => {
    if (!row || typeof row !== "object") return emptyAutoRecordsServiceRow();
    const x = row as Record<string, unknown>;
    return {
      date: String(x.date ?? "").slice(0, 40),
      odometer: String(x.odometer ?? "").slice(0, 40),
      country: String(x.country ?? "").slice(0, 120),
    };
  });
}

function normalizeParsedAutoRecordsRows(rawRows: AutoRecordsServiceRow[]): AutoRecordsServiceRow[] {
  const { head, trailing } = splitTrailingEmptyBy(rawRows, autoRecordsRowHasData);
  const dataRows = head.filter(autoRecordsRowHasData);
  const sorted = sortAutoRecordsDescending(dataRows);
  const clip = (r: AutoRecordsServiceRow) => ({
    date: formatAutoRecordsDateForOutput(r.date),
    odometer: normalizeAutoRecordsOdometer(r.odometer) || r.odometer.replace(/\D/g, ""),
    country: normalizeCountryNameLv(r.country.replace(/\s+/g, " ").trim()),
  });
  const normalized = sorted.map(clip);
  const normalizedTrailing = trailing.map(clip);
  const out = [...normalized, ...normalizedTrailing];
  return out.length > 0 ? out : [emptyAutoRecordsServiceRow()];
}

function parseOutvinDealerReportRaw(raw: unknown): OutvinDealerReport | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const base = emptyOutvinDealerReport();
  base.vehicleInfo = parseOutvinVehicleInfoRaw(o.vehicleInfo);
  if (typeof o.accidentCheck === "string") base.accidentCheck = o.accidentCheck.slice(0, 8000);
  if (typeof o.stolenCheck === "string") base.stolenCheck = o.stolenCheck.slice(0, 8000);
  if (Array.isArray(o.equipment)) {
    base.equipment = o.equipment
      .map((line) => {
        if (!line || typeof line !== "object") return { code: "", description: "" };
        const x = line as Record<string, unknown>;
        return {
          code: String(x.code ?? "").slice(0, 32),
          description: String(x.description ?? "").slice(0, 400),
        };
      })
      .filter((l) => l.code.trim() || l.description.trim());
  }
  return outvinDealerReportHasContent(base) ? base : undefined;
}

function parseAutoRecordsBlockRaw(raw: Record<string, unknown>): AutoRecordsBlockState {
  if (
    "serviceHistory" in raw ||
    "serviceWorks" in raw ||
    "rawUnprocessedData" in raw ||
    "outvinReport" in raw ||
    "outvin" in raw ||
    "photos" in raw ||
    "photoGroups" in raw
  ) {
    const rowsIn = Array.isArray(raw.serviceHistory) ? raw.serviceHistory : [];
    const serviceWorks = normalizeAutoRecordsServiceWorkRows(raw.serviceWorks);
    // Nobraukuma rindas ar datumu nākotnē nav fakts (Nils 23.11.2026) - izmet jau nolasot.
    const rawRows = dropFutureDatedRows(mapUnknownArrayToAutoRecordsRows(rowsIn));
    const normalized = normalizeParsedAutoRecordsRows(rawRows);
    const outvinReport = parseOutvinDealerReportRaw(raw.outvinReport);
    const outvin = parseOutvinDataBundleRaw(raw.outvin);
    const synced = syncAutoRecordsPhotoGroupsAndFlat(
      normalizeAutoRecordsPhotoGroups(raw.photoGroups, raw.photos),
    );
    return {
      rawUnprocessedData: String(raw.rawUnprocessedData ?? "").slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN),
      serviceHistory: normalized,
      serviceWorks,
      comments: typeof raw.comments === "string" ? raw.comments.slice(0, 12000) : "",
      serviceHistoryNotes:
        typeof raw.serviceHistoryNotes === "string" ? raw.serviceHistoryNotes.slice(0, 12000) : "",
      oilChangeIntervalNotes:
        typeof raw.oilChangeIntervalNotes === "string"
          ? raw.oilChangeIntervalNotes.slice(0, 12000)
          : "",
      photos: synced.photos,
      photoGroups: synced.photoGroups,
      hidePhotoWatermarks: raw.hidePhotoWatermarks === true,
      aiContextRaw: clipAiContextRaw(raw.aiContextRaw),
      oneautoIngest: parseOneautoIngestRaw(raw.oneautoIngest),
      ...(() => {
        const speckrSnapshot = parseSpeckrOrderSnapshotRaw(raw.speckrSnapshot);
        return speckrSnapshot ? { speckrSnapshot } : {};
      })(),
      ...(outvin ? { outvin } : {}),
      ...(outvinReport ? { outvinReport } : {}),
      ...("pdfChecklist" in raw ? { pdfChecklist: normalizeSourcePdfChecklist(raw.pdfChecklist) } : {}),
      ...(() => {
        const chart = normalizeOilIntervalChart(raw.oilIntervalChart);
        return chart ? { oilIntervalChart: chart } : {};
      })(),
      ...(() => {
        const dealerPhotos = normalizeDealerPhotos(raw.dealerPhotos);
        return dealerPhotos ? { dealerPhotos } : {};
      })(),
      ...(() => {
        const equipmentHighlights = normalizeEquipmentHighlightMap(raw.equipmentHighlights);
        return equipmentHighlights ? { equipmentHighlights } : {};
      })(),
    };
  }
  const legacy = parseStandardBlockRaw(raw);
  const legacyText = standardBlockToPlainText(legacy).trim();
  if (!legacyText) return emptyAutoRecordsBlock();
  return {
    rawUnprocessedData: legacyText.slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN),
    serviceHistory: [emptyAutoRecordsServiceRow()],
    serviceWorks: [emptyAutoRecordsServiceWorkRow()],
    comments: "",
    serviceHistoryNotes: "",
    oilChangeIntervalNotes: "",
    photos: [],
    photoGroups: [],
    aiContextRaw: "",
  };
}

function parseStandardBlockRaw(raw: Record<string, unknown>): StandardSourceBlockState {
  const rowsIn = Array.isArray(raw.rows) ? raw.rows : [];
  const rows: SourceDataRow[] = rowsIn
    .map((row) => {
      if (!row || typeof row !== "object") return emptyDataRow();
      const x = row as Record<string, unknown>;
      return {
        date: String(x.date ?? "").slice(0, 120),
        km: String(x.km ?? "").slice(0, 120),
        amount: String(x.amount ?? "").slice(0, 120),
      };
    })
    .filter((row) => row.date || row.km || row.amount);
  const comments = typeof raw.comments === "string" ? raw.comments : "";
  return {
    rows: rows.length > 0 ? rows : [emptyDataRow()],
    comments,
  };
}

export function migrateLegacyVendorBlock(legacy: StandardSourceBlockState): VendorAvotuBlockState {
  const rows = legacy.rows;
  const mileageFromLegacy = rows
    .map((r) => ({
      date: formatAutoRecordsDateForOutput(r.date),
      odometer: normalizeAutoRecordsOdometer(r.km) || r.km.replace(/\D/g, ""),
      country: "",
    }))
    .filter(autoRecordsRowHasData);
  const sorted = sortAutoRecordsDescending(mileageFromLegacy);
  const serviceHistory = sorted.length > 0 ? sorted : [emptyAutoRecordsServiceRow()];

  const incidentsFromAmount = rows
    .filter((r) => r.amount.trim().length > 0)
    .map((r) => ({
      incidentNo: "",
      csngDate: r.date.trim().slice(0, 120),
      lossAmount: r.amount.trim().slice(0, 120),
    }));
  const incidents = incidentsFromAmount.length > 0 ? incidentsFromAmount : [emptyLtabRow()];

  return {
    serviceHistory,
    incidents,
    comments: legacy.comments,
    aiContextRaw: "",
    photos: [],
    photoGroups: [],
  };
}

function normalizeVendorMileageRowsFromRaw(rowsIn: unknown[]): AutoRecordsServiceRow[] {
  return normalizeParsedAutoRecordsRows(mapUnknownArrayToAutoRecordsRows(rowsIn));
}

function normalizeVendorIncidentsFromRaw(rowsIn: unknown[]): LtabIncidentRow[] {
  const rows: LtabIncidentRow[] = rowsIn.map((row) => {
    if (!row || typeof row !== "object") return emptyLtabRow();
    const x = row as Record<string, unknown>;
    return normalizeLtabIncidentRow({
      incidentNo: String(x.incidentNo ?? "").slice(0, 120),
      csngDate: String(x.csngDate ?? "").slice(0, 120),
      lossAmount: String(x.lossAmount ?? "").slice(0, 120),
    });
  });
  const { head, trailing } = splitTrailingEmptyBy(rows, ltabRowHasData);
  const dataRows = head.filter(ltabRowHasData);
  const out = [...dataRows, ...trailing];
  return out.length > 0 ? out : [emptyLtabRow()];
}

function parseVendorAvotuBlockRaw(raw: Record<string, unknown>): VendorAvotuBlockState {
  if ("serviceHistory" in raw || "incidents" in raw || "photos" in raw || "photoGroups" in raw) {
    const shIn = Array.isArray(raw.serviceHistory) ? raw.serviceHistory : [];
    const incIn = Array.isArray(raw.incidents) ? raw.incidents : [];
    const timelineIn = Array.isArray(raw.vehicleHistoryTimeline) ? raw.vehicleHistoryTimeline : [];
    const damageIn = Array.isArray(raw.damageDetails) ? raw.damageDetails : [];
    return {
      serviceHistory: normalizeVendorMileageRowsFromRaw(shIn as unknown[]),
      incidents: normalizeVendorIncidentsFromRaw(incIn as unknown[]),
      comments: typeof raw.comments === "string" ? raw.comments.slice(0, 12000) : "",
      aiContextRaw: clipAiContextRaw(raw.aiContextRaw),
      ...(typeof raw.mileagePasteRaw === "string"
        ? { mileagePasteRaw: raw.mileagePasteRaw.slice(0, ADMIN_MILEAGE_PASTE_RAW_MAX_LEN) }
        : {}),
      ...(timelineIn.length > 0
        ? { vehicleHistoryTimeline: timelineIn.map(normalizeCarVerticalTimelineRow) }
        : {}),
      ...(damageIn.length > 0
        ? {
            damageDetails: damageIn.map((row) => {
              const x = row as Record<string, unknown>;
              return {
                date: String(x.date ?? "").slice(0, 40),
                country: String(x.country ?? "").slice(0, 120),
                lossAmount: normalizeLossAmountEurDisplay(String(x.lossAmount ?? "")).slice(0, 120),
                damagedSides: String(x.damagedSides ?? "").slice(0, 500),
                damageGroups: String(x.damageGroups ?? "").slice(0, 600),
              };
            }),
          }
        : {}),
      ...("pdfChecklist" in raw ? { pdfChecklist: normalizeSourcePdfChecklist(raw.pdfChecklist) } : {}),
      ...previousSearchesField(raw.previousSearches),
      ...syncedSourceBlockPhotos(raw),
    };
  }
  return migrateLegacyVendorBlock(parseStandardBlockRaw(raw));
}

function parseLtabBlockRaw(raw: Record<string, unknown>): LtabBlockState {
  const rowsIn = Array.isArray(raw.rows) ? raw.rows : [];
  const comments = typeof raw.comments === "string" ? raw.comments : "";
  const pdfImportRaw = typeof raw.pdfImportRaw === "string" ? raw.pdfImportRaw.slice(0, ADMIN_PDF_IMPORT_RAW_MAX_LEN) : "";
  const certificate = parseLtabCertificateRaw(raw.certificate);
  const rows: LtabIncidentRow[] = rowsIn.map((row) => {
    if (!row || typeof row !== "object") return emptyLtabRow();
    const x = row as Record<string, unknown>;
    if ("incidentNo" in x || "csngDate" in x || "lossAmount" in x) {
      return normalizeLtabIncidentRow({
        incidentNo: String(x.incidentNo ?? "").slice(0, 120),
        csngDate: String(x.csngDate ?? "").slice(0, 120),
        lossAmount: String(x.lossAmount ?? "").slice(0, 120),
      });
    }
    return normalizeLtabIncidentRow({
      incidentNo: String(x.km ?? "").slice(0, 120),
      csngDate: String(x.date ?? "").slice(0, 120),
      lossAmount: String(x.amount ?? "").slice(0, 120),
    });
  });
  const withCert = (base: LtabBlockState): LtabBlockState =>
    certificate ? { ...base, certificate } : base;
  if (rows.length === 0) {
    return withCert({
      rows: [emptyLtabRow()],
      comments,
      aiContextRaw: clipAiContextRaw(raw.aiContextRaw),
      ...(pdfImportRaw ? { pdfImportRaw } : {}),
      ...syncedSourceBlockPhotos(raw),
    });
  }
  const { head, trailing } = splitTrailingEmptyBy(rows, ltabRowHasData);
  const dataRows = head.filter(ltabRowHasData);
  const combined = [...dataRows, ...trailing];
  return withCert({
    rows: combined.length > 0 ? combined : [emptyLtabRow()],
    comments,
    aiContextRaw: clipAiContextRaw(raw.aiContextRaw),
    ...(pdfImportRaw ? { pdfImportRaw } : {}),
    ...syncedSourceBlockPhotos(raw),
  });
}

function parseCsddMileageHistoryRaw(raw: unknown): CsddMileageHistoryRow[] {
  if (!Array.isArray(raw)) return [];
  const rows: CsddMileageHistoryRow[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const x = row as Record<string, unknown>;
    rows.push({
      date: String(x.date ?? "").slice(0, 120),
      odometer: String(x.odometer ?? "").slice(0, 120),
    });
  }
  return rows;
}

function parseCsddMileageAbroadRaw(raw: unknown): CsddMileageAbroadRow[] {
  if (!Array.isArray(raw)) return [];
  const rows: CsddMileageAbroadRow[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const x = row as Record<string, unknown>;
    rows.push({
      date: String(x.date ?? "").slice(0, 120),
      odometer: String(x.odometer ?? "").slice(0, 120),
    });
  }
  return rows;
}

function parseCsddMileageUnifiedRaw(raw: unknown): CsddMileageRow[] {
  if (!Array.isArray(raw)) return [];
  const rows: CsddMileageRow[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const x = row as Record<string, unknown>;
    /** Bez „country” JSON atslēgas nenoklusējam LV — citādi ārvalstu rindas kļūst par „Latvija”. */
    const country = "country" in x ? normalizeCountryNameLv(String(x.country ?? "").slice(0, 120).trim()) : "";
    rows.push({
      date: String(x.date ?? "").slice(0, 120),
      odometer: String(x.odometer ?? "").slice(0, 120),
      country,
    });
  }
  return rows;
}

/** Vecā JSON struktūra → apvienots masīvs; ārvalstu rindām bez valsts — tukša (PDF: „—”). */
function mergeLegacyMileageArrays(
  lv: CsddMileageHistoryRow[],
  abroad: CsddMileageAbroadRow[],
): CsddMileageRow[] {
  const out: CsddMileageRow[] = [];
  for (const r of lv) {
    if (!r.date.trim() && !r.odometer.trim()) continue;
    out.push({ date: r.date, odometer: r.odometer, country: CSDD_MILEAGE_COUNTRY_LV });
  }
  for (const r of abroad) {
    if (!r.date.trim() && !r.odometer.trim()) continue;
    out.push({ date: r.date, odometer: r.odometer, country: "" });
  }
  return finalizeMileageHistory(out);
}

function clipCsddField(v: unknown, max: number): string {
  return String(v ?? "").slice(0, max);
}

function parseCsddInspectionWarningStoredRaw(raw: unknown): CsddInspectionWarningRow[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const o = item as Record<string, unknown>;
      const text = clipCsddField(o.text, 2000);
      const sev = o.severity;
      const severity: CsddInspectionWarningSeverity =
        sev === "gray" || sev === "yellow" || sev === "red" ? sev : "yellow";
      if (!text.trim()) return null;
      return { text, severity };
    })
    .filter((r): r is CsddInspectionWarningRow => r != null);
}

/** Daļiņu skaits tikai tad, ja saglabāts (vecajiem melnrakstiem lauka nav). */
function particleNumberStoredField(raw: unknown): { particleNumber?: string } {
  const v = clipCsddField(raw, 40).trim();
  return v ? { particleNumber: v } : {};
}

function parseCsddPreviousInspectionStoredRaw(raw: unknown): CsddPreviousInspectionBlock {
  if (!raw || typeof raw !== "object") return emptyCsddPreviousInspectionBlock();
  const o = raw as Record<string, unknown>;
  const ratingRaw = o.ratingLevel;
  const ratingLevel =
    ratingRaw === 1 || ratingRaw === 2 || ratingRaw === 3 ? ratingRaw : null;
  return {
    inspectionType: clipCsddField(o.inspectionType, 120),
    inspectionDateText: clipCsddField(o.inspectionDateText, 40),
    nextInspectionDateText: clipCsddField(o.nextInspectionDateText, 40),
    odometer: clipCsddField(o.odometer, 20),
    ratingLabel: clipCsddField(o.ratingLabel, 200),
    ratingLevel,
    smokeCoefficient: clipCsddField(o.smokeCoefficient, 40),
    ...particleNumberStoredField(o.particleNumber),
    // Saglabātajos melnrakstos piezīmēs var būt daļiņu priedēklis / defektu galvene - lasot notīra (dati netiek pārrakstīti).
    notes: cleanCsddInspectionNotes(clipCsddField(o.notes, 2000)),
    defects: parseCsddInspectionDefectStoredRaw(o.defects),
  };
}

function parseCsddInspectionDefectStoredRaw(raw: unknown): CsddInspectionDefectRow[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const o = item as Record<string, unknown>;
      const code = clipCsddField(o.code, 40);
      const rating = clipCsddField(o.rating, 4);
      const description = clipCsddField(o.description, 2000);
      if (!code.trim() && !rating.trim() && !description.trim()) return null;
      return { code, rating, description };
    })
    .filter((r): r is CsddInspectionDefectRow => r != null);
}

function parseCsddTechnicalInspectionStoredRaw(raw: unknown): CsddTechnicalInspectionRow[] {
  if (!Array.isArray(raw)) return [];
  // Viena kārtība visur (CSDD API, tadati, maksas izziņa, PDF imports): jaunākā augšā.
  return sortCsddInspectionRows(raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const o = item as Record<string, unknown>;
      const ratingRaw = o.ratingLevel;
      const maxDefectRaw = o.maxDefectLevel;
      const ratingLevel =
        ratingRaw === 1 || ratingRaw === 2 || ratingRaw === 3 ? ratingRaw : null;
      const maxDefectLevel =
        maxDefectRaw === 1 || maxDefectRaw === 2 || maxDefectRaw === 3 ? maxDefectRaw : null;
      return {
        date: clipCsddField(o.date, 20),
        inspectionType: clipCsddField(o.inspectionType, 120),
        ratingLabel: clipCsddField(o.ratingLabel, 200),
        ratingLevel,
        maxDefectLevel,
        smokeCoefficient: clipCsddField(o.smokeCoefficient, 40),
        ...particleNumberStoredField(o.particleNumber),
        notes: cleanCsddInspectionNotes(clipCsddField(o.notes, 500)),
        defects: parseCsddInspectionDefectStoredRaw(o.defects),
      };
    })
    .filter((r): r is CsddTechnicalInspectionRow => r != null && r.date.trim().length > 0));
}

/** Dūmainībai jābūt skaitlim; vecos melnrakstos tur var būt nākamās sadaļas virsraksts («Tehnisko apskašu vēsture»). */
function storedOpacityCoefficient(raw: unknown): string {
  const v = clipCsddField(raw, 40);
  return /^\s*\d/.test(v) ? v : "";
}

function parseCsddOwnerEventsStoredRaw(raw: unknown): CsddOwnerChangeRow[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const o = item as Record<string, unknown>;
      const date = clipCsddField(o.date, 20);
      const label = clipCsddField(o.label, 200);
      if (!date.trim() && !label.trim()) return null;
      return { date, label };
    })
    .filter((r): r is CsddOwnerChangeRow => r != null);
}

function parseCsddStoredFieldsRaw(raw: Record<string, unknown>): Omit<CsddFormFields, "mileageHistory"> {
  return {
    rawUnprocessedData: clipCsddField(raw.rawUnprocessedData, CSDD_RAW_UNPROCESSED_MAX_LEN),
    makeModel: clipCsddField(raw.makeModel, 240),
    registrationNumber: clipCsddField(raw.registrationNumber, 40),
    firstRegistration: clipCsddField(raw.firstRegistration, 40),
    firstRegistrationLatvia: clipCsddField(raw.firstRegistrationLatvia, 40),
    nextInspectionDate: clipCsddField(raw.nextInspectionDate, 40),
    prevInspectionDate: clipCsddField(raw.prevInspectionDate, 40),
    engineDisplacementCm3: clipCsddField(raw.engineDisplacementCm3, 40),
    enginePowerKw: clipCsddField(raw.enginePowerKw, 40),
    fuelType: clipCsddField(raw.fuelType, 80),
    emissionStandard: clipCsddField(raw.emissionStandard, 40),
    vehicleType: clipCsddField(raw.vehicleType, 160),
    grossMassKg: clipCsddField(raw.grossMassKg, 40),
    curbMassKg: clipCsddField(raw.curbMassKg, 40),
    seatCount: clipCsddField(raw.seatCount, 16),
    roadTaxEur: clipCsddField(raw.roadTaxEur, 80),
    registrationStatus: clipCsddField(raw.registrationStatus, 120),
    opacityCoefficient: storedOpacityCoefficient(raw.opacityCoefficient),
    particulateMatter: clipCsddField(raw.particulateMatter, 80),
    previousRegistrationCountry: clipCsddField(raw.previousRegistrationCountry, 120),
    ownerCountLatvia: clipCsddField(raw.ownerCountLatvia, 8),
    vin: clipCsddField(raw.vin, 40),
    modelYear: clipCsddField(raw.modelYear, 8),
    color: clipCsddField(raw.color, 80),
    electricPowerKw: clipCsddField(raw.electricPowerKw, 40),
    electricPowerKw2: clipCsddField(raw.electricPowerKw2, 40),
    cocCategory: clipCsddField(raw.cocCategory, 40),
    cocType: clipCsddField(raw.cocType, 80),
    cocApprovalNumber: clipCsddField(raw.cocApprovalNumber, 120),
    cocVariant: clipCsddField(raw.cocVariant, 120),
    cocVersion: clipCsddField(raw.cocVersion, 160),
    insuranceValidUntil: clipCsddField(raw.insuranceValidUntil, 40),
    technicalInspectionHistory: parseCsddTechnicalInspectionStoredRaw(raw.technicalInspectionHistory),
    ownerRegistrationEvents: parseCsddOwnerEventsStoredRaw(raw.ownerRegistrationEvents),
    prevInspectionBlock: parseCsddPreviousInspectionStoredRaw(raw.prevInspectionBlock),
    prevInspectionWarnings: parseCsddInspectionWarningStoredRaw(raw.prevInspectionWarnings),
    technicalInspectionWarnings: parseCsddInspectionWarningStoredRaw(raw.technicalInspectionWarnings),
    comments: clipCsddField(raw.comments, 12000),
    aiContextRaw: clipCsddField(raw.aiContextRaw, ADMIN_MILEAGE_PASTE_RAW_MAX_LEN),
    ...("pdfChecklist" in raw ? { pdfChecklist: normalizeSourcePdfChecklist(raw.pdfChecklist) } : {}),
    ...syncedSourceBlockPhotos(raw),
    ...parseCsddRegistryLockStoredRaw(raw),
    ...(parseCsddMeasurementsCarryStored(raw.measurementsCarry) ? { measurementsCarry: parseCsddMeasurementsCarryStored(raw.measurementsCarry) } : {}),
  };
}

const CSDD_REGISTRY_DATA_KEYS = [
  "registrationNumber",
  "vin",
  "make",
  "model",
  "year",
  "fuel",
  "powerKw",
  "electricPowerKw",
  "electricPowerKw2",
  "displacementCm3",
  "firstRegistrationIso",
  "color",
  "vehicleKind",
  "cocCategory",
  "cocType",
  "cocApprovalNumber",
  "cocVariant",
  "cocVersion",
  "grossMassKg",
  "curbMassKg",
  "insuranceEndIso",
  "inspectionValidUntilIso",
] as const satisfies readonly (keyof CsddRegistrySnapshot["data"])[];

/** `registry` / `apiUnlocked` / `conflicts` no saglabātā JSON (nezināmus laukus izmet). */
function parseCsddRegistryLockStoredRaw(
  raw: Record<string, unknown>,
): Pick<CsddFormFields, "registry" | "apiUnlocked" | "conflicts"> {
  const out: Pick<CsddFormFields, "registry" | "apiUnlocked" | "conflicts"> = {};
  const reg = raw.registry;
  if (reg && typeof reg === "object" && !Array.isArray(reg)) {
    const r = reg as Record<string, unknown>;
    const d = r.data && typeof r.data === "object" ? (r.data as Record<string, unknown>) : null;
    if (d) {
      const data = {} as CsddRegistrySnapshot["data"];
      for (const k of CSDD_REGISTRY_DATA_KEYS) data[k] = clipCsddField(d[k], 200);
      out.registry = {
        nr1: clipCsddField(r.nr1, 40),
        fetchedAt: clipCsddField(r.fetchedAt, 40),
        data,
      };
    }
  }
  if (Array.isArray(raw.apiUnlocked)) {
    out.apiUnlocked = raw.apiUnlocked
      .filter((k): k is string => typeof k === "string")
      .map((k) => k.slice(0, 60))
      .slice(0, 40);
  }
  if (raw.conflicts && typeof raw.conflicts === "object" && !Array.isArray(raw.conflicts)) {
    const conflicts: Record<string, CsddFieldConflict> = {};
    for (const [k, v] of Object.entries(raw.conflicts as Record<string, unknown>).slice(0, 40)) {
      if (!v || typeof v !== "object") continue;
      const o = v as Record<string, unknown>;
      const value = clipCsddField(o.value, 400);
      if (!value.trim()) continue;
      const source = o.source === "pdf" || o.source === "manual" ? o.source : "raw";
      conflicts[k.slice(0, 60)] = { value, source };
    }
    if (Object.keys(conflicts).length > 0) out.conflicts = conflicts;
  }
  return out;
}

function parseCsddFieldsRaw(raw: Record<string, unknown>): CsddFormFields {
  const base = parseCsddStoredFieldsRaw(raw);
  if ("mileageHistory" in raw && Array.isArray(raw.mileageHistory)) {
    const unified = parseCsddMileageUnifiedRaw(raw.mileageHistory);
    return {
      ...base,
      mileageHistory: finalizeMileageHistory(unified),
    };
  }
  const mileage = parseCsddMileageHistoryRaw(raw.mileageHistoryLv);
  const mileageAbroad = parseCsddMileageAbroadRaw(raw.mileageHistoryAbroad);
  const merged = mergeLegacyMileageArrays(mileage, mileageAbroad);
  return {
    ...base,
    mileageHistory: merged,
  };
}

function parseTirgusBlockRaw(raw: Record<string, unknown>): TirgusFormFields {
  const clip = (v: unknown) => String(v ?? "").slice(0, 4000);
  if (
    "listedForSale" in raw ||
    "listingCreated" in raw ||
    "priceDrop" in raw ||
    "priceHistory" in raw ||
    "listingMileageOdometer" in raw ||
    "photos" in raw ||
    "photoGroups" in raw
  ) {
    return {
      listedForSale: clip(raw.listedForSale),
      listingCreated: clip(raw.listingCreated),
      priceDrop: clip(raw.priceDrop),
      comments: typeof raw.comments === "string" ? raw.comments : "",
      aiContextRaw: clip(raw.aiContextRaw),
      priceHistory: parseTirgusPriceHistoryRaw(raw.priceHistory),
      listingMileageOdometer: clip(raw.listingMileageOdometer).slice(0, 40),
      listingMileageDate: clip(raw.listingMileageDate).slice(0, 40),
      listingMileageCountry: clip(raw.listingMileageCountry).slice(0, 120),
      ...syncedListingHistoryPhotos(raw),
    };
  }
  if ("rows" in raw || "comments" in raw) {
    const old = parseStandardBlockRaw(raw);
    const t = standardBlockToPlainText(old).trim();
    return t ? { ...emptyTirgusFields(), comments: t } : emptyTirgusFields();
  }
  return emptyTirgusFields();
}

/** Vecais CSDD { rows, comments } → rindas raw, komentārs atsevišķi. */
export function migrateLegacyCsddBlock(old: StandardSourceBlockState): CsddFormFields {
  const rowLines = old.rows
    .filter(rowHasData)
    .map((r) => `${r.date.trim()}\t${r.km.trim()}\t${r.amount.trim()}`);
  const rowText = rowLines.join("\n").trim();
  const c = old.comments.trim();
  if (!rowText && !c) return emptyCsddFields();
  return { ...emptyCsddFields(), rawUnprocessedData: rowText, comments: c };
}

function wsStr(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function repairVendorBlock(b: VendorAvotuBlockState | undefined): VendorAvotuBlockState {
  const e = emptyVendorAvotuBlock();
  if (!b) return e;
  const incidents = (Array.isArray(b.incidents) ? b.incidents : e.incidents).map((r) =>
    normalizeLtabIncidentRow({
      incidentNo: wsStr(r?.incidentNo),
      csngDate: wsStr(r?.csngDate),
      lossAmount: normalizeLossAmountEurDisplay(wsStr(r?.lossAmount)),
    }),
  );
  return {
    serviceHistory: Array.isArray(b.serviceHistory) ? b.serviceHistory : e.serviceHistory,
    incidents,
    comments: wsStr(b.comments),
    aiContextRaw: wsStr(b.aiContextRaw),
    ...(typeof b.mileagePasteRaw === "string" ? { mileagePasteRaw: b.mileagePasteRaw } : {}),
    ...(Array.isArray(b.vehicleHistoryTimeline)
      ? { vehicleHistoryTimeline: b.vehicleHistoryTimeline.map(normalizeCarVerticalTimelineRow) }
      : {}),
    ...(Array.isArray(b.damageDetails) ? { damageDetails: b.damageDetails } : {}),
    ...(b.pdfChecklist ? { pdfChecklist: b.pdfChecklist } : {}),
    ...previousSearchesField(b.previousSearches),
    ...syncedSourceBlockPhotos(b),
  };
}

function previousSearchesField(raw: unknown): { previousSearches?: AutodnaPreviousSearch[] } {
  const rows = normalizeAutodnaPreviousSearches(raw);
  return rows.length ? { previousSearches: rows } : {};
}

/**
 * Vendor formas rindas → CARFAX bloks. Migrācija lasīšanas brīdī (#1204 → patstāvīgs bloks): rindas, komentāri,
 * foto paliek; vecais `pdfChecklist` (AutoDNA / CarVertical ķekši) pāriet komentāra tekstā, `mileagePasteRaw` -
 * AI kontekstā. Tukšās rindu sagataves (AutoDNA/CarVertical tabulu tukšā rinda) netiek saglabātas.
 */
function carfaxFromVendorShape(
  v: VendorAvotuBlockState,
  extra: { report: CarfaxReport | null; usReport?: CarfaxReport | null; purchase: CarfaxPurchaseRequest | undefined },
): CarfaxBlockState {
  const legacyChecklist = sourcePdfChecklistHasAny(v.pdfChecklist) ? v.pdfChecklist : undefined;
  const comments = legacyChecklist ? mergePdfChecklistAndComments(legacyChecklist, v.comments ?? "") : (v.comments ?? "");
  const pasteRaw = wsStr(v.mileagePasteRaw).trim();
  const aiContextRaw = pasteRaw && !wsStr(v.aiContextRaw).includes(pasteRaw)
    ? [wsStr(v.aiContextRaw).trim(), pasteRaw].filter(Boolean).join("\n\n")
    : wsStr(v.aiContextRaw);
  return {
    ...(extra.report ? { report: extra.report } : {}),
    ...(extra.usReport ? { usReport: { ...extra.usReport, market: "us" as const } } : {}),
    ...(extra.purchase ? { purchase: extra.purchase } : {}),
    serviceHistory: (v.serviceHistory ?? []).filter(autoRecordsRowHasData),
    incidents: (v.incidents ?? []).filter(ltabRowHasData),
    ...(v.vehicleHistoryTimeline ? { vehicleHistoryTimeline: v.vehicleHistoryTimeline.filter(carVerticalTimelineRowHasData) } : {}),
    ...(v.damageDetails ? { damageDetails: v.damageDetails } : {}),
    comments,
    aiContextRaw,
    photos: v.photos ?? [],
    photoGroups: v.photoGroups ?? [],
    hidePhotoWatermarks: v.hidePhotoWatermarks === true,
  };
}

function repairCarfaxBlock(b: CarfaxBlockState | undefined): CarfaxBlockState {
  if (!b || typeof b !== "object") return emptyCarfaxBlock();
  return carfaxFromVendorShape(repairVendorBlock(b as VendorAvotuBlockState), {
    report: normalizeCarfaxReport(b.report),
    usReport: normalizeCarfaxReport(b.usReport),
    purchase: normalizeCarfaxPurchaseRequest(b.purchase),
  });
}

export function parseCarfaxBlockRaw(raw: Record<string, unknown>): CarfaxBlockState {
  const hasRowShape = "serviceHistory" in raw || "incidents" in raw || "photos" in raw || "photoGroups" in raw;
  return carfaxFromVendorShape(hasRowShape ? parseVendorAvotuBlockRaw(raw) : emptyVendorAvotuBlock(), {
    report: normalizeCarfaxReport(raw.report),
    usReport: normalizeCarfaxReport(raw.usReport),
    purchase: normalizeCarfaxPurchaseRequest(raw.purchase),
  });
}

function repairCitiSection(s: CitiAvotiSectionState | undefined): CitiAvotiSectionState {
  const v = repairVendorBlock(s);
  return {
    ...v,
    rawUnprocessedData: wsStr(s?.rawUnprocessedData),
    label: wsStr(s?.label),
    ...citiPdfIdField(s?.pdfId),
  };
}

function citiPdfIdField(raw: unknown): { pdfId?: string } {
  return typeof raw === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(raw) ? { pdfId: raw } : {};
}

/** Pirms sadaļu dzēšanas / pārkārtošanas: sadaļām bez id piešķir to pašreizējo numuru (ķekši nenobīdās). */
export function freezeCitiSectionPdfIds(sections: CitiAvotiSectionState[]): CitiAvotiSectionState[] {
  return sections.map((s, i) => (s.pdfId ? s : { ...s, pdfId: String(i) }));
}

/** Jaunas sadaļas id (nesakrīt ar iesaldētajiem numuriem). */
export function newCitiSectionPdfId(): string {
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Garantē masīvus un string laukus pēc merge (bojāts localStorage / daļējs stāvoklis). */
export function repairWorkspaceSourceBlocks(blocks: WorkspaceSourceBlocks): WorkspaceSourceBlocks {
  const d = createDefaultSourceBlocks();
  const csdd = blocks.csdd ?? d.csdd;
  const csddRepaired = backfillCsddExtendedFromRaw({
    ...d.csdd,
    ...csdd,
    mileageHistory: Array.isArray(csdd.mileageHistory) ? csdd.mileageHistory : d.csdd.mileageHistory,
    technicalInspectionHistory: Array.isArray(csdd.technicalInspectionHistory)
      ? csdd.technicalInspectionHistory
      : d.csdd.technicalInspectionHistory,
    ownerRegistrationEvents: Array.isArray(csdd.ownerRegistrationEvents)
      ? csdd.ownerRegistrationEvents
      : d.csdd.ownerRegistrationEvents,
    prevInspectionBlock:
      csdd.prevInspectionBlock && typeof csdd.prevInspectionBlock === "object"
        ? parseCsddPreviousInspectionStoredRaw(csdd.prevInspectionBlock)
        : d.csdd.prevInspectionBlock,
    prevInspectionWarnings: Array.isArray(csdd.prevInspectionWarnings)
      ? parseCsddInspectionWarningStoredRaw(csdd.prevInspectionWarnings)
      : d.csdd.prevInspectionWarnings,
    technicalInspectionWarnings: Array.isArray(csdd.technicalInspectionWarnings)
      ? parseCsddInspectionWarningStoredRaw(csdd.technicalInspectionWarnings)
      : d.csdd.technicalInspectionWarnings,
    comments: wsStr(csdd.comments),
    rawUnprocessedData: wsStr(csdd.rawUnprocessedData),
    aiContextRaw: wsStr(csdd.aiContextRaw),
    ...syncedSourceBlockPhotos(csdd),
  });
  const repaired = {
    csdd: csddRepaired,
    autodna: repairVendorBlock(blocks.autodna),
    carvertical: repairVendorBlock(blocks.carvertical),
    carfax: repairCarfaxBlock(blocks.carfax),
    tjekbil: repairVinRegistryBlock(blocks.tjekbil),
    finnik: repairVinRegistryBlock(blocks.finnik),
    traficom_fi: repairVinRegistryBlock(blocks.traficom_fi),
    mnt_ee: repairVinRegistryBlock(blocks.mnt_ee),
    lkf_ee: repairVinRegistryBlock(blocks.lkf_ee),
    carinfo: repairVinRegistryBlock(blocks.carinfo),
    auto_records: (() => {
      const synced = syncAutoRecordsPhotoGroupsAndFlat(
        normalizeAutoRecordsPhotoGroups(blocks.auto_records?.photoGroups, blocks.auto_records?.photos),
      );
      return {
        ...d.auto_records,
        ...blocks.auto_records,
        serviceHistory: Array.isArray(blocks.auto_records?.serviceHistory)
          ? blocks.auto_records.serviceHistory
          : d.auto_records.serviceHistory,
        serviceWorks: normalizeAutoRecordsServiceWorkRows(blocks.auto_records?.serviceWorks),
        comments: wsStr(blocks.auto_records?.comments),
        serviceHistoryNotes: wsStr(blocks.auto_records?.serviceHistoryNotes),
        oilChangeIntervalNotes: wsStr(blocks.auto_records?.oilChangeIntervalNotes),
        rawUnprocessedData: wsStr(blocks.auto_records?.rawUnprocessedData),
        photos: synced.photos,
        photoGroups: synced.photoGroups,
        hidePhotoWatermarks: blocks.auto_records?.hidePhotoWatermarks === true,
        aiContextRaw: wsStr(blocks.auto_records?.aiContextRaw),
        oneautoIngest: parseOneautoIngestRaw(blocks.auto_records?.oneautoIngest),
      };
    })(),
    cc_vin: seedCcVinDefaultComment(normalizeCcVinBlock(blocks.cc_vin)),
    asv: normalizeAsvBlock(blocks.asv),
    oneauto: parseOneautoBlockRaw(blocks.oneauto),
    ltab: {
      ...d.ltab,
      ...blocks.ltab,
      rows: Array.isArray(blocks.ltab?.rows) ? blocks.ltab.rows : d.ltab.rows,
      comments: wsStr(blocks.ltab?.comments),
      pdfImportRaw: wsStr(blocks.ltab?.pdfImportRaw),
      aiContextRaw: wsStr(blocks.ltab?.aiContextRaw),
      ...syncedSourceBlockPhotos(blocks.ltab ?? {}),
      ...(ltabCertificateHasContent(blocks.ltab?.certificate)
        ? { certificate: blocks.ltab.certificate }
        : ltabCertificateHasContent(d.ltab.certificate)
          ? { certificate: d.ltab.certificate }
          : {}),
    },
    tirgus: {
      listedForSale: wsStr(blocks.tirgus?.listedForSale),
      listingCreated: wsStr(blocks.tirgus?.listingCreated),
      priceDrop: wsStr(blocks.tirgus?.priceDrop),
      comments: wsStr(blocks.tirgus?.comments),
      aiContextRaw: wsStr(blocks.tirgus?.aiContextRaw),
      priceHistory: parseTirgusPriceHistoryRaw(blocks.tirgus?.priceHistory),
      listingMileageOdometer: wsStr(blocks.tirgus?.listingMileageOdometer).slice(0, 40),
      listingMileageDate: wsStr(blocks.tirgus?.listingMileageDate).slice(0, 40),
      listingMileageCountry: wsStr(blocks.tirgus?.listingMileageCountry).slice(0, 120),
      ...syncedListingHistoryPhotos(blocks.tirgus ?? {}),
    },
    citi_avoti: {
      sections: (blocks.citi_avoti?.sections ?? d.citi_avoti.sections).map(repairCitiSection),
    },
    listing_analysis: (() => {
      const synced = syncListingAnalysisPhotoGroupsAndFlat(
        normalizeListingAnalysisPhotoGroups(
          blocks.listing_analysis?.photoGroups,
          blocks.listing_analysis?.photos,
        ),
      );
      const coverPhoto = listingCoverFromRaw(blocks.listing_analysis?.coverPhoto);
      return {
        sellerPortrait: wsStr(blocks.listing_analysis?.sellerPortrait),
        photoAnalysis: wsStr(blocks.listing_analysis?.photoAnalysis),
        photos: synced.photos,
        photoGroups: synced.photoGroups,
        hidePhotoWatermarks: blocks.listing_analysis?.hidePhotoWatermarks === true,
        ...(coverPhoto === undefined ? {} : { coverPhoto }),
        extraSellerName: wsStr(blocks.listing_analysis?.extraSellerName),
        listingPasteRaw: wsStr(blocks.listing_analysis?.listingPasteRaw),
        listingSalesContext: wsStr(blocks.listing_analysis?.listingSalesContext),
        aiContextRaw: wsStr(blocks.listing_analysis?.aiContextRaw),
        ...sellerRecordFields(blocks.listing_analysis),
      };
    })(),
  };
  const folded = foldOneautoBlockIntoAutoRecords(repaired.auto_records, repaired.oneauto);
  return { ...repaired, auto_records: folded.autoRecords, oneauto: folded.oneauto };
}

export function mergeSourceBlocksWithDefaults(partial: unknown): WorkspaceSourceBlocks {
  const base = createDefaultSourceBlocks();
  if (!partial || typeof partial !== "object") return repairWorkspaceSourceBlocks(base);
  const o = partial as Record<string, unknown>;

  const rawCsdd = o.csdd;
  if (rawCsdd && typeof rawCsdd === "object") {
    const c = rawCsdd as Record<string, unknown>;
    const hasStructuredCsdd =
      "fields" in c ||
      "rawUnprocessedData" in c ||
      "nextInspectionDate" in c ||
      "mileageHistory" in c ||
      "mileageHistoryLv" in c ||
      "mileageHistoryAbroad" in c ||
      "makeModel" in c ||
      "registrationNumber" in c ||
      "firstRegistration" in c ||
      "detailedRatingRows" in c ||
      "prevInspectionBlock" in c ||
      "prevInspectionDefectRows" in c ||
      "comments" in c ||
      "photos" in c ||
      "photoGroups" in c;
    if (hasStructuredCsdd) {
      const fields = c.fields && typeof c.fields === "object" ? (c.fields as Record<string, unknown>) : c;
      base.csdd = { ...emptyCsddFields(), ...parseCsddFieldsRaw(fields) };
    } else if ("rows" in c || "comments" in c) {
      base.csdd = migrateLegacyCsddBlock(parseStandardBlockRaw(c));
    }
  }

  const rawAutoRecords = o.auto_records;
  if (rawAutoRecords && typeof rawAutoRecords === "object") {
    base.auto_records = parseAutoRecordsBlockRaw(rawAutoRecords as Record<string, unknown>);
  }

  const rawCcVin = o.cc_vin;
  if (rawCcVin && typeof rawCcVin === "object") {
    base.cc_vin = seedCcVinDefaultComment(normalizeCcVinBlock(rawCcVin));
  }

  const rawAsv = o.asv;
  if (rawAsv && typeof rawAsv === "object") {
    base.asv = normalizeAsvBlock(rawAsv);
  }

  const rawAutodna = o.autodna;
  if (rawAutodna && typeof rawAutodna === "object") {
    base.autodna = parseVendorAvotuBlockRaw(rawAutodna as Record<string, unknown>);
  }
  const rawCarvertical = o.carvertical;
  if (rawCarvertical && typeof rawCarvertical === "object") {
    base.carvertical = parseVendorAvotuBlockRaw(rawCarvertical as Record<string, unknown>);
  }
  const rawCarfax = o.carfax;
  if (rawCarfax && typeof rawCarfax === "object") {
    base.carfax = parseCarfaxBlockRaw(rawCarfax as Record<string, unknown>);
  }

  for (const key of REGISTRY_STYLE_BLOCK_KEYS) {
    const rawBlock = o[key];
    if (rawBlock && typeof rawBlock === "object") {
      base[key] = parseVinRegistryBlockRaw(rawBlock);
    }
  }

  const rawTirgus = o.tirgus;
  if (rawTirgus && typeof rawTirgus === "object") {
    base.tirgus = parseTirgusBlockRaw(rawTirgus as Record<string, unknown>);
  }

  const rawOneauto = o.oneauto;
  if (rawOneauto && typeof rawOneauto === "object") {
    base.oneauto = parseOneautoBlockRaw(rawOneauto);
  }

  const rawLtab = o.ltab;
  if (rawLtab && typeof rawLtab === "object") {
    base.ltab = parseLtabBlockRaw(rawLtab as Record<string, unknown>);
  }

  const rawListing = o.listing_analysis;
  if (rawListing && typeof rawListing === "object") {
    base.listing_analysis = parseListingAnalysisRaw(rawListing as Record<string, unknown>);
  }

  const rawCitiAvoti = o.citi_avoti;
  if (rawCitiAvoti && typeof rawCitiAvoti === "object") {
    base.citi_avoti = parseCitiAvotiRaw(rawCitiAvoti as Record<string, unknown>);
  }

  return reconcileRegistryBlockCountries(repairWorkspaceSourceBlocks(base));
}

function parseCitiAvotiSectionRaw(raw: unknown): CitiAvotiSectionState {
  if (!raw || typeof raw !== "object") return emptyCitiAvotiSection();
  const o = raw as Record<string, unknown>;
  const vendor =
    "serviceHistory" in o || "incidents" in o || "photos" in o || "photoGroups" in o ?
      parseVendorAvotuBlockRaw(o)
    : { ...emptyVendorAvotuBlock(), comments: typeof o.comments === "string" ? o.comments.slice(0, 12000) : "" };
  return {
    ...vendor,
    rawUnprocessedData:
      typeof o.rawUnprocessedData === "string" ? o.rawUnprocessedData.slice(0, ADMIN_RAW_UNPROCESSED_MAX_LEN) : "",
    label: typeof o.label === "string" ? o.label.slice(0, 120) : "",
    ...citiPdfIdField(o.pdfId),
  };
}

function parseCitiAvotiRaw(raw: Record<string, unknown>): CitiAvotiBlockState {
  if (Array.isArray(raw.sections)) {
    const sections = raw.sections.map((s) => parseCitiAvotiSectionRaw(s));
    return { sections: sections.length > 0 ? sections : [emptyCitiAvotiSection()] };
  }
  if ("serviceHistory" in raw || "incidents" in raw || "rawUnprocessedData" in raw || "label" in raw) {
    return { sections: [parseCitiAvotiSectionRaw(raw)] };
  }
  const legacy = typeof raw.comments === "string" ? raw.comments.slice(0, 12000) : "";
  return { sections: [{ ...emptyVendorAvotuBlock(), comments: legacy, rawUnprocessedData: "", label: "" }] };
}

export function migrateFlatWorkspaceToBlocks(flat: {
  csdd?: string;
  ltab?: string;
  tirgus?: string;
  citi?: string;
}): WorkspaceSourceBlocks {
  const b = createDefaultSourceBlocks();
  if (flat.csdd?.trim()) b.csdd = { ...emptyCsddFields(), rawUnprocessedData: flat.csdd.trim() };
  if (flat.ltab?.trim()) b.ltab = { ...emptyLtabBlock(), comments: flat.ltab.trim() };
  if (flat.tirgus?.trim()) b.tirgus = { ...emptyTirgusFields(), comments: flat.tirgus.trim() };
  if (flat.citi?.trim()) {
    b.citi_avoti = {
      sections: [{ ...emptyVendorAvotuBlock(), comments: flat.citi.trim(), rawUnprocessedData: "", label: "" }],
    };
  }
  return b;
}

export function hydrateWorkspaceFromStorage(raw: string | null): {
  sourceBlocks: WorkspaceSourceBlocks;
  iriss: string;
  apskatesPlāns: string;
  tehniskoRiskuAnalize: string;
  cenasAtbilstiba: string;
  previewConfirmed: boolean;
  pdfVisibility: PdfVisibilitySettings;
  pdfBannerInclude: ProvinBannerPdfInclude;
  manualBanners: ProvinManualBanner[];
  vehicleAiExtraction: VehicleAIExtraction | null;
  vehicleAiExtractionMeta: VehicleAiExtractionMeta | null;
  incidentPhotoGroups: IncidentPhotoGroup[];
  incidentPhotos: IncidentPhotoMeta[];
  sourceBlockWipes?: SourceBlockKey[];
  deletedPhotoIds?: string[];
  clearedFields?: Record<string, number>;
  technicalRiskMap?: TechnicalRiskMap;
  odometerAnomalyOverrides?: OdometerAnomalyOverride[];
  contradictionFeedback?: import("@/lib/contradiction-feedback").ContradictionFeedbackEntry[];
  dealerMajorWorkOverrides?: DealerMajorWorkOverride[];
  dealerSignals?: import("@/lib/dealer-signals-persist").DealerSignalsState;
} | null {
  if (!raw) return null;
  try {
    const p = deepSanitizeDraftStrings(JSON.parse(raw)) as Record<string, unknown>;
    let sourceBlocks: WorkspaceSourceBlocks;
    if (p.sourceBlocks && typeof p.sourceBlocks === "object") {
      sourceBlocks = mergeSourceBlocksWithDefaults(p.sourceBlocks);
    } else if ("csdd" in p || "ltab" in p || "tirgus" in p || "citi" in p) {
      sourceBlocks = migrateFlatWorkspaceToBlocks({
        csdd: typeof p.csdd === "string" ? p.csdd : "",
        ltab: typeof p.ltab === "string" ? p.ltab : "",
        tirgus: typeof p.tirgus === "string" ? p.tirgus : "",
        citi: typeof p.citi === "string" ? p.citi : "",
      });
    } else {
      return null;
    }
    const { extraction: vehicleAiExtraction, meta: vehicleAiExtractionMeta } =
      parseVehicleAiFromWorkspaceRecord(p);
    const incident = incidentPhotosFromUnknown(p.incidentPhotoGroups, p.incidentPhotos);
    return {
      sourceBlocks,
      iriss: typeof p.iriss === "string" ? p.iriss : "",
      apskatesPlāns: typeof p.apskatesPlāns === "string" ? p.apskatesPlāns : "",
      tehniskoRiskuAnalize: typeof p.tehniskoRiskuAnalize === "string" ? p.tehniskoRiskuAnalize : "",
      cenasAtbilstiba: typeof p.cenasAtbilstiba === "string" ? p.cenasAtbilstiba : "",
      previewConfirmed: Boolean(p.previewConfirmed),
      pdfVisibility: mergePdfVisibility(p.pdfVisibility),
      pdfBannerInclude: mergeProvinBannerPdfInclude(p.pdfBannerInclude),
      manualBanners: mergeProvinManualBanners(p.manualBanners),
      vehicleAiExtraction,
      vehicleAiExtractionMeta,
      incidentPhotoGroups: incident.incidentPhotoGroups,
      incidentPhotos: incident.incidentPhotos,
      ...(() => {
        if (!Array.isArray(p.sourceBlockWipes)) return {};
        const wipes = p.sourceBlockWipes.filter(
          (k): k is SourceBlockKey => typeof k === "string" && (SOURCE_BLOCK_KEYS as readonly string[]).includes(k),
        );
        return wipes.length > 0 ? { sourceBlockWipes: wipes } : {};
      })(),
      ...(() => {
        if (!Array.isArray(p.deletedPhotoIds)) return {};
        const ids = [...new Set(p.deletedPhotoIds.filter((v): v is string => typeof v === "string" && v.trim() !== ""))].slice(0, 2000);
        return ids.length > 0 ? { deletedPhotoIds: ids } : {};
      })(),
      ...(() => {
        const c = p.clearedFields;
        if (!c || typeof c !== "object" || Array.isArray(c)) return {};
        const out: Record<string, number> = {};
        for (const [k, v] of Object.entries(c as Record<string, unknown>)) {
          if (typeof v === "number" && Number.isFinite(v) && v > 0) out[k] = v;
        }
        return Object.keys(out).length > 0 ? { clearedFields: out } : {};
      })(),
      ...technicalRiskMapSnapshotField(parseTechnicalRiskMap(p.technicalRiskMap)),
      ...odometerAnomalyOverridesSnapshotField(parseOdometerAnomalyOverrides(p.odometerAnomalyOverrides)),
      ...contradictionFeedbackSnapshotField(parseContradictionFeedback(p.contradictionFeedback)),
      ...dealerMajorWorkOverridesSnapshotField(parseDealerMajorWorkOverrides(p.dealerMajorWorkOverrides)),
      ...dealerSignalsSnapshotField(parseDealerSignals(p.dealerSignals)),
    };
  } catch {
    return null;
  }
}
