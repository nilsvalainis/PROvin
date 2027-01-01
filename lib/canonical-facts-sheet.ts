/**
 * Deterministiska „KANONISKIE FAKTI” lapa ✨ promptiem (2–4k rakstzīmes).
 * Bez LLM: īpašnieki, nobraukums + forenzika, negadījumi, TA, dīleris (LV),
 * sludinājums, foto kopsavilkums. Nav EUR remonta tāmes.
 */
import { SMALL_ODOMETER_DROP_MAX_KM, smallOdometerDropSentenceLv, type SmallOdometerDrop } from "@/lib/odometer-small-drop";
import { CSDD_EMISSIONS_FACTS_TITLE, csddEmissionFactLines } from "@/lib/csdd-inspection-emissions";
import { dpfLawFactLine } from "@/lib/dpf-foreign-inspection-law";
import { listingHistoryFactLines } from "@/lib/listing-history-facts";
import { isolatedEntryTypoSentenceLv, type IsolatedEntryTypo } from "@/lib/odometer-isolated-entry-typo";
import { lifecycleInputFromWorkspaceBlocks } from "@/lib/lifecycle-input-from-blocks";
import { sourceBlocksAreBev } from "@/lib/vehicle-bev-blocks";
import { lvCount } from "@/lib/lv-plural";
import { ltabNoClaimsConfirmed } from "@/lib/ltab-auto-logic";
import {
  extractListingSellerClaims,
  formatListingSellerClaimLines,
  LISTING_SELLER_CLAIMS_TITLE,
} from "@/lib/listing-seller-claims";
import { buildCsddRegistrySignalFactLines, CSDD_SIGNALS_FACTS_TITLE } from "@/lib/csdd-registry-signals";
import { normalizeSignedEurText } from "@/lib/adify-listing-history";
import {
  collectRegistryCountryPeriods,
  countryAtFromPeriods,
  formatRegistryCountryPeriodLine,
  type RegistryCountryPeriod,
} from "@/lib/registry-country-periods";
import { mileageRowDisplayCountry } from "@/lib/mileage-row-country";
import { classifyLowOdometerReadings, odometerLowReadingTextsLv, type OdometerLowReading } from "@/lib/odometer-isolated-low";
import { buildOilIntervalSeriesForBlock } from "@/lib/oil-change-interval-chart";
import { buildEngineOilFactsLines, OIL_FACTS_SHEET_TITLE } from "@/lib/engine-oil-prompt-list";
import {
  collectCanonicalEquipmentFacts,
  EQUIPMENT_FACTS_SHEET_TITLE,
  formatCanonicalEquipmentFactLines,
} from "@/lib/canonical-equipment-facts";
import { collectEngineOilChangeRows, formatOilStepRangeShortLv } from "@/lib/oil-change-intervals";
import { computeReportIncidentCount, collectDamageEvidence, type DamageEvidence } from "@/lib/damage-evidence";
import { detectTotalLossFromPdfInput } from "@/lib/total-loss-detect";
import { computeProvinAlertBannersFromWorkspace } from "@/lib/provin-alert-banners";
import { classifyOdometerAnomalies, resolveLatestConfirmedMileage } from "@/lib/odometer-anomaly-classify";
import {
  computeOdometerCorrection,
  formatOdometerCorrectionFactLines,
  isConfirmedOdometerDrop,
  type ConfirmedOdometerDrop,
  type OdometerCorrection,
} from "@/lib/odometer-correction-estimate";
import { pdfTopOdometerSourceName } from "@/lib/pdf-report-top";
import {
  ODOMETER_REPLACEMENT_RE,
  analyzeOdometerRollbackBounds,
  approxLaterReadingFromPayload,
  formatForensicsInt,
  isRealOdometerDrop,
  type OdometerRollbackBound,
} from "@/lib/admin-ai-mileage-forensics";
import {
  analyzeTechnicalInspectionCoverage,
  type TechnicalInspectionCoverage,
} from "@/lib/admin-ai-ta-coverage";
import {
  buildDealerFactsLvSourceLines,
  DEALER_COMPONENTS,
  dealerServiceWorksFromSources,
  extractDealerFacts,
  type DealerFact,
} from "@/lib/admin-ai-dealer-facts";
import { DEALER_RECORDS_MISSING_SHEET_LINE } from "@/lib/dealer-data-absent-guard";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import {
  autoRecordsBlockToPlainText,
  citiAvotiToPlainText,
  csddFormToPlainText,
  listingAnalysisToPlainText,
  ltabBlockToPlainText,
  mergeSourceBlocksWithDefaults,
  oneautoBlockToPlainText,
  REGISTRY_STYLE_BLOCK_KEYS,
  SOURCE_BLOCK_LABELS,
  adminSourceBlockLabel,
  tirgusFormToPlainText,
  toPdfLtabManualBlock,
  toPdfManualVendorBlocks,
  vendorAvotuBlockToPlainText,
  carfaxBlockToPlainText,
  vinRegistryBlockToPlainText,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import { asvBlockToPlainText } from "@/lib/asv-report";
import { isoDateToLvDisplay } from "@/lib/csdd-extended-parse";
import {
  buildVehicleLifecycleEvents,
  lifecycleCountryTimelineEntries,
  lifecycleCountryIsSoft,
  lifecycleDatedCountryRecords,
  lifecycleEventKnownCountryIso,
  vehicleFirstRegistrationSummary,
  type LifecycleInput,
} from "@/lib/vehicle-lifecycle-timeline";
import { ccVinBlockToPlainText } from "@/lib/cc-vin-report";
import {
  buildPreviouslyGeneratedSourceCommentsContext,
} from "@/lib/admin-source-comment-blocks";
import {
  ADMIN_INCIDENTS_SUMMARY_LABEL,
  ADMIN_MILEAGE_HISTORY_COMMENT_LABEL,
  ADMIN_SOURCES_COMPARISON_LABEL,
  ADMIN_TECHNICAL_RISKS_LABEL,
} from "@/lib/admin-workspace-field-labels";
import { countryLabelToIso2, normalizeCountryNameLv } from "@/lib/country-names-lv";
import { dealerServiceRecordCount } from "@/lib/pdf-report-summary";
import { formatVendorOwnerEventFactLines } from "@/lib/owner-claims-check";
import {
  formatCatalogDrivetrainHintLine,
  resolveVehicleDrivetrain,
  formatRegistryDrivetrainFactLine,
  otherSourcesClaimAwd,
  type RegistryDrivetrain,
} from "@/lib/registry-drivetrain";
import {
  formatOwnerCountAiContext,
  formatOwnerCountTileFacts,
  ownerCountTotal,
  synthesizeOwnerCountsFromBlocks,
  synthesizeOwnerCountsFromPdfInput,
  type OwnerCountSynthesis,
} from "@/lib/owner-count-synthesis";
import {
  computeOdometerAnomalyBySourceOrder,
  findIsolatedEntryTyposInRows,
  findSmallOdometerDropsInRows,
  collectImplausibleMileageReadings,
  collectUnifiedMileageRows,
  formatCsddUndatedOdometerLine,
  formatImplausibleReadingLine,
  formatMileageRowDateLabel,
  type UnifiedMileageRow,
  hasAnyOdometerAnomaly,
  isListingMileageSource,
  isVendorListingMileageSource,
  resolveCsddUndatedOdometer,
  type CsddUndatedOdometer,
  parseChartOdometerKm,
  parseOdometerKm,
  prepareUnifiedMileageDisplayRows,
  sortMileageChronological,
  type UnifiedMileageSourcePayload,
} from "@/lib/unified-mileage";
import { collectUnifiedIncidentRows, type UnifiedIncidentRow } from "@/lib/unified-incidents";
import {
  buildOwnerMileagePeriods,
  formatOwnerMileageFactLines,
  ownerMileageInputFromCsdd,
  ownerMileageReadingsFromUnifiedRows,
} from "@/lib/owner-mileage-periods";
import { resolveListingMileageChartRow } from "@/lib/listing-odometer";
import { ORDER_COMMENTS_END, ORDER_COMMENTS_HEADER } from "@/lib/vehicle-wrap-facts";
import { extractCampaignCodes } from "@/lib/unit-facts/check";
import {
  buildMileageRateSegments,
  formatMileageRateBlock,
  type MileageRateSegmentsResult,
} from "@/lib/mileage-rate-segments";
import {
  detectMileageRateAnomalies,
  formatMileageRateAnomalyBlock,
  type MileageRateAnomaly,
} from "@/lib/mileage-rate-anomalies";

export const CANONICAL_FACTS_HEADER = "KANONISKIE FAKTI";
export const CANONICAL_FACTS_INSTRUCTION =
  "Nerunā pretī šiem faktiem; ja avots ir pretrunā, norādi to piesardzīgi.";
export const CANONICAL_FACTS_MAX_CHARS = 4000;
export const CANONICAL_FACTS_TARGET_MIN_CHARS = 2000;

/**
 * 19.11 (Nils): sludinājuma rādījums nav fakts par odometru - pārdevēja norāde, ne ievades kļūda un ne korekcija.
 * 24.11 (Nils A): tomēr fakts ar abiem skaitļiem un datumiem (PDF to rāda sarkanu). AUDITS komentārā drīkst
 * ieteikt klātienē pārbaudīt odometru; dīlera / Business tekstos - tikai fakts.
 */
export const LISTING_BELOW_RECORDED_LINE_PREFIX =
  "Sludinājumā norādīts mazāks nobraukums nekā iepriekš fiksēts (pārdevēja dati, NAV oficiāls fiksējums; raksti kā faktu ar abiem skaitļiem un datumiem, NEsauc par korekciju vai ievades kļūdu; AUDITS drīkst ieteikt klātienē pārbaudīt odometru, dīlera/Business variantā tikai fakts)";

/** 24.11: sludinājuma rinda ar salīdzināto agrāk fiksēto rādījumu. */
export type ListingBelowRecordedFact = SuspectedEntryError & {
  fromDate: string;
  fromKm: number;
  fromSource: string;
  dropKm: number;
};

export const SUSPECTED_ENTRY_ERROR_LINE_PREFIX =
  "Atsevišķs neatbilstošs rādījums (iespējama ievades kļūda, NEPIEMINĒT kā korekciju)";

/** Kritums, no kura „nelielas nobīdes” ir minimizācija. */
export const IMPLAUSIBLE_READING_LINE_PREFIX =
  "Izlaists neticams rādījums (ievades kļūda; NEPIEMINĒT kā korekciju vai kritumu)";
export const LARGE_ODOMETER_DROP_KM = 5000;

/**
 * 01.12 (Nils, #20): kritums starp dažādu valstu reģistriem līdz šim slieksnim nav pietiekams pierādījums
 * manipulācijai - valstu reģistri fiksē rādījumus atšķirīgi (datums, noapaļošana, km/jūdzes, ievades kļūdas).
 */
export const CROSS_COUNTRY_CAUTIOUS_DROP_MAX_KM = 10_000;
export const CROSS_COUNTRY_CAUTIOUS_DROP_MARKER = "starp dažādu valstu reģistriem, neliels";

function normCountry(c: string | undefined): string {
  return (c ?? "").trim().toLowerCase();
}

/** Kritums starp dažādu valstu reģistriem, mazāks par slieksni - piesardzīgs formulējums. */
export function isCrossCountryCautiousDrop(b: Pick<OdometerRollbackBound, "fromCountry" | "toCountry" | "minDropKm">): boolean {
  const from = normCountry(b.fromCountry);
  const to = normCountry(b.toCountry);
  return Boolean(from && to && from !== to) && b.minDropKm > 0 && b.minDropKm < CROSS_COUNTRY_CAUTIOUS_DROP_MAX_KM;
}

/**
 * Tikai reāli CarVertical nobraukuma brīdinājumi ("Konstatēts potenciāla nobraukuma samazināšana",
 * "varētu būt viltots nobraukums", "odometer rollback"). NE vārds "odometr" pats par sevi: CV PDF
 * šablonā vienmēr ir "Odometra rādījumu ieraksti" / "...sakrīt ar automašīnas odometrā fiksēto rādījumu".
 */
const CARVERTICAL_MILEAGE_WARN_RE =
  /(?:konstatēt|fiksēt|atrast)\p{L}*\s+(?:potenciāl\p{L}*\s+|iespējam\p{L}*\s+)?nobraukuma\s+(?:samazinā|attīš|manipulācij|neatbilstīb|korekcij)|viltots\s+nobraukums|odometr\p{L}*\s+(?:rādījum\p{L}*\s+)?(?:neatbilstīb|korekcij|attīš|manipulācij|kritum)|nobraukuma\s+(?:neatbilstīb|attīš|manipulācij)|odometer.{0,30}(?:discrep|rollback|anomal)|mileage.{0,30}(?:discrep|mismatch|rollback|anomal)|korekcij.{0,30}odometr/giu;
/** "Nav odometra neatbilstības", "odometra neatbilstību ieraksti nav reģistrēti" - nav brīdinājums. */
const MILEAGE_WARN_NEGATION_BEFORE_RE = /(?:^|[^\p{L}])(?:nav|bez|nekād\p{L}*|netika|no|not|without|none)[^\p{L}][^.!?\n]{0,25}$/iu;
const MILEAGE_WARN_NEGATION_AFTER_RE = /^[^.!?\n]{0,60}(?:[^\p{L}])(?:nav|netika|nekonstatē\p{L}*|not found|none)(?:[^\p{L}]|$)/iu;

function hasCarverticalMileageWarningPhrase(blob: string): boolean {
  for (const m of blob.matchAll(CARVERTICAL_MILEAGE_WARN_RE)) {
    const at = m.index ?? 0;
    const before = blob.slice(Math.max(0, at - 40), at);
    const after = blob.slice(at + m[0].length, at + m[0].length + 80);
    if (MILEAGE_WARN_NEGATION_BEFORE_RE.test(before) || MILEAGE_WARN_NEGATION_AFTER_RE.test(after)) continue;
    return true;
  }
  return false;
}

export type CanonicalFactsInput = {
  vin?: string | null;
  listingUrl?: string | null;
  notes?: string | null;
  sourceBlocks: WorkspaceSourceBlocks;
  irissSummary?: string;
  inspectionPlan?: string;
  technicalRiskAnalysis?: string;
  priceFit?: string;
  extraSellerName?: string;
  internalComment?: string;
  mileageComment?: string;
  sourcesComparisonComment?: string;
  /** Dīlera datu komentāri: CSDD reģistra signālus (liegumi, OCTA, statuss, TA defekti) faktu lapā nedod. */
  omitCsddRegistrySignals?: boolean;
  /**
   * 04.12: eļļas komentāru ģenerē no jauna - tā VECO tekstu kontekstā nedod (citādi vecais
   * «eļļas maiņa nav izdalīta» atkārtojas). Fakti nāk no eļļas faktu lapas.
   */
  omitOilFieldComment?: boolean;
};

export type CanonicalOwnerFacts = {
  totalCount: number;
  noteLine: string;
  /** N īpašnieki → N-1 maiņas (pa valstīm, tad summa). */
  changeCount: number;
  latviaOwners: number | null;
  latviaChanges: number | null;
  /** 26.12: 1. lapas kartītes teksts, ja kopskaits tur ir cits nekā lapā (piem. skaitīts no maiņu ierakstiem). */
  cardLine?: string;
};

export type CanonicalFirstReg = {
  date: string;
  countryRaw: string;
  countryLv: string;
  /** ISO alpha-2, ja zināms (DE vs LV pret lapu). */
  countryIso: string;
  /** Valstu nacionālās reģistrācijas pēc pirmās (Somijā, Latvijā u.c.) - tās NAV pirmā reģistrācija. */
  national?: { date: string; country: string; title: string }[];
  /** CSDD «Iepriekšējā reģistrācijas valsts» - tikai pēdējā valsts pirms Latvijas (26.11). */
  csddPreviousCountryLv?: string;
};

export type DealerComponentCount = {
  label: string;
  dates: string[];
  /** Papildu fakts zem skaita (piem. eļļas tabulas intervālu diapazons). */
  note?: string;
};

/** Dīlera sadaļas zīmju budžets faktu lapā (rindas + skaiti). */
export const CANONICAL_DEALER_ROWS_BUDGET_CHARS = 1600;
const DEALER_ROW_MAX_CHARS = 140;

export type SuspectedEntryError = { date: string; km: number; source: string };

/** Sludinājuma km pret jaunāko apstiprināto rādījumu. */
export type ListingMileageFact = { date: string; km: number; source: string; diffFromConfirmedKm: number | null };

/** Sludinājuma km atšķiras no pēdējā apstiprinātā vairāk par šo - atsevišķs brīdinājums AI faktos. */
export const LISTING_VS_CONFIRMED_WARN_KM = 5_000;

export type CanonicalFacts = {
  vin: string;
  makeModel: string;
  year: string;
  owners: CanonicalOwnerFacts;
  firstReg: CanonicalFirstReg;
  /** 24.11 audits #2: jaunākais APSTIPRINĀTAIS rādījums (bez sludinājumiem). */
  latestKm: number | null;
  latestKmDate?: string;
  latestKmSource?: string;
  /** 24.11 audits #2: sludinājumā norādītais km (nav apstiprināts rādījums). */
  listingMileage?: ListingMileageFact | null;
  /** 24.11 audits: visu nobraukuma rindu km (teksta km salīdzina ar visiem, ne tikai jaunāko). */
  mileageKms?: number[];
  /** 24.11 audits: nobraukuma rindu datumi (datēts vēsturisks rādījums tekstā nav pretruna). */
  mileageDates?: string[];
  /** 28.11: datēti rādījumi (datums + km + avots) - «nobraukums pie datuma» pārbaudei. */
  mileageReadings?: { date: string; km: number; source: string; datePrecision?: "month" }[];
  /**
   * 08.12 (BMW M340d): vienāds km vairākos avotos ar SAVIEM datumiem (mēneša avotam «07.2025»).
   * AI nedrīkst pārnest datumu no viena avota uz otru.
   */
  sameKmSourceDates?: { km: number; readings: { date: string; source: string }[] }[];
  /** Tikai reāli kritumi (iespējama korekcija). Izolētas ievades kļūdas - `suspectedEntryErrors`. */
  rollbacks: OdometerRollbackBound[];
  /** Viens rādījums ārpus secības; AI to NEraksta kā korekciju (nobraukuma laukā max 1 neitrāls teikums). */
  suspectedEntryErrors: SuspectedEntryError[];
  /** 17.12 (Vivaro): rādījumi zem iepriekšējā maksimuma pēc trajektorijas - izolēts zems / īsts samazinājums. */
  odometerLowReadings?: OdometerLowReading[];
  /** 23.12 (Nils A): izlaists / pārvietots cipars starp viena avota rādījumiem (`odometer-isolated-entry-typo.ts`). */
  entryTypos?: IsolatedEntryTypo[];
  /** 23.12 (Nils): sīkie kritumi līdz 1 000 km - neitrāls teikums nobraukuma laukā (`odometer-small-drop.ts`). */
  smallOdometerDrops?: SmallOdometerDrop[];
  /** 23.12: dūmainība / cietās daļiņas, katrs mērījums ar savas apskates datumu. */
  csddEmissionLines?: string[];
  /** 23.12: sludinājuma cenu / km vēsture no koda (sākums, tagad, izmaiņu skaits). */
  listingHistoryLines?: string[];
  /** 19.11: sludinājuma rādījums zem iepriekš fiksētā - atsevišķi no ievades kļūdām. */
  listingBelowRecorded?: ListingBelowRecordedFact[];
  /** j26: neticami rādījumi (< 1 000 km pēc > 1 gada), izslēgti no aprēķina un PDF. */
  implausibleReadings: UnifiedMileageRow[];
  /** j26: valstu posmi no reģistru laika līnijas. */
  countryPeriods: RegistryCountryPeriod[];
  /**
   * 17.12 (Nils, Golf etalons): nobraukuma tempi pa periodiem (km gadā) no apstiprinātajiem rādījumiem -
   * robu aizpilda ar aprēķinu; modelis skaitļus nepārrēķina.
   */
  mileageRates?: MileageRateSegmentsResult;
  /**
   * 18.12 (Nils, BMW 530d): tempa anomālijas - periodi ≥ 12 mēn. ar neparasti mazu / lielu tempu pret kaimiņiem.
   * OBLIGĀTI pieminēt nobraukuma komentārā un kopsavilkumā (pēcapstrāde + faktu pārbaude).
   */
  mileageRateAnomalies?: MileageRateAnomaly[];
  /** CSDD rādījums bez datuma (nereģistrēts auto); nav krituma aprēķinā. */
  csddUndatedOdometer: CsddUndatedOdometer | null;
  odometerAnomaly: boolean;
  carverticalMileageWarning: boolean;
  maxRollbackDropKm: number;
  /**
   * 02.12 (Nils): pierādītai manipulācijai > 20 000 km - pierādāmā + aprēķinātā odometra korekcija un aplēstais
   * faktiskais nobraukums (deterministisks; AI skaitļus nepārrēķina). `null`, ja nav.
   */
  odometerCorrection?: OdometerCorrection | null;
  incidents: UnifiedIncidentRow[];
  /** Negadījumu skaits, ko rāda atskaites kopsavilkuma kartīte (apvienoti notikumi, ne avotu rindas). */
  reportIncidentCount: number;
  /** Visi bojājumu pierādījumi, arī bez summas (izsoles, reģistru izņemšana bojājuma dēļ). */
  damageEvidence: DamageEvidence;
  /** Pilnīgs zaudējums strukturētajos avotu laukos (tā pati pārbaude kā PDF kartītē). */
  totalLoss: boolean;
  /** LTAB pārbaudīts pēc LV numura, OCTA negadījumu nav (pozitīvs fakts, attiecas tikai uz Latviju). */
  ltabNoClaims?: boolean;
  /** Automātisko brīdinājumu (sarkano/dzelteno baneru) teksti, kas nonāk atskaitē. */
  alertBannerTexts: string[];
  ta: TechnicalInspectionCoverage;
  dealerRowsLv: string;
  /** j26: komponentu skaiti no VISĀM dīlera rindām (kods, ne modelis). */
  dealerComponentCounts: DealerComponentCount[];
  /** 26.12: dīlera servisa ieraksti 1. lapas kartītē «Serviss» - lai tekstā nav cita skaita. */
  dealerServiceRecords?: number;
  /**
   * 04.12: eļļas faktu lapa (`buildEngineOilFactsLines`) - tā pati, ko saņem eļļas komentāra autors:
   * maiņas, intervāli km/mēn., ražotāja intervāls ar avotu, pārsniegumi. Tukša - BEV vai nav dīlera datu.
   */
  oilFactsLines?: string[];
  /** 04.12 (A8): aprīkojums no visiem avotiem (dīleris bez «Without», sludinājums, CarVertical, izsoles, komentāri). */
  equipmentFactLines?: string[];
  /**
   * 04.12 (A11): valstis, kurās auto FIKSĒTS datos (pirmā / vēlākās reģistrācijas, reģistru posmi, nobraukuma un
   * negadījumu rindas, CSDD iepriekšējā valsts). Citas valstis AI nedrīkst nosaukt.
   */
  dataCountriesLv?: string[];
  /**
   * 04.12 (Audi RS6): valstis no reģistrācijas datiem (reģistri, CSDD iepriekšējā valsts, laika joslas valstu ķēde).
   * `dataCountriesLv` valstis, kuru šeit nav, ir tikai oficiāli fiksētu ierakstu valstis (auto tur bijis, reģistrācija nav pierādīta).
   */
  registrationCountriesLv?: string[];
  /** j26: reģistru statusi (FIN ierobežojumi, izņemšana no uzskaites u.c.). */
  registryStatusLines: string[];
  /** 24.11: bloks «Īpašnieki un nobraukums» - periodi un fakti, ko blokā neraksta (samazinājums, trūkstoši rādījumi u.c.). */
  ownerMileageLines?: string[];
  /** 24.11: CarVertical / AutoDNA īpašumtiesību notikumi ar valsti un datumu (nav īpašnieku skaits). */
  vendorOwnerEventLines?: string[];
  /** e.csdd teksta signāli (liegumi, CSNg, statuss, OCTA, nodoklis, TA defektu atkārtošanās) - gatavas rindas. */
  csddSignalLines: string[];
  /** 21.11: oficiālā reģistra piedziņa (DMR) - prioritāte pār sludinājumu / car.info. */
  drivetrain?: RegistryDrivetrain | null;
  /** Sludinājums / citi avoti min pilnpiedziņu, kamēr reģistrs saka 1 dzenošā ass. */
  drivetrainOtherSourcesAwd?: boolean;
  /** 24.11: piedziņa tikai no kataloga (OneAuto bez aprīkojuma) - nav apstiprināta, bez aizlieguma. */
  drivetrainCatalogHint?: { awd: boolean; source: string } | null;
  dealerCampaigns: DealerFact[];
  recallCodes: string[];
  listingSummary: string;
  /** 24.11: pārdevēja apgalvojumi no «Sludinājuma apraksts (iekopēšanai)» - nepārbaudīti, salīdzināšanai. */
  listingSellerClaimLines?: string[];
  photoSummary: string;
  dateHaystack: string;
  sourceHaystack: string;
  sheet: string;
};

function buildOwnerMileageFactLinesFromRows(
  csdd: WorkspaceSourceBlocks["csdd"],
  mileageRows: UnifiedMileageRow[],
  lifecycleInput?: LifecycleInput,
): string[] {
  try {
    const readings = ownerMileageReadingsFromUnifiedRows(prepareUnifiedMileageDisplayRows(mileageRows));
    const records = lifecycleInput ? lifecycleDatedCountryRecords(lifecycleInput) : undefined;
    const input = ownerMileageInputFromCsdd(csdd, readings, undefined, records, lifecycleInput?.manualVendorBlocks ?? null);
    return input ? formatOwnerMileageFactLines(buildOwnerMileagePeriods(input)) : [];
  } catch {
    return [];
  }
}

function unifiedMileagePayload(blocks: WorkspaceSourceBlocks): UnifiedMileageSourcePayload {
  return {
    csddForm: blocks.csdd,
    autoRecordsBlock: blocks.auto_records,
    oneautoBlock: blocks.oneauto,
    ccVinBlock: blocks.cc_vin,
    asvBlock: blocks.asv,
    manualVendorBlocks: toPdfManualVendorBlocks(blocks),
    citiAvotiBlock: blocks.citi_avoti,
    tirgusForm: blocks.tirgus,
  };
}

function clip(s: string, max: number): string {
  const t = s.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

function firstSentence(plain: string, max = 180): string {
  const t = plain.replace(/\s+/g, " ").trim();
  if (!t) return "";
  const m = t.match(/^.{8,180}?[.!?…](?:\s|$)/);
  return clip(m?.[0] ?? t, max);
}

function countryLv(raw: string): string {
  const t = raw.trim();
  if (!t) return "";
  return normalizeCountryNameLv(t) || t;
}

function ownerChangesFromCount(n: number): number {
  return n > 0 ? n - 1 : 0;
}

function ownersFromSynthesis(synth: OwnerCountSynthesis, latviaEventCount: number): CanonicalOwnerFacts {
  const latvia = synth.chosen.latvia?.count ?? null;
  const changeCount = Object.values(synth.chosen).reduce(
    (sum, c) => sum + ownerChangesFromCount(c?.count ?? 0),
    0,
  );
  return {
    totalCount: ownerCountTotal(synth.chosen),
    noteLine: synth.noteLine,
    changeCount,
    latviaOwners: latvia,
    latviaChanges:
      latvia != null ? ownerChangesFromCount(latvia) : latviaEventCount > 0 ? latviaEventCount : null,
  };
}

/** carVertical rādījumos ir kritums, un lielākais (pret iepriekšējo maksimumu) ir līdz 1 000 km. */
function carverticalDropIsSmall(rows: readonly UnifiedMileageRow[]): boolean {
  let peak = 0;
  let worst = 0;
  for (const r of sortMileageChronological(rows.filter((x) => /carvertical/i.test(x.sourceLabel)))) {
    const km = parseOdometerKm(r.odometer);
    if (km == null) continue;
    worst = Math.max(worst, peak - km);
    peak = Math.max(peak, km);
  }
  return worst > 0 && worst <= SMALL_ODOMETER_DROP_MAX_KM;
}

function collectCarverticalMileageWarning(blocks: WorkspaceSourceBlocks): boolean {
  const cv = blocks.carvertical;
  const blob = [
    cv.comments,
    cv.mileagePasteRaw,
    cv.aiContextRaw,
    (cv.vehicleHistoryTimeline ?? []).map((r) => `${r.description} ${r.country}`).join("\n"),
  ].join("\n");
  return hasCarverticalMileageWarningPhrase(blob);
}

function collectDates(...parts: string[]): string {
  return parts.filter(Boolean).join("\n");
}

function listingSummaryFrom(blocks: WorkspaceSourceBlocks, listingUrl: string, extraSeller: string): string {
  const listing = blocks.listing_analysis;
  const tirgus = blocks.tirgus;
  const lines = [
    listingUrl ? `Saite: ${listingUrl}` : "",
    extraSeller ? `Pārdevējs: ${extraSeller}` : "",
    listing.extraSellerName.trim() ? `Pārdevējs (lauks): ${listing.extraSellerName.trim()}` : "",
    tirgus.listedForSale.trim() ? `Pārdošanā (dienas): ${tirgus.listedForSale.trim()}` : "",
    tirgus.listingCreated.trim() ? `Izveidots: ${tirgus.listingCreated.trim()}` : "",
    tirgus.priceDrop.trim() ? `Cenas izmaiņas: ${normalizeSignedEurText(tirgus.priceDrop)}` : "",
    tirgus.listingMileageOdometer.trim()
      ? `Sludinājuma odometrs: ${tirgus.listingMileageOdometer.trim()} ${resolveListingMileageChartRow(tirgus, listingUrl)?.date ?? tirgus.listingMileageDate.trim()} ${tirgus.listingMileageCountry.trim()}`.trim()
      : "",
    listing.listingPasteRaw.trim() ? `Apraksts: ${clip(listing.listingPasteRaw, 280)}` : "",
  ].filter(Boolean);
  return lines.join("\n");
}

/**
 * Foto teksts šeit nonāk tikai cilvēka apstiprināts (AI ceļos to pirms tam izņem `withoutUnreviewedPhotoText`).
 * Bez tā - skaidra norāde, ka par bildēs redzamo rakstīt nedrīkst (Nils 25.12).
 */
function photoSummaryFrom(blocks: WorkspaceSourceBlocks): string {
  const listing = blocks.listing_analysis;
  const photoCount = (listing.photoGroups ?? []).reduce((n, g) => n + (g.photos?.length ?? 0), 0);
  const comment = adminRichHtmlToPlainText(listing.photoAnalysis).trim();
  const lines = [
    photoCount > 0 ? `Foto skaits: ${photoCount}` : "",
    comment ? `Foto komentārs: ${clip(comment, 280)}` : "Bildes nav apskatītas - neraksti, kas tajās redzams vai nav redzams",
  ].filter(Boolean);
  return lines.join("\n");
}

function sourceHaystackFrom(blocks: WorkspaceSourceBlocks, extra: string[]): string {
  const parts = [
    ...extra,
    csddFormToPlainText(blocks.csdd),
    vendorAvotuBlockToPlainText(blocks.autodna),
    vendorAvotuBlockToPlainText(blocks.carvertical),
    carfaxBlockToPlainText(blocks.carfax),
    ltabBlockToPlainText(blocks.ltab),
    tirgusFormToPlainText(blocks.tirgus),
    listingAnalysisToPlainText(blocks.listing_analysis),
    autoRecordsBlockToPlainText(blocks.auto_records),
    oneautoBlockToPlainText(blocks.oneauto),
    ccVinBlockToPlainText(blocks.cc_vin),
    asvBlockToPlainText(blocks.asv),
    vinRegistryBlockToPlainText(blocks.tjekbil),
    vinRegistryBlockToPlainText(blocks.finnik),
    vinRegistryBlockToPlainText(blocks.mnt_ee),
    vinRegistryBlockToPlainText(blocks.lkf_ee),
    vinRegistryBlockToPlainText(blocks.carinfo),
    vinRegistryBlockToPlainText(blocks.traficom_fi),
    citiAvotiToPlainText(blocks.citi_avoti),
    listingSummaryFrom(blocks, "", ""),
  ];
  return parts.filter(Boolean).join("\n");
}

/**
 * 21.11 (Nils): pirmā reģistrācija = agrākā jebkurā valstī, ar to pašu valsts loģiku kā „Vēstures kopsavilkums”.
 * CSDD „Iepriekšējās reģistrācijas valsts” ir valsts PIRMS Latvijas, ne izcelsme (BMW 740: LU → FI → LV).
 */
function lifecycleInputFromBlocks(blocks: WorkspaceSourceBlocks, listingUrl: string | null): LifecycleInput {
  return lifecycleInputFromWorkspaceBlocks(blocks, listingUrl);
}

export function firstRegFromBlocks(blocks: WorkspaceSourceBlocks, listingUrl: string | null): CanonicalFirstReg {
  const csdd = blocks.csdd;
  const events = buildVehicleLifecycleEvents(lifecycleInputFromBlocks(blocks, listingUrl));
  const summary = vehicleFirstRegistrationSummary(events);
  const csddDate = csdd.firstRegistration.trim() || csdd.registry?.data.firstRegistrationIso.trim() || "";
  const date = summary.date || (csddDate ? isoDateToLvDisplay(csddDate) : "");
  // CSDD datums bez iepriekšējās valsts un bez neviena ārvalstu ieraksta - auto no jauna Latvijā.
  const lvByCsdd =
    !summary.country &&
    Boolean(csddDate) &&
    !csdd.previousRegistrationCountry.trim() &&
    !events.some((e) => {
      const iso = lifecycleEventKnownCountryIso(e);
      return iso != null && iso !== "LV" && !lifecycleCountryIsSoft(e);
    });
  const country = summary.country || (lvByCsdd ? "Latvija" : "");
  return {
    date,
    countryRaw: country,
    countryLv: country ? countryLv(country) : "",
    countryIso: (summary.countryIso || (lvByCsdd ? "LV" : "")).toUpperCase(),
    national: summary.national,
    csddPreviousCountryLv: csdd.previousRegistrationCountry.trim() ? countryLv(csdd.previousRegistrationCountry) : "",
  };
}

/**
 * Faktu lapas kritumi: forenzikas robežas (`analyzeOdometerRollbackBounds`), kas sakrīt ar tabulas `rollback`.
 * Tas pats filtrs nosaka, kuram kritumam rēķina odometra korekciju (komentārs un PDF krituma bloks).
 */
function canonicalOdometerRollbacks(
  blocks: WorkspaceSourceBlocks,
  mileageRows: UnifiedMileageRow[],
  countryPeriods: RegistryCountryPeriod[],
) {
  const mileagePayload = unifiedMileagePayload(blocks);
  const allDrops = analyzeOdometerRollbackBounds(mileageRows, {
    odometerReplacementNoted: ODOMETER_REPLACEMENT_RE.test(sourceHaystackFrom(blocks, [])),
    approxLaterReading: approxLaterReadingFromPayload(mileagePayload),
    // j26: valsts maiņa krituma brīdī tikai no reģistru laika līnijas, ne no avota cilnes.
    countryAt: (t) => countryAtFromPeriods(countryPeriods, t),
  });
  // 17.11 (etalons, klase C): AI faktu lapa nedrīkst saukt par kritumu to, ko nobraukuma tabula atzīst par ievades
  // kļūdu, novecojušu dokumentu vai sludinājumu. Kritums paliek, ja tabulas klasifikācija tajā pašā vietā redz
  // `rollback` (sakrīt sākuma vai beigu punkts) - īstās korekcijas (Galaxy, Superb, F-150) tā paliek.
  // Tās pašas apvienotās rindas, ko rāda tabula (citādi sākuma/beigu km var nesakrist).
  const tableClasses = classifyOdometerAnomalies(prepareUnifiedMileageDisplayRows(mileageRows));
  const tableRollback = (b: OdometerRollbackBound) =>
    tableClasses.some((c) => c.class === "rollback" && (c.fromKm === b.fromKm || c.toKm === b.toKm));
  const tableTypo = (b: OdometerRollbackBound) =>
    tableClasses.some((c) => c.class === "typo_outlier" && c.toKm === b.toKm);
  const rollbacks = allDrops
    .filter((b) => isRealOdometerDrop(b) && tableRollback(b))
    .map((b) => (isCrossCountryCautiousDrop(b) ? { ...b, crossCountryCautious: true } : b));
  return { allDrops, tableClasses, tableRollback, tableTypo, rollbacks };
}

/**
 * 03.12: kritumi, kuriem faktu lapa rēķina odometra korekciju (forenzika + tabula, bez piesardzīgajiem starpvalstu).
 * PDF krituma bloks lieto TO PAŠU sarakstu (`ClientReportPayload.odometerConfirmedDrops`) - viens avots ar komentāru.
 */
export function odometerCorrectionConfirmedDropsFromBlocks(sourceBlocks: WorkspaceSourceBlocks): ConfirmedOdometerDrop[] {
  const blocks = mergeSourceBlocksWithDefaults(sourceBlocks);
  const mileageRows = collectUnifiedMileageRows(unifiedMileagePayload(blocks), { dropDealerDuplicates: true });
  const { rollbacks } = canonicalOdometerRollbacks(blocks, mileageRows, collectRegistryCountryPeriods(blocks));
  return confirmedDropsOf(rollbacks);
}

function confirmedDropsOf(rollbacks: Array<{ fromKm: number; toKm: number; crossCountryCautious?: boolean }>): ConfirmedOdometerDrop[] {
  return rollbacks.filter((b) => !b.crossCountryCautious).map((b) => ({ fromKm: b.fromKm, toKm: b.toKm }));
}

/**
 * Aizpildītie komentāru lauki aprīkojuma faktiem (A8): avotu bloku komentāri un sludinājuma analīze ar lauka
 * nosaukumu. «1. Tehnisko risku analīze» / «2. Ieteikumi klātienes apskatei» / kopsavilkums NAV šeit - tos
 * noslēguma pārbaude pārbauda, tie paši sevi nedrīkst «pamatot».
 */
function equipmentCommentFields(_input: CanonicalFactsInput, blocks: WorkspaceSourceBlocks): { label: string; text: string }[] {
  const raw: Array<[string, string | undefined]> = [
    ["Sludinājuma konteksts", blocks.listing_analysis.listingSalesContext],
    ["Fotogrāfiju analīze", blocks.listing_analysis.photoAnalysis],
    ["Pārdevēja portrets", blocks.listing_analysis.sellerPortrait],
    ["CSDD komentārs", blocks.csdd.comments],
    ["Dīlera dati - komentārs", blocks.auto_records.comments],
    ["CarVertical komentārs", blocks.carvertical.comments],
    ["AutoDNA komentārs", blocks.autodna.comments],
  ];
  return raw.flatMap(([label, html]) => {
    const text = plainField(html);
    return text ? [{ label, text }] : [];
  });
}

/** Valstis no strukturētiem datiem (ne no tekstiem / AI komentāriem). Latviski, bez dublikātiem. */
function collectDataCountriesLv(input: {
  firstReg: CanonicalFirstReg;
  countryPeriods: readonly RegistryCountryPeriod[];
  mileageCountries: readonly string[];
  incidentCountries: readonly string[];
  csddPreviousCountry: string;
  /** Ārvalstu reģistru rindas ar datumu (piem. MNT «Registreerimiseelne nõuete kontroll»). */
  registryRowCountries?: readonly string[];
}): string[] {
  const out: string[] = [];
  const add = (raw: string | undefined) => {
    const t = (raw ?? "").trim();
    if (!t) return;
    const iso = countryLabelToIso2(t);
    // Tikai atpazīstamas valstis (ne «Eiropa» / ES, ne avota nosaukums, ne tukšs «-»).
    if (!iso || iso === "EU") return;
    const lv = countryLv(t);
    if (lv && !out.some((x) => countryLabelToIso2(x) === iso)) out.push(lv);
  };
  add(input.firstReg.countryLv || input.firstReg.countryRaw);
  for (const r of input.firstReg.national ?? []) add(r.country);
  for (const p of input.countryPeriods) add(p.country);
  for (const c of input.mileageCountries) add(c);
  for (const c of input.incidentCountries) add(c);
  add(input.csddPreviousCountry);
  for (const c of input.registryRowCountries ?? []) add(c);
  return out;
}

/**
 * 08.12 (BMW M340d): viens un tas pats km vairākos avotos ar DAŽĀDIEM datumiem (AutoDNA 23.07.2025, carVertical 07.2025).
 * Faktu lapā katram avotam savs datums - AI nedrīkst pārnest viena avota datumu uz otru. Sludinājumi neskaitās.
 */
export function sameKmDifferentSourceDates(rows: UnifiedMileageRow[]): { km: number; readings: { date: string; source: string }[] }[] {
  const byKm = new Map<number, UnifiedMileageRow[]>();
  for (const r of sortMileageChronological(rows)) {
    const km = parseOdometerKm(r.odometer);
    if (km == null || km <= 0 || !r.date.trim() || isListingMileageSource(r)) continue;
    byKm.set(km, [...(byKm.get(km) ?? []), r]);
  }
  const out: { km: number; readings: { date: string; source: string }[] }[] = [];
  for (const [km, list] of byKm) {
    const readings: { date: string; source: string }[] = [];
    for (const r of list) {
      const source = r.sourceLabel.trim();
      if (readings.some((x) => x.source.toLowerCase() === source.toLowerCase())) continue;
      readings.push({ date: formatMileageRowDateLabel(r), source });
    }
    if (readings.length > 1 && new Set(readings.map((x) => x.date)).size > 1) out.push({ km, readings });
  }
  return out.sort((a, b) => b.km - a.km);
}

export function buildCanonicalFacts(input: CanonicalFactsInput): CanonicalFacts {
  const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
  const csdd = blocks.csdd;
  const mileageRows = collectUnifiedMileageRows(unifiedMileagePayload(blocks), { dropDealerDuplicates: true });
  const mileagePayload = unifiedMileagePayload(blocks);
  const csddUndated = resolveCsddUndatedOdometer(mileagePayload);
  const countryPeriods = collectRegistryCountryPeriods(blocks);
  const implausibleReadings = collectImplausibleMileageReadings(mileagePayload);
  const { allDrops, tableClasses, tableRollback, tableTypo, rollbacks } = canonicalOdometerRollbacks(
    blocks,
    mileageRows,
    countryPeriods,
  );
  const suspectedOrListing = [
    ...allDrops.filter((b) => !isRealOdometerDrop(b) && b.suspect).map((b) => b.suspect!),
    ...allDrops
      .filter((b) => isRealOdometerDrop(b) && !tableRollback(b) && tableTypo(b))
      .map((b) => ({ date: b.toDate, km: b.toKm, source: b.toSource ?? "" })),
  ];
  const isListingEntry = (e: SuspectedEntryError) =>
    isListingMileageSource({ sourceLabel: e.source, countryUnverified: false });
  const suspectedEntryErrors = suspectedOrListing.filter((e) => !isListingEntry(e));
  // 17.12 (Vivaro): izolēts zems rādījums pēc trajektorijas (ne tikai «acīmredzami absurds») - tempos neņem.
  // Nila etalons 17.12: «lielāks par sludinājumā norādīto», ja sludinājuma nobraukums ir.
  const listingStated = mileageRows.some((r) => isListingMileageSource(r) && parseOdometerKm(r.odometer) != null);
  // 23.12 (Nils A): acīmredzama ievades kļūda starp viena avota rādījumiem - ne kritums, ne «zems rādījums».
  const entryTypos = findIsolatedEntryTyposInRows(prepareUnifiedMileageDisplayRows(mileageRows));
  const isEntryTypo = (r: UnifiedMileageRow, km: number) => entryTypos.some((e) => e.km === km && e.t === r.sortableTime);
  const odometerLowReadings = classifyLowOdometerReadings(
    mileageRows.flatMap((r) => {
      const km = parseOdometerKm(r.odometer);
      return km != null && km > 0 && r.date.trim() && !isListingMileageSource(r) && !isEntryTypo(r, km)
        ? [
            {
              date: r.date.trim(),
              km,
              source: r.sourceLabel,
              // 17.12 (6. kārta): valsts - «pēc ievešanas Latvijā»; mēneša precizitāte - datumam priekšroka CSDD dienai.
              country: mileageRowDisplayCountry(r),
              dayPrecise: r.datePrecision !== "month",
            },
          ]
        : [];
    }),
  ).map((l) => (listingStated ? { ...l, listingStated: true } : l));

  // 24.11 (Nils A): no tās pašas klasifikācijas kā PDF tabula (slieksnis > 1 000 km un > 2 %), ar abiem skaitļiem.
  const listingBelowRecorded: ListingBelowRecordedFact[] = tableClasses
    .filter((c) => c.class === "listing_below")
    .map((c) => ({
      date: c.toDate,
      km: c.toKm,
      source: c.toSource ?? "",
      fromDate: c.fromDate,
      fromKm: c.fromKm,
      fromSource: c.fromSource ?? "",
      dropKm: c.dropKm,
    }));
  const anomalyMap = computeOdometerAnomalyBySourceOrder(mileageRows);
  // Tabulas karogs no tā paša izolētā punkta nav korekcijas pazīme.
  const odometerAnomaly =
    hasAnyOdometerAnomaly(anomalyMap) && !(allDrops.length > 0 && rollbacks.length === 0);
  const smallOdometerDrops = findSmallOdometerDropsInRows(mileageRows);
  // 23.12 (Nils): carVertical brīdinājums, kura vienīgais iemesls viņu pašu rādījumos ir sīks kritums, nav neatbilstība.
  const carverticalMileageWarning =
    collectCarverticalMileageWarning(blocks) &&
    !(allDrops.length === 0 && odometerLowReadings.length === 0 && carverticalDropIsSmall(mileageRows));
  const chrono = sortMileageChronological(mileageRows);
  // 24.11 audits #2: «jaunākais rādījums» = jaunākais APSTIPRINĀTAIS (reģistrs / dīleris / TA / vēstures avoti);
  // sludinājuma km ir tikai pārdevēja norāde - atsevišķi, salīdzinājumam.
  const withKm = [...chrono].reverse().filter((r) => parseOdometerKm(r.odometer) != null);
  // 26.11: tā pati izvēle (rinda + avota nosaukums) kā PDF 1. lapas odometra kartītē - vienam ierakstam viens avots.
  const latestConfirmed = resolveLatestConfirmedMileage(mileageRows);
  const lastConfirmed = latestConfirmed?.row ?? null;
  // 05.12: tikai PAŠREIZĒJAIS sludinājums (tirgus bloks); AutoDNA/arhīva vēsturiskie sludinājumi nav salīdzinājuma bāze.
  const lastListing = withKm.find((r) => isListingMileageSource(r) && !isVendorListingMileageSource(r));
  const lastWithKm = lastConfirmed ?? null;
  const latestKm = lastWithKm ? parseChartOdometerKm(lastWithKm.odometer) : null;
  const listingKm = lastListing ? parseOdometerKm(lastListing.odometer) : null;
  const listingMileage: ListingMileageFact | null =
    lastListing && listingKm != null
      ? {
          date: lastListing.date,
          km: listingKm,
          source: lastListing.sourceLabel,
          diffFromConfirmedKm: latestKm != null ? listingKm - latestKm : null,
        }
      : null;

  const drivetrainRes = resolveVehicleDrivetrain(blocks);
  const synth = synthesizeOwnerCountsFromBlocks(blocks);
  const latviaEvents = (csdd.ownerRegistrationEvents ?? []).filter((r) => r.date.trim() || r.label.trim()).length;
  const owners = ownersFromSynthesis(synth, latviaEvents);

  const firstReg = firstRegFromBlocks(blocks, input.listingUrl ?? null);
  const firstRegDate = firstReg.date;

  const incidentPdfInput = {
    manualVendorBlocks: toPdfManualVendorBlocks(blocks),
    manualLtabBlock: toPdfLtabManualBlock(blocks.ltab),
    ccVinBlock: blocks.cc_vin,
    asvBlock: blocks.asv,
  };
  // 26.12 (R8): kartīte skaitu ņem no PDF rindām; ja kopskaits atšķiras no lapas, AI to zina un neraksta trešo.
  const cardOwners = synthesizeOwnerCountsFromPdfInput({ ...incidentPdfInput, csddForm: csdd, citiAvoti: blocks.citi_avoti });
  if (cardOwners.totalCount > 0 && cardOwners.totalCount !== owners.totalCount) {
    const t = formatOwnerCountTileFacts(cardOwners.chosen);
    owners.cardLine = [t.value, t.note].filter(Boolean).join(", ");
  }
  const incidents = collectUnifiedIncidentRows(incidentPdfInput);
  const reportIncidentCount = computeReportIncidentCount(incidentPdfInput).count;

  const ta = analyzeTechnicalInspectionCoverage({ csdd, sourceBlocks: blocks });
  const dealer = extractDealerFacts({ oneauto: blocks.oneauto, autoRecords: blocks.auto_records });
  const dealerCampaigns = dealer.rows.filter((r) => r.kind === "campaign");
  const dealerRowsLv = dealer.rows
    .map((r) => {
      const km = r.odometerKm != null ? `${formatForensicsInt(r.odometerKm)} km` : "km nav";
      const kind = r.kind === "campaign" ? ` kampaņa${r.campaignCode ? ` ${r.campaignCode}` : ""}` : "";
      return `${r.date || "datums nav"}, ${km}: ${r.worksLv || "darbs nav norādīts"}${kind}`;
    })
    .join("\n");

  // 26.11 (WDD2122931A366915): skaits no TĀS PAŠAS sērijas, ko zīmē PDF eļļas tabula (tur 13, šeit bija 12).
  const oilSeries = buildOilIntervalSeriesForBlock(blocks.auto_records);
  const oilTableRows = oilSeries.points.map((p) => ({ date: p.date }));
  // Nils 03.12: elektroauto - dzinēja eļļas maiņu skaita rindu nerāda.
  const bevVehicle = sourceBlocksAreBev(blocks, { vin: input.vin ?? null });
  const dealerComponentCounts = buildDealerComponentCounts(
    dealer.rows,
    bevVehicle
      ? []
      : oilTableRows.length > 0
      ? oilTableRows
      : collectEngineOilChangeRows(dealerServiceWorksFromSources({ oneauto: blocks.oneauto, autoRecords: blocks.auto_records })),
    oilTableRows.length > 0 ? formatOilStepRangeShortLv(oilSeries) : "",
  );
  const registryStatusLines = collectRegistryStatusLines(blocks);

  const haystack = sourceHaystackFrom(blocks, [
    input.vin ?? "",
    input.notes ?? "",
    input.listingUrl ?? "",
    dealerRowsLv,
    buildDealerFactsLvSourceLines(dealer),
  ]);
  const recallCodes = [
    ...extractCampaignCodes(haystack),
    ...dealerCampaigns.map((r) => (r.campaignCode ?? "").toUpperCase()).filter(Boolean),
  ].filter((v, i, a) => a.indexOf(v) === i);

  const listingSummary = listingSummaryFrom(
    blocks,
    input.listingUrl?.trim() ?? "",
    input.extraSellerName?.trim() ?? "",
  );
  const photoSummary = photoSummaryFrom(blocks);

  const dateHaystack = collectDates(
    firstRegDate,
    csdd.firstRegistration.trim(),
    ta.lastInspectionDate ?? "",
    ta.nextInspectionDate ?? "",
    ...mileageRows.map((r) => r.date),
    ...incidents.map((r) => r.date),
    ...dealer.rows.map((r) => r.date),
    haystack,
  );

  const equipmentFactLines = formatCanonicalEquipmentFactLines(
    collectCanonicalEquipmentFacts(blocks, { vin: input.vin ?? null, commentFields: equipmentCommentFields(input, blocks) }),
  );
  // 04.12 (Nils, BMW): laika joslas valstu ķēde - reģistrācija vs oficiāli fiksēts ieraksts (auto tur bijis).
  const lifecycleCountryEntries = lifecycleCountryTimelineEntries(
    buildVehicleLifecycleEvents(lifecycleInputFromBlocks(blocks, input.listingUrl ?? null)),
  );
  const registrationCountriesLv = collectDataCountriesLv({
    firstReg,
    countryPeriods,
    mileageCountries: lifecycleCountryEntries.filter((p) => p.evidence === "registration").map((p) => p.country),
    incidentCountries: [],
    csddPreviousCountry: csdd.previousRegistrationCountry ?? "",
  });
  const dataCountriesLv = collectDataCountriesLv({
    firstReg,
    countryPeriods,
    mileageCountries: mileageRows.filter((r) => !isListingMileageSource(r)).map((r) => r.country ?? ""),
    incidentCountries: [...incidents.map((r) => r.country ?? ""), ...lifecycleCountryEntries.map((p) => p.country)],
    csddPreviousCountry: csdd.previousRegistrationCountry ?? "",
    registryRowCountries: REGISTRY_STYLE_BLOCK_KEYS.flatMap((k) => {
      const b = blocks[k];
      return [...(b.mileage ?? []), ...(b.timeline ?? [])]
        .filter((r) => (r.date ?? "").trim())
        .map((r) => r.country ?? "");
    }),
  });

  const dpfLine = input.omitCsddRegistrySignals ? null : dpfLawFactLine(csdd);
  const emissionLines = input.omitCsddRegistrySignals ? [] : [...csddEmissionFactLines(csdd), ...(dpfLine ? [dpfLine] : [])];
  const facts: CanonicalFacts = {
    vin: input.vin?.trim() ?? "",
    makeModel: csdd.makeModel.trim(),
    year: csdd.modelYear.trim(),
    owners,
    firstReg,
    latestKm,
    latestKmDate: lastWithKm ? formatMileageRowDateLabel(lastWithKm) : "",
    latestKmSource: lastWithKm && latestConfirmed ? pdfTopOdometerSourceName(latestConfirmed.sourceLabel, lastWithKm.date, blocks.cc_vin, "lv") : "",
    listingMileage,
    mileageKms: mileageRows.map((r) => parseOdometerKm(r.odometer)).filter((n): n is number => n != null && n > 0),
    mileageDates: mileageRows.map((r) => r.date).filter(Boolean),
    mileageReadings: mileageRows.flatMap((r) => {
      const km = parseOdometerKm(r.odometer);
      return km != null && km > 0 && r.date.trim()
        ? [{ date: r.date.trim(), km, source: r.sourceLabel, ...(r.datePrecision === "month" ? { datePrecision: "month" as const } : {}) }]
        : [];
    }),
    sameKmSourceDates: sameKmDifferentSourceDates(mileageRows),
    mileageRates: buildMileageRateSegments(
      mileageRows.flatMap((r) => {
        const km = parseOdometerKm(r.odometer);
        return km != null && km > 0 && r.date.trim() && !isListingMileageSource(r)
          ? [
            {
              date: r.date.trim(),
              km,
              source: r.sourceLabel,
              // 17.12 (6. kārta): valsts - «pēc ievešanas Latvijā»; mēneša precizitāte - datumam priekšroka CSDD dienai.
              country: mileageRowDisplayCountry(r),
              dayPrecise: r.datePrecision !== "month",
            },
          ]
          : [];
      }),
      {
        // 17.12 (2. kārta, Golf): reģistru laika līnija BE auto 1. reģistrāciju neatrada; tempiem der arī oficiālā
        // dīlera datu 1. reģistrācija (20.03.2012) - pirmie 2 gadi «ap 3 500 km gadā», ne «ap 4 000».
        firstRegDate: firstReg.date || blocks.auto_records?.outvinReport?.vehicleInfo?.firstRegistration?.trim() || "",
        excludeKeys: new Set([
          ...suspectedEntryErrors.map((e) => `${e.km}|${e.date.trim()}`),
          ...mileageRows.filter((r) => isEntryTypo(r, parseOdometerKm(r.odometer) ?? -1)).map((r) => `${parseOdometerKm(r.odometer)}|${r.date.trim()}`),
          ...odometerLowReadings.filter((l) => l.kind === "isolated_low").map((l) => `${l.km}|${l.date}`),
          ...implausibleReadings.map((r) => `${parseOdometerKm(r.odometer) ?? 0}|${r.date.trim()}`),
        ]),
        countryAt: (t) => countryAtFromPeriods(countryPeriods, t),
        // 17.12 (BMW): kritums pie ievešanas (DE -> LV) - tempi katrā valstī atsevišķi, ne «netiek rēķināti».
        crossCountryDrop: (fromKm, toKm) => {
          const b = rollbacks.find((r) => r.fromKm === fromKm && r.toKm === toKm);
          return b?.fromCountry && b.toCountry && b.fromCountry !== b.toCountry
            ? { fromCountry: b.fromCountry, toCountry: b.toCountry }
            : null;
        },
      },
    ),
    mileageRateAnomalies: detectMileageRateAnomalies(
      mileageRows.flatMap((r) => {
        const km = parseOdometerKm(r.odometer);
        return km != null && km > 0 && r.date.trim() && !isListingMileageSource(r) ? [{ date: r.date.trim(), km }] : [];
      }),
      {
        firstRegDate: firstReg.date || blocks.auto_records?.outvinReport?.vehicleInfo?.firstRegistration?.trim() || "",
        excludeKeys: new Set([
          ...suspectedEntryErrors.map((e) => `${e.km}|${e.date.trim()}`),
          ...mileageRows.filter((r) => isEntryTypo(r, parseOdometerKm(r.odometer) ?? -1)).map((r) => `${parseOdometerKm(r.odometer)}|${r.date.trim()}`),
          ...odometerLowReadings.filter((l) => l.kind === "isolated_low").map((l) => `${l.km}|${l.date}`),
          ...implausibleReadings.map((r) => `${parseOdometerKm(r.odometer) ?? 0}|${r.date.trim()}`),
        ]),
        events: incidents.filter((r) => r.date.trim()).map((r) => ({ date: r.date.trim(), label: "negadījums" })),
      },
    ),
    rollbacks,
    suspectedEntryErrors,
    odometerLowReadings,
    entryTypos,
    smallOdometerDrops,
    listingBelowRecorded,
    csddUndatedOdometer: csddUndated,
    implausibleReadings,
    countryPeriods,
    odometerAnomaly,
    carverticalMileageWarning,
    maxRollbackDropKm: rollbacks.reduce((m, r) => Math.max(m, r.minDropKm), 0),
    // 02.12 (Nils): tikai faktu lapas „Kritums” (tabulas `rollback` + forenzikas īsts kritums), ne ievades kļūda.
    odometerCorrection: rollbacks.some((b) => !b.crossCountryCautious)
      ? computeOdometerCorrection(mileageRows, {
          isConfirmedDrop: isConfirmedOdometerDrop(confirmedDropsOf(rollbacks)),
          latest:
            lastConfirmed && latestKm != null
              ? { date: lastConfirmed.date, km: latestKm, source: lastConfirmed.sourceLabel }
              : null,
        })
      : null,
    incidents,
    damageEvidence: collectDamageEvidence(blocks),
    totalLoss: detectTotalLossFromPdfInput(incidentPdfInput).found,
    ltabNoClaims: ltabNoClaimsConfirmed(blocks.ltab),
    reportIncidentCount,
    alertBannerTexts: computeProvinAlertBannersFromWorkspace(blocks).map((b) => b.text.trim()).filter(Boolean),
    ta,
    dealerRowsLv,
    dealerComponentCounts,
    dealerServiceRecords: dealerServiceRecordCount(blocks.auto_records),
    oilFactsLines: bevVehicle ? [] : (buildEngineOilFactsLines(blocks) ?? []),
    equipmentFactLines,
    dataCountriesLv,
    registrationCountriesLv,
    registryStatusLines,
    csddEmissionLines: emissionLines.length > 0 ? [CSDD_EMISSIONS_FACTS_TITLE, ...emissionLines] : [],
    listingHistoryLines: input.omitCsddRegistrySignals ? [] : listingHistoryFactLines(blocks.tirgus),
    csddSignalLines: input.omitCsddRegistrySignals ? [] : buildCsddRegistrySignalFactLines(csdd),
    ownerMileageLines: buildOwnerMileageFactLinesFromRows(csdd, mileageRows, lifecycleInputFromBlocks(blocks, input.listingUrl ?? null)),
    vendorOwnerEventLines: formatVendorOwnerEventFactLines(blocks),
    drivetrain: drivetrainRes.drivetrain,
    drivetrainCatalogHint: drivetrainRes.catalogHint,
    drivetrainOtherSourcesAwd: otherSourcesClaimAwd(haystack),
    dealerCampaigns,
    recallCodes,
    listingSummary,
    listingSellerClaimLines: formatListingSellerClaimLines(
      extractListingSellerClaims(blocks.listing_analysis.listingPasteRaw),
    ),
    photoSummary,
    dateHaystack,
    sourceHaystack: haystack,
    sheet: "",
  };
  facts.sheet = formatCanonicalFactsSheet(facts, synth);
  return facts;
}

function clipSheet(text: string): string {
  if (text.length <= CANONICAL_FACTS_MAX_CHARS) return text;
  const lines = text.split("\n");
  const out: string[] = [];
  let n = 0;
  for (const line of lines) {
    if (n + line.length + 1 > CANONICAL_FACTS_MAX_CHARS - 20) {
      out.push("… (kanoniskā lapa saīsināta līdz 4000 rakstzīmēm)");
      break;
    }
    out.push(line);
    n += line.length + 1;
  }
  return out.join("\n");
}

function entryTypoFactLine(e: IsolatedEntryTypo): string {
  return `- IEVADES KĻŪDA (NAV kritums, NAV korekcija; tikai nobraukuma laukā, burtiski, citur nepiemin): ${isolatedEntryTypoSentenceLv(e)}`;
}

/**
 * 23.12 (BMW 530d): 4000 zīmju griesti nogrieza tieši svarīgāko - korekcijas aprēķinu un faktisko nobraukumu (AI to
 * rēķināja pats). Šīs rindas, ja tās lapā neietilpa, nāk aiz tās.
 */
const CRITICAL_FACT_LINE_RE =
  /^(?:- (?:Kritums: |ODOMETRA ANOMĀLIJA|IEVADES KĻŪDA|SĪKS KRITUMS|Pierādāmā: |Aprēķinātā|Aplēstais faktiskais|Nobraukuma komentārā šo tekstu)|Odometra korekcija \(|Negadījumi atskaitē)/u;

function appendClippedCriticalLines(body: string, clipped: string): string {
  if (clipped === body) return "";
  const kept = new Set(clipped.split("\n"));
  const missing = body.split("\n").filter((l) => CRITICAL_FACT_LINE_RE.test(l) && !kept.has(l));
  return missing.length > 0 ? `\n${missing.join("\n")}` : "";
}

export function formatCanonicalFactsSheet(facts: CanonicalFacts, synth?: OwnerCountSynthesis): string {
  const lines: string[] = [
    `=== ${CANONICAL_FACTS_HEADER} ===`,
    CANONICAL_FACTS_INSTRUCTION,
  ];
  const id = [
    facts.vin ? `VIN: ${facts.vin}` : "",
    facts.makeModel ? `Marka/modelis: ${facts.makeModel}` : "",
    facts.year ? `Gads: ${facts.year}` : "",
  ].filter(Boolean);
  if (id.length) lines.push(id.join(" | "));

  lines.push("Īpašnieki:");
  if (facts.owners.totalCount > 0) {
    lines.push(
      `- Skaits: ${facts.owners.totalCount}${facts.owners.noteLine ? ` (${facts.owners.noteLine})` : ""}`,
    );
    lines.push(
      `- Maiņas: ${facts.owners.changeCount} (N īpašnieki = N-1 maiņas; nesummē to pašu tirgu divreiz)`,
    );
    if (facts.owners.latviaOwners != null) {
      lines.push(
        `- Latvijā: ${lvCount(facts.owners.latviaOwners, "īpašnieks", "īpašnieki")}, ${lvCount(facts.owners.latviaChanges ?? ownerChangesFromCount(facts.owners.latviaOwners), "maiņa", "maiņas")}`,
      );
    }
  } else {
    lines.push("- Skaitlis datos nav fiksēts");
  }
  if (synth) {
    const ctx = formatOwnerCountAiContext(synth).trim();
    if (ctx) lines.push(clip(ctx.replace(/^/gm, "  "), 500));
  }

  for (const l of facts.vendorOwnerEventLines ?? []) lines.push(clip(l, 700));

  if ((facts.ownerMileageLines ?? []).length > 0) {
    lines.push(
      "Īpašnieku periodi (PDF bloks «Īpašnieki un nobraukums» rāda tikai ilgumu un km; samazinājumu, trūkstošus rādījumus, īsus periodus un ārvalstu km robežu blokā NERAKSTA - komentārā pieminēt faktiski):",
    );
    lines.push(...(facts.ownerMileageLines ?? []).map((l) => clip(l, 700)));
  }

  const countryBit = facts.firstReg.countryLv
    ? `izcelsmes valsts: ${facts.firstReg.countryLv}${facts.firstReg.countryIso ? ` (${facts.firstReg.countryIso})` : facts.firstReg.countryRaw && facts.firstReg.countryRaw !== facts.firstReg.countryLv ? ` (${facts.firstReg.countryRaw})` : ""}`
    : "izcelsmes valsts nav zināma - NERAKSTĪT, kurā valstī auto pirmo reizi reģistrēts";
  lines.push(
    `Pirmā reģistrācija: ${facts.firstReg.date || "datums nav"} | ${countryBit}`,
  );
  const prevLv = facts.firstReg.csddPreviousCountryLv ?? "";
  if (prevLv && countryLabelToIso2(prevLv) !== "LV" && countryLabelToIso2(prevLv) !== facts.firstReg.countryIso) {
    lines.push(
      `CSDD iepriekšējā reģistrācijas valsts: ${prevLv} - tikai PĒDĒJĀ valsts pirms Latvijas, NE pirmās reģistrācijas valsts un NE visa ārvalstu perioda valsts`,
    );
  }
  const national = (facts.firstReg.national ?? []).filter((r) => r.date && r.country);
  if (national.length > 0) {
    lines.push(
      `Vēlākas reģistrācijas citās valstīs (NAV pirmā reģistrācija; rakstīt „reģistrēts <valstī>” vai „pirmā reģistrācija Latvijā”): ${national
        .map((r) => `${r.country} ${r.date}`)
        .join("; ")}`,
    );
  }

  if (facts.drivetrain) {
    lines.push(formatRegistryDrivetrainFactLine(facts.drivetrain, facts.drivetrainOtherSourcesAwd === true));
  } else if (facts.drivetrainCatalogHint) {
    lines.push(formatCatalogDrivetrainHintLine(facts.drivetrainCatalogHint));
  }

  lines.push("Nobraukums:");
  lines.push(
    `- Jaunākais rādījums: ${facts.latestKm != null ? `${formatForensicsInt(facts.latestKm)} km` : "nav"}${
      facts.latestKm != null && (facts.latestKmDate || facts.latestKmSource)
        ? ` (apstiprināts: ${[facts.latestKmDate, facts.latestKmSource].filter(Boolean).join(", ")})`
        : ""
    }`,
  );
  for (const g of (facts.sameKmSourceDates ?? []).slice(0, 3)) {
    lines.push(
      `- ${formatForensicsInt(g.km)} km vairākos avotos ar SAVIEM datumiem (avotu un datumu NEJAUC, datumu no cita avota NEPĀRNES): ${g.readings
        .map((r) => `${r.source} ${r.date}`)
        .join("; ")}`,
    );
  }
  const lm = facts.listingMileage;
  if (lm) {
    lines.push(
      `- Sludinājumā norādīts: ${formatForensicsInt(lm.km)} km (${[lm.date, lm.source].filter(Boolean).join(", ")}) - pārdevēja norāde, NAV apstiprināts rādījums. „Jaunākais / pēdējais / reģistrētais rādījums” tekstā ir tikai apstiprinātais; sludinājuma km raksti kā „sludinājumā norādīts”.`,
    );
    if (lm.diffFromConfirmedKm != null && Math.abs(lm.diffFromConfirmedKm) > LISTING_VS_CONFIRMED_WARN_KM) {
      lines.push(
        `- BRĪDINĀJUMS: sludinājuma km atšķiras no jaunākā apstiprinātā par ${formatForensicsInt(Math.abs(lm.diffFromConfirmedKm))} km (${lm.diffFromConfirmedKm > 0 ? "vairāk" : "mazāk"}). Tā ir pretruna (iespējama sludinājuma kļūda), ko nosauc vienu reizi nobraukuma laukā; riskus un kopsavilkumu balsti uz apstiprināto rādījumu, ne uz sludinājuma skaitli.`,
      );
    }
  }
  if (facts.csddUndatedOdometer) {
    lines.push(`- ${formatCsddUndatedOdometerLine(facts.csddUndatedOdometer)}`);
  }
  lines.push(
    `- Forenzikas karogs (odometra anomālija tabulā): ${facts.odometerAnomaly ? "JĀ" : "nē"}`,
  );
  lines.push(
    `- CarVertical nobraukuma brīdinājums: ${facts.carverticalMileageWarning ? "JĀ" : "nē"}`,
  );
  if (facts.rollbacks.length === 0) {
    lines.push("- Odometra kritums: nav (vai zem sliekšņa)");
  } else {
    for (const b of facts.rollbacks) {
      lines.push(
        `- Kritums: ${b.fromDate} ${formatForensicsInt(b.fromKm)} km${dropPointOrigin(b.fromSource, b.fromCountry)} → ${b.toDate} ${formatForensicsInt(b.toKm)} km${dropPointOrigin(b.toSource, b.toCountry)}; minimums ${formatForensicsInt(b.minDropKm)} km${b.maxDropKm != null ? `, robeža ~${formatForensicsInt(b.maxDropKm)} km` : ""}${
          b.crossCountryCautious
            ? `; ${CROSS_COUNTRY_CAUTIOUS_DROP_MARKER}: raksti „iespējama odometra korekcija vai datu neatbilstība starp reģistriem - jāpārbauda”, NE „norāda uz manipulāciju”`
            : ""
        }`,
      );
    }
    if (facts.maxRollbackDropKm >= LARGE_ODOMETER_DROP_KM) {
      lines.push(
        `- Liels kritums (${formatForensicsInt(facts.maxRollbackDropKm)} km): aizliegts mīkstināt ar „nelielas nobīdes”.`,
      );
    }
    if (facts.odometerCorrection) lines.push(...formatOdometerCorrectionFactLines(facts.odometerCorrection));
  }

  for (const t of odometerLowReadingTextsLv(facts.odometerLowReadings ?? [])) {
    lines.push(`- ODOMETRA ANOMĀLIJA (kanonisks teksts, burtiski): ${t}`);
  }
  for (const e of facts.entryTypos ?? []) lines.push(entryTypoFactLine(e));
  if ((facts.smallOdometerDrops ?? []).length > 0) {
    lines.push(`- SĪKS KRITUMS (NAV korekcija, NAV neatbilstība; tikai nobraukuma laukā, burtiski, citur nepiemin): ${smallOdometerDropSentenceLv(facts.smallOdometerDrops!)}`);
  }
  for (const e of facts.suspectedEntryErrors) {
    if ((facts.entryTypos ?? []).some((x) => x.km === e.km)) continue;
    lines.push(
      `- ${SUSPECTED_ENTRY_ERROR_LINE_PREFIX}: ${e.date}, ${formatForensicsInt(e.km)} km, ${e.source}`,
    );
  }
  for (const e of facts.listingBelowRecorded ?? []) {
    lines.push(
      `- ${LISTING_BELOW_RECORDED_LINE_PREFIX}: sludinājumā ${e.date} ${formatForensicsInt(e.km)} km (${e.source}); agrāk fiksēts ${e.fromDate} ${formatForensicsInt(e.fromKm)} km (${e.fromSource}); par ${formatForensicsInt(e.dropKm)} km mazāk`,
    );
  }
  for (const r of facts.implausibleReadings) {
    lines.push(`- ${IMPLAUSIBLE_READING_LINE_PREFIX}: ${formatImplausibleReadingLine(r)}`);
  }
  if (facts.countryPeriods.length > 0) {
    lines.push("Valstu posmi (no reģistru laika līnijas; avota nosaukums NAV valsts posms):");
    for (const p of facts.countryPeriods) lines.push(`- ${formatRegistryCountryPeriodLine(p)}`);
  }

  lines.push(
    `Negadījumi atskaitē (kopsavilkuma kartīte): ${facts.reportIncidentCount} - tekstā lieto TIKAI šo skaitu; avotu rindas nesummēt (viens notikums var būt vairākos avotos)`,
  );
  lines.push(`Negadījumi / zaudējumi pa avotiem: ${facts.incidents.length} rindas`);
  for (const r of facts.incidents.slice(0, 8)) {
    lines.push(
      `- ${r.date || "datums nav"} | ${r.lossAmount || "summa nav"} | ${r.country || ""} | ${r.sourceLabel}`.trim(),
    );
  }
  if (facts.incidents.length > 8) lines.push(`- … vēl ${facts.incidents.length - 8}`);
  if (facts.ltabNoClaims) {
    lines.push("LTAB (OCTA, Latvija): pārbaudīts pēc LV numura - negadījumi nav reģistrēti (attiecas tikai uz Latviju)");
  }
  if (facts.damageEvidence.total > 0) {
    lines.push(
      `Bojājumu avotu ieraksti (arī bez summas): ${facts.damageEvidence.total} - bojājumi IR fiksēti; aizliegts rakstīt, ka bojājumu nav; skaitu tekstā ņem no rindas „Negadījumi atskaitē”`,
    );
    for (const r of facts.damageEvidence.rows.slice(0, 8)) {
      lines.push(`- ${r.date} | ${r.descriptionLv} | ${r.amount || "summa nav"} | ${r.sourceLabel}`);
    }
    if (facts.damageEvidence.total > 8) lines.push(`- … vēl ${facts.damageEvidence.total - 8}`);
  }
  if (facts.alertBannerTexts.length > 0) {
    lines.push("Brīdinājumi atskaitē:");
    for (const t of facts.alertBannerTexts.slice(0, 6)) lines.push(`- ${t}`);
  }

  lines.push("TA nosegums:");
  lines.push(
    `- Līmenis: ${facts.ta.level}; pēdējā: ${facts.ta.lastInspectionDate ?? "nav"}; nākamā: ${facts.ta.nextInspectionDate ?? "nav"}`,
  );
  if (facts.ta.ratingLabel) lines.push(`- Novērtējums: ${facts.ta.ratingLabel}`);

  if (facts.dealerRowsLv.trim()) {
    lines.push(...formatDealerSection(facts.dealerRowsLv, facts.dealerComponentCounts));
  } else {
    // 02.12 (Nils): dīlera datu trūkums = mums nav datu, NEVIS «dīlera datos nav». AI dīlera datus nepiemin.
    lines.push(DEALER_RECORDS_MISSING_SHEET_LINE);
  }
  if (facts.registryStatusLines.length > 0) {
    lines.push("Reģistru statusi (ierobežojumi, izņemšana no uzskaites):");
    for (const row of facts.registryStatusLines.slice(0, 10)) lines.push(`- ${row}`);
  }

  // 01.01.2027 (Nils): ražotāja atsaukumu faktu lapā nav; dīlera kampaņa - tikai dīlera komentāram.
  if (facts.dealerCampaigns.length > 0) {
    const codes = facts.dealerCampaigns.map((r) => (r.campaignCode ?? "").toUpperCase()).filter(Boolean);
    lines.push(
      `Dīlera kampaņas (TIKAI dīlera komentāram, citur nepiemin): ${facts.dealerCampaigns.length}${codes.length ? ` - ${[...new Set(codes)].join(", ")}` : ""}`,
    );
  }

  if (facts.listingSummary) {
    lines.push("Sludinājums:");
    for (const row of facts.listingSummary.split("\n").slice(0, 8)) lines.push(`- ${row}`);
  }
  if (facts.photoSummary) {
    lines.push("Foto:");
    for (const row of facts.photoSummary.split("\n")) lines.push(`- ${row}`);
  }

  const body = lines.join("\n");
  // CSDD signāli ir ārpus 4000 zīmju budžeta - garā lapā tie nedrīkst izspiest citus faktus vai pazust paši.
  const csddSignals =
    facts.csddSignalLines.length > 0 ? `\n${[CSDD_SIGNALS_FACTS_TITLE, ...facts.csddSignalLines].join("\n")}` : "";
  // Pārdevēja apgalvojumi arī ārpus budžeta (īsi): bez tiem AI nevar pamanīt pretrunas ar sludinājumu.
  const claimLines = facts.listingSellerClaimLines ?? [];
  const sellerClaims = claimLines.length > 0 ? `\n${[LISTING_SELLER_CLAIMS_TITLE, ...claimLines].join("\n")}` : "";
  // 04.12: eļļas faktu lapa ārpus budžeta - autors un faktu pārbaude redz tos pašus skaitļus kā PDF tabula.
  const oilLines = facts.dealerRowsLv.trim() ? (facts.oilFactsLines ?? []) : [];
  const oilFacts = oilLines.length > 0 ? `\n${[OIL_FACTS_SHEET_TITLE, ...oilLines].join("\n")}` : "";
  // 04.12 (A11): valstis ārpus budžeta (īsa rinda) - nedrīkst izspiest citus faktus.
  const countries =
    (facts.dataCountriesLv ?? []).length > 0
      ? `\nValstis, kurās auto fiksēts datos: ${facts.dataCountriesLv!.join(", ")} - citas valstis NENOSAUC (arī ekspluatācijai / klimatam / rūsai)`
      : "";
  // 04.12 (Nils, BMW): oficiāli fiksēts ieraksts citā valstī = auto tur bijis (nav pierādīta reģistrācija / īpašnieka maiņa).
  // Lietuva ir svarīgs signāls (tranzīta valsts) - AI to nedrīkst noklusēt.
  const regCountries = facts.registrationCountriesLv ?? [];
  const placeOnly = (facts.dataCountriesLv ?? []).filter((c) => regCountries.length > 0 && !regCountries.includes(c));
  const countryRoles =
    placeOnly.length > 0
      ? `\nReģistrācijas valstis: ${regCountries.join(", ")}. Auto tur bijis pēc oficiāli fiksētiem ierakstiem (serviss / negadījums / izsole / rādījums; reģistrācija vai īpašnieka maiņa tur NAV pierādīta): ${placeOnly.join(", ")}${
          placeOnly.includes("Lietuva") ? ". Lietuva ir svarīgs signāls (tranzīta valsts) - to NENOKLUSĒ" : ""
        }`
      : "";
  // 26.12 (R8): skaitļi, ko klients redz 1. lapas kartītēs - ārpus budžeta, lai tekstā nerodas cits skaits.
  const cardFacts = [
    facts.owners.cardLine
      ? `Īpašnieki 1. lapas kartītē: ${facts.owners.cardLine} - citu kopskaitu raksti tikai ar avotu, kas to tieši nosauc`
      : "",
    facts.dealerServiceRecords ? `Dīlera servisa ieraksti 1. lapas kartītē: ${facts.dealerServiceRecords} - lielāku skaitu neraksti` : "",
  ]
    .filter(Boolean)
    .map((l) => `\n${l}`)
    .join("");
  // 04.12 (A8): aprīkojums ārpus budžeta - noslēguma pārbaude to nedrīkst saukt par nepamatotu.
  const equipLines = facts.equipmentFactLines ?? [];
  const equipment = equipLines.length > 0 ? `\n${[EQUIPMENT_FACTS_SHEET_TITLE, ...equipLines].join("\n")}` : "";
  // 17.12 (Golf etalons): nobraukuma tempi ārpus budžeta (īsi) - kopsavilkums un nobraukums robu aizpilda ar aprēķinu.
  const ratesBlock = facts.mileageRates ? formatMileageRateBlock(facts.mileageRates) : "";
  // 18.12 (BMW 530d): tempa anomālijas - obligāti pieminēt.
  const anomalyBlock = formatMileageRateAnomalyBlock(facts.mileageRateAnomalies ?? []);
  const rates = [ratesBlock, anomalyBlock].filter(Boolean).map((b) => `\n${b}`).join("");
  // 23.12: izplūdes mērījumi pa apskatēm un sludinājuma sākums / beigas - ārpus budžeta (īsi).
  const block = (rows: readonly string[] | undefined) => (rows?.length ? `\n${rows.join("\n")}` : "");
  const clippedBody = clipSheet(body);
  const closed = `${clippedBody}${appendClippedCriticalLines(body, clippedBody)}${block(facts.listingHistoryLines)}${block(facts.csddEmissionLines)}${rates}${cardFacts}${countries}${countryRoles}${csddSignals}${sellerClaims}${oilFacts}${equipment}\n=== BEIGAS ${CANONICAL_FACTS_HEADER} ===`;
  return closed;
}

const ENGINE_OIL_COUNT_LABEL = "Dzinēja eļļas maiņas";

function buildDealerComponentCounts(
  rows: readonly DealerFact[],
  engineOilRows: readonly { date: string }[],
  engineOilNote = "",
): DealerComponentCount[] {
  const out: DealerComponentCount[] = [];
  const oilDates = [...new Set(engineOilRows.map((r) => r.date.trim()).filter(Boolean))];
  if (oilDates.length > 0) {
    out.push(engineOilNote ? { label: ENGINE_OIL_COUNT_LABEL, dates: oilDates, note: engineOilNote } : { label: ENGINE_OIL_COUNT_LABEL, dates: oilDates });
  }
  for (const c of DEALER_COMPONENTS) {
    const dates = [
      ...new Set(rows.filter((r) => r.components.includes(c.id)).map((r) => r.date.trim() || "datums nav")),
    ];
    if (dates.length === 0) continue;
    const label = c.id === "gearbox_oil" ? "Kārbas eļļas maiņas" : c.lv.charAt(0).toUpperCase() + c.lv.slice(1);
    out.push({ label, dates });
  }
  return out;
}

/** Visas dīlera rindas (bez 12 griestiem) zīmju budžetā; ja nepietiek - izlaiž VECĀKĀS, skaiti paliek pilni. */
function formatDealerSection(dealerRowsLv: string, counts: readonly DealerComponentCount[]): string[] {
  const rows = dealerRowsLv
    .split("\n")
    .map((r) => r.trim())
    .filter(Boolean)
    .map((r) => (r.length > DEALER_ROW_MAX_CHARS ? `${r.slice(0, DEALER_ROW_MAX_CHARS - 1)}…` : r));
  const countLines = counts.map((c) => `- ${c.label}: ${c.dates.length} (${c.dates.join(", ")})`);
  // Piezīmes pēc VISĀM skaitu rindām (`parseDealerComponentCountsFromSheet` lasa līdz pirmajai citai rindai).
  const noteLines = counts.filter((c) => c.note).map((c) => `- ${c.note}`);
  let budget = CANONICAL_DEALER_ROWS_BUDGET_CHARS - [...countLines, ...noteLines].reduce((n, l) => n + l.length + 1, 0);
  const kept: string[] = [];
  for (let i = rows.length - 1; i >= 0; i--) {
    const line = `- ${rows[i]}`;
    if (budget - line.length - 1 < 0 && kept.length > 0) break;
    kept.unshift(line);
    budget -= line.length + 1;
  }
  const omitted = rows.length - kept.length;
  // «Darba nav rindās» formulējums ir AI_DEALER_DATA_ABSENT_RULES (lapai 4000 zīmju griesti).
  const out = [`Dīlera fakti (latviski): ${rows.length} rindas`];
  if (omitted > 0) out.push(`- … ${omitted} agrākas rindas izlaistas (skaiti zemāk ir no VISĀM rindām)`);
  out.push(...kept);
  if (countLines.length > 0) {
    out.push("Dīlera darbu skaiti (no visām rindām; cits skaits aizliegts, „nav” aizliegts, ja skaits > 0):");
    out.push(...countLines, ...noteLines);
  }
  return out;
}

/** FIN/registru statusi un piezīmes (ierobežojumi, izņemšana bojājuma dēļ) ar avotu. */
function collectRegistryStatusLines(blocks: WorkspaceSourceBlocks): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const key of REGISTRY_STYLE_BLOCK_KEYS) {
    const b = blocks[key];
    const label = adminSourceBlockLabel(key, blocks);
    for (const raw of [b.statusRecords ?? "", b.autoNotes ?? ""].join("\n").split("\n")) {
      const line = raw.trim();
      if (!line || !REGISTRY_STATUS_RE.test(line)) continue;
      const k = `${label}|${line}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(`${line} (${label})`);
    }
  }
  return out;
}

const REGISTRY_STATUS_RE =
  /ierobežojum|aizliegum|noņemts no reģistra|izņemt\w* no uzskaites|apskate nav|decommission|restriction|prohibition/i;

function dropPointOrigin(source?: string, country?: string): string {
  const bits = [source?.trim(), country?.trim()].filter(Boolean);
  return bits.length ? ` (${bits.join(", ")})` : "";
}

export function buildCanonicalFactsSheet(input: CanonicalFactsInput): string {
  return buildCanonicalFacts(input).sheet;
}

function plainField(html: string | undefined): string {
  return adminRichHtmlToPlainText(html ?? "").trim();
}

/** Viena rinda par jau uzrakstītiem laukiem (avotu komentāriem — bez eseju dublikātiem). */
/**
 * j26: „nav X” teikumi no citiem laukiem nav fakti (tie var būt kļūdaini) - tos nedod
 * tālāk, lai kļūda neizplatās („pretrunā ar citu reģistru negadījumu sadaļām”).
 */
export function isNegativeVerdict(sentence: string): boolean {
  return /(?<!\p{L})(?:nav|nevien\p{L}*|netika|neatrad\p{L}*)(?!\p{L})/iu.test(sentence);
}

export function buildOtherFieldVerdicts(
  input: CanonicalFactsInput,
  excludeLabel?: string,
): string {
  const blocks = mergeSourceBlocksWithDefaults(input.sourceBlocks);
  const rows: string[] = [];
  const push = (label: string, html: string | undefined) => {
    if (excludeLabel && label === excludeLabel) return;
    const plain = plainField(html);
    if (!plain) return;
    const sentence = firstSentence(plain);
    if (isNegativeVerdict(sentence)) return;
    rows.push(`- ${label}: ${sentence}`);
  };

  const sourceComments = buildPreviouslyGeneratedSourceCommentsContext(null, blocks);
  if (sourceComments.trim()) {
    for (const block of sourceComments.split(/(?=^### )/m)) {
      const m = block.match(/^### ([^\n]+)\n([\s\S]*)$/);
      if (!m) continue;
      const label = m[1]!.trim();
      if (excludeLabel && label === excludeLabel) continue;
      const sentence = firstSentence(m[2] ?? "");
      if (sentence && !isNegativeVerdict(sentence)) rows.push(`- ${label}: ${sentence}`);
    }
  }

  push(ADMIN_MILEAGE_HISTORY_COMMENT_LABEL, input.mileageComment);
  push(ADMIN_INCIDENTS_SUMMARY_LABEL, input.internalComment);
  push("Cenas atbilstība", input.priceFit);
  push(ADMIN_TECHNICAL_RISKS_LABEL, input.technicalRiskAnalysis);
  push("2. Ieteikumi klātienes apskatei", input.inspectionPlan);
  push("3. Kopsavilkums", input.irissSummary);
  push(ADMIN_SOURCES_COMPARISON_LABEL, input.sourcesComparisonComment);
  push("Pārdevēja portrets", blocks.listing_analysis.sellerPortrait);
  push(SOURCE_BLOCK_LABELS.tirgus, blocks.tirgus.comments);

  if (rows.length === 0) return "";
  return `### Citu lauku verdikti (viena rinda; NEATKĀRTO eseju, nerunā pretī KANONISKAJIEM FAKTIEM)\n${rows.join("\n")}`;
}

/** Kopsavilkuma laukiem: visi komentāri vienu reizi (bez stila-references dublikāta). */
export function buildAllCommentsContext(input: CanonicalFactsInput): string {
  const merged = mergeSourceBlocksWithDefaults(input.sourceBlocks);
  const blocks = input.omitOilFieldComment
    ? {
        ...merged,
        auto_records: { ...merged.auto_records, oilChangeIntervalNotes: "" },
        oneauto: { ...merged.oneauto, oilChangeIntervalNotes: "" },
      }
    : merged;
  const parts: string[] = [];
  const sourceComments = buildPreviouslyGeneratedSourceCommentsContext(null, blocks).trim();
  if (sourceComments) parts.push(sourceComments);

  const expert: Array<[string, string | undefined]> = [
    [ADMIN_MILEAGE_HISTORY_COMMENT_LABEL, input.mileageComment],
    [ADMIN_INCIDENTS_SUMMARY_LABEL, input.internalComment],
    ["Cenas atbilstība", input.priceFit],
    [ADMIN_TECHNICAL_RISKS_LABEL, input.technicalRiskAnalysis],
    ["2. Ieteikumi klātienes apskatei", input.inspectionPlan],
    ["3. Kopsavilkums", input.irissSummary],
    [ADMIN_SOURCES_COMPARISON_LABEL, input.sourcesComparisonComment],
    ["Pārdevēja portrets", blocks.listing_analysis.sellerPortrait],
    ["Fotogrāfiju analīze", blocks.listing_analysis.photoAnalysis],
  ];
  for (const [label, html] of expert) {
    const plain = plainField(html);
    if (!plain) continue;
    parts.push(`### ${label}\n${plain}`);
  }
  if (parts.length === 0) return "";
  return `${ORDER_COMMENTS_HEADER} (vienu reizi — neatkārto, nerunā pretī KANONISKAJIEM FAKTIEM)\n${parts.join("\n\n")}\n${ORDER_COMMENTS_END}`;
}

export function hasRollbackOrMileageWarning(facts: CanonicalFacts): boolean {
  return facts.rollbacks.length > 0 || facts.odometerAnomaly || facts.carverticalMileageWarning;
}

function labelKey(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Admin bloka nosaukums ↔ nobraukuma rindas avots (piem. Izsoļu portālu arhīva rindas PDF nosaukums). */
const SOURCE_LABEL_ALIASES: Record<string, string[]> = {
  "cc.vin": ["izsoļu portālu arhīvs"],
  "izsoļu portālu arhīvs": ["cc.vin"],
  oneauto: ["oficiālā dīlera dati"],
};

export function sourceLabelsMatch(focusLabel: string, rowSources: string): boolean {
  const focus = labelKey(focusLabel);
  if (!focus) return false;
  const keys = [focus, ...(SOURCE_LABEL_ALIASES[focus] ?? [])];
  return rowSources
    .split(",")
    .map(labelKey)
    .some((s) => keys.includes(s));
}

/**
 * Vai šim laukam jāpiemin odometra kritums (`rollback_omitted`).
 * Nobraukums un kopsavilkums - vienmēr. Avota lauks - tikai, ja kritums ir ŠAJĀ avotā
 * (vai CarVertical brīdinājums CarVertical laukā). Pārējie lauki - nē.
 */
/** Lauki, kuros minimizējošs formulējums par lielu kritumu ir kļūda. */
export function isMileageRelatedCommentField(field?: string | null): boolean {
  const f = (field ?? "").toLowerCase();
  return (
    f === "mileage" ||
    f === "summary" ||
    f === "sources_comparison" ||
    f.startsWith("source") ||
    /csdd|autodna|carvertical|carfax|cc_vin|auto_records|mileage/.test(f)
  );
}

export function rollbackMentionRequired(
  field: string | null | undefined,
  facts: CanonicalFacts,
  focusSourceLabel?: string | null,
): boolean {
  const f = (field ?? "").toLowerCase();
  if (!hasRollbackOrMileageWarning(facts)) return false;
  if (f === "mileage" || f === "summary") return true;
  // Admin faktu pārbaude: lauks ir bloka atslēga („csdd”, „autodna”, „auto_records:oil…”).
  const [blockKey, subField] = f.split(":");
  const blockLabel = (SOURCE_BLOCK_LABELS as Record<string, string>)[blockKey ?? ""];
  let focus = "";
  if (blockLabel) {
    if (subField) return false;
    focus = blockKey === "oneauto" ? "OFICIĀLĀ DĪLERA DATI" : blockLabel;
  } else if (f.startsWith("source") && f !== "sources_comparison") {
    focus = focusSourceLabel?.trim() ?? "";
  }
  if (!focus) return false;
  if (facts.carverticalMileageWarning && labelKey(focus) === "carvertical") return true;
  return facts.rollbacks.some(
    (b) => sourceLabelsMatch(focus, b.fromSource ?? "") || sourceLabelsMatch(focus, b.toSource ?? ""),
  );
}
