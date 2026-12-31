/**
 * Klienta PDF atskaite - tikai admin paneļa ievadīto datu spogulis.
 * Nobraukuma sadaļā: divi līknes grafiki (maksas vs bezmaksas/publiski avoti) un tabula.
 */

import { datedTopEmissions } from "@/lib/csdd-inspection-emissions";
import { serviceTermMakeOf } from "@/lib/service-term-meanings";
import { toyotaOilHintsFromBlock } from "@/lib/toyota-lexus-service-oil";
import { KFZ_AT_SECTION_LABEL } from "@/lib/kfzgutachten/kfzgutachten";
import { applyClientReportSweepTranslations } from "@/lib/client-report-dynamic-i18n";
import {
  formatListingBelowFactLv,
  type ClassifiedOdometerAnomaly,
  type OdometerAnomalyOverride,
} from "@/lib/odometer-anomaly-classify";
import {
  buildPdfMileageDropItems,
  buildPdfMileageHistoryChartSvg,
  pdfMileageSummaryFacts,
  type PdfMileageDropItem,
  type PdfMileageDropReading,
  type PdfMileageSummaryFacts,
} from "@/lib/pdf-mileage-history";
import type { PdfPortfolioFileInsight } from "@/lib/admin-portfolio-pdf-analysis";
import {
  clientReportDateLocale,
  type ClientReportLang,
} from "@/lib/client-report-i18n";
export type { ClientReportLang } from "@/lib/client-report-i18n";
import {
  autoRecordsBlockHasContent,
  createDefaultSourceBlocks,
  emptyAutoRecordsBlock,
  CSDD_FORM_STRUCTURED_FIELDS,
  CSDD_PREVIOUS_INSPECTION_TITLE,
  CSDD_TECHNICAL_INSPECTION_HISTORY_TITLE,
  citiAvotiHasContent,
  citiAvotiSectionHasContent,
  citiAvotiSectionLabel,
  sellerRecordRowHasData,
  SELLER_RECORDS_NOTE_LV,
  csddFormHasContent,
  LISTING_ANALYSIS_SUBSECTIONS,
  SOURCE_BLOCK_LABELS,
  listingAnalysisHasContent,
  LISTING_ANALYSIS_COMMENT_LABEL,
  LISTING_HISTORY_SUBSECTION_TITLE,
  ltabRowHasData,
  filterCsddInspectionWarnings,
  mergePdfChecklistAndComments,
  NEGADIJUMU_VESTURE_TITLE,
  sourcePdfChecklistHasAny,
  TIRGUS_LABEL_CREATED,
  TIRGUS_LABEL_LISTED,
  TIRGUS_LABEL_LISTING_ODOMETER,
  TIRGUS_LABEL_PRICE_DROP,
  tirgusFormHasContent,
  tirgusPriceHistoryHasRows,
  type AutoRecordsBlockState,
  type CitiAvotiBlockState,
  type CitiAvotiSectionState,
  type ClientCarfaxBlockPdf,
  type ClientManualLtabBlockPdf,
  type ClientManualVendorBlockPdf,
  type CsddFormFields,
  type ListingAnalysisBlockState,
  type TirgusFormFields,
} from "@/lib/admin-source-blocks";
import { autoRecordsRowHasData, formatAutoRecordsDateForOutput, sortAutoRecordsDescending } from "@/lib/auto-records-paste-parse";
import { carfaxPdfFactTexts } from "@/lib/carfax-report";
import { carfaxTechValueIsEmpty } from "@/lib/carfax-client-text";
import { clientSourceName, sweepClientSourceNames } from "@/lib/client-source-names";
import {
  buildPdfReportSummaryTiles,
  buildPdfSummaryBannerTiles,
  type PdfSummaryTile,
} from "@/lib/pdf-report-summary";
import { formatListingPriceDelta } from "@/lib/listing-price-lifecycle";
import {
  buildVehicleLifecycleEvents,
  lifecycleCountryIsSoft,
  lifecycleDatedCountryRecords,
  LIFECYCLE_RECORD_TRANSITION_NOTE_LV,
  lifecycleDetailDuplicatesCountry,
  lifecycleEventCityForCountry,
  PDF_LIFECYCLE_TITLE,
  type LifecycleEvent,
} from "@/lib/vehicle-lifecycle-timeline";
import {
  formatLtabCentsAsEur,
  formatLtabCertificateAmountEur,
  formatLtabInsuredDuration,
  LTAB_PDF_NO_CLAIMS_LV,
  LTAB_PDF_ROLE_GUILTY_LV,
  LTAB_PDF_ROLE_NOTE_GUILTY_LV,
  LTAB_PDF_ROLE_NOTE_VICTIM_LV,
  LTAB_PDF_ROLE_VICTIM_LV,
  LTAB_PDF_SOURCE_NOTE_LV,
  LTAB_PDF_WRITE_OFF_LV,
  ltabCertificateInsuredPeriod,
  ltabClaimRole,
  ltabCertificateClaimHasData,
  ltabCertificateHasContent,
  ltabCertificateIsNoClaims,
  sumLtabCertificateAmountCents,
} from "@/lib/ltab-report-extract";
import {
  formatAdifyDeltaLabel,
  formatAdifyGroupedNumber,
  formatAdifyMileageLabel,
  formatAdifyPriceLabel,
  formatAdifySignedEur,
  isSignedEurTextIncrease,
  normalizeSignedEurText,
} from "@/lib/adify-listing-history";
import { parseListedForSaleDays } from "@/lib/tirgus-listed-ui";
import {
  autoRecordsServiceWorkRowIsPrintable,
  formatServiceWorkOdometer,
  type AutoRecordsServiceWorkRow,
} from "@/lib/auto-records-service-works";
import { parsePowerKw } from "@/lib/fact-check-extra-facts";
import { extractDealerFactsFromServiceWorks } from "@/lib/admin-ai-dealer-facts";
import {
  isDealerDataOnlyProduct,
  shouldCondenseDealerPdfRecords,
  type DealerProductScopeArgs,
} from "@/lib/dealer-product-scope";
import {
  buildDealerServiceVisitsHtml,
  type DealerServiceVisitsPdfOpts,
} from "@/lib/pdf-dealer-service-visits";
import {
  buildDealerMajorWorksHtml,
  dealerVisitMajorMarker,
  buildDealerVisitSummaryCardHtml,
  buildDealerVisitSummaryHtml,
} from "@/lib/pdf-dealer-timeline";
import {
  buildOilIntervalSeriesForBlock,
  oilBlockIsBev,
  oilIntervalNotesWithRequiredNotes,
} from "@/lib/oil-change-interval-chart";
import { oilChangeIntervalPdfBlockCss } from "@/lib/oil-change-interval-pdf-styles";
import {
  buildCsddBlokiPdfParts,
  buildCsddWarningSummaryTiles,
  CSDD_BLOKI_PDF_CSS,
  type CsddBlokiPdfParts,
} from "@/lib/csdd-bloki-pdf-html";
import { buildOilChangeIntervalPdfHtml, dealerDataSourceNotePdfHtml, oilClaimCautionHtml } from "@/lib/oil-change-intervals";
import { AUTODNA_PREVIOUS_SEARCHES_PDF_CSS, buildAutodnaPreviousSearchesPdfHtml } from "@/lib/autodna-previous-searches";
import { PDF_DATA_GRID_CSS } from "@/lib/pdf-data-grid";
import { buildPdfFactCardHtml, collectRegistryFactCardRows } from "@/lib/pdf-fact-card";
import { csddBlokiT } from "@/lib/csdd-bloki";
import { isVanVehicle, withVehicleSilhouette } from "@/lib/van-top-svg";
import { capitalizeFactValue, translateTextLv } from "@/lib/vin-sources/translate-lv";
import { stripRegistryPersonNames } from "@/lib/vin-registry-client-text";
import { formatPdfReportMakeModel, resolvePdfReportMakeModel } from "@/lib/pdf-report-vehicle-identity";
import { dealerVehicleInfoForDisplay, resolveVehicleDisplayName } from "@/lib/vehicle-display-name";
import {
  buildDealerSectionCoverHtml,
  resolveDealerCoverVehicle,
} from "@/lib/pdf-dealer-section-cover";
import { normalizeListingAnalysisPhotoGroups } from "@/lib/listing-analysis-photo-types";
import { normalizeAutoRecordsPhotoGroups } from "@/lib/auto-records-photo-types";
import { normalizeCcVinPhotoGroups } from "@/lib/cc-vin-photo-types";
import { normalizeAsvPhotoGroups } from "@/lib/asv-photo-types";
import { normalizeIncidentPhotoGroups } from "@/lib/incident-photo-types";
import {
  normalizeListingHistoryPhotoGroups,
  normalizeSourceBlockPhotoGroups,
} from "@/lib/source-block-photo-types";
import { buildCcVinPdfInnerHtml, CC_VIN_PDF_CSS } from "@/lib/cc-vin-pdf-html";
import { salesWithAuctionFinalPrice } from "@/lib/thecarapi-sale-price";
import { auctionArchiveModelTitle, auctionArchiveVehicleRows } from "@/lib/auction-archive-facts";
import {
  PDF_TOP6_CSS,
  pdfTop6FitScriptBody,
  buildPdfTopBarOnlyHtml,
  buildPdfTopKeyCards,
  buildPdfTopSectionHtml,
  pdfTopAgeLabel,
  pdfTopAuctionLogoKey,
  pdfTopDay,
  pdfTopExtraCards,
  pdfTopMakeLogoUri,
  pdfTopText,
  pdfTopListingOdometerNote,
  pdfTopOdometerSourceName,
  pdfTopDealerSourceName,
  isPdfTopTextKey,
  resolvePdfTopPhoto,
  collectPdfTopAuctions,
  type PdfTopSource,
} from "@/lib/pdf-report-top";
import { provinBannerOverrideFor, summaryTileBannerKind } from "@/lib/provin-alert-banners";
import { resolvePdfLatestOdometerReading, resolvePdfListingOdometer, resolvePdfOdometerRollback } from "@/lib/pdf-report-summary";
import { buildAsvPdfInnerHtml, ASV_PDF_CSS } from "@/lib/asv-pdf-html";
import {
  CC_VIN_PDF_SOURCE_LABEL,
  CC_VIN_PDF_TITLE,
  ccVinBlockHasContent,
  countCcVinPdfVisibleRecords,
  type CcVinBlockState,
} from "@/lib/cc-vin-report";
import { thecarapiPdfGroupTitle } from "@/lib/vin-scan/thecarapi-fields";
import { checkcarPdfGroupTitle } from "@/lib/checkcar-full-report";
import {
  collectPdfPhotoKeys,
  selectThecarapiPdfPhotos,
  THECARAPI_PDF_GALLERY_MAX,
} from "@/lib/thecarapi-pdf";
import {
  ASV_PDF_SOURCE_LABEL,
  ASV_PDF_TITLE,
  asvBlockHasContent,
  countAsvRecords,
  type AsvBlockState,
} from "@/lib/asv-report";
import {
  applyB2bInternationalReportChrome,
  B2B_CLIENT_BRAND,
  isB2bInternationalClientReport,
} from "@/lib/b2b-pdf-brand";
import {
  buildPdfAboutReportBlock,
  pdfLayoutDraftExtraCss,
  pdfProvinWordmarkHtml,
  PDF_BRAND_BLUE_HEX,
  provincLogoSvg,
} from "@/lib/client-report-pdf-layout-draft";
import { pdfCountryCodeLetters, pdfCountryFlagEmoji } from "@/lib/pdf-country-flags";
import { mileageRowDisplayCountry } from "@/lib/mileage-row-country";
import {
  computeProvinAlertBannersFromPayloadSlice,
  computeProvinInfoBannersFromPayloadSlice,
  filterAlertBannersForPdf,
  filterInfoBannersForPdf,
  mergeProvinManualBanners,
} from "@/lib/provin-alert-banners";
import {
  BRAND_LOGO_PDF_LIFE_PX,
  BRAND_LOGO_PDF_SECTION_PX,
  BRAND_LOGO_PDF_SECTION_SLOT_PX,
} from "@/lib/brand-logo-display";
import { PDF_HERO_BRAND_LOGO_DATA_URI } from "@/lib/pdf-hero-brand-logos";
import { CARFAX_ICON_SVG } from "@/lib/pdf-source-logo-svgs";
import {
  pdfBrandLogoImgHtml,
  pdfDealerLogoDataUriPreferBrand,
  pdfListingPortalLogoDataUri,
  pdfListingPortalLogoId,
  PDF_SOURCE_LOGO_DATA_URI,
} from "@/lib/pdf-source-brand-logos";
import {
  sectionIconPdfHtml,
  vendorPdfTitleToIconId,
  type SectionIconId,
} from "@/lib/section-icons";
import { buildPdfDocFooterHtml, pdfDocFooterCss } from "@/lib/client-report-pdf-footer";
import {
  buildIzvilkumsWatermarkHtml,
  izvilkumsFooterNote,
  izvilkumsWord,
  izvilkumsWordUpper,
  PDF_IZVILKUMS_CSS,
} from "@/lib/pdf-izvilkums";
import { PDF_TIGHT_GAP_CSS_ROOT, PDF_TIGHT_RICH_BODY_RULES_CSS } from "@/lib/pdf-tight-comment-spacing";
import {
  PDF_BUSINESS_DOC_TITLE,
} from "@/lib/report-pdf-standards";
import {
  clientReportPrintInkCss,
  PROVIN_REPORT_PRINT_INK_CLASS,
} from "@/lib/client-report-print-ink-css";
import { buildSourceMileageSparkHtml } from "@/lib/unified-mileage-chart";
import { applyPdfPrintPalette, pdfHatchCssImage } from "@/lib/report-pdf-print-palette";
import { applyPdfTextNormalization } from "@/lib/client-report-pdf-lint";
import { buildDamageZoneSilhouetteSvg, damageZoneCanonicalLabels } from "@/lib/damage-zones";
import {
  aggregateUnifiedIncidents,
  collectUnifiedIncidentDamageDetails,
  collectUnifiedIncidentRows,
  formatUnifiedIncidentCountLabel,
  unifiedIncidentCountKind,
  type UnifiedIncidentAggregation,
  type UnifiedIncidentCluster,
  type UnifiedIncidentDamage,
} from "@/lib/unified-incidents";
import { normalizeLossAmountEurDisplay } from "@/lib/loss-amount-format";
import {
  MILEAGE_PDF_SOURCE_COLOR,
  MILEAGE_PDF_SOURCE_LEGEND,
  MILEAGE_PDF_SOURCE_LEGEND_ORDER,
  PDF_SOURCE_WASH,
  collectMileagePdfSourceKeysFromLabels,
  mileagePdfLegendKeysInOrder,
  mileageSourceLabelToPdfKey,
  type MileagePdfSourceKey,
} from "@/lib/pdf-mileage-source";
import {
  collectSellerMileageRows,
  collectUnifiedMileageRows,
  analyzeUnifiedMileageAnomalies,
  collectImplausibleMileageReadings,
  parseChartOdometerKm,
  parseOdometerKm,
  prepareUnifiedMileageDisplayRows,
  resolveCsddUndatedOdometer,
  type CollectUnifiedMileageOptions,
  type CsddUndatedOdometer,
  type UnifiedMileageDisplayRow,
  type UnifiedMileageRow,
  type UnifiedMileageSourcePayload,
  formatMileageRowDateLabel,
  parseMileageDateForSort,
} from "@/lib/unified-mileage";
import { countryEvidenceFromRows } from "@/lib/service-works-country";
import {
  assessLvVignette,
  getLvVignetteFieldUiFlag,
  getInsuranceValidUntilUiFlag,
  getNextInspectionDateUiFlag,
  getParticulateMatterUiFlag,
  particulateInspectionRating,
  getVinMismatchUiFlag,
  type CsddFieldUiFlag,
} from "@/lib/csdd-ui-flags";
import { getLossAmountUiFlag } from "@/lib/loss-amount-ui";
import { shouldShowListedForSaleCriticalBanner } from "@/lib/tirgus-listed-ui";
import {
  ASV_ONLY_PDF_VISIBILITY,
  DEALER_ONLY_PDF_VISIBILITY,
  mergePdfVisibility,
  type PdfVisibilitySettings,
} from "@/lib/pdf-visibility";
import {
  DEALER_EXTRA_PDF_ICONS,
  DEALER_EXTRA_PDF_TITLES,
  DEALER_EXTRA_SECTION_TITLE,
  dealerExtraCombinedVisibility,
  dealerExtraSourceKeys,
  dealerExtraSourcesOnlyVisibility,
  normalizeDealerExtra,
  type DealerExtraAvailability,
  type DealerExtraKey,
  type DealerExtraSourceKey,
  DEALER_EXTRA_ADMIN_LABELS,
  DEALER_EXTRA_ANALYSIS_PDF_ICONS,
  DEALER_EXTRA_ANALYSIS_PDF_TITLES,
  DEALER_EXTRA_CSDD_BLOKI_KEY,
  DEALER_EXTRA_MENU_KEYS,
  dealerExtraGroupOf,
} from "@/lib/dealer-pdf-extra";
import {
  DEALER_SIGNALS_AUDIT_INFO,
  DEALER_SIGNALS_HERO_MORE,
  DEALER_SIGNALS_SECTION_TITLE,
  dealerSignalsPdfRows,
  type DealerSignalItemKind,
  type DealerSignalsAuditLink,
  type DealerSignalTrMap,
  type DealerSignalsState,
  type DealerSignalTone,
} from "@/lib/dealer-signals";
import { type OneautoBlockState } from "@/lib/oneauto-block";
import { dealerPhotosGalleryTitle } from "@/lib/dealer-photos";
import { OFFICIAL_DEALER_SECTION_TITLE, oneautoDisplayToServiceWorks } from "@/lib/oneauto-dealer";
import { outvinDealerServiceRowHasData } from "@/lib/outvin-data-bundle";
import {
  oneautoBlockHasFoldableContent,
  resolveDealerAutoRecords,
  stripOneautoFromAutoRecords,
} from "@/lib/oneauto-to-auto-records";
import { adminRichHtmlToPdfSafeHtml, stripIrissBrandStamp } from "@/lib/admin-rich-comment-html";
import {
  ADMIN_INCIDENTS_SUMMARY_LABEL,
  PDF_IRISS_SECTION_INSPECTION,
  PDF_IRISS_SECTION_SUMMARY,
  PDF_IRISS_SECTION_TECHNICAL_RISKS,
  PDF_MILEAGE_HISTORY_COMMENT_LABEL,
} from "@/lib/admin-workspace-field-labels";
import { buildPdfCommentBoxes } from "@/lib/pdf-comment-paragraphs";
import { formatPdfOdometerDisplay, isPdfEmptyPlaceholder } from "@/lib/pdf-odometer-display";
import { formatLvDayCount } from "@/lib/lv-day-plural";
import { applyPaintGaugeStaticBlock } from "@/lib/paint-gauge-static-block";
import { maskVinForDemo } from "@/lib/demo-vin-mask";
import { formatPdfPreparedByName } from "@/lib/pdf-prepared-by-name";
import {
  buildPdfRunningFooterLine,
  buildPdfRunningHeaderLine,
  clientReportRunningPageCss,
} from "@/lib/pdf-running-page";
import { EQUIPMENT_PDF_CSS } from "@/lib/pdf-equipment-groups";
import { buildCsddOwnerMileageBlockHtml, OWNER_MILEAGE_BLOCK_CSS } from "@/lib/owner-mileage-block-html";
import {
  buildPdfBigcardHtml,
  buildPdfBigcardsHtml,
  lossAmountTone,
  PDF_BIGCARD_CSS,
  pdfBigcardClass,
  pdfBigcardIconForLabel,
  pdfBigcardIconHtml,
  pdfBigcardLabelInner,
  pdfLineIconSvg,
} from "@/lib/pdf-bigcard";
import {
  ownerMileageReadingsFromUnifiedRows,
  type OwnerMileageCountryRecord,
  type OwnerMileageReading,
} from "@/lib/owner-mileage-periods";
import {
  buildPreviousInspectionBlockHtml,
  buildTechnicalInspectionHistoryTableHtml,
  formatSmokeCoefficient,
} from "@/lib/csdd-inspection-history-html";
import {
  csddPreviousRegistrationCountryForPdf,
  emptyCsddPreviousInspectionBlock,
  isoDateToLvDisplay,
  resolveCsddInspectionDisplay,
} from "@/lib/csdd-extended-parse";
import { buildOutvinBundleEquipmentPdfHtml, buildOutvinBundlePdfInnerHtml } from "@/lib/outvin-bundle-pdf-html";
import {
  buildOutvinDealerEquipmentPdfHtml,
  buildOutvinDealerReportPdfInnerHtml,
} from "@/lib/outvin-dealer-pdf-html";
import { getAutoRecordsOutvinBundle } from "@/lib/outvin-admin-sync";
import { outvinBundleHasStructuredContent } from "@/lib/outvin-data-bundle";

/** PDF dokumenta virsraksti (UPPERCASE, saskaņoti ar produkta terminoloģiju). */

function isDealerOnlyReport(p: ClientReportPayload): boolean {
  return p.pdfReportKind === "dealer";
}
function isAsvOnlyReport(p: ClientReportPayload): boolean {
  return p.pdfReportKind === "asv";
}
function isBusinessBrandReport(p: ClientReportPayload): boolean {
  return p.pdfReportKind === "business";
}
const PDF_INCIDENT_INTERNAL_COMMENT_LABEL = "Komentārs";
/** Vienots komentāru bloka virsraksts visā PDF atskaitē (kā BOJĀJUMU VĒSTURE). */
const PDF_REPORT_COMMENT_LABEL = PDF_INCIDENT_INTERNAL_COMMENT_LABEL;
const PDF_SUB_CSDD = "CSDD";
const PDF_SECTION_LISTING_ANALYSIS = "SLUDINĀJUMA ANALĪZE";
/** Admin un PDF: tāds pats nosaukums kā dīlera blokam. */
const PDF_SOURCE_DEALER_TITLE = OFFICIAL_DEALER_SECTION_TITLE;

function vendorTitlesOmittedForPdf(vis: PdfVisibilitySettings): Set<string> {
  const L = SOURCE_BLOCK_LABELS;
  const s = new Set<string>();
  if (!vis.autodna) s.add(L.autodna);
  if (!vis.carvertical) s.add(L.carvertical);
  if (!vis.carfax) s.add(L.carfax);
  if (!vis.tjekbil) s.add(L.tjekbil);
  if (!vis.finnik) s.add(L.finnik);
  if (!vis.mnt_ee) s.add(L.mnt_ee);
  if (!vis.lkf_ee) s.add(L.lkf_ee);
  if (!vis.carinfo) s.add(L.carinfo);
  if (!vis.traficom_fi) s.add(L.traficom_fi);
  if (!vis.citi_avoti) s.add(L.citi_avoti);
  return s;
}

/**
 * FABLE 25.10: PDF kopsavilkums, vēstures laikjosla un negadījumu tabula agrāk lasīja visu payload - MINI / ASV PDF
 * rādīja paslēpto (cenā neiekļauto) avotu datus. Šeit paslēptie avoti tiek izņemti, pirms tos lasa šīs zonas.
 */
export function payloadForPdfVisibility(
  p: ClientReportPayload,
  vis: PdfVisibilitySettings,
  opts: { keepCsdd?: boolean } = {},
): ClientReportPayload {
  const omit = vendorTitlesOmittedForPdf(vis);
  const dealer = dealerPdfVisible(p, vis);
  return {
    ...p,
    csddForm: vis.csdd || opts.keepCsdd ? p.csddForm : null,
    autoRecordsBlock: dealer ? p.autoRecordsBlock : null,
    oneautoBlock: dealer ? p.oneautoBlock : null,
    ccVinBlock: vis.cc_vin ? p.ccVinBlock : null,
    asvBlock: vis.asv ? p.asvBlock : null,
    manualVendorBlocks: p.manualVendorBlocks ? p.manualVendorBlocks.filter((b) => !omit.has(b.title)) : p.manualVendorBlocks,
    manualLtabBlock: vis.ltab ? p.manualLtabBlock : null,
    citiAvoti: vis.citi_avoti ? p.citiAvoti : null,
    tirgusForm: vis.sludinajums ? p.tirgusForm : null,
    listingUrl: vis.sludinajums ? p.listingUrl : null,
  };
}

function collectPdfMileageSparkContext(
  p: ClientReportPayload,
  vis: PdfVisibilitySettings,
): { rows: UnifiedMileageDisplayRow[]; chartExclude: Set<number> } {
  const collected = collectUnifiedMileageRows(
    {
      csddForm: p.csddForm,
      autoRecordsBlock: p.autoRecordsBlock,
      oneautoBlock: p.oneautoBlock ?? null,
      ccVinBlock: p.ccVinBlock ?? null,
      asvBlock: p.asvBlock ?? null,
      manualVendorBlocks: p.manualVendorBlocks,
      citiAvotiBlock: p.citiAvoti ?? null,
      tirgusForm: p.tirgusForm ?? null,
      listingUrl: p.listingUrl ?? null,
    },
    {
      omitCsddMileage: !vis.csdd || !vis.csddMileageTable,
      omitAutoRecords: !dealerPdfVisible(p, vis),
      omitCcVin: !vis.cc_vin,
      omitAsv: !vis.asv,
      omitVendorBlockTitles: vendorTitlesOmittedForPdf(vis),
      omitListingMileage: !vis.sludinajums,
    },
  );
  const rows = prepareUnifiedMileageDisplayRows(collected);
  const { chartExcludeSourceOrders } = analyzeUnifiedMileageAnomalies(rows);
  return { rows, chartExclude: chartExcludeSourceOrders };
}

function sourceMileageSparkHtml(
  ctx: { rows: UnifiedMileageDisplayRow[]; chartExclude: Set<number> },
  key: MileagePdfSourceKey,
  minPoints = 1,
): string {
  if (ctx.rows.length === 0) return "";
  return buildSourceMileageSparkHtml(ctx.rows, key, { chartExcludeSourceOrders: ctx.chartExclude, minPoints });
}

/** Mājaslapas primārais zils - grafiks, akcenti (`PDF_BRAND_BLUE_HEX`). */
const PDF_MILEAGE_CHART_LINE = PDF_BRAND_BLUE_HEX;
const PDF_MILEAGE_CHART_AXIS = "#9ca3af";

export type ClientReportPayload = {
  sessionId: string;
  isDemo: boolean;
  vin: string | null;
  created: number;
  amountTotal: number | null;
  currency: string | null;
  paymentStatus: string;
  listingUrl: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  customerName: string | null;
  contactMethod: string | null;
  notes: string | null;
  csdd: string;
  csddForm?: CsddFormFields | null;
  ltab: string;
  tirgus: string;
  tirgusForm?: TirgusFormFields | null;
  citi: string;
  iriss: string;
  apskatesPlāns: string;
  tehniskoRiskuAnalize: string;
  cenasAtbilstiba: string;
  listingMarket?: import("@/lib/listing-scrape").ListingMarketSnapshot | null;
  manualVendorBlocks?: ClientManualVendorBlockPdf[];
  /**
   * CARFAX - patstāvīga PDF sadaļa ar savām tabulām (ātrā pārbaude, bojājumi, nobraukums, vēsture, īpašnieki,
   * tehniskie dati). Kopējās tabulās CARFAX ieraksti nāk no `manualVendorBlocks` ar avotu «CARFAX».
   */
  carfaxBlock?: ClientCarfaxBlockPdf | null;
  /** AUTO RECORDS - servisa vēsture (PDF: tabula; raw netiek drukāts). */
  autoRecordsBlock?: AutoRecordsBlockState | null;
  /** OneAuto OEM - OFICIĀLĀ DĪLERA DATI (servisa skala, komplektācija, dzinējs). */
  oneautoBlock?: OneautoBlockState | null;
  /** Starptautiskā vēsture - sarkanie karogi, bojājumi, īpašumtiesības (bez specifikācijām). */
  ccVinBlock?: CcVinBlockState | null;
  asvBlock?: AsvBlockState | null;
  manualLtabBlock?: ClientManualLtabBlockPdf | null;
  citiAvoti?: CitiAvotiBlockState | null;
  listingAnalysis?: ListingAnalysisBlockState | null;
  /** Ja nav - PDF iekļauj visu (admin noklusējums). */
  pdfVisibility?: PdfVisibilitySettings | null;
  /** `dealer`: tikai OFICIĀLĀ DĪLERA DATI. `business`: pilna atskaite ar BUSINESS virsrakstu. */
  pdfReportKind?: "full" | "dealer" | "asv" | "business";
  /** Dīlera PDF «EXTRA · Papildu dati» - izvēlētās bezmaksas sadaļas (tikai atmiņā, netiek saglabāts). */
  dealerExtra?: DealerExtraKey[] | null;
  /** Dīlera PDF «Signāli ārpus dīlera datiem» (saglabāts workspace; noklusējums izslēgts). */
  dealerSignals?: DealerSignalsState | null;
  /** Klusā audita saite sadaļas beigās (BF laikā ar cenu). */
  dealerSignalsAuditLink?: DealerSignalsAuditLink | null;
  /** Admina labotā signālu teksta AI tulkojums PDF valodā (no PDF tulkošanas; saglabātais `tr` ir prioritārs). */
  dealerSignalsTranslated?: DealerSignalTrMap | null;
  /** Stripe checkout līnija - dīlera-only pret AUDITS/MINI zarošanai. */
  checkoutLine?: string | null;
  partnerId?: string | null;
  /** Atsevišķi brīdinājumu / info baneri PDF (noklusējums - visi ieslēgti). */
  pdfBannerInclude?: import("@/lib/provin-alert-banners").ProvinBannerPdfInclude | null;
  /** Manuāli pievienoti augšējās joslas brīdinājumi. */
  manualBanners?: import("@/lib/provin-alert-banners").ProvinManualBanner[] | null;
  /** Iekšējās piezīmes (var saturēt vienkāršu HTML no admin redaktora) - PDF zem apvienotās negadījumu tabulas. */
  internalComment?: string | null;
  /** Negadījumu fotogrāfijas - PDF tieši zem kopsavilkuma apraksta. */
  incidentPhotoGroups?: { id: string; title: string; photos: { id: string }[] }[] | null;
  incidentPhotos?: { id: string }[] | null;
  /** NOBRAUKUMA VĒSTURES KOMENTĀRS - PDF zem nobraukuma grafika. */
  mileageComment?: string | null;
  /** Operatora apstiprinājums / atcelšana nobraukuma anomālijām (nav veco pasūtījumu datu pārraksts). */
  odometerAnomalyOverrides?: import("@/lib/odometer-anomaly-classify").OdometerAnomalyOverride[] | null;
  /**
   * 03.12: faktu lapas apstiprinātie kritumi (forenzika + tabula) - tie paši, kuriem komentārā rēķina korekciju.
   * PDF krituma bloks skaitļus (augstākais pirms krituma, provizoriskā) rāda tikai tiem. Nav (vecs maksājums) - bez filtra.
   */
  odometerConfirmedDrops?: import("@/lib/odometer-correction-estimate").ConfirmedOdometerDrop[] | null;
  /** Operatora Lielie darbi labojumi. Nav veco pasūtījumu pārraksts. */
  dealerMajorWorkOverrides?: import("@/lib/dealer-major-works-override-persist").DealerMajorWorkOverride[] | null;
  /** Dīlera PDF foto (Nils 27.11): titulbilde augšā + atlasītā galerija pirms kājenes. Tukšs - kā līdz šim. */
  dealerPhotos?: import("@/lib/dealer-photos").DealerPhotosPdfPayload | null;
  /**
   * EN/RU/DE: oriģinālais (latviešu) payload PIRMS AI tulkojuma (`applyClientReportTranslatedTexts`).
   * Fakti (īpašnieku skaits, negadījumi, rādījumi, serviss, izsoles, vecums) 1. lapā un kopsavilkumā
   * vienmēr tiek aprēķināti no šī - citādi latviešu regex netrāpa tulkotajā tekstā un skaitļi atšķiras
   * starp valodām. Tikai atmiņā (netiek saglabāts, serverim aiziet gatavs HTML).
   */
  factsSource?: ClientReportPayload | null;
};

export type ClientReportPortfolioRow = { name: string; size: number };

/** Vai HTML fragmentā ir redzams saturs (teksts, bilde vai grafiks), nevis tikai tukši konteineri. */
function pdfHtmlHasVisibleContent(html: string): boolean {
  if (/<(img|svg)\b/i.test(html)) return true;
  const text = html
    .replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;|\s/g, "");
  return text.length > 0;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}


function vendorPdfBlockHasData(b: ClientManualVendorBlockPdf | undefined): boolean {
  if (!b) return false;
  return (
    b.mileageRows.length > 0 ||
    b.incidentRows.length > 0 ||
    b.comments.trim().length > 0 ||
    Boolean(b.ownersSummary?.trim()) ||
    Boolean(b.statusRecords?.trim()) ||
    Boolean(b.autoNotes?.trim()) ||
    sourcePdfChecklistHasAny(b.pdfChecklist) ||
    (b.photoGroups ?? []).some((g) => (g.photos ?? []).length > 0) ||
    (b.photos ?? []).length > 0
  );
}

function getVendorPdfBlock(p: ClientReportPayload, title: string): ClientManualVendorBlockPdf | undefined {
  return (p.manualVendorBlocks ?? []).find((x) => x.title === title);
}

/**
 * A10 / D35 / D41 (Business audits 23.11): CSDD forma, kurā ir tikai VIN un no VIN atšifrētais modeļa gads
 * (auto LV nav reģistrēts), nav CSDD dati - nerāda tukšu kartīti un neskaita kā avotu.
 */
export function csddFormHasRegistryContent(f: CsddFormFields): boolean {
  return csddFormHasContent({ ...f, vin: "", modelYear: "" });
}

function payloadCsddHasData(p: ClientReportPayload, vis: PdfVisibilitySettings): boolean {
  if (!vis.csdd) return false;
  // Ja ir strukturētā forma, `p.csdd` ir tās teksta kopija (`csddFormToPlainText`) - lemj tikai forma.
  if (p.csddForm) {
    return csddFormHasRegistryContent(p.csddForm) || (p.csddForm.rawUnprocessedData ?? "").trim().length > 0;
  }
  return p.csdd.trim().length > 0;
}

function resolvedDealerBlock(p: ClientReportPayload): AutoRecordsBlockState {
  return resolveDealerAutoRecords(
    p.autoRecordsBlock,
    p.oneautoBlock ?? null,
    emptyAutoRecordsBlock(),
  );
}

function dealerPdfVisible(p: ClientReportPayload, vis: PdfVisibilitySettings): boolean {
  if (vis.auto_records) return true;
  return vis.oneauto && oneautoBlockHasFoldableContent(p.oneautoBlock);
}

function payloadAutoRecordsHasData(p: ClientReportPayload, vis: PdfVisibilitySettings): boolean {
  if (!dealerPdfVisible(p, vis)) return false;
  return autoRecordsBlockHasContent(resolvedDealerBlock(p));
}

function payloadCcVinHasData(p: ClientReportPayload, vis: PdfVisibilitySettings): boolean {
  if (!vis.cc_vin) return false;
  return Boolean(p.ccVinBlock && ccVinBlockHasContent(p.ccVinBlock));
}

function payloadAsvHasData(p: ClientReportPayload, vis: PdfVisibilitySettings): boolean {
  if (!vis.asv) return false;
  return Boolean(p.asvBlock && asvBlockHasContent(p.asvBlock));
}

function payloadLtabHasData(p: ClientReportPayload, vis: PdfVisibilitySettings): boolean {
  if (!vis.ltab) return false;
  const b = p.manualLtabBlock;
  if (!b) return false;
  // `statusNote` (piem. «nav Latvijas numura») nav pārbaudīts avots - avotu skaitā neskaita.
  return b.rows.length > 0 || b.comments.trim().length > 0 || ltabCertificateHasContent(b.certificate);
}

function payloadSludinajumsHasData(p: ClientReportPayload, vis: PdfVisibilitySettings): boolean {
  if (!vis.sludinajums) return false;
  const hasTirgus = tirgusFormHasContent(p.tirgusForm) || (p.tirgus?.trim().length ?? 0) > 0;
  const la = p.listingAnalysis;
  const hasListing = la != null && listingAnalysisHasContent(la);
  return hasTirgus || hasListing;
}

function countCitiAvotiFilledParts(b: CitiAvotiBlockState): number {
  let c = 0;
  for (const section of b.sections) {
    if (section.serviceHistory.some(autoRecordsRowHasData)) c++;
    if (section.incidents.some(ltabRowHasData)) c++;
    if (section.comments.trim()) c++;
    if (section.rawUnprocessedData?.trim()) c++;
  }
  return c;
}

function citiAvotiSectionRecordCount(section: CitiAvotiSectionState): number {
  return (
    (section.serviceHistory ?? []).filter(autoRecordsRowHasData).length +
    (section.incidents ?? []).filter(ltabRowHasData).length
  );
}

/** Katra aizpildītā „Citi avoti” sekcija kā atsevišķs avots ar virsrakstu. */
function collectCitiAvotiPdfSources(
  p: ClientReportPayload,
  vis: PdfVisibilitySettings,
): { label: string; count: number }[] {
  if (!vis.citi_avoti || !p.citiAvoti) return [];
  const sections = p.citiAvoti.sections ?? [];
  const total = sections.length;
  const out: { label: string; count: number }[] = [];
  for (const [i, section] of sections.entries()) {
    if (!citiAvotiSectionHasContent(section)) continue;
    out.push({
      label: citiAvotiSectionLabel(section, i, total),
      count: citiAvotiSectionRecordCount(section),
    });
  }
  return out;
}

/** CSDD ierakstu skaits - viens un tas pats avotu sarakstā un CSDD sadaļas virsrakstā. */
function csddPdfRecordCount(f: CsddFormFields | null | undefined): number {
  return (
    (f?.technicalInspectionHistory ?? []).filter((r) => r.date.trim()).length +
    (f?.ownerRegistrationEvents ?? []).filter((e) => e.date.trim()).length +
    (f?.mileageHistory ?? []).filter((r) => r.date.trim() && r.odometer.trim()).length
  );
}

/** Dīlera ierakstu skaits = vizītes (viena vizīte ir gan darbu, gan nobraukuma rindā). */
function dealerPdfRecordCount(ar: Pick<AutoRecordsBlockState, "serviceHistory" | "serviceWorks">): number {
  const visits = (ar.serviceWorks ?? []).filter(autoRecordsServiceWorkRowIsPrintable).length;
  return visits > 0 ? visits : (ar.serviceHistory ?? []).filter(autoRecordsRowHasData).length;
}

/** Tikai payload datu apkopošana PDF drukai - bez AI izsaukumiem un bez DB tiešās piekļuves. */
function computeProvinPdfSourcesUsedCounts(
  p: ClientReportPayload,
  vis: PdfVisibilitySettings,
): { n1: number; n2: number; n3: number } {
  const L = SOURCE_BLOCK_LABELS;
  let n1 = 0;
  // CSDD skaitām vienreiz (publiskais reģistrs, n2) - agrāk arī šeit, un „Kopā” bija par 1 lielāks nekā avotu saraksts.
  if (vis.autodna && vendorPdfBlockHasData(getVendorPdfBlock(p, L.autodna))) n1++;
  if (vis.carvertical && vendorPdfBlockHasData(getVendorPdfBlock(p, L.carvertical))) n1++;
  if (vis.carfax && vendorPdfBlockHasData(getVendorPdfBlock(p, L.carfax))) n1++;
  if (payloadAutoRecordsHasData(p, vis)) n1++;
  if (payloadCcVinHasData(p, vis)) n1++;
  if (vis.tjekbil && vendorPdfBlockHasData(getVendorPdfBlock(p, L.tjekbil))) n1++;
  if (vis.mnt_ee && vendorPdfBlockHasData(getVendorPdfBlock(p, L.mnt_ee))) n1++;
  if (vis.lkf_ee && vendorPdfBlockHasData(getVendorPdfBlock(p, L.lkf_ee))) n1++;
  if (vis.carinfo && vendorPdfBlockHasData(getVendorPdfBlock(p, L.carinfo))) n1++;
  if (vis.traficom_fi && vendorPdfBlockHasData(getVendorPdfBlock(p, L.traficom_fi))) n1++;

  let n2 = 0;
  if (payloadCsddHasData(p, vis)) n2++;
  if (payloadLtabHasData(p, vis)) n2++;
  if (payloadSludinajumsHasData(p, vis)) n2++;

  let n3 = 0;
  if (vis.citi_avoti && p.citiAvoti && citiAvotiHasContent(p.citiAvoti)) {
    n3 = countCitiAvotiFilledParts(p.citiAvoti);
  }

  return { n1, n2, n3 };
}

/** Katrs pārbaudītais avots atsevišķi - nosaukums, avota krāsa un ierakstu skaits. */
function collectPdfCheckedSources(
  p: ClientReportPayload,
  vis: PdfVisibilitySettings,
): { label: string; count: number }[] {
  const L = SOURCE_BLOCK_LABELS;
  const out: { label: string; count: number }[] = [];
  if (payloadCsddHasData(p, vis)) {
    const f = p.csddForm;
    out.push({ label: L.csdd, count: csddPdfRecordCount(f) });
  }
  for (const title of [L.autodna, L.carvertical, L.carfax, L.tjekbil, L.mnt_ee, L.lkf_ee, L.carinfo, L.traficom_fi] as const) {
    const b = getVendorPdfBlock(p, title);
    if (!b || !vendorPdfBlockHasData(b)) continue;
    if (vendorTitlesOmittedForPdf(vis).has(title)) continue;
    out.push({ label: title, count: b.mileageRows.length + b.incidentRows.length });
  }
  if (payloadAutoRecordsHasData(p, vis)) {
    const ar = resolvedDealerBlock(p);
    out.push({ label: PDF_SOURCE_DEALER_TITLE, count: dealerPdfRecordCount(ar) });
  }
  if (payloadCcVinHasData(p, vis)) {
    out.push({ label: CC_VIN_PDF_SOURCE_LABEL, count: countCcVinPdfVisibleRecords(p.ccVinBlock) });
  }
  if (payloadAsvHasData(p, vis)) {
    out.push({ label: ASV_PDF_SOURCE_LABEL, count: countAsvRecords(p.asvBlock) });
  }
  if (payloadLtabHasData(p, vis)) {
    out.push({ label: L.ltab, count: (p.manualLtabBlock?.rows ?? []).filter(ltabRowHasData).length });
  }
  if (vis.citi_avoti && p.citiAvoti && citiAvotiHasContent(p.citiAvoti)) {
    out.push(...collectCitiAvotiPdfSources(p, vis));
  }
  return out;
}

const LIFECYCLE_ICON_BY_KIND: Record<LifecycleEvent["kind"], SectionIconId> = {
  first_registration: "carFront",
  registration: "user",
  owner_change: "user",
  import: "route",
  inspection: "listChecks",
  odometer: "route",
  incident: "shield",
  service: "wrench",
  listed: "priceTag",
  sale: "priceTag",
  gap: "clock",
  anomaly: "search",
};

function buildPdfLifeDateHtml(e: LifecycleEvent): string {
  return `<time class="pdf-life-date">${escapeHtml(e.date)}</time>`;
}

function buildPdfLifeRailHtml(): string {
  return `<span class="pdf-life-rail" aria-hidden="true"><span class="pdf-life-dot"></span></span>`;
}

function buildPdfLifeMetaHtml(e: LifecycleEvent): string {
  const unverifiedNote = e.countryUnverified
    ? `<span class="pdf-life-country-note">(pēc sludinājuma, nav apstiprināts)</span>`
    : "";
  // Ārvalstu īpašnieka maiņa: valsts no paša avota ieraksta - kā CSDD kartītē, bez pelēkā karoga.
  const mutedCountry = e.kind !== "owner_change" && lifecycleCountryIsSoft(e);
  // 03.12 (Lexus): «Nezināmā» nav valsts - nerāda vispār (ne karogu, ne tekstu).
  const countryShown = /^\s*nezin[āa]m/i.test(e.country ?? "") ? "" : e.country;
  // 03.12 (Nils, variants A): tajā pašā rindā pie valsts - pilsēta, ja avotā ir («Jelgava, Latvija»). Dizains nemainās.
  const city = countryShown ? lifecycleEventCityForCountry(e) : "";
  const place = city ? `${city}, ${countryShown}` : countryShown;
  const flag = countryShown
    ? `<span class="pdf-life-country${mutedCountry ? " pdf-life-country--unverified" : ""}"><span class="pdf-country-flag" aria-hidden="true">${pdfCountryFlagEmoji(countryShown)}</span><span>${escapeHtml(place)}</span>${unverifiedNote}</span>`
    : "";
  // Divas etiķetes ar vienu punktu («Tirgus dati» un «ss.lv») - viens punkts, ne divi vienādi.
  const dotKeys = new Set<string>();
  const dotSources = e.sources.filter((s) => {
    const key = mileageSourceLabelToPdfKey(s);
    return !dotKeys.has(key) && Boolean(dotKeys.add(key));
  });
  const dots = dotSources.map((s) => pdfSourceDotHtml(s)).join("");
  const srcsWrap = dotSources.length > 4 ? " pdf-life-srcs--wrap" : "";
  const srcHtml = dots ? `<span class="pdf-life-srcs${srcsWrap}">${dots}</span>` : "";
  // 18.12 (Nils): bojājuma ierakstam avota km pelēks blakus valstij («Vācija · 223 500 km»), labajā pusē tikai summa.
  const incKm =
    e.kind === "incident" && e.incidentOdometerOwned && (e.incident?.displayAmount ?? "").trim().replace(/^-$/, "")
      ? formatServiceWorkOdometer(e.odometer)
      : "";
  const kmHtml = incKm ? `<span class="pdf-life-meta-km">${escapeHtml(incKm)}</span>` : "";
  if (!flag && !srcHtml && !kmHtml) return "";
  return `<p class="pdf-life-meta">${flag}${kmHtml}${srcHtml}</p>`;
}

function buildPdfLifeKmHtml(e: LifecycleEvent): string {
  if (e.kind === "incident") {
    const raw = e.incident?.displayAmount.trim() ?? "";
    const inner = raw && raw !== "-" ? formatIncidentLossAmountHtml(raw, { ico: "lg" }) : "";
    const loss = inner ? `<span class="pdf-life-km pdf-life-km--loss">${inner}</span>` : "";
    // 18.12 (Nils, BMW 530d): avota km blakus EUR diapazonam - redzams, ka ieraksts satur nobraukumu.
    // 18.12 (Nils): akcents uz summu - avota km ir meta rindā blakus valstij (sk. buildPdfLifeMetaHtml).
    const odo = e.incidentOdometerOwned ? formatServiceWorkOdometer(e.odometer) : "";
    if (loss) return loss;
    return odo ? `<span class="pdf-life-km">${escapeHtml(odo)}</span>` : "";
  }
  const odo = formatServiceWorkOdometer(e.odometer);
  if (!odo) return "";
  const inner =
    e.kind === "anomaly"
      ? `<span class="pdf-data-alert-wrap pdf-num-warn pdf-num-warn--red"><span class="tabular pdf-num-warn-digits">${escapeHtml(odo)}</span></span>`
      : escapeHtml(odo);
  return `<span class="pdf-life-km">${inner}</span>`;
}

function buildPdfLifeBodyHtml(e: LifecycleEvent): string {
  const body = e.body?.trim() ?? "";
  if (!body) return "";
  return `<div class="pdf-life-card__body">
    <p class="pdf-life-card__body-text">${escapeHtml(body)}</p>
    <button type="button" class="pdf-life-card__more" hidden data-life-more aria-expanded="false">Vēl</button>
  </div>`;
}

function buildPdfLifeFactHtml(e: LifecycleEvent): string {
  const detail = e.detail.trim();
  const hideCountryDup = lifecycleDetailDuplicatesCountry(detail, e.country);
  const delta = e.kind === "listed" && e.priceDelta ? e.priceDelta : 0;
  const deltaHtml =
    delta !== 0
      ? `<span class="pdf-life-price-delta ${delta > 0 ? "pdf-life-price-delta--up" : "pdf-life-price-delta--down"}">${escapeHtml(
          formatListingPriceDelta(delta),
        )}</span>`
      : "";
  const detailHtml =
    !detail || hideCountryDup
      ? ""
      : e.kind === "inspection"
        ? `<p class="pdf-life-ta ${e.tone === "warn" ? "pdf-life-ta--warn" : "pdf-life-ta--ok"}">${escapeHtml(detail)}</p>`
        : `<p class="pdf-life-card__sub">${escapeHtml(detail)}${deltaHtml ? ` ${deltaHtml}` : ""}</p>`;
  return `<div class="pdf-life-card__fact">${detailHtml}${buildPdfLifeMetaHtml(e)}</div>`;
}

function buildPdfLifeImportHtml(e: LifecycleEvent): string {
  const fromLabel = e.fromCountry?.trim() || e.detail.split(" → ")[0]?.trim() || "";
  const toLabel = e.country.trim() || e.detail.split(" → ")[1]?.trim() || "";
  const aria = escapeHtml([fromLabel, toLabel].filter(Boolean).join(" → "));
  return `<li class="pdf-life-item pdf-life-item--import">
    ${buildPdfLifeDateHtml(e)}
    ${buildPdfLifeRailHtml()}
    <article class="pdf-life-card pdf-life-card--import">
      <p class="pdf-life-imp" role="img" aria-label="${aria}">
        <span class="pdf-life-imp__side"><span class="pdf-country-flag" aria-hidden="true">${pdfCountryFlagEmoji(fromLabel)}</span><span>${escapeHtml(fromLabel)}</span></span>
        <span class="pdf-life-imp__arrow" aria-hidden="true">→</span>
        <span class="pdf-life-imp__side"><span class="pdf-country-flag" aria-hidden="true">${pdfCountryFlagEmoji(toLabel)}</span><span>${escapeHtml(toLabel)}</span></span>
      </p>${
        // 04.12 (Nils): pāreja no fiksēta ieraksta (serviss, negadījums, izsole), ne reģistrācijas - mazs pelēks paraksts.
        e.countryEvidence === "record"
          ? `<p class="pdf-life-imp__note">${escapeHtml(LIFECYCLE_RECORD_TRANSITION_NOTE_LV)}</p>`
          : ""
      }
    </article>
  </li>`;
}

/** 18.12 (Nils, V1): laika joslā īsāks virsraksts - «Odometra pretruna» (vienā rindā). */
const PDF_LIFE_ANOMALY_SHORT_TITLE = "Odometra pretruna";

/** «… → 198 000 km · -48 000 km» → «-48 000 km» (starpība); nav - null. */
function pdfLifeDropKm(detail: string): string | null {
  const m = /·\s*(-[\d\s\u00a0]+)\s*km\s*$/.exec(detail.trim());
  return m ? `${m[1]!.trim()} km` : null;
}

/**
 * 18.12 (Nils, reālā BMW atskaite): cena no sludinājuma apraksta - «Pārdošanai piedāvātas automašīnas (20630 EUR)» →
 * «20 630 €». Garš apraksts kartītē netiek rādīts (virsraksts «Sludinājums» to jau pasaka). Bez cenas - `null`.
 */
export function pdfLifeListingPrice(detail: string): string | null {
  const m = /(\d[\d\s\u00a0.,]*\d|\d)\s*(?:€|EUR)|(?:€|EUR)\s*(\d[\d\s\u00a0.,]*\d|\d)/i.exec(detail);
  const raw = (m?.[1] ?? m?.[2] ?? "").replace(/[\s\u00a0]/g, "");
  if (!raw) return null;
  const n = Number(raw.replace(/[.,](\d{2})$/, "").replace(/[.,]/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  return `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0")}\u00a0€`;
}

function buildPdfLifeCardItemHtml(e: LifecycleEvent, dealerMakeHint = "", vin: string | null = null): string {
  const isAnomaly = e.kind === "anomaly";
  const isIncident = e.kind === "incident";
  // 18.12 (Nils): bojājuma tonis pēc 1 000 € sliekšņa - zem tā oranžs, no tā (un bez summas) bordo.
  const incAmount = isIncident ? (e.incident?.displayAmount ?? "").trim() : "";
  const incWarn = isIncident && incAmount !== "" && incAmount !== "-" && lossAmountTone(incAmount) === "warn";
  const salePrice = e.kind === "listed" ? pdfLifeListingPrice(e.detail) : null;
  const isSale = salePrice != null;
  // 18.12 (Nils izvēlējās V1): brīdinājuma kartīte - maigs tonēts gradients + 1 px rāmis tonī + līniju ikona tonī
  // (tā pati valoda kā lielajām kartītēm); bez birkām, bez trīsstūra. Sludinājums ar cenu - neitrāls gradients.
  const tier: "alert" | "warn" | "sale" | null = isIncident
    ? incWarn
      ? "warn"
      : "alert"
    : isAnomaly
      ? e.tone === "alert"
        ? "alert"
        : "warn"
      : isSale
        ? "sale"
        : null;
  const dealerLogo =
    e.kind === "service" && (dealerMakeHint || vin) ? pdfDealerLogoDataUriPreferBrand(dealerMakeHint, vin) : null;
  const titleIco =
    tier === "alert" || tier === "warn"
      ? `<span class="pdf-life-ico pdf-life-ico--line" aria-hidden="true">${pdfLineIconSvg(isIncident ? "dmg" : "odo")}</span>`
      : dealerLogo
        ? `<span class="pdf-life-ico pdf-life-ico--brand" aria-hidden="true">${pdfBrandLogoImgHtml(dealerLogo, "life")}</span>`
        : `<span class="pdf-life-ico" aria-hidden="true">${sectionIconPdfHtml(
            // Valsts reģistrācija („Reģistrācija Latvijā”) - tā pati ikona, kas pirmajai reģistrācijai.
            e.nationalRegistration ? LIFECYCLE_ICON_BY_KIND.first_registration : LIFECYCLE_ICON_BY_KIND[e.kind],
          )}</span>`;
  const title = isAnomaly && e.title.trim() === "Iespējama odometra pretruna" ? PDF_LIFE_ANOMALY_SHORT_TITLE : e.title;
  let fact = buildPdfLifeFactHtml(e);
  let km = buildPdfLifeKmHtml(e);
  const drop = isAnomaly ? pdfLifeDropKm(e.detail) : null;
  if (isAnomaly && drop) {
    // 18.12 (Nils): kartītē tikai virsraksts + valsts/punkti; labajā pusē starpība vienreiz (salīdzinājuma teksts nav).
    fact = `<div class="pdf-life-card__fact">${buildPdfLifeMetaHtml(e)}</div>`;
    km = `<span class="pdf-life-km pdf-life-km--drop"><span class="tabular">${escapeHtml(drop)}</span></span>`;
  } else if (isSale) {
    // Cena labajā pusē (trekna), nobraukums blakus pelēks.
    const delta = e.priceDelta ? e.priceDelta : 0;
    const deltaHtml =
      delta !== 0
        ? ` <span class="pdf-life-price-delta ${delta > 0 ? "pdf-life-price-delta--up" : "pdf-life-price-delta--down"}">${escapeHtml(formatListingPriceDelta(delta))}</span>`
        : "";
    const odo = formatServiceWorkOdometer(e.odometer);
    fact = `<div class="pdf-life-card__fact">${buildPdfLifeMetaHtml(e)}</div>`;
    km = `<span class="pdf-life-kms pdf-life-kms--row">${odo ? `<span class="pdf-life-km pdf-life-km--muted">${escapeHtml(odo)}</span>` : ""}<span class="pdf-life-km pdf-life-km--price">${escapeHtml(salePrice!)}${deltaHtml}</span></span>`;
  }
  const itemTone = isIncident ? (incWarn ? "incident pdf-life-item--incident-warn" : "incident") : e.tone;
  return `<li class="pdf-life-item pdf-life-item--${itemTone}${tier === "alert" || tier === "warn" ? " pdf-life-item--flag" : ""}"${isAnomaly ? ' role="alert"' : ""}>
    ${buildPdfLifeDateHtml(e)}
    ${buildPdfLifeRailHtml()}
    <article class="pdf-life-card${tier ? ` pdf-life-card--${tier}` : ""}">
      <div class="pdf-life-card__grid">
        <p class="pdf-life-card__kind">${titleIco}<span>${escapeHtml(title)}</span></p>
        ${fact}
        ${km}
      </div>
      ${buildPdfLifeBodyHtml(e)}
    </article>
  </li>`;
}

/** Vēstures kopsavilkums - gada joslas un kartītes pie hronoloģiskās sliedes. */
export function buildPdfLifecycleTimelineHtml(p: ClientReportPayload): string {
  const events = buildVehicleLifecycleEvents({
    csddForm: p.csddForm ?? null,
    autoRecordsBlock: p.autoRecordsBlock ?? null,
    oneautoBlock: p.oneautoBlock ?? null,
    ccVinBlock: p.ccVinBlock ?? null,
    asvBlock: p.asvBlock ?? null,
    manualVendorBlocks: p.manualVendorBlocks ?? null,
    manualLtabBlock: p.manualLtabBlock ?? null,
    citiAvoti: p.citiAvoti ?? null,
    tirgusForm: p.tirgusForm ?? null,
    listingUrl: p.listingUrl ?? null,
  });
  if (events.length === 0) return "";

  const dealerMakeHint = reportVehicleMakeHint(p);
  const items: string[] = [];
  let lastYear = "";
  for (const e of events) {
    if (e.kind === "gap") {
      items.push(buildPdfLifeBreakHtml(e));
      continue;
    }
    if (e.year !== lastYear) {
      items.push(`<li class="pdf-life-year"><span class="pdf-life-year__num">${escapeHtml(e.year)}</span></li>`);
      lastYear = e.year;
    }
    if (e.kind === "import") {
      items.push(buildPdfLifeImportHtml(e));
      continue;
    }
    items.push(buildPdfLifeCardItemHtml(e, dealerMakeHint, p.vin ?? null));
  }

  const legend = buildPdfSourceLegendHtml(events.flatMap((e) => e.sources));
  const head = sectionHeadBrand(
    sectionIconPdfHtml("history"),
    PDF_LIFECYCLE_TITLE,
    sourceRecordCountBadgeHtml(events.filter((e) => e.kind !== "gap" && e.kind !== "import").length),
  );
  return `<div class="pdf-page-flow-chunk pdf-unified-mileage-zone pdf-surface-card pdf-lifecycle-zone" role="region">${head}<ol class="pdf-life-list">${items.join("")}</ol>${legend}</div>`;
}

/** DD.MM.YYYY (Rīgas laiks) 1. lapas augšējai joslai. */
function pdfTopDateLabel(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Riga",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(now);
  const get = (t: string) => parts.find((x) => x.type === t)?.value ?? "";
  return `${get("day")}.${get("month")}.${get("year")}`;
}

function pdfTopKind(p: ClientReportPayload, lang: ClientReportLang): { kindTitle: string; kindSub?: string } {
  // «Izvilkums» (25.11): produkta vārda vietā, pārējais (datu atskaite, datums) paliek.
  if (isIzvilkumsReport(p)) return { kindTitle: izvilkumsWord(lang), kindSub: pdfTopText("kindBusinessSub", lang) };
  if (isDealerOnlyReport(p)) return { kindTitle: pdfTopText("kindDealer", lang) };
  if (isAsvOnlyReport(p)) return { kindTitle: pdfTopText("kindAsv", lang) };
  if (isBusinessBrandReport(p)) return { kindTitle: PDF_BUSINESS_DOC_TITLE, kindSub: pdfTopText("kindBusinessSub", lang) };
  return { kindTitle: pdfTopText("kindFull", lang) };
}

/** Dzinējs / degviela vienā rindā: CSDD, citādi izsoļu arhīva tehniskie dati. */
/** Noapaļojums starp avotiem (zs -> kW) nav atšķirība; tā pati robeža kā faktu pārbaudē. */
const POWER_KW_TOLERANCE = 3;
const POWER_DEALER_SOURCE: Record<ClientReportLang, string> = {
  lv: "dīlera dati",
  en: "dealer data",
  ru: "данные дилера",
  de: "Händlerdaten",
};

function pdfTopSpecLine(p: ClientReportPayload, lang: ClientReportLang): string {
  const dec = lang === "en" ? "." : ",";
  const f = p.csddForm;
  const parts: string[] = [];
  const fuel = (f?.fuelType ?? "").trim();
  if (fuel) parts.push(capitalizeFactValue(fuel));
  const cm3 = Number((f?.engineDisplacementCm3 ?? "").replace(/[^\d]/g, ""));
  if (cm3 > 0) parts.push(`${(Math.round(cm3 / 100) / 10).toFixed(1).replace(".", dec)} l`);
  const kw = (f?.enginePowerKw ?? "").trim();
  if (/^\d+(?:[.,]\d+)?$/.test(kw)) {
    // 22.12: CSDD un dīlera jauda atšķiras (240 pret 250 kW) - rāda abas ar avotu, ne izvēlas vienu.
    const dealerKw = parsePowerKw(getAutoRecordsOutvinBundle(resolvedDealerBlock(p)).vehicleInfo.power, false);
    const own = `${kw.replace(/[.,]/, dec)} kW`;
    const differs = dealerKw != null && Math.abs(dealerKw - Number(kw.replace(",", "."))) > POWER_KW_TOLERANCE;
    parts.push(differs ? `${own} (CSDD) / ${String(dealerKw).replace(".", dec)} kW (${POWER_DEALER_SOURCE[lang]})` : own);
  }
  if (parts.length > 0) return parts.join(" · ");
  const rows = auctionArchiveVehicleRows(p.ccVinBlock?.thecarapiRecords ?? []);
  const get = (k: string) => rows.find((r) => r.k === k && !r.missing)?.v.trim() ?? "";
  const engine = get("Dzinējs");
  const power = get("Jauda").replace(/\s*\(.*\)\s*$/, "");
  const gear = get("Ātrumkārba");
  return [engine, power, gear].filter(Boolean).join(" · ");
}

/** Pirmā reģistrācija: agrākais laikjoslas notikums «pirmā reģistrācija» (arī ārvalstīs), citādi CSDD. */
function pdfTopFirstRegistration(p: ClientReportPayload): { date: string; country: string; ms: number } | null {
  const events = buildVehicleLifecycleEvents({
    csddForm: p.csddForm ?? null,
    autoRecordsBlock: p.autoRecordsBlock ?? null,
    oneautoBlock: p.oneautoBlock ?? null,
    ccVinBlock: p.ccVinBlock ?? null,
    asvBlock: p.asvBlock ?? null,
    manualVendorBlocks: p.manualVendorBlocks ?? null,
    manualLtabBlock: p.manualLtabBlock ?? null,
    citiAvoti: p.citiAvoti ?? null,
    tirgusForm: p.tirgusForm ?? null,
    listingUrl: p.listingUrl ?? null,
  })
    .filter((e) => e.kind === "first_registration" && e.time > 0)
    .sort((a, b) => a.time - b.time);
  const e = events[0];
  if (e) return { date: e.date, country: e.country, ms: e.time };
  const archive = auctionArchiveVehicleRows(p.ccVinBlock?.thecarapiRecords ?? []);
  const fromArchive = archive.find((r) => r.k === "Pirmā reģistrācija" && !r.missing)?.v.trim() ?? "";
  const raw = (p.csddForm?.firstRegistration ?? "").trim() || fromArchive;
  if (!raw) return null;
  if (!p.csddForm?.firstRegistration?.trim()) {
    const date = pdfTopDay(raw);
    const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(date);
    const country = archive.find((r) => r.k === "Reģistrācijas valsts" && !r.missing)?.v.trim() ?? "";
    return { date, country, ms: m ? Date.UTC(+m[3]!, +m[2]! - 1, +m[1]!) : 0 };
  }
  const date = pdfTopDay(raw);
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(date);
  return { date, country: "", ms: m ? Date.UTC(+m[3]!, +m[2]! - 1, +m[1]!) : 0 };
}

function pdfTopSources(p: ClientReportPayload, vis: PdfVisibilitySettings, lang: ClientReportLang = "lv"): PdfTopSource[] {
  const L = SOURCE_BLOCK_LABELS;
  const makeModel = resolvePdfReportMakeModelFromPayload(p);
  return collectPdfCheckedSources(p, vis).map((s): PdfTopSource => {
    if (s.label === L.csdd) return { logo: { key: "csdd" }, name: "CSDD", category: "catRegistry", count: s.count };
    if (s.label === L.autodna) return { logo: { key: "autodna" }, name: "autoDNA", category: "catHistory", count: s.count };
    if (s.label === L.carvertical) return { logo: { key: "carvertical" }, name: "carVertical", category: "catHistory", count: s.count };
    if (s.label === L.carfax) return { logo: { key: "carfax" }, name: "CARFAX", category: "catHistory", count: s.count };
    if (s.label === PDF_SOURCE_DEALER_TITLE) {
      const dealer = pdfTopDealerSourceName(makeModel, p.vin ?? "", lang);
      const uri = dealer.logoUri;
      return { ...(uri ? { logo: { uri, make: true as const } } : {}), name: dealer.name, category: "catDealer", count: s.count };
    }
    if (s.label === CC_VIN_PDF_SOURCE_LABEL) {
      const venue = collectPdfTopAuctions(p.ccVinBlock)[0]?.venue ?? "";
      const key = pdfTopAuctionLogoKey(venue);
      return { ...(key ? { logo: { key } } : {}), name: venue || pdfTopText("auctions", lang), category: "catAuctions", count: s.count };
    }
    if (s.label === ASV_PDF_SOURCE_LABEL) return { name: "ASV", category: "catHistory", count: s.count };
    if (s.label === L.ltab) return { name: "LTAB", category: "catInsurance", count: s.count };
    if (s.label === L.mnt_ee) return { name: clientSourceName("mnt_ee", lang), category: "catRegistry", count: s.count };
    if (s.label === L.lkf_ee) return { name: clientSourceName("lkf_ee", lang), category: "catInsurance", count: s.count };
    // Valsts reģistru avoti: kategorija = esošais nosaukums (valsts), lai tā nepazūd.
    // 04.12 (Nils): starpnieka vietnes nosaukums klientam nav - kartītē valsts reģistrs (bloka nosaukums, tirgus valsts).
    if (s.label === L.carinfo) return { name: s.label, category: "catRegistry", count: s.count };
    if (s.label === L.traficom_fi) return { name: "Traficom", category: s.label, count: s.count };
    if (s.label === L.tjekbil) return { name: s.label, category: "catRegistry", count: s.count };
    if (s.label === KFZ_AT_SECTION_LABEL) return { name: clientSourceName("kfz_at", lang), category: "catRegistry", count: s.count };
    return { name: s.label, category: "catOther", count: s.count };
  });
}

/**
 * 1. lapas augšdaļa (makets 6a, Nils 24.11.2026): josla, foto + identitāte, «Galvenā informācija»
 * (5 kartītes + visas papildu kartītes simetriskā režģī) un izmantotie avoti ar logo.
 */
function buildPdfTopHtml(args: {
  p: ClientReportPayload;
  pVis: ClientReportPayload;
  /** Tas pats, bet no oriģinālā (LV) payload pirms tulkojuma - visiem skaitļiem. */
  pVisFacts: ClientReportPayload;
  vis: PdfVisibilitySettings;
  lang: ClientReportLang;
  logoSvg: string;
  leadTiles: PdfSummaryTile[];
  bannerTiles: PdfSummaryTile[];
  photo: ReturnType<typeof resolvePdfTopPhoto>;
  now: Date;
}): string {
  const { p, pVis, vis, lang } = args;
  // Skaitļi no oriģinālā (LV) payload - neatkarīgi no AI tulkojuma (25.11).
  const f = args.pVisFacts;
  const summaryInput = {
    csddForm: f.csddForm ?? null,
    autoRecordsBlock: f.autoRecordsBlock ?? null,
    oneautoBlock: f.oneautoBlock ?? null,
    ccVinBlock: f.ccVinBlock ?? null,
    asvBlock: f.asvBlock ?? null,
    manualVendorBlocks: f.manualVendorBlocks ?? null,
    manualLtabBlock: f.manualLtabBlock ?? null,
    citiAvoti: f.citiAvoti ?? null,
    tirgusForm: f.tirgusForm ?? null,
    listingUrl: f.listingUrl ?? null,
    odometerAnomalyOverrides: f.odometerAnomalyOverrides ?? null,
  };
  const tiles = buildPdfReportSummaryTiles(summaryInput, {
    pdfBannerInclude: pVis.pdfBannerInclude ?? null,
    manualBanners: pVis.manualBanners ?? null,
    keepEmpty: true,
  });
  const overridden = new Set(
    tiles
      .filter((t) => {
        const o = provinBannerOverrideFor(
          pVis.manualBanners,
          summaryTileBannerKind(t.id as "incidents" | "mileage" | "owners" | "service" | "listing"),
        );
        return Boolean(o && ((o.title ?? "").trim() || (o.value ?? "").trim() || o.text.trim()));
      })
      .map((t) => t.id),
  );
  const ccVisible = Boolean(vis.cc_vin);
  const rollback = resolvePdfOdometerRollback(summaryInput);
  const cards = buildPdfTopKeyCards({
    mileageRollbackClear: Boolean(rollback?.clear),
    baseTiles: tiles,
    overriddenIds: overridden,
    ccVinBlock: pVis.ccVinBlock ?? null,
    auctionsVisible: ccVisible,
    auctionsHaveData: payloadCcVinHasData(p, vis),
    serviceLogoUri: pdfTopMakeLogoUri(resolvePdfReportMakeModelFromPayload(p)),
    lang,
  });
  const listing = tiles.filter((t) => t.id === "listing" && !(t.value === "Nav datu" && !t.note.trim()));
  const extra = pdfTopExtraCards([...args.leadTiles, ...listing, ...args.bannerTiles]);

  const mileageTile = tiles.find((t) => t.id === "mileage");
  const latest = resolvePdfLatestOdometerReading(summaryInput);
  let odometer: { value: string; sub: string; none?: boolean; rollback?: { dropKm: number; date: string } | null } | null = null;
  const sourceName = (label: string, date: string): string =>
    pdfTopOdometerSourceName(label, date, pVis.ccVinBlock, lang);
  if (mileageTile && overridden.has("mileage") && /\d/.test(mileageTile.value)) {
    odometer = { value: mileageTile.value, sub: "" };
  } else if (latest) {
    odometer = { value: latest.odometer, sub: [latest.date, sourceName(latest.sourceLabel, latest.date)].filter(Boolean).join(" · ") };
  } else {
    // 26.11: sludinājuma km nav rādījums - kartītē mierīgs «nav datu», sludinājuma skaitlis tikai ar atzīmi.
    const listingOdo = resolvePdfListingOdometer(summaryInput);
    odometer = {
      value: pdfTopText("noData", lang),
      sub: listingOdo ? pdfTopListingOdometerNote(listingOdo.odometer, listingOdo.date, lang) : "",
      none: true,
    };
  }
  // 18.12 (Nils): tikai SKAIDRA korekcija - vāka skaitlis bordo + birka (ne operatora ievadītam skaitlim, ne «Nav datu»).
  if (odometer && !odometer.none && !(mileageTile && overridden.has("mileage")) && rollback?.clear) {
    odometer.rollback = { dropKm: rollback.dropKm, date: rollback.date };
  }
  const first = pdfTopFirstRegistration(pVis);
  const makeModel = formatPdfReportMakeModel(resolvePdfReportMakeModelFromPayload(p));
  const counts = computeProvinPdfSourcesUsedCounts(p, vis);
  return buildPdfTopSectionHtml({
    lang,
    logoSvg: args.logoSvg,
    ...pdfTopKind(p, lang),
    dateLabel: pdfTopDateLabel(args.now),
    makeModel,
    vin: p.vin ?? "",
    specLine: pdfTopSpecLine(pVis, lang),
    photo: args.photo,
    odometer,
    age: first ? pdfTopAgeLabel(first.ms, args.now.getTime(), lang) : "",
    // 26.11 (Nils): valsts tikai, ja to tieši nosaka avots; CSDD iepriekšējā valsts nav pirmās reģistrācijas valsts.
    // 04.12 (PDF audits): nezināmu valsti klientam nerāda - kartītē tikai datums.
    firstReg: first ? { date: first.date, sub: first.country } : null,
    cards: [...cards, ...extra],
    sources: pdfTopSources(p, vis, lang).map((s) => ({
      ...s,
      category: isPdfTopTextKey(s.category) ? pdfTopText(s.category, lang) : s.category,
    })),
    totals: { paid: counts.n1, pub: counts.n2, other: counts.n3 },
    wordmarkHtml: pdfProvinWordmarkHtml(),
  });
}

/** Viena bilde uzreiz zem baneriem: sludinājuma ekrānuzņēmums vai auto fotogrāfija. */
function buildPdfCoverPhotoHtml(
  p: ClientReportPayload,
  dataUrls: Map<string, string> | undefined,
): string {
  const id = p.listingAnalysis?.coverPhoto?.id?.trim() ?? "";
  if (!id) return "";
  const src = dataUrls?.get(id) ?? "";
  if (!src.startsWith("data:image/")) return "";
  return `<figure class="pdf-cover-photo"><img class="pdf-cover-photo__img" src="${src}" alt=""/></figure>`;
}

function buildPdfCountryFlagCellHtml(countryLabel: string, extraWrapClass = ""): string {
  const flag = pdfCountryFlagEmoji(countryLabel);
  const code = pdfCountryCodeLetters(countryLabel);
  const ariaLabel = escapeHtml(countryLabel.trim() || "-");
  const codeEsc = escapeHtml(code);
  const wrapCls = extraWrapClass ? ` pdf-country-flag-wrap ${extraWrapClass}` : " pdf-country-flag-wrap";
  return `<span class="${wrapCls.trim()}" role="img" aria-label="${ariaLabel}"><span class="pdf-country-flag" aria-hidden="true">${flag}</span><span class="pdf-country-code">${codeEsc}</span></span>`;
}

/** Robs starp ierakstiem - centrēts čips, kas pārtrauc sliedi. */
function buildPdfLifeBreakHtml(e: LifecycleEvent): string {
  return `<li class="pdf-life-break pdf-life-break--gap">
    <span class="pdf-life-rail pdf-life-rail--dash" aria-hidden="true"></span>
    <div class="pdf-life-break__chip">
      <span class="pdf-life-break__lead">
        <span class="pdf-life-break__title">${escapeHtml(e.title)}</span>
      </span>
    </div>
  </li>`;
}

function sectionHeadBrand(icon: string, title: string, badgeHtml = ""): string {
  const isBrandMark = icon.includes("pdf-ico--brand-logo");
  const iconWrap = isBrandMark
    ? `<span class="pdf-sec-brand-mark" aria-hidden="true">${icon}</span>`
    : `<span class="pdf-sec-ico-wrap" aria-hidden="true">${icon}</span>`;
  return `<div class="pdf-sec-head pdf-sec-head--brand">${iconWrap}<h2 class="pdf-sec pdf-sec--nobar">${escapeHtml(title)}</h2>${badgeHtml}</div>`;
}

/**
 * EXTRA (dīlera PDF): sadaļas pirmā virsraksta logo un avota nosaukums -> vispārīga ikona + datu veids.
 * Arī ligzdotie zīmolu logo virsrakstos tiek aizstāti ar vispārīgu ikonu.
 */
export function genericizeSectionHead(html: string, iconHtml: string, title: string): string {
  const head = `<div class="pdf-sec-head pdf-sec-head--brand"><span class="pdf-sec-ico-wrap" aria-hidden="true">${iconHtml}</span><h2 class="pdf-sec pdf-sec--nobar">${escapeHtml(title)}</h2>`;
  const replaced = html.replace(
    /<div class="pdf-sec-head pdf-sec-head--brand">[\s\S]*?<h2 class="pdf-sec pdf-sec--nobar">[\s\S]*?<\/h2>/,
    () => head,
  );
  return replaced.replace(
    /<span class="pdf-sec-brand-mark" aria-hidden="true">[\s\S]*?<\/span>(?=<h[23])/g,
    () => `<span class="pdf-sec-ico-wrap" aria-hidden="true">${iconHtml}</span>`,
  );
}

/** Avota sadaļas ārējā klase - augšmalas akcents avota krāsā (tā pati krāsa kā nobraukuma svītriņai). */
function sourceZoneClass(sourceLabel: string): string {
  return `pdf-src-zone pdf-src-zone--${mileageSourceLabelToPdfKey(sourceLabel)}`;
}

function listingSourceZoneClass(listingUrl: string | null | undefined): string {
  const portal = pdfListingPortalLogoId(listingUrl);
  if (portal === "auto24") return "pdf-src-zone pdf-src-zone--sslv pdf-listing-tint--auto24";
  if (portal === "mobilede") return "pdf-src-zone pdf-src-zone--sslv pdf-listing-tint--mobilede";
  return sourceZoneClass(SOURCE_BLOCK_LABELS.listing_analysis);
}

/** „1 ieraksts” / „12 ieraksti” - latviešu skaitļa forma. */
function formatSourceRecordCountLv(count: number): string {
  const one = count % 10 === 1 && count % 100 !== 11;
  return `${count} ${one ? "ieraksts" : "ieraksti"}`;
}

/** Ierakstu skaita plāksnīte pie avota virsraksta (kā konkurentu „Ierakstu skaits”). */
function sourceRecordCountBadgeHtml(count: number): string {
  if (count <= 0) return "";
  return `<span class="pdf-src-count-badge pdf-src-count-badge--ok">${escapeHtml(formatSourceRecordCountLv(count))}</span>`;
}

/** AutoDNA / CarVertical / CAR INFO - zīmolu logotipi, 16×16 kā pārējās PDF sadaļu ikonas. */
function vendorSectionIconHtml(title: string): string {
  const L = SOURCE_BLOCK_LABELS;
  if (title === L.autodna) {
    return pdfBrandLogoImgHtml(PDF_HERO_BRAND_LOGO_DATA_URI.autodna);
  }
  if (title === L.carvertical) {
    return pdfBrandLogoImgHtml(PDF_HERO_BRAND_LOGO_DATA_URI.carvertical);
  }
  if (title === L.carinfo) {
    return pdfBrandLogoImgHtml(PDF_SOURCE_LOGO_DATA_URI.carinfo);
  }
  if (title === L.carfax) {
    return pdfBrandLogoImgHtml(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(CARFAX_ICON_SVG)}`);
  }
  return sectionIconPdfHtml(vendorPdfTitleToIconId(title));
}

function csddSectionIconHtml(): string {
  return pdfBrandLogoImgHtml(PDF_SOURCE_LOGO_DATA_URI.csdd);
}

function ltabSectionIconHtml(): string {
  return pdfBrandLogoImgHtml(PDF_SOURCE_LOGO_DATA_URI.ltab);
}

function dealerSectionIconHtml(makeModel: string, vin?: string | null): string {
  const uri = pdfDealerLogoDataUriPreferBrand(makeModel, vin);
  return uri ? pdfBrandLogoImgHtml(uri) : sectionIconPdfHtml("shieldCheck");
}

function listingAnalysisSectionIconHtml(listingUrl: string | null | undefined): string {
  const uri = pdfListingPortalLogoDataUri(listingUrl);
  return uri ? pdfBrandLogoImgHtml(uri) : sectionIconPdfHtml("search");
}

function reportVehicleMakeHint(p: ClientReportPayload): string {
  return resolvePdfReportMakeModelFromPayload(p);
}

/**
 * Viena modeļa nosaukuma kārtība (`lib/vehicle-display-name.ts`, Nils 23.11.2026): operatora labojums,
 * CSDD, citi reģistri, OneAuto; nekad tikai marka, ja modelis kaut kur ir. Galvene, kopsavilkuma karte,
 * dīlera vāks un tabula lasa šo pašu vērtību.
 */
function resolvePdfReportMakeModelFromPayload(p: ClientReportPayload): string {
  const fallbacks = [
    resolvePdfReportMakeModel({
      csddRaw: [p.csddForm?.rawUnprocessedData ?? "", p.csdd].filter(Boolean).join("\n"),
      listingUrl: p.listingUrl,
      listingText: p.listingAnalysis?.sellerPortrait ?? "",
      ltabMakeModel: p.manualLtabBlock?.certificate?.makeModel,
    }),
    // Izsoļu portālu arhīvs (TheCarApi): «Opel Vivaro 2.0» - kad nekā cita nav (piem. auto nav LV reģistrā).
    auctionArchiveModelTitle(p.ccVinBlock?.thecarapiRecords ?? []),
  ];
  const blocks = {
    ...createDefaultSourceBlocks(),
    auto_records: p.autoRecordsBlock ?? resolvedDealerBlock(p),
  };
  return resolveVehicleDisplayName(blocks, { csddMakeModel: p.csddForm?.makeModel, fallbacks, vin: p.vin });
}

function pdfFieldLabelWithIcon(iconHtml: string, label: string): string {
  return `<p class="pdf-subhead pdf-subhead--ico"><span class="pdf-subhead__ico" aria-hidden="true">${iconHtml}</span><span>${escapeHtml(label)}</span></p>`;
}

function pdfListingAnalysisFieldIconHtml(title: string): string {
  const L = LISTING_ANALYSIS_SUBSECTIONS;
  if (title === L.sellerPortrait) return sectionIconPdfHtml("award");
  if (title === L.photoAnalysis) return sectionIconPdfHtml("scanSearch");
  return sectionIconPdfHtml("fileText");
}

function formatCsddNextInspectionCell(v: string): string {
  // 21.11: PDF datumi vienmēr DD.MM.YYYY (CSDD API dod ISO „2019-03-26”).
  return escapeHtml(isoDateToLvDisplay(v));
}

function escapeCsddPdfFieldValue(key: keyof CsddFormFields, v: string): string {
  const isDateKey =
    key === "nextInspectionDate" ||
    key === "prevInspectionDate" ||
    key === "firstRegistration" ||
    key === "firstRegistrationLatvia" ||
    key === "insuranceValidUntil";
  return isDateKey ? formatCsddNextInspectionCell(v) : escapeHtml(v);
}

function buildCsddPdfAlertRowHtml(
  labelEscaped: string,
  valueEscaped: string,
  flag: Exclude<CsddFieldUiFlag, "none">,
): string {
  const tier = flag === "red" ? "red" : "yellow";
  const ico = pdfLossAmountAlertIconHtml(tier);
  return `<tr><td colspan="2" class="pdf-csdd-alert-td"><div class="pdf-csdd-alert-wrap"><span class="pdf-data-alert-ico" aria-hidden="true">${ico}</span><div class="pdf-csdd-alert pdf-csdd-alert--${tier}"><span class="pdf-csdd-alert-label">${labelEscaped}</span><span class="pdf-csdd-alert-val">${valueEscaped}</span></div></div></td></tr>`;
}

function pdfLossAmountAlertIconHtml(tier: "yellow" | "red", size: "sm" | "lg" = "sm"): string {
  // 18.12 (Nils): oranžs #B45309 «uzmanību», bordo #8A1C1C nopietns.
  const stroke = tier === "red" ? "#8A1C1C" : "#B45309";
  const px = size === "lg" ? 17 : 13;
  const cls =
    size === "lg" ? "pdf-loss-amt-ico pdf-warn-tri-ico pdf-warn-tri-ico--lg" : "pdf-loss-amt-ico pdf-warn-tri-ico";
  return `<svg class="${cls}" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3 2 20h20L12 3z" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/><path d="M12 9v5M12 17h.01" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/></svg>`;
}

/** Sarkana bultiņa uz leju - krāsa kā pdf-warn (sarkanajam), izmērs +30% pret 13px trijstūri (~17px). */
function pdfPriceDropDownArrowHtml(): string {
  return `<svg class="pdf-price-drop-arrow" width="17" height="17" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M12 5v14" stroke="#8A1C1C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="m19 12-7 7-7-7" stroke="#8A1C1C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function formatTirgusPriceDropCellHtml(raw: string): string {
  const t = normalizeSignedEurText(raw);
  if (!t) return escapeHtml(t);
  // Bultiņa uz leju tikai kritumam - pieaugumam („+2 000 €”) to nerāda.
  if (isSignedEurTextIncrease(t)) return `<span class="tabular pdf-price-drop-val">${escapeHtml(t)}</span>`;
  return `<span class="pdf-price-drop-wrap"><span class="pdf-price-drop-ico" aria-hidden="true">${pdfPriceDropDownArrowHtml()}</span><span class="tabular pdf-price-drop-val">${escapeHtml(t)}</span></span>`;
}

function formatLossAmountEurCell(raw: string, _opts?: { approx?: boolean }): string {
  const display = normalizeLossAmountEurDisplay(raw);
  const t = display || raw.trim();
  const shown = t;
  const esc = escapeHtml(shown);
  if (!t) return esc;
  const flag = getLossAmountUiFlag(display || raw);
  if (flag === "none") return esc;
  const tier = flag === "red" ? "red" : "yellow";
  const ico = pdfLossAmountAlertIconHtml(tier);
  return `<span class="pdf-data-alert-wrap pdf-num-warn pdf-num-warn--${tier}"><span class="pdf-data-alert-ico" aria-hidden="true">${ico}</span><span class="tabular pdf-num-warn-digits">${esc}</span></span>`;
}

/** Negadījuma summa - vienmēr sarkana, lai hubā un vēsturē to var pamanīt (ne dzeltenais slieksnis zem 1000 €). */
function formatIncidentLossAmountHtml(raw: string, opts?: { approx?: boolean; ico?: "sm" | "lg" }): string {
  const display = normalizeLossAmountEurDisplay(raw);
  const t = display || raw.trim();
  if (!t || t === "-") return "";
  const shown = t;
  // 18.12 (Nils): slieksnis 1 000 € - zem tā oranžs, no tā bordo (agrāk vienmēr sarkans).
  const tier = getLossAmountUiFlag(shown) === "red" ? "red" : "yellow";
  const ico = pdfLossAmountAlertIconHtml(tier, opts?.ico ?? "lg");
  return `<span class="pdf-data-alert-wrap pdf-num-warn pdf-num-warn--${tier}"><span class="pdf-data-alert-ico" aria-hidden="true">${ico}</span><span class="tabular pdf-num-warn-digits">${escapeHtml(shown)}</span></span>`;
}

function formatListedForSaleDaysCellHtml(raw: string): string {
  const t = raw.trim();
  const esc = escapeHtml(t);
  if (!t || !shouldShowListedForSaleCriticalBanner(raw)) return esc;
  const ico = pdfLossAmountAlertIconHtml("red", "lg");
  return `<span class="pdf-data-alert-wrap pdf-num-warn pdf-num-warn--red"><span class="pdf-data-alert-ico" aria-hidden="true">${ico}</span><span class="tabular pdf-num-warn-digits">${esc}</span></span>`;
}

/** Komentāru bloks - vienots stils visā atskaitē; „Komentārs” virsraksts netiek rādīts. */
function pdfReportCommentBox(text: string, label = ""): string {
  const body = adminRichHtmlToPdfSafeHtml(stripIrissBrandStamp(text), { keepParagraphBreaks: true }).trim();
  if (!body) return "";
  const shownLabel = label.trim().toLowerCase() === PDF_REPORT_COMMENT_LABEL.toLowerCase() ? "" : label.trim();
  const head = shownLabel ? `<p class="pdf-subhead pdf-subhead--flush">${escapeHtml(shownLabel)}</p>` : "";
  const boxes = buildPdfCommentBoxes(body, head);
  return `${boxes.first}${boxes.rest}`;
}

/** Komentāru bloks zem avota (PDF). */
function pdfAvotuCommentIsland(text: string): string {
  return pdfReportCommentBox(text);
}

/** Avota punkts - viens vizuālais kods visā atskaitē (tabulas, laikposms, negadījumi, leģendas). */
function pdfSourceDotHtml(sourceLabel: string): string {
  const key = mileageSourceLabelToPdfKey(sourceLabel);
  const aria = `Avots: ${MILEAGE_PDF_SOURCE_LEGEND[key].full}`;
  return `<span class="pdf-src-dot pdf-src-dot--${key}" role="img" aria-label="${escapeHtml(aria)}"></span>`;
}

/** Punkts + avota nosaukums (+ neobligāta vērtība, piem. summa). */
function pdfSourceTagHtml(sourceLabel: string, value = "", displayName = ""): string {
  const name = (displayName || sourceLabel).trim() || MILEAGE_PDF_SOURCE_LEGEND.cits.full;
  const valueHtml = value.trim() ? `<span class="pdf-src-tag__val">${escapeHtml(value.trim())}</span>` : "";
  return `<span class="pdf-src-tag">${pdfSourceDotHtml(sourceLabel)}<span class="pdf-src-tag__name">${escapeHtml(name)}</span>${valueHtml}</span>`;
}

function uniqueSourceLabels(sourceLabels: string[]): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of sourceLabels) {
    const t = raw.trim();
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(t);
  }
  if (unique.length === 0) unique.push(MILEAGE_PDF_SOURCE_LEGEND.cits.full);
  return unique;
}

/** Avotu saraksts kā punkti + nosaukumi (nobraukuma leģenda zem grafika un tabulām). */
function buildPdfSourceLegendHtml(sourceLabels: string[]): string {
  const keySet = collectMileagePdfSourceKeysFromLabels(sourceLabels);
  const ordered = mileagePdfLegendKeysInOrder(keySet);
  if (ordered.length === 0) return "";
  // 17.12 (Urus): «ss.lv» leģendā tikai, ja sludinājums tiešām ir ss.lv / ss.com - citam portālam «Sludinājums».
  const isSsLv = sourceLabels.some((l) => /ss\.?\s*(?:lv|com)/i.test(l));
  const nameOf = (k: (typeof ordered)[number]) => (k === "sslv" && !isSsLv ? "Sludinājums" : MILEAGE_PDF_SOURCE_LEGEND[k].full);
  const parts = ordered.map((k) => `<li class="pdf-src-legend__item">${pdfSourceTagHtml(nameOf(k))}</li>`);
  return `<ul class="pdf-src-legend">${parts.join("")}</ul>`;
}

/** Tabulas „Avots” kolonna - punkti bez teksta (nosaukumi ir leģendā zem tabulas). */
function buildPdfMileageSourceDotsHtml(sourceLabels: string[]): string {
  const inner = uniqueSourceLabels(sourceLabels).map((lbl) => pdfSourceDotHtml(lbl)).join("");
  return `<span class="pdf-src-dots" role="presentation">${inner}</span>`;
}

function buildPdfMileageSourceLegendHtml(mileageRows: UnifiedMileageDisplayRow[]): string {
  const labels = mileageRows.flatMap((r) => (r.sourceLabels.length > 0 ? r.sourceLabels : [r.sourceLabel]));
  return buildPdfSourceLegendHtml(labels);
}

/** 17.11 (Nils B2): sludinājumā pārdevēja norādītais nobraukums zem iepriekš fiksētā. */
const PDF_MILEAGE_LISTING_BELOW_NOTE =
  "Sludinājumā pārdevēja norādītais nobraukums ir mazāks par iepriekš fiksēto. Sludinājums nav oficiāls nobraukuma fiksējums, tāpēc grafikā netiek attēlots. Klātienē pārbaudiet faktisko odometra rādījumu.";

/** 18.11 (Nils B7): avota jūdzes pārrēķinātas; tabulā un grafikā tikai km. */
export const PDF_MILEAGE_MILES_CONVERTED_NOTE =
  "Daļa rādījumu avotā bija norādīti jūdzēs. Tie pārrēķināti uz kilometriem (1 jūdze = 1,609 km), tāpēc tabulā un grafikā viss ir kilometros.";

/** Skaidrojums zem tabulas, ja kāds rādījums nāk no vēlāk datēta dokumenta. */
const PDF_MILEAGE_STALE_DOCUMENT_NOTE =
  "Ieraksts atspoguļo dokumenta grāmatošanas brīdi vai datu ievades kļūdu, radot mākslīgu nobraukuma kritumu. Tas nav nobraukuma viltojums, tāpēc grafikā netiek attēlots.";

/** Zemsvītras piezīme CSDD rādījumam bez datuma (BMW makets, Nils apstiprināja 24.10). */
export const PDF_MILEAGE_APPROX_DATE_NOTE =
  "* Datums aptuvens - CSDD rādījums bez datuma, pielīdzināts sludinājuma pirmās publicēšanas mēnesim. Grafikā šis punkts netiek attēlots un kritumu aprēķinā netiek izmantots.";
export const PDF_MILEAGE_UNKNOWN_DATE_NOTE =
  "* CSDD rādījums bez datuma, datums nav zināms. Grafikā šis punkts netiek attēlots un kritumu aprēķinā netiek izmantots.";

/** Tabulas rinda CSDD rādījumam bez datuma - tikai PDF tabulā, nekad grafikā vai anomāliju aprēķinā. */
type PdfApproxMileageRow = { kind: "approx"; u: CsddUndatedOdometer };
type PdfMileageTableRow = UnifiedMileageDisplayRow | PdfApproxMileageRow;

function isPdfApproxMileageRow(r: PdfMileageTableRow): r is PdfApproxMileageRow {
  return (r as PdfApproxMileageRow).kind === "approx";
}

/** Nobraukuma tabulas rindas statuss (maketa v4 A): kritums sarkans, ievades kļūda pārsvītrota, izslēgts dzeltenīgs. */
type PdfMhRowStatus = "ok" | "drop" | "err" | "warn" | "seller";

function formatPdfMhDiff(d: number | undefined): string {
  if (d == null) return "";
  const abs = formatPdfOdometerDisplay(String(Math.abs(Math.round(d))));
  return d >= 0 ? `+${abs}` : `-${abs}`;
}

function buildPdfMhRowHtml(r: UnifiedMileageDisplayRow, status: PdfMhRowStatus, diff: number | undefined): string {
  const labels = r.sourceLabels.length > 0 ? r.sourceLabels : [r.sourceLabel];
  const odo = escapeHtml(formatPdfOdometerDisplay(r.odometer));
  const kmInner =
    status === "drop"
      ? `<span class="pdf-mh-km-alert"><span class="pdf-mh-km-ico" aria-hidden="true">${pdfLossAmountAlertIconHtml("red")}</span><span class="pdf-mileage-odo-value">${odo}</span></span>`
      : `<span class="pdf-mileage-odo-value">${odo}</span>`;
  const diffCell = status === "err" ? "ievades kļūda" : escapeHtml(formatPdfMhDiff(diff));
  // Vecās klases (--anomaly / --doc-date) paliek - uz tām balstās testi un drukas stili.
  const legacy = status === "drop" ? " pdf-mileage-history-row--anomaly" : status === "warn" ? " pdf-mileage-history-row--doc-date" : status === "err" ? " pdf-mileage-history-row--entry-error" : "";
  const cls = status === "ok" ? "pdf-mileage-history-row" : `pdf-mileage-history-row${legacy} pdf-mh-row--${status}`;
  return `<tr class="${cls}"><td class="pdf-mileage-cell-date">${escapeHtml(formatMileageRowDateLabel(r))}</td><td class="tabular pdf-mileage-cell-odo">${kmInner}</td><td class="tabular pdf-mh-cell-diff">${diffCell}</td><td class="pdf-mileage-cell-flag">${buildPdfCountryFlagCellHtml(mileageRowDisplayCountry(r))}</td><td class="pdf-mileage-cell-src"><span class="pdf-mileage-cell-src-inner">${buildPdfMileageSourceDotsHtml(labels)}</span></td></tr>`;
}

function buildApproxMileageTableRowHtml(u: CsddUndatedOdometer): string {
  // 07.12 (Nils): garais teksts pārklājās ar km kolonnu (nowrap datuma šūna) - īss: «~MM.GGGG*» / «bez datuma*» (skaidrojums zem tabulas).
  const dateLabel = u.approxMonth ? `~${u.approxMonth}*` : "bez datuma*";
  const odoEscaped = escapeHtml(formatPdfOdometerDisplay(String(u.km)));
  return `<tr class="pdf-mileage-history-row pdf-mileage-history-row--approx"><td class="pdf-mileage-cell-date">${escapeHtml(dateLabel)}</td><td class="tabular pdf-mileage-cell-odo"><span class="pdf-mileage-odo-value">${odoEscaped}</span></td><td class="tabular pdf-mh-cell-diff"></td><td class="pdf-mileage-cell-flag">${buildPdfCountryFlagCellHtml("Latvija")}</td><td class="pdf-mileage-cell-src"><span class="pdf-mileage-cell-src-inner">${buildPdfMileageSourceDotsHtml([PDF_SUB_CSDD])}</span></td></tr>`;
}

function buildMileageHistoryTableHtml(
  rows: PdfMileageTableRow[],
  statusOf: (r: UnifiedMileageDisplayRow) => PdfMhRowStatus,
  diffOf: (r: UnifiedMileageDisplayRow) => number | undefined,
): string {
  if (rows.length === 0) return "";
  const colgroup = `<colgroup><col class="pdf-mileage-col-date" /><col class="pdf-mileage-col-odo" /><col class="pdf-mh-col-diff" /><col class="pdf-mileage-col-flag" /><col class="pdf-mileage-col-src" /></colgroup>`;
  const head = `<tr><th class="pdf-mileage-th-date" scope="col">Datums</th><th class="pdf-mileage-th-odo" scope="col">km</th><th class="pdf-mh-th-diff" scope="col">Starpība</th><th class="pdf-mileage-th-flag" scope="col">Valsts</th><th class="pdf-mileage-th-src" scope="col">Avots</th></tr>`;
  const body = rows
    .map((r) => (isPdfApproxMileageRow(r) ? buildApproxMileageTableRowHtml(r.u) : buildPdfMhRowHtml(r, statusOf(r), diffOf(r))))
    .join("\n");
  return `<div class="pdf-mileage-history-table-wrap"><table class="pdf-mileage-history-table pdf-mileage-history-table--mileage-rows pdf-mh-table" role="table">${colgroup}<thead>${head}</thead><tbody>${body}</tbody></table></div>`;
}

/** Maketa A ikona: pilns sarkans trijstūris ar baltu zīmi, bez rāmja. */
function pdfMhAlertIconHtml(): string {
  // 18.12 (Nils): līniju ikona tonī kā lielajām kartītēm (bez pildīta trīsstūra).
  return `<span class="pdf-mh-alert-ico" aria-hidden="true">${pdfLineIconSvg("odo")}</span>`;
}

function pdfMhKm(n: number): string {
  return escapeHtml(formatPdfOdometerDisplay(String(Math.round(n))));
}

function pdfMhFlag(country: string): string {
  // Nezināma valsts - bez karoga (neitrālais karogs atstātu tukšu atkāpi).
  return pdfCountryCodeLetters(country) ? `<span class="pdf-country-flag" aria-hidden="true">${pdfCountryFlagEmoji(country)}</span>` : "";
}

/** Rādījuma kartīte: karogs + km, zem tā «DK · 06.03.2026». */
function pdfMhReadingCardHtml(r: PdfMileageDropReading): string {
  const code = pdfCountryCodeLetters(r.country);
  const meta = [code, r.date].filter(Boolean).map((x) => escapeHtml(x)).join(" · ");
  return `<div class="pdf-mh-alert-rdg"><span class="pdf-mh-alert-rdg__km tabular">${pdfMhFlag(r.country)}${pdfMhKm(r.km)} km</span><span class="pdf-mh-alert-rdg__dt tabular">${meta}</span></div>`;
}

/**
 * Augšējais brīdinājums (maketa A, Nila «jā» 03.12) - tikai, ja ir kritums vai «sludinājumā mazāk».
 * Viens ieraksts: liels pierādītās korekcijas skaitlis, abi rādījumi baltās kartītēs, pelēkā josla ar provizorisko
 * korekciju (tikai posmam ≥ 6 mēn.). Vairāki - kopīgs saraksts. Teksts melns/pelēks, sarkans tikai fons un ikona.
 * Etiķetes - atsevišķi teksta mezgli (tulkojumu vārdnīca).
 */
function buildPdfMileageDropAlertHtml(items: PdfMileageDropItem[], tone: "alert" | "warn" = "alert"): string {
  if (items.length === 0) return "";
  const tip = `<p class="pdf-mh-alert-tx">Klātienē pārbaudiet odometru un servisa dokumentus.</p>`;
  const hasRollback = items.some((i) => i.kind === "rollback");
  if (items.length === 1) {
    const d = items[0]!;
    const title =
      d.kind === "rollback"
        ? `<p class="pdf-mh-alert-title">Nobraukuma kritums</p><p class="pdf-mh-alert-sub">iespējama odometra korekcija</p>`
        : `<p class="pdf-mh-alert-title">Sludinājumā mazāks nobraukums</p>`;
    const prov = d.provisional
      ? `<p class="pdf-mh-alert-prov"><span>Provizoriski</span> ≈ <b class="tabular">-${pdfMhKm(d.provisional.totalKm)} km</b> <span class="tabular">(aptuveni, pēc iepriekšējās intensitātes ~${pdfMhKm(d.provisional.ratePerMonthKm)} km/mēn.)</span></p>`
      : "";
    return `<div class="pdf-mh-alert-wrap"><div class="pdf-mh-alert pdf-mh-alert--${tone}" role="note"><div class="pdf-mh-alert-top">${pdfMhAlertIconHtml()}<div class="pdf-mh-alert-ttl">${title}</div><p class="pdf-mh-alert-num tabular">-${pdfMhKm(d.provenKm)} km</p></div><div class="pdf-mh-alert-pair">${pdfMhReadingCardHtml(d.from)}${pdfMhReadingCardHtml(d.to)}</div>${prov}</div>${tip}</div>`;
  }
  const title = hasRollback ? "Nobraukuma kritumi" : "Sludinājumā mazāks nobraukums";
  const rows = items
    .map((d) => {
      const prov = d.provisional
        ? ` · <span>provizoriski</span> ≈ -${pdfMhKm(d.provisional.totalKm)} km <span>(aptuveni)</span>`
        : "";
      const kind = d.kind === "listing_below" ? ` <span class="pdf-mh-alert-kind">(sludinājums)</span>` : "";
      return `<li class="pdf-mh-alert-item"><span class="pdf-mh-alert-drop tabular">-${pdfMhKm(d.provenKm)}</span><span class="pdf-mh-alert-path"><span class="pdf-mh-alert-path__km tabular">${pdfMhFlag(d.from.country)}${pdfMhKm(d.from.km)} <span class="pdf-mh-alert-arrow" aria-hidden="true">→</span> ${pdfMhFlag(d.to.country)}${pdfMhKm(d.to.km)} km${kind}</span><span class="pdf-mh-alert-path__dt tabular">${escapeHtml(d.from.date)} → ${escapeHtml(d.to.date)}${prov}</span></span></li>`;
    })
    .join("");
  return `<div class="pdf-mh-alert-wrap"><div class="pdf-mh-alert pdf-mh-alert--${tone} pdf-mh-alert--list" role="note"><div class="pdf-mh-alert-head">${pdfMhAlertIconHtml()}<p class="pdf-mh-alert-title"><span>${title}</span> (${items.length})</p></div><ul class="pdf-mh-alert-list">${rows}</ul></div>${tip}</div>`;
}

function pdfMhYear(r: UnifiedMileageRow): number | null {
  if (!Number.isFinite(r.sortableTime) || r.sortableTime <= 0) return null;
  return new Date(r.sortableTime).getUTCFullYear();
}

/** 4 skaitļi: pirmais, pēdējais, vidēji gadā, rādījumu skaits (tie paši fakti kā 1. lapas kartītē). */
function buildPdfMileageKpisHtml(mileageRows: UnifiedMileageDisplayRow[], facts: PdfMileageSummaryFacts): string {
  const { first, last, avgKmPerYear: avg } = facts;
  if (!first || !last) return "";
  // 18.12 (Nils): atsevišķas CSDD stila kartītes ar līniju ikonu (kopīgā .pdf-bigcard).
  const kpi = (label: string, value: string, sub: string, icon: Parameters<typeof pdfBigcardIconHtml>[0]) =>
    `<div class="pdf-mh-kpi ${pdfBigcardClass("ok")}">${pdfBigcardIconHtml(icon)}<p class="pdf-mh-kpi__l pdf-bigcard__lab">${escapeHtml(label)}</p><p class="pdf-mh-kpi__v tabular">${value}</p><p class="pdf-mh-kpi__s">${sub}</p></div>`;
  const km = (r: UnifiedMileageRow) => `${escapeHtml(formatPdfOdometerDisplay(r.odometer))} km`;
  const where = (r: UnifiedMileageRow) =>
    `<span class="tabular">${escapeHtml(formatMileageRowDateLabel(r as UnifiedMileageDisplayRow))}</span> ${buildPdfCountryFlagCellHtml(mileageRowDisplayCountry(r), "pdf-mh-kpi-flag")}`;
  const years = mileageRows.map(pdfMhYear).filter((y): y is number => y != null);
  const span = years.length > 0 ? `${Math.min(...years)}-${Math.max(...years)}` : "";
  const parts = [
    kpi("Pirmais rādījums", km(first), where(first), "flag"),
    kpi("Pēdējais rādījums", km(last), where(last), "odo"),
    avg != null ? kpi("Vidēji gadā", `≈ ${escapeHtml(formatPdfOdometerDisplay(String(avg)))} km`, "pēc ticamajiem rādījumiem", "avg") : "",
    kpi("Rādījumi", String(facts.readingCount), escapeHtml(span), "list"),
  ].filter(Boolean);
  return `<div class="pdf-mh-kpis pdf-mh-kpis--${parts.length}">${parts.join("")}</div>`;
}

export function buildUnifiedMileageTableHtml(
  p: UnifiedMileageSourcePayload & {
    mileageComment?: string | null;
    /** 24.11 (Nils A): operatora atceltais „sludinājumā mazāk” karogs - rinda paliek dzeltena, grafikā nav. */
    odometerAnomalyOverrides?: OdometerAnomalyOverride[] | null;
    odometerConfirmedDrops?: import("@/lib/odometer-correction-estimate").ConfirmedOdometerDrop[] | null;
    /** 31.12: pārdevēja iesniegtie rādījumi (pelēki) nāk no «Sludinājuma analīzes». */
    listingAnalysis?: ListingAnalysisBlockState | null;
  },
  mileageOpts?: CollectUnifiedMileageOptions,
): string {
  const collectPayload: UnifiedMileageSourcePayload = {
    csddForm: p.csddForm,
    autoRecordsBlock: p.autoRecordsBlock,
    oneautoBlock: p.oneautoBlock ?? null,
    ccVinBlock: p.ccVinBlock ?? null,
    asvBlock: p.asvBlock ?? null,
    manualVendorBlocks: p.manualVendorBlocks,
    citiAvotiBlock: "citiAvoti" in p ? (p as ClientReportPayload).citiAvoti ?? null : p.citiAvotiBlock ?? null,
    tirgusForm: p.tirgusForm ?? ("tirgusForm" in p ? (p as ClientReportPayload).tirgusForm ?? null : null),
    listingUrl: "listingUrl" in p ? (p as ClientReportPayload).listingUrl ?? null : p.listingUrl ?? null,
  };
  const collected = collectUnifiedMileageRows(collectPayload, mileageOpts);
  if (collected.length === 0) {
    const commentBlock = pdfReportCommentBox(p.mileageComment ?? "", PDF_MILEAGE_HISTORY_COMMENT_LABEL);
    if (!commentBlock) return "";
    const headOnly = sectionHeadBrand(sectionIconPdfHtml("route"), "NOBRAUKUMA VĒSTURE");
    return `<div class="pdf-page-flow-chunk pdf-unified-mileage-zone pdf-surface-card pdf-hub-tint--mileage" role="region">${headOnly}${commentBlock}</div>`;
  }

  const mileageRows = prepareUnifiedMileageDisplayRows(collected);
  if (mileageRows.length === 0) return "";

  // 03.12 (Nila «jā» maketam v4 A): kritumi = klasifikators (tas pats, ko rāda admin), ievades kļūdas - adapteris.
  const facts = pdfMileageSummaryFacts(mileageRows, p.odometerAnomalyOverrides ?? null);
  const model = facts.model;
  const { staleDocumentSourceOrders, listingBelowRecordedSourceOrders } = model.analysis;
  // 24.11 (Nils A): „sludinājumā mazāk” (> 1 000 km un > 2 %) - sarkana rinda, sarkans marķieris grafikā un
  // piezīme ar abiem skaitļiem. Ja operators karogu atcēlis - kā līdz šim (dzeltena rinda, grafikā nav).
  // 03.12: izolēts sludinājuma izlēcējs (sērija turpinās no atskaites līmeņa) ir ievades kļūda, nevis sarkans.
  const activeListingBelow = model.activeListingBelow;
  const activeListingOrders = model.activeListingOrders;
  const dismissedListingOrders = [...listingBelowRecordedSourceOrders].filter((so) => !activeListingOrders.has(so));
  // Sarkans fons TIKAI rindām, kas ir brīdinājumā (drops + activeListingBelow).
  const statusOf = (r: UnifiedMileageDisplayRow): PdfMhRowStatus =>
    sellerSet.has(r)
      ? "seller"
      : model.dropOrders.has(r.sourceOrder) || activeListingOrders.has(r.sourceOrder)
      ? "drop"
      : model.entryErrorOrders.has(r.sourceOrder)
        ? "err"
        : model.warnOrders.has(r.sourceOrder) || dismissedListingOrders.includes(r.sourceOrder)
          ? "warn"
          : "ok";
  const diffOf = (r: UnifiedMileageDisplayRow) => sellerSet.has(r) ? undefined : model.diffBySourceOrder.get(r.sourceOrder);
  const staleOrEntryOnly = staleDocumentSourceOrders.size + model.entryErrorOrders.size > 0;

  const rows = [...mileageRows].sort((a, b) => {
    if (a.sortableTime !== b.sortableTime) return b.sortableTime - a.sortableTime;
    return a.sourceOrder - b.sourceOrder;
  });

  const csddUndated = mileageOpts?.omitCsddMileage || mileageOpts?.omitCsddUndatedRow
    ? null
    : resolveCsddUndatedOdometer({ csddForm: p.csddForm, tirgusForm: p.tirgusForm ?? null });
  // 31.12 (Nils): pārdevēja iesniegtie rādījumi - pelēkas rindas starp oficiālajām, bez starpības aprēķina.
  const sellerRows = collectSellerMileageRows(p.listingAnalysis);
  const sellerSet = new Set<UnifiedMileageDisplayRow>(sellerRows);
  const display: PdfMileageTableRow[] = [...rows, ...sellerRows].sort((a, b) => b.sortableTime - a.sortableTime);
  if (csddUndated) {
    const approxRow: PdfApproxMileageRow = { kind: "approx", u: csddUndated };
    // Jaunākie augšā; bez mēneša - pašā augšā (pašreizējais sludinājuma rādījums).
    const t = csddUndated.approxTime;
    const idx = t == null ? 0 : display.findIndex((r) => !isPdfApproxMileageRow(r) && r.sortableTime < t);
    display.splice(idx < 0 ? display.length : idx, 0, approxRow);
  }
  const chartSvg = buildPdfMileageHistoryChartSvg(mileageRows, model, { markerSourceOrders: activeListingOrders, sellerRows });
  const chartHtml = chartSvg ? `<div class="pdf-mh-chart-wrap">${chartSvg}</div>` : "";
  // 18.12 (Nils): skaidra korekcija - bordo, neskaidra - oranžs (tā pati loģika kā vāks un ODOMETRS kartīte).
  const dropClear = resolvePdfOdometerRollback({
    ...collectPayload,
    citiAvoti: collectPayload.citiAvotiBlock ?? null,
    odometerAnomalyOverrides: p.odometerAnomalyOverrides ?? null,
  } as Parameters<typeof resolvePdfOdometerRollback>[0])?.clear;
  const alertHtml = buildPdfMileageDropAlertHtml(
    buildPdfMileageDropItems(mileageRows, model, {
      collectedRows: collected,
      confirmedDrops: p.odometerConfirmedDrops ?? null,
    }),
    dropClear === false ? "warn" : "alert",
  );
  const kpisHtml = buildPdfMileageKpisHtml(mileageRows, facts);

  const mid = Math.ceil(display.length / 2) || 0;
  const leftRows = display.slice(0, mid);
  const rightRows = display.slice(mid);
  const dualTables =
    display.length === 0
      ? ""
      : display.length <= 4
        ? buildMileageHistoryTableHtml(display, statusOf, diffOf)
        : `<div class="pdf-mileage-dual"><div class="pdf-mileage-dual__cell">${buildMileageHistoryTableHtml(leftRows, statusOf, diffOf)}</div><div class="pdf-mileage-dual__cell">${buildMileageHistoryTableHtml(rightRows, statusOf, diffOf)}</div></div>`;

  const statuses = new Set<PdfMhRowStatus>(mileageRows.map(statusOf));
  const statusLegend = [
    statuses.has("drop") ? `<li class="pdf-mh-legend__item"><span class="pdf-mh-sw pdf-mh-sw--drop" aria-hidden="true"></span>nobraukuma kritums</li>` : "",
    statuses.has("err") ? `<li class="pdf-mh-legend__item"><span class="pdf-mh-sw pdf-mh-sw--err" aria-hidden="true"></span>ievades kļūda</li>` : "",
    statuses.has("warn") ? `<li class="pdf-mh-legend__item"><span class="pdf-mh-sw pdf-mh-sw--warn" aria-hidden="true"></span>nav iekļauts grafikā</li>` : "",
    sellerRows.length > 0 ? `<li class="pdf-mh-legend__item"><span class="pdf-mh-sw pdf-mh-sw--seller" aria-hidden="true"></span>pārdevēja iesniegts, oficiāli nav apstiprināts</li>` : "",
  ].join("");
  const legendHtml = `<div class="pdf-mh-legend">${buildPdfMileageSourceLegendHtml(mileageRows)}${statusLegend ? `<ul class="pdf-mh-legend__status">${statusLegend}</ul>` : ""}</div>`;
  const diffNoteHtml = `<p class="pdf-mileage-smart-note pdf-mh-diff-note">Starpība - pret iepriekšējo ticamo rādījumu.${
    statuses.has("err") ? " Pārsvītrots - acīmredzama ievades kļūda, grafikā netiek ņemta vērā." : ""
  }</p>`;
  const yellowNote = (text: string) =>
    `<p class="pdf-mileage-smart-note"><span class="pdf-mileage-smart-note__ico" aria-hidden="true">${pdfLossAmountAlertIconHtml("yellow")}</span>${escapeHtml(text)}</p>`;
  const redNote = (text: string) =>
    `<p class="pdf-mileage-smart-note pdf-mileage-smart-note--alert"><span class="pdf-mileage-smart-note__ico" aria-hidden="true">${pdfLossAmountAlertIconHtml("red")}</span>${escapeHtml(text)}</p>`;
  const staleNoteHtml =
    activeListingBelow.map((a) => redNote(formatListingBelowFactLv(a))).join("") +
    (staleOrEntryOnly ? yellowNote(PDF_MILEAGE_STALE_DOCUMENT_NOTE) : "") +
    (dismissedListingOrders.length > 0 ? yellowNote(PDF_MILEAGE_LISTING_BELOW_NOTE) : "");

  const head = sectionHeadBrand(sectionIconPdfHtml("route"), "NOBRAUKUMA VĒSTURE");
  const commentHtml = pdfReportCommentBox(p.mileageComment ?? "", PDF_MILEAGE_HISTORY_COMMENT_LABEL);

  const approxNoteHtml = csddUndated
    ? `<p class="pdf-mileage-smart-note pdf-mileage-approx-note">${escapeHtml(
        csddUndated.approxMonth ? PDF_MILEAGE_APPROX_DATE_NOTE : PDF_MILEAGE_UNKNOWN_DATE_NOTE,
      )}</p>`
    : "";

  const implausible = mileageOpts?.showImplausibleNote ? collectImplausibleMileageReadings(collectPayload, mileageOpts) : [];
  const implausibleNoteHtml =
    implausible.length > 0
      ? `<p class="pdf-mileage-smart-note"><span class="pdf-mileage-smart-note__ico" aria-hidden="true">${pdfLossAmountAlertIconHtml("yellow")}</span>${escapeHtml(
          `Izlaists neticams rādījums: ${implausible.map((r) => `${formatPdfOdometerDisplay(r.odometer)} km, ${r.date}, ${r.sourceLabel}`).join("; ")}. Ievades kļūda - PDF un AI to neņem vērā.`,
        )}</p>`
      : "";

  const milesNoteHtml = mileageRows.some((r) => r.unit === "mi")
    ? `<p class="pdf-mileage-smart-note pdf-mileage-approx-note">${escapeHtml(PDF_MILEAGE_MILES_CONVERTED_NOTE)}</p>`
    : "";

  const body = `${alertHtml}${kpisHtml}${chartHtml}${dualTables}${legendHtml}${diffNoteHtml}${approxNoteHtml}${milesNoteHtml}${implausibleNoteHtml}${staleNoteHtml}${commentHtml}`;
  return `<div class="pdf-page-flow-chunk pdf-unified-mileage-zone pdf-surface-card pdf-hub-tint--mileage" role="region">${head}<div class="pdf-unified-mileage-zone__body">${body}</div></div>`;
}

/** Avotu vērtējumi zem summas - punkts + avots + summa (tas pats kods kā „Kas tika pārbaudīts”). */
function buildIncidentSourceTagsHtml(c: UnifiedIncidentCluster): string {
  if (c.sourceValuations.length === 0) return "";
  const showSourceAmounts =
    c.sourceValuations.length > 1 || c.sourceValuations.some((s) => s.rowCount > 1);
  const items = c.sourceValuations
    .map((s) => {
      const name =
        s.rowCount > 1 ? `${s.sourceLabel} (${s.rowCount} ieraksti)` : s.sourceLabel;
      return `<li class="pdf-src-tags__item">${pdfSourceTagHtml(s.sourceLabel, showSourceAmounts ? s.displayAmount : "", name)}</li>`;
    })
    .join("");
  return `<ul class="pdf-src-tags pdf-incident-card__srcs">${items}</ul>`;
}

function incidentCountBadgeHtml(n: number, kind: "accident" | "damage"): string {
  if (n <= 0) return "";
  return `<span class="pdf-incident-count">${escapeHtml(formatUnifiedIncidentCountLabel(n, kind))}</span>`;
}

/** 03.12 (maketa v4 A): zonas / detaļas / grupas teksta rindās (etiķete + saraksts ar komatiem), nevis lielos čipos. */
function incidentDamageRowHtml(label: string, labels: string[]): string {
  if (labels.length === 0) return "";
  return `<p class="pdf-incident-dmg__row"><span class="pdf-incident-dmg__lab">${escapeHtml(label)}</span><span class="pdf-incident-dmg__val">${labels.map((l) => escapeHtml(l)).join(", ")}</span></p>`;
}

function buildIncidentDamageChipsHtml(dmg: UnifiedIncidentDamage | null): string {
  if (!dmg) return "";
  const zones = damageZoneCanonicalLabels(dmg.zoneIds);
  const rows = [
    incidentDamageRowHtml("Zonas", zones),
    incidentDamageRowHtml("Detaļas", dmg.partLabels),
    incidentDamageRowHtml("Grupas", dmg.groupLabels),
  ]
    .filter(Boolean)
    .join("");
  return rows ? `<div class="pdf-incident-dmg">${rows}</div>` : "";
}


/**
 * 03.12 (Nila «jā» maketam v4 A): kompakta kartīte (2x zemāka) - maza auto/furgona shēma bez fona rāmja, virsrakstā
 * veids, datums un valsts, zonas/detaļas/grupas teksta rindās, «Bojājuma summa» neitrālā laukā ar avotiem zem tās.
 */
function buildIncidentClusterCardHtml(c: UnifiedIncidentCluster, index: number | string): string {
  const amountText = normalizeLossAmountEurDisplay(c.displayAmount) || c.displayAmount.trim();
  const sourceTags = buildIncidentSourceTagsHtml(c);
  const countryLabel = c.country.trim() || "-";
  const flag = pdfCountryFlagEmoji(countryLabel);
  const dmg = c.damage;
  const withDmg = Boolean(
    dmg &&
      (dmg.zoneIds.length > 0 ||
        dmg.zoneLabels.length > 0 ||
        dmg.partLabels.length > 0 ||
        dmg.groupLabels.length > 0),
  );
  const svg = buildDamageZoneSilhouetteSvg(dmg?.zoneIds ?? [], `c${index}`, dmg?.zoneLabels ?? []);
  const chips = buildIncidentDamageChipsHtml(dmg);
  const date = c.date.trim();
  const meta = `<p class="pdf-incident-card__meta">${date ? `<time class="pdf-life-date tabular">${escapeHtml(date)}</time><span class="pdf-incident-card__sep" aria-hidden="true">·</span>` : ""}<span class="pdf-life-country"><span class="pdf-country-flag" aria-hidden="true">${flag}</span><span>${escapeHtml(countryLabel)}</span></span></p>`;
  const hasAmount = Boolean(amountText && amountText !== "-");
  const amount = hasAmount
    ? `<p class="pdf-inc-amount__l">Bojājuma summa</p><p class="pdf-inc-amount__v tabular">${escapeHtml(amountText)}</p>`
    : "";
  const side = hasAmount || sourceTags ? `<div class="pdf-inc-amount">${amount}${sourceTags}</div>` : "";
  // 18.12 (Nils, makets A): tonis pēc summas (līdz 1 000 € oranžs, citādi bordo) - kā laika joslā; līniju ikona tonī.
  const tone = (hasAmount ? lossAmountTone(amountText) : null) ?? "alert";
  return `<li class="pdf-inc-item">
    <article class="pdf-life-card pdf-incident-card pdf-incident-card--${tone}${withDmg ? " pdf-incident-card--with-dmg" : ""}">
      <div class="pdf-incident-card__main">
        <div class="pdf-incident-card__car">${svg}</div>
        <div class="pdf-incident-card__body">
          <p class="pdf-life-card__kind"><span class="pdf-incident-kind-ico" aria-hidden="true">${pdfLineIconSvg("dmg")}</span><span>${escapeHtml(c.kindLabel)}</span></p>
          ${meta}
          ${chips}
        </div>
        ${side}
      </div>
    </article>
  </li>`;
}

/** 03.12 (Nils): furgoniem - furgona siluets negadījumu kartītēs (CSDD veids/kategorija vai modelis). */
export function payloadIsVan(p: ClientReportPayload): boolean {
  const f = p.csddForm;
  return isVanVehicle({
    vehicleType: f?.vehicleType,
    cocCategory: f?.cocCategory,
    makeModel: [f?.makeModel ?? "", resolvePdfReportMakeModelFromPayload(p)].join(" "),
  });
}

function buildIncidentClustersCardHtml(agg: UnifiedIncidentAggregation): string {
  if (agg.clusters.length === 0) return "";
  const body = agg.clusters.map((c, i) => buildIncidentClusterCardHtml(c, i)).join("\n");
  return `<ol class="pdf-inc-list pdf-incident-history-card">${body}</ol>`;
}

/** Apvienota bojājumu vēsture - viena kartīte: loģiskie negadījumi + avotu vērtējumi + skaits. */
export function buildUnifiedIncidentsTableHtml(
  p: ClientReportPayload,
  vis: PdfVisibilitySettings,
  incidentPhotoDataUrls?: Map<string, string>,
): string {
  const collected = collectUnifiedIncidentRows({
    manualVendorBlocks: p.manualVendorBlocks ?? null,
    manualLtabBlock: p.manualLtabBlock ?? null,
    ccVinBlock: vis.cc_vin ? p.ccVinBlock ?? null : null,
    asvBlock: vis.asv ? p.asvBlock ?? null : null,
  });
  const adminNoteHtml = pdfReportCommentBox(p.internalComment ?? "", ADMIN_INCIDENTS_SUMMARY_LABEL);
  const photosHtml = buildSourcePhotoGroupsPdfHtml(
    p.incidentPhotoGroups,
    p.incidentPhotos,
    incidentPhotoDataUrls,
    normalizeIncidentPhotoGroups,
  );
  const photosBlock = photosHtml ? `<div class="pdf-incident-photos">${photosHtml}</div>` : "";
  if (collected.length === 0 && !adminNoteHtml && !photosBlock) return "";
  const damageDetails = collectUnifiedIncidentDamageDetails(p.manualVendorBlocks ?? null);
  const agg = aggregateUnifiedIncidents(collected, damageDetails);
  const card = withVehicleSilhouette(payloadIsVan(p), () => buildIncidentClustersCardHtml(agg));
  const head = sectionHeadBrand(
    sectionIconPdfHtml("shield"),
    NEGADIJUMU_VESTURE_TITLE,
    incidentCountBadgeHtml(agg.uniqueCount, unifiedIncidentCountKind(agg.clusters)),
  );
  const body = `${card}${adminNoteHtml}${photosBlock}`;
  return `<div class="pdf-page-flow-chunk pdf-unified-incidents-zone pdf-surface-card pdf-hub-tint--incidents" role="region">${head}<div class="pdf-unified-incidents-zone__body">${body}</div></div>`;
}

/**
 * «Īpašnieki un nobraukums» periodiem - visi nobraukuma avoti (CSDD, dīleris, izsoles, AutoDNA, CarVertical u.c.),
 * neatkarīgi no tā, vai to tabula PDF ir ieslēgta (km aprēķinam vajag visus rādījumus).
 */
function collectOwnerMileageRows(p: ClientReportPayload): UnifiedMileageDisplayRow[] {
  try {
    return prepareUnifiedMileageDisplayRows(
      collectUnifiedMileageRows({
        csddForm: p.csddForm,
        autoRecordsBlock: p.autoRecordsBlock,
        oneautoBlock: p.oneautoBlock ?? null,
        ccVinBlock: p.ccVinBlock ?? null,
        asvBlock: p.asvBlock ?? null,
        manualVendorBlocks: p.manualVendorBlocks,
        citiAvotiBlock: p.citiAvoti ?? null,
        tirgusForm: null,
        listingUrl: null,
      }),
    );
  } catch {
    return [];
  }
}

/** Ārvalstu perioda valstij - visi datētie ieraksti ar valsti (laikjosla + rindas bez km). */
function ownerMileageCountryRecordsFromPayload(p: ClientReportPayload): OwnerMileageCountryRecord[] {
  try {
    return lifecycleDatedCountryRecords({
      csddForm: p.csddForm ?? null,
      autoRecordsBlock: p.autoRecordsBlock ?? null,
      oneautoBlock: p.oneautoBlock ?? null,
      ccVinBlock: p.ccVinBlock ?? null,
      asvBlock: p.asvBlock ?? null,
      manualVendorBlocks: p.manualVendorBlocks ?? null,
      manualLtabBlock: p.manualLtabBlock ?? null,
      citiAvoti: p.citiAvoti ?? null,
      tirgusForm: p.tirgusForm ?? null,
      listingUrl: p.listingUrl ?? null,
    });
  } catch {
    return [];
  }
}

const CSDD_KV_IN_PREV_BLOCK = new Set<keyof CsddFormFields>(["prevInspectionDate", "nextInspectionDate", "opacityCoefficient", "particulateMatter"]);

/** CSDD - strukturētie lauki + komentāri (viena PDF zona, kā audita atskaitē). */
export function buildCsddAvotuZoneHtml(
  form: CsddFormFields,
  sparkHtml = "",
  photoDataUrls?: Map<string, string>,
  opts: {
    orderVin?: string | null;
    bloki?: CsddBlokiPdfParts;
    /** Visu avotu rādījumi «Īpašnieki un nobraukums» periodiem; ja nav - tikai CSDD rādījumi. */
    ownerReadings?: OwnerMileageReading[];
    /** Datēti ieraksti ar valsti - ārvalstu perioda valstij (26.11). */
    ownerCountryRecords?: OwnerMileageCountryRecord[];
    /** 09.12: avotu laikposmi - noņemšanas no uzskaites datumam īpašnieku blokā. */
    manualVendorBlocks?: ClientManualVendorBlockPdf[] | null;
    lang?: ClientReportLang;
    nowMs?: number;
  } = {},
): string {
  if (!csddFormHasContent(form) && !sparkHtml) return "";
  const blokiOverview = opts.bloki?.overview ?? "";
  const blokiAfterTable = opts.bloki?.afterTable ?? "";
  const blokiBeforeInspections = opts.bloki?.beforeInspections ?? "";

  const csddRecords = csddPdfRecordCount(form);
  const head = sectionHeadBrand(
    csddSectionIconHtml(),
    PDF_SUB_CSDD,
    sourceRecordCountBadgeHtml(csddRecords),
  );
  const commentTrim = mergePdfChecklistAndComments(form.pdfChecklist, form.comments ?? "").trim();
  const hasComments = commentTrim.length > 0;
  const kvRows: { key: keyof CsddFormFields; k: string; v: string; vHtml: string }[] = [];
  const alertRows: string[] = [];
  const vignette = assessLvVignette({
    vehicleType: form.vehicleType,
    grossMassKg: form.grossMassKg,
    seatCount: form.seatCount,
  });
  /** Vecajos melnrakstos daļiņu skaits var būt dūmainības laukā - rāda kā daļiņas, datus nemaina. */
  const topEmissions = datedTopEmissions(form);
  for (const { key, label } of CSDD_FORM_STRUCTURED_FIELDS) {
    // Īpašnieku skaits paliek laika joslā, ne kv tabulā.
    if (key === "ownerCountLatvia") continue;
    // 03.12: kartītēs jau parādītie fakti (reģistrācija, TA datumi, OCTA, nodoklis) tabulā neatkārtojas.
    if (opts.bloki?.kpiFieldKeys?.has(key)) continue;
    const v =
      key === "opacityCoefficient"
        ? formatSmokeCoefficient(topEmissions.smoke?.value ?? "")
        : key === "particulateMatter"
          ? (topEmissions.particles?.value ?? "")
          : key === "previousRegistrationCountry"
            ? csddPreviousRegistrationCountryForPdf(form[key] as string)
            : (form[key] as string).trim();
    if (!v || isPdfEmptyPlaceholder(v)) continue;
    let flag: CsddFieldUiFlag = "none";
    if (key === "particulateMatter") flag = getParticulateMatterUiFlag(v, { inspectionRating: particulateInspectionRating(form) });
    else if (key === "nextInspectionDate") flag = getNextInspectionDateUiFlag(v);
    else if (key === "insuranceValidUntil") flag = getInsuranceValidUntilUiFlag(v);
    else if (key === "vin") flag = getVinMismatchUiFlag(v, opts.orderVin ?? "");
    else if (key === "vehicleType" || key === "grossMassKg" || key === "seatCount") {
      flag = getLvVignetteFieldUiFlag(vignette, key, v);
    }
    const display =
      key === "nextInspectionDate" ||
      key === "prevInspectionDate" ||
      key === "firstRegistration" ||
      key === "firstRegistrationLatvia" ||
      key === "insuranceValidUntil" ||
      key === "vin" ||
      key.startsWith("coc")
        ? v
        : capitalizeFactValue(v);
    let valueHtml = escapeCsddPdfFieldValue(key, display);
    // 23.12: mērījums no agrākas apskates - blakus tās datums (citādi izskatās pēc pēdējās apskates vērtības).
    const emission = key === "opacityCoefficient" ? topEmissions.smoke : key === "particulateMatter" ? topEmissions.particles : null;
    if (emission && !emission.isLast && emission.date) valueHtml += ` (${escapeHtml(emission.date)})`;
    if (key === "insuranceValidUntil" && flag === "red") {
      valueHtml += ` <span class="pdf-csdd-alert-note">(polise beigusies)</span>`;
    } else if (key === "vin" && flag === "red") {
      valueHtml += ` <span class="pdf-csdd-alert-note">(nesakrīt ar pasūtījuma VIN ${escapeHtml(
        String(opts.orderVin ?? "").trim().toUpperCase(),
      )})</span>`;
    }
    if (
      flag !== "none" &&
      (key === "particulateMatter" ||
        key === "nextInspectionDate" ||
        key === "insuranceValidUntil" ||
        key === "vin" ||
        key === "vehicleType" ||
        key === "grossMassKg" ||
        key === "seatCount")
    ) {
      alertRows.push(buildCsddPdfAlertRowHtml(escapeHtml(label), valueHtml, flag));
    } else {
      kvRows.push({ key, k: label, v: display, vHtml: valueHtml });
    }
  }

  // 24.11 (Nils): vecās kartītes «N īpašnieki Latvijā» vietā - bloks «Īpašnieki un nobraukums».
  const ownerTimelineHtml = form.pdfHideOwnerBlock ? "" : buildCsddOwnerMileageBlockHtml(form, opts.ownerReadings, {
    lang: opts.lang ?? "lv",
    nowMs: opts.nowMs,
    countryRecords: opts.ownerCountryRecords,
    manualVendorBlocks: opts.manualVendorBlocks ?? null,
  });

  const prevBlock = form.prevInspectionBlock;
  const prevInspectionDateDisplay = form.prevInspectionDate.trim()
    ? isoDateToLvDisplay(form.prevInspectionDate)
    : "";
  const prevWarnings = filterCsddInspectionWarnings(form.prevInspectionWarnings);
  // Tas pats kā admin: viena apskate nav divreiz, secība jaunākā augšā.
  const taDisplay = resolveCsddInspectionDisplay(prevBlock, form.technicalInspectionHistory ?? [], form.prevInspectionDate, {
    mileageHistory: form.mileageHistory,
    nextInspectionDateIso: form.nextInspectionDate,
  });
  const hasPrevBlock = taDisplay.showPrevBlock;
  const prevInspectionHtml =
    hasPrevBlock || prevWarnings.length > 0
      ? `<div class="pdf-csdd-ta-section"><p class="pdf-subhead">${escapeHtml(CSDD_PREVIOUS_INSPECTION_TITLE)}</p>${buildPreviousInspectionBlockHtml(prevBlock ?? emptyCsddPreviousInspectionBlock(), prevInspectionDateDisplay, prevWarnings, taDisplay)}</div>`
      : "";

  // 03.12 (Nils, CSDD variants A): tehniskie dati trīs šaurās kolonnās.
  // 03.12 (Nils: «dublēt neko nevajag»): apskates datumi un dūmainība, kas jau ir «Iepriekšējās apskates dati»
  // blokā, tabulā neatkārtojas (vērtība paliek blokā - nekas nepazūd).
  const prevText = prevInspectionHtml.replace(/<[^>]+>/g, " ");
  const kvShown = kvRows.filter(
    (r) => !(CSDD_KV_IN_PREV_BLOCK.has(r.key) && prevText.includes(r.vHtml.replace(/<[^>]+>/g, "").trim())),
  );
  const pairHtml = kvShown.length
    ? `<p class="pdf-csddx-lab pdf-csdd-kv3-lab">${escapeHtml(csddBlokiT("techTitle", opts.lang ?? "lv"))}</p><div class="pdf-csdd-kv3">${kvShown
        .map((r) => `<div><span class="k">${escapeHtml(r.k)}</span><span class="v">${r.vHtml}</span></div>`)
        .join("")}</div>`
    : "";
  const alertsHtml =
    alertRows.length > 0
      ? `<table class="mirror-table mirror-table--csdd"><tbody>${alertRows.join("\n")}</tbody></table>`
      : "";
  const tableHtml = pairHtml || alertsHtml ? `${pairHtml}${alertsHtml}` : "";

  const taRows = taDisplay.historyRows;
  const taWarnings = filterCsddInspectionWarnings(form.technicalInspectionWarnings);
  const taTableHtml =
    taRows.length > 0 || taWarnings.length > 0
      ? `<div class="pdf-csdd-ta-section"><p class="pdf-subhead">${escapeHtml(CSDD_TECHNICAL_INSPECTION_HISTORY_TITLE)}</p>${buildTechnicalInspectionHistoryTableHtml(taRows, taWarnings)}</div>`
      : "";

  const commentHtml = hasComments ? pdfAvotuCommentIsland(commentTrim) : "";
  const photosHtml = buildSourcePhotoGroupsPdfHtml(
    form.photoGroups,
    form.photos,
    photoDataUrls,
    normalizeSourceBlockPhotoGroups,
  );
  if (
    !tableHtml &&
    !blokiOverview &&
    !blokiAfterTable &&
    !blokiBeforeInspections &&
    !ownerTimelineHtml &&
    !prevInspectionHtml &&
    !taTableHtml &&
    !commentHtml &&
    !photosHtml &&
    !sparkHtml
  ) {
    return "";
  }
  const bodyInner = `${blokiOverview}${sparkHtml}${tableHtml}${blokiAfterTable}${ownerTimelineHtml}${blokiBeforeInspections}${prevInspectionHtml}${taTableHtml}${photosHtml}${commentHtml}`;
  return `<div class="pdf-unified-mileage-zone pdf-surface-card ${sourceZoneClass(PDF_SUB_CSDD)}" role="region">${head}<div class="pdf-source-section-body">${bodyInner}</div></div>`;
}

function csddAvotuRawZoneHtml(raw: string, sparkHtml = ""): string {
  const head = sectionHeadBrand(csddSectionIconHtml(), PDF_SUB_CSDD);
  return `<div class="pdf-unified-mileage-zone pdf-surface-card ${sourceZoneClass(PDF_SUB_CSDD)}" role="region">${head}<div class="pdf-source-section-body">${sparkHtml}<pre class="mirror-pre">${escapeHtml(raw.trim())}</pre></div></div>`;
}

/** CSDD - apskates datumi + strukturētie lauki (viena galvenā līmeņa zona, kā NOBRAUKUMA VĒSTURE). */
function buildCsddAvotuSubsection(
  p: ClientReportPayload,
  vis: PdfVisibilitySettings,
  sparkHtml = "",
  photoDataUrls?: Map<string, string>,
  lang: ClientReportLang = "lv",
  ownerReadings?: OwnerMileageReading[],
  mileageRows?: readonly UnifiedMileageRow[],
): string {
  if (!vis.csdd) return "";
  const form = p.csddForm;
  // 25.12: CSDD kritums pēc tās pašas klasifikācijas kā nobraukuma tabula (ievades kļūda nav kritums).
  const bloki = buildCsddBlokiPdfParts(form, vis, lang, Date.now(), {
    rows: mileageRows ?? [],
    overrides: p.odometerAnomalyOverrides ?? null,
  });
  const hasStruct = Boolean(
    form &&
      (csddFormHasRegistryContent(form) ||
        (bloki?.overview ?? "").trim() ||
        (bloki?.afterTable ?? "").trim() ||
        (bloki?.beforeInspections ?? "").trim()),
  );
  const hasRaw = form ? (form.rawUnprocessedData ?? "").trim().length > 0 : p.csdd.trim().length > 0;
  if (!hasStruct && !hasRaw && !sparkHtml) return "";

  if (hasStruct && form) {
    const zoneOpts = { orderVin: p.vin, bloki, ownerReadings, ownerCountryRecords: ownerMileageCountryRecordsFromPayload(p), manualVendorBlocks: p.manualVendorBlocks ?? null, lang };
    const zone = buildCsddAvotuZoneHtml(form, sparkHtml, photoDataUrls, zoneOpts);
    if (zone) return zone;
    if (hasRaw) return csddAvotuRawZoneHtml(p.csdd, sparkHtml);
    if (sparkHtml) return buildCsddAvotuZoneHtml(form, sparkHtml, photoDataUrls, zoneOpts);
    return "";
  }

  if (hasRaw) return csddAvotuRawZoneHtml(p.csdd, sparkHtml);
  if (sparkHtml) {
    const head = sectionHeadBrand(csddSectionIconHtml(), PDF_SUB_CSDD);
    return `<div class="pdf-unified-mileage-zone pdf-surface-card ${sourceZoneClass(PDF_SUB_CSDD)}" role="region">${head}<div class="pdf-source-section-body">${sparkHtml}</div></div>`;
  }
  return "";
}

/** Tirgus dati - HTML ķermenis „Sludinājuma vēsture” apakšsadaļai (bez ārējās kartes). */
function buildTirgusPriceHistoryTableHtml(f: TirgusFormFields): string {
  // 04.12: tā pati rinda (cena, nobraukums, datums) divreiz netiek rādīta.
  const seenRows = new Set<string>();
  const dedupRows = (f.priceHistory ?? []).filter((r) => {
    const key = `${r.price}|${r.mileage}|${r.date}`;
    if (seenRows.has(key)) return false;
    seenRows.add(key);
    return true;
  });
  if (!tirgusPriceHistoryHasRows(dedupRows)) return "";
  // 04.12: secība pēc datuma (jaunākais augšā); bez datuma - sākotnējā relatīvā secība (stabila kārtošana).
  const dateMs = (d: string): number | null => {
    const t = d.trim();
    const m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/) ?? null;
    if (m) return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return iso ? Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])) : null;
  };
  const indexed = dedupRows.map((r, i) => ({ r, i, t: dateMs(r.date) }));
  const allDated = indexed.every((x) => x.t != null);
  const rows = allDated
    ? indexed.sort((a, b) => b.t! - a.t! || a.i - b.i).map((x) => x.r)
    : dedupRows;
  const priceChange = rows[0]!.price - rows[rows.length - 1]!.price;
  const days = parseListedForSaleDays(f.listedForSale);
  // 04.12 (Nils, variants C): visas rindas paliek; rinda, kur cena nemainās pret hronoloģiski
  // iepriekšējo (masīvā nākamo), ir pelēka un zemāka; cenas maiņai - delta žetons savā kolonnā;
  // pie km - sīka starpība pret iepriekšējo rindu (tikai ja > 0).
  const body = rows
    .map((row, i) => {
      const prev = rows[i + 1];
      const same = prev != null && prev.price === row.price;
      const diff = prev != null && !same ? row.price - prev.price : 0;
      const chipLabel = diff !== 0 ? formatAdifyDeltaLabel(diff) : null;
      const chipHtml = chipLabel ? `<span class="pdf-lh-chip">${escapeHtml(chipLabel)}</span>` : "";
      const kmDiff =
        prev != null &&
        row.mileage != null &&
        prev.mileage != null &&
        Number.isFinite(row.mileage) &&
        Number.isFinite(prev.mileage)
          ? row.mileage - prev.mileage
          : 0;
      const kmDiffHtml = kmDiff > 0 ? ` <span class="pdf-lh-km-gap">+${escapeHtml(formatAdifyGroupedNumber(kmDiff))}</span>` : "";
      return `<tr${same ? ' class="pdf-lh-same"' : ""}>
        <td class="pdf-listing-price">${escapeHtml(formatAdifyPriceLabel(row.price))}</td>
        <td class="pdf-lh-dc">${chipHtml}</td>
        <td>${escapeHtml(formatAdifyMileageLabel(row.mileage))}${kmDiffHtml}</td>
        <td>${escapeHtml(row.date)}</td>
      </tr>`;
    })
    .join("\n");
  const duration = days != null ? formatLvDayCount(days) : "-";
  const priceChangeTone =
    priceChange < 0 ? "pdf-stat-tone--down" : priceChange > 0 ? "pdf-stat-tone--up" : "";
  const created = f.listingCreated.trim();
  const createdCountry = f.listingMileageCountry.trim() || (created ? "Latvija" : "");
  const metaBits = created ? [`Izveidots ${created}`, createdCountry].filter(Boolean).join(" · ") : "";
  const metaHtml = metaBits ? `<span class="pdf-lh-meta">${escapeHtml(metaBits)}</span>` : "";
  return `<div class="pdf-listing-price-history pdf-listing-price-history--tirgus">
    <div class="pdf-lh-hd"><p class="pdf-subhead pdf-subhead--boxed">Cenas izmaiņas šajā sludinājumā</p>${metaHtml}</div>
    <table class="pdf-listing-price-history-table pdf-lh-table" role="table">${body}</table>
    <div class="pdf-listing-price-history-foot">
      <span>Cenas izmaiņa: <strong class="${priceChangeTone}">${escapeHtml(formatAdifySignedEur(priceChange))}</strong></span>
      <span>Ilgums tirgū: <strong>${escapeHtml(duration)}</strong></span>
    </div>
  </div>`;
}

function buildTirgusListingHistoryBodyHtml(
  p: ClientReportPayload,
  photoDataUrls?: Map<string, string>,
): string {
  const hasForm = tirgusFormHasContent(p.tirgusForm);
  const hasText = p.tirgus.trim().length > 0;
  if (!hasForm && !hasText) return "";

  const parts: string[] = [];
  if (hasForm && p.tirgusForm) {
    const f = p.tirgusForm;
    const hasHistoryRows = tirgusPriceHistoryHasRows(f.priceHistory);
    const historyHtml = hasHistoryRows ? buildTirgusPriceHistoryTableHtml(f) : "";
    if (historyHtml) parts.push(historyHtml);
    const rows: string[] = [];
    // „Ilgums” jau parādās vēstures kartītes apakšā - rindu atkārto tikai, ja iedegas
    // kritiskais brīdinājums (>200 dienas), jo tad tas nes jaunu informāciju.
    const showListedRow =
      f.listedForSale.trim() &&
      (!hasHistoryRows || shouldShowListedForSaleCriticalBanner(f.listedForSale));
    if (showListedRow) {
      rows.push(
        `<tr><td>${escapeHtml(TIRGUS_LABEL_LISTED)}</td><td>${formatListedForSaleDaysCellHtml(f.listedForSale)}</td></tr>`,
      );
    }
    // „Izveidots” un odometrs jau ir vēstures kartītes virsrakstā un tabulā.
    if (!historyHtml && f.listingCreated.trim()) {
      rows.push(
        `<tr><td>${escapeHtml(TIRGUS_LABEL_CREATED)}</td><td>${escapeHtml(f.listingCreated.trim())}</td></tr>`,
      );
    }
    if (!historyHtml && f.listingMileageOdometer.trim()) {
      const odoBits = [f.listingMileageOdometer.trim(), f.listingMileageCountry.trim() || (f.listingCreated.trim() ? "Latvija" : "")]
        .filter(Boolean)
        .join(" · ");
      rows.push(
        `<tr><td>${escapeHtml(TIRGUS_LABEL_LISTING_ODOMETER)}</td><td>${escapeHtml(odoBits)}</td></tr>`,
      );
    }
    // „Cenas izmaiņa” jau parādās vēstures kartītes apakšā, aprēķināta no tām pašām rindām.
    if (f.priceDrop.trim() && !hasHistoryRows) {
      rows.push(
        `<tr><td>${escapeHtml(TIRGUS_LABEL_PRICE_DROP)}</td><td>${formatTirgusPriceDropCellHtml(f.priceDrop)}</td></tr>`,
      );
    }
    const table =
      rows.length > 0
        ? `<table class="mirror-table"><tbody>${rows.join("\n")}</tbody></table>`
        : "";
    if (table) parts.push(table);
    const photosHtml = buildSourcePhotoGroupsPdfHtml(
      f.photoGroups,
      f.photos,
      photoDataUrls,
      normalizeListingHistoryPhotoGroups,
    );
    if (photosHtml) parts.push(photosHtml);
    const tirgusCommentBox = pdfReportCommentBox(f.comments ?? "");
    if (tirgusCommentBox) parts.push(tirgusCommentBox);
  } else {
    const legacyBox = pdfReportCommentBox(p.tirgus);
    if (legacyBox) parts.push(legacyBox);
  }
  return parts.join("\n");
}

const PDF_AUTO_RECORDS_SERVICE_HISTORY_LABEL = "Servisa vēsture";
const PDF_AUTO_RECORDS_OIL_INTERVAL_LABEL = "Eļļas maiņas intervāli";
/** BEV (Nils 27.11.2026): elektroauto eļļas lauks runā tikai par apkopju intervāliem. */
const PDF_AUTO_RECORDS_SERVICE_INTERVAL_LABEL = "Apkopju intervāli";
const PDF_AUTO_RECORDS_SERVICE_WORKS_LABEL = "Servisa un remontu vēsture";
const PDF_AUTO_RECORDS_PHOTO_APPENDIX_LABEL = "Fotogrāfiju pielikums";

function buildAutoRecordsServiceWorksTableHtml(
  rows: AutoRecordsServiceWorkRow[],
  omitSpan = false,
  extra?: {
    condenseRecords?: boolean;
    extraMileageRows?: AutoRecordsServiceWorkRow[];
    lang?: ClientReportLang;
    countryEvidence?: import("@/lib/vehicle-country-timeline").CountryTimelineEntry[];
    majorMarksForRow?: DealerServiceVisitsPdfOpts["majorMarksForRow"];
    termMake?: DealerServiceVisitsPdfOpts["termMake"];
    termBev?: boolean;
    factsRows?: AutoRecordsServiceWorkRow[];
  },
): string {
  const body = buildDealerServiceVisitsHtml(rows, {
    termMake: extra?.termMake,
    termBev: extra?.termBev,
    factsRows: extra?.factsRows,
    omitSpan,
    condenseRecords: extra?.condenseRecords,
    extraMileageRows: extra?.extraMileageRows,
    lang: extra?.lang,
    countryEvidence: extra?.countryEvidence,
    majorMarksForRow: extra?.majorMarksForRow,
  });
  if (!body) return "";
  const subheadHtml = pdfFieldLabelWithIcon(sectionIconPdfHtml("wrench"), PDF_AUTO_RECORDS_SERVICE_WORKS_LABEL);
  return `<section class="pdf-service-works-zone">${subheadHtml}${body}</section>`;
}

function buildSourcePhotoGroupsPdfHtml(
  photoGroups: { title: string; photos: { id: string }[] }[] | null | undefined,
  legacyPhotos: { id: string }[] | null | undefined,
  dataUrls: Map<string, string> | undefined,
  normalizeGroups: (
    groups: unknown,
    legacy: unknown,
  ) => { title: string; photos: { id: string }[] }[],
  layout: "grid" | "stack" | "appendix" = "grid",
): string {
  if (!dataUrls?.size) return "";

  const groups = normalizeGroups(photoGroups, legacyPhotos);
  if (groups.length === 0) return "";
  let resolvedCount = 0;
  for (const group of groups) {
    for (const ph of group.photos) {
      if (dataUrls.get(ph.id)) resolvedCount += 1;
    }
  }
  if (resolvedCount === 0) return "";

  const sections: string[] = [];
  let photoIndex = 0;
  for (const group of groups) {
    const cells: { src: string; cap: string }[] = [];
    for (const ph of group.photos) {
      const src = dataUrls.get(ph.id);
      if (!src || !src.startsWith("data:image/") || /["<>\s]/.test(src)) continue;
      photoIndex += 1;
      const cap =
        layout === "appendix"
          ? `<figcaption class="pdf-listing-photo-cap">${String(photoIndex).padStart(2, "0")}</figcaption>`
          : "";
      cells.push({ src, cap });
    }
    if (cells.length === 0) continue;
    const useFull = cells.length === 1 || layout === "stack";
    const gridCls = useFull
      ? "pdf-listing-photo-grid pdf-listing-photo-grid--full"
      : layout === "appendix"
        ? "pdf-listing-photo-grid pdf-listing-photo-grid--appendix"
        : "pdf-listing-photo-grid";
    const cellCls =
      layout === "appendix" && !useFull
        ? "pdf-listing-photo-cell pdf-listing-photo-cell--appendix"
        : "pdf-listing-photo-cell";
    const figures = cells.map(
      ({ src, cap }) =>
        `<figure class="${cellCls}"><img class="pdf-listing-photo-img" src="${src}" alt=""/>${cap}</figure>`,
    );
    const titleHtml = group.title.trim()
      ? `<p class="pdf-subhead pdf-subhead--photo"><span class="pdf-subhead__ico" aria-hidden="true">${sectionIconPdfHtml("camera")}</span><span>${escapeHtml(group.title.trim())}</span></p>`
      : "";
    const perRow = useFull ? 1 : 2;
    if (figures.length > perRow) {
      const headFigs = figures.slice(0, perRow);
      const restFigs = figures.slice(perRow);
      sections.push(
        `<section class="pdf-listing-photo-group pdf-photo-group--head"><div class="pdf-keep-head">${titleHtml}<div class="${gridCls}" style="margin-bottom:0">${headFigs.join("")}</div></div></section>`,
      );
      sections.push(
        `<section class="pdf-listing-photo-group pdf-photo-group--cont"><div class="${gridCls}">${restFigs.join("")}</div></section>`,
      );
    } else {
      sections.push(
        `<section class="pdf-listing-photo-group"><div class="pdf-keep-head">${titleHtml}<div class="${gridCls}">${figures.join("")}</div></div></section>`,
      );
    }
  }
  return sections.join("");
}

/** AUTO RECORDS - Outvin dīlera dati PDF; nobraukums tikai vienotajā tabulā; servisa vēsture + komentāri atsevišķi. */
function dealerPdfProductScope(p: ClientReportPayload): DealerProductScopeArgs {
  return {
    checkoutLine: p.checkoutLine,
    amountTotalCents: p.amountTotal,
    pdfReportKind: p.pdfReportKind,
  };
}

/** Jaunākais nobraukuma rādījums no visiem avotiem (sludinājums, CSDD, VIN SCAN, dīleris). */
function latestMileageReading(
  rows: readonly { odometer: string; sortableTime: number }[],
): import("@/lib/oil-change-intervals").OilCurrentReading | null {
  let best: import("@/lib/oil-change-intervals").OilCurrentReading | null = null;
  for (const r of rows) {
    const km = Number((r.odometer ?? "").replace(/\D/g, ""));
    if (!Number.isFinite(km) || km <= 0 || !r.sortableTime) continue;
    if (!best || r.sortableTime > best.dateMs) best = { km, dateMs: r.sortableTime };
  }
  return best;
}

function dealerExtraMileageRows(b: AutoRecordsBlockState): AutoRecordsServiceWorkRow[] {
  return (b.serviceHistory ?? []).map((r) => ({
    date: r.date,
    odometer: r.odometer,
    location: "",
    works: "",
  }));
}

function buildAutoRecordsAvotuSubsection(
  b: AutoRecordsBlockState | null | undefined,
  vis: PdfVisibilitySettings,
  autoRecordsPhotoDataUrls?: Map<string, string>,
  makeModel = "",
  sparkHtml = "",
  productScope?: DealerProductScopeArgs,
  maskDemoVin = false,
  lang: ClientReportLang = "lv",
  dealerMajorWorkOverrides?: import("@/lib/dealer-major-works-override-persist").DealerMajorWorkOverride[] | null,
  countryEvidence?: import("@/lib/vehicle-country-timeline").CountryTimelineEntry[],
  currentMileage?: import("@/lib/oil-change-intervals").OilCurrentReading | null,
  /** Nils 27.11.2026: BEV noteikšanai - CSDD degviela u.c. ārpus dīlera bloka. */
  bevHints?: { fuel?: string | null; engineCode?: string | null },
  /** 27.11: markas logo no VIN, ja nosaukumā ir tikai modelis (citādi «P» monogramma Passat). */
  vin?: string | null,
  /** 28.11: dīlera PDF signālu žetoni vāka kartītē (tukšs - nerāda). */
  heroSignalsHtml = "",
  /**
   * 22.12: dīlera bloks pirms AI tulkojuma. Eļļas maiņas, lielos darbus un vizīšu veidu nosaka no LV teksta -
   * krievu PDF citādi pazuda «Eļļas maiņas intervāli», un garantijas darbs kļuva par «Ремонт».
   */
  factsBlock: AutoRecordsBlockState | null = null,
): string {
  if (!vis.auto_records) return "";
  if ((!b || !autoRecordsBlockHasContent(b)) && !sparkHtml) return "";
  if (!b) {
    const head = sectionHeadBrand(dealerSectionIconHtml(makeModel, vin), PDF_SOURCE_DEALER_TITLE);
    return `<div class="pdf-unified-mileage-zone pdf-surface-card ${sourceZoneClass(SOURCE_BLOCK_LABELS.auto_records)}" role="region">${head}<div class="pdf-source-section-body">${sparkHtml}</div></div>`;
  }

  const fb = factsBlock ?? b;
  const rawBundle = getAutoRecordsOutvinBundle(b);
  // Vienotais modeļa nosaukums (`resolveVehicleDisplayName`) arī tabulā un vākā; pretrunīgā sērija netiek rādīta.
  // 24.11: ražošanas datums nevar būt vēlāks par agrāko dīlera / servisa ierakstu.
  const prodRefs = [...(b.serviceWorks ?? []).map((r) => r.date), ...(b.serviceHistory ?? []).map((r) => r.date)];
  const bundle = { ...rawBundle, vehicleInfo: dealerVehicleInfoForDisplay(rawBundle.vehicleInfo, makeModel, prodRefs) };
  const hasBundleStructured = outvinBundleHasStructuredContent(bundle);
  const bundleInner = hasBundleStructured
    ? buildOutvinBundlePdfInnerHtml(bundle, undefined, { omitEquipment: true, maskDemoVin, lang })
    : "";
  const displayReport = b.outvinReport
    ? { ...b.outvinReport, vehicleInfo: dealerVehicleInfoForDisplay(b.outvinReport.vehicleInfo, makeModel, prodRefs) }
    : b.outvinReport;
  const legacyInner = buildOutvinDealerReportPdfInnerHtml(displayReport, {
    omitEquipment: true,
    maskDemoVin,
    lang,
  });
  const outvinInner = bundleInner.trim() || legacyInner.trim();
  const showEquipment = vis.autoRecordsEquipment !== false;
  const equipmentOpts = { lang, makeModel, highlights: b.equipmentHighlights, translations: b.equipmentTranslations };
  const equipmentHtml = showEquipment
    ? buildOutvinBundleEquipmentPdfHtml(bundle, undefined, equipmentOpts).trim() ||
      buildOutvinDealerEquipmentPdfHtml(b.outvinReport, equipmentOpts).trim()
    : "";
  const dealerFacts = extractDealerFactsFromServiceWorks(
    fb.serviceWorks ?? [],
    b.oneautoIngest?.serviceTimelineOriginal,
  );
  // Nils 09.12 (makets #p3): vizīšu kopsavilkums apvienots ar nobraukuma kartiņu vākā; ja kartiņas nav - vecais režģis.
  let summaryMergedIntoCover = false;
  const coverHtml = buildDealerSectionCoverHtml({
    renderSpan: (info) => {
      const merged = buildDealerVisitSummaryCardHtml(
        fb.serviceWorks ?? [],
        info,
        dealerFacts,
        lang,
        dealerMajorWorkOverrides,
      );
      if (merged) summaryMergedIntoCover = true;
      return merged;
    },
    vehicle: resolveDealerCoverVehicle(bundle.vehicleInfo, displayReport?.vehicleInfo),
    makeModel,
    serviceWorks: fb.serviceWorks ?? [],
    mileageRows: b.serviceHistory ?? [],
    maskDemoVin,
    lang,
    signalsHtml: heroSignalsHtml,
  });
  const hasCover = coverHtml.length > 0;
  const condenseRecords = shouldCondenseDealerPdfRecords(productScope ?? {});
  const serviceWorksTable = buildAutoRecordsServiceWorksTableHtml(b.serviceWorks ?? [], hasCover, {
    condenseRecords,
    extraMileageRows: condenseRecords ? [] : dealerExtraMileageRows(b),
    lang,
    countryEvidence,
    factsRows: fb.serviceWorks ?? [],
    majorMarksForRow: dealerVisitMajorMarker(dealerFacts, dealerMajorWorkOverrides),
    termMake: serviceTermMakeOf({
      ...(toyotaOilHintsFromBlock(b) ?? {}),
      descriptions: [...(toyotaOilHintsFromBlock(b)?.descriptions ?? []), makeModel],
    }),
    termBev: oilBlockIsBev(fb, { fuel: [bevHints?.fuel], engineCodes: [bevHints?.engineCode], models: [makeModel] }),
  });
  const summaryHtml = summaryMergedIntoCover
    ? ""
    : buildDealerVisitSummaryHtml(fb.serviceWorks ?? [], dealerFacts, lang, dealerMajorWorkOverrides);
  const majorHtml = buildDealerMajorWorksHtml(dealerFacts, lang, dealerMajorWorkOverrides);
  const serviceHistoryNotes = (b.serviceHistoryNotes ?? "").trim();
  const serviceHistoryBox = serviceHistoryNotes
    ? pdfReportCommentBox(serviceHistoryNotes, PDF_AUTO_RECORDS_SERVICE_HISTORY_LABEL)
    : "";
  // Nils 26.11.2026: pārsniegts OEM intervāls -> vienmēr piebilde (arī manuāli rediģētam tekstam).
  // Nils 27.11.2026: elektroauto (BEV) - bez eļļas maiņas rindkopām, bez eļļas tabulas.
  const isBev = oilBlockIsBev(fb, {
    fuel: [bevHints?.fuel],
    engineCodes: [bevHints?.engineCode],
    models: [makeModel],
  });
  const oilChangeIntervalNotes = oilIntervalNotesWithRequiredNotes(
    fb,
    (b.oilChangeIntervalNotes ?? "").trim(),
    lang,
    isBev ? { bev: true, engineCode: bevHints?.engineCode } : { nowMs: Date.now() },
  );
  const showOilInterval = vis.autoRecordsOilInterval !== false;
  const oilTableHtml = showOilInterval && !isBev
    ? buildOilChangeIntervalPdfHtml(buildOilIntervalSeriesForBlock(fb, { current: currentMileage ?? null }), {
        // Dīlera datu / Business PDF: tikai fakti, bez ieteikumiem (ieteikumi ir AUDITS).
        omitRecommendation:
          productScope?.pdfReportKind === "dealer" || productScope?.pdfReportKind === "business",
        makeModel,
        // Nils 01.12: «Par apkopes datiem» zem dīlera komentāriem, nevis starp tabulu un komentāru.
        omitCaution: true,
      })
    : "";
  // Nils 02.12: datu avota skaidrojums vienmēr dīlera blokā (ar eļļas tabulu - tās piezīmē, bez - atsevišķi).
  const oilCautionHtml = oilTableHtml
    ? oilClaimCautionHtml({
        omitRecommendation:
          productScope?.pdfReportKind === "dealer" || productScope?.pdfReportKind === "business",
        makeModel,
        includeSourceNote: true,
      })
    : dealerDataSourceNotePdfHtml();
  const oilIntervalBox =
    showOilInterval && oilChangeIntervalNotes
      ? pdfReportCommentBox(
          oilChangeIntervalNotes,
          oilTableHtml ? "" : isBev ? PDF_AUTO_RECORDS_SERVICE_INTERVAL_LABEL : PDF_AUTO_RECORDS_OIL_INTERVAL_LABEL,
        )
      : "";
  const commentBlock = mergePdfChecklistAndComments(b.pdfChecklist, b.comments);
  const hasComments = commentBlock.trim().length > 0;
  const hasOutvin = outvinInner.length > 0;
  const hasEquipment = equipmentHtml.length > 0;
  const hasServiceHistory = serviceHistoryBox.length > 0;
  const hasOilInterval = oilTableHtml.length > 0 || oilIntervalBox.length > 0;
  const photosInner = buildSourcePhotoGroupsPdfHtml(
    b.photoGroups,
    b.photos,
    autoRecordsPhotoDataUrls,
    normalizeAutoRecordsPhotoGroups,
    "appendix",
  );
  const photosHtml = photosInner
    ? `<p class="pdf-subhead">${PDF_AUTO_RECORDS_PHOTO_APPENDIX_LABEL}</p>${photosInner}`
    : "";
  const hasPhotos = photosHtml.length > 0;
  const hasServiceWorks = serviceWorksTable.length > 0;

  if (
    !hasCover &&
    !hasOutvin &&
    !hasEquipment &&
    !hasServiceWorks &&
    !hasServiceHistory &&
    !hasOilInterval &&
    !hasComments &&
    !hasPhotos &&
    !sparkHtml
  ) {
    return "";
  }

  const recordCount = dealerPdfRecordCount(b);
  const head = sectionHeadBrand(
    dealerSectionIconHtml(makeModel, vin),
    PDF_SOURCE_DEALER_TITLE,
    sourceRecordCountBadgeHtml(recordCount),
  );
  const bodyParts: string[] = [];
  if (hasCover) bodyParts.push(coverHtml);
  if (summaryHtml) bodyParts.push(summaryHtml);
  if (majorHtml) bodyParts.push(majorHtml);
  if (sparkHtml && !coverHtml.includes("pdf-dealer-cover-curve")) bodyParts.push(sparkHtml);
  if (hasOutvin) bodyParts.push(`<div class="pdf-outvin-dealer-stack">${outvinInner}</div>`);
  if (hasServiceWorks) bodyParts.push(serviceWorksTable);
  if (hasServiceHistory) bodyParts.push(serviceHistoryBox);
  if (oilTableHtml) bodyParts.push(oilTableHtml);
  if (hasOilInterval && oilIntervalBox) bodyParts.push(oilIntervalBox);
  if (hasComments) bodyParts.push(pdfAvotuCommentIsland(commentBlock));
  // Sistēmas skaidrojums zem visiem dīlera komentāriem (mazs pelēks, bez kartītes - Nils 01.12).
  if (oilCautionHtml) bodyParts.push(oilCautionHtml);
  // Nils 08.12: fotogrāfiju pielikums VIENMĒR pēc visiem dīlera komentāriem (ne starp komentāru blokiem).
  if (hasPhotos) bodyParts.push(photosHtml);
  // Aprīkojums zem komentāra (dīlera PDF kanons).
  if (hasEquipment) bodyParts.push(`<div class="pdf-outvin-dealer-stack">${equipmentHtml}</div>`);
  // 27.11: virsraksts nedrīkst palikt lapas apakšā viens - tas un pirmais bloks ir viena nedalāma grupa
  // (break-after:avoid vien Chromium neievēro, ja pirmais bloks ir nedalāms un nesaiet lapā).
  const [firstPart, ...restParts] = bodyParts;
  const keepHead = `<div class="pdf-keep-head pdf-keep-head--dealer">${head}<div class="pdf-source-section-body">${firstPart ?? ""}</div></div>`;
  const rest = restParts.length > 0 ? `<div class="pdf-source-section-body">${restParts.join("\n")}</div>` : "";
  return `<div class="pdf-unified-mileage-zone pdf-surface-card ${sourceZoneClass(SOURCE_BLOCK_LABELS.auto_records)}" role="region">${keepHead}${rest}</div>`;
}

/** Starptautiskā vēsture - sarkanie karogi un vēsture; specifikācijas netiek dublētas. */
function buildCcVinAvotuSubsection(
  b: CcVinBlockState | null | undefined,
  vis: PdfVisibilitySettings,
  photoDataUrls?: Map<string, string>,
  sparkHtml = "",
  externalPhotoKeys?: ReadonlySet<string>,
  lang: ClientReportLang = "lv",
  isVan = false,
): string {
  if (!vis.cc_vin) return "";
  if ((!b || !ccVinBlockHasContent(b)) && !sparkHtml) return "";
  const tcIds = new Set((b?.thecarapiRecords ?? []).flatMap((record) => record.photos.map((photo) => photo.id)));
  // Izsoles bildes, kas pasūtījuma bilžu grupā saglabātas ar citu id (tā pati saite / saturs), arī pieder izsoles
  // kartītei - citādi tās drukājas vecajā grupas galerijā ārpus kopīgā dizaina.
  const tcKeys = collectPdfPhotoKeys((b?.thecarapiRecords ?? []).map((record) => ({ photos: record.photos })));
  const isTcPhoto = (photo: { id?: string; sourceUrl?: string; contentHash?: string }): boolean =>
    tcIds.has(photo.id ?? "") || [...collectPdfPhotoKeys([{ photos: [photo] }])].some((k) => !k.startsWith("id:") && tcKeys.has(k));
  // 27.11 (WVWZZZ3CZNE054721): tā pati izsoles bilde 10 grupās (katrai atkārtotajai izsolei sava grupa) -
  // bez dublikātu filtra PDF drukāja 190 bildes 19 vietā (12 MB, 13 lapas). Viena bilde = viena reize.
  const groupTcSeen = new Set<string>();
  const groupTcPhotos = (b?.photoGroups ?? []).flatMap((group) =>
    group.photos
      .filter((photo) => !tcIds.has(photo.id) && isTcPhoto(photo))
      .filter((photo) => {
        const keys = [...collectPdfPhotoKeys([{ photos: [photo] }])];
        if (keys.some((k) => groupTcSeen.has(k))) return false;
        for (const k of keys) groupTcSeen.add(k);
        return true;
      })
      .map((photo) => ({ id: photo.id, sourceUrl: photo.sourceUrl ?? "", contentHash: photo.contentHash ?? "", date: "", venue: "", caption: "" })),
  );
  const otherGroups = (b?.photoGroups ?? []).map((group) => ({
    ...group,
    title: checkcarPdfGroupTitle(thecarapiPdfGroupTitle(group.title)),
    photos: group.photos.filter((photo) => !isTcPhoto(photo)),
  }));
  const usedKeys = collectPdfPhotoKeys(otherGroups);
  for (const key of externalPhotoKeys ?? []) usedKeys.add(key);
  const recordPhotos = selectThecarapiPdfPhotos(b?.thecarapiRecords, {
    usedKeys,
    max: THECARAPI_PDF_GALLERY_MAX,
  }).filter((photo) => photoDataUrls?.has(photo.id));
  // Ierakstā esošā bilde bez datiem → tās pašas bildes kopija no bilžu grupas (ja tai ir dati).
  const haveKeys = collectPdfPhotoKeys([{ photos: recordPhotos }]);
  const tcPhotos = [
    ...recordPhotos,
    ...groupTcPhotos.filter((photo) => photoDataUrls?.has(photo.id) && ![...collectPdfPhotoKeys([{ photos: [photo] }])].some((k) => !k.startsWith("id:") && haveKeys.has(k))),
  ].slice(0, THECARAPI_PDF_GALLERY_MAX);
  // Izsoļu bildes - kopīgās izsoles kartītes galerijā (tas pats dizains kā «Izsoļu arhīva» PDF).
  const inner = b && ccVinBlockHasContent(b) ? buildCcVinPdfInnerHtml(b, { photos: tcPhotos, dataUrls: photoDataUrls, vin: "", lang, isVan }) : "";
  const tcPhotoIds = new Set([...tcIds, ...groupTcPhotos.map((photo) => photo.id)]);
  const legacyPhotos = (b?.photos ?? []).filter((photo) => !tcPhotoIds.has(photo.id));
  const photosHtml = b ? buildSourcePhotoGroupsPdfHtml(otherGroups, legacyPhotos, photoDataUrls, normalizeCcVinPhotoGroups) : "";
  const comments = (b?.comments ?? "").trim();
  if (!inner && !photosHtml && !comments && !sparkHtml) return "";
  const head = sectionHeadBrand(
    sectionIconPdfHtml("globe"),
    CC_VIN_PDF_TITLE,
    sourceRecordCountBadgeHtml(b ? countCcVinPdfVisibleRecords(b) : 0),
  );
  const bodyParts = [sparkHtml, inner, photosHtml, comments ? pdfAvotuCommentIsland(comments) : ""].filter(
    Boolean,
  );
  // 04.12 (lints): sadaļa tikai ar virsrakstu (visi ieraksti paslēpti / tukši) netiek drukāta.
  if (!pdfHtmlHasVisibleContent(bodyParts.join(""))) return "";
  return `<div class="pdf-unified-mileage-zone pdf-surface-card ${sourceZoneClass(CC_VIN_PDF_SOURCE_LABEL)}" role="region">${head}<div class="pdf-source-section-body">${bodyParts.join("\n")}</div></div>`;
}

function buildAsvAvotuSubsection(
  b: AsvBlockState | null | undefined,
  vis: PdfVisibilitySettings,
  photoDataUrls?: Map<string, string>,
  sparkHtml = "",
  lang: ClientReportLang = "lv",
): string {
  if (!vis.asv) return "";
  if ((!b || !asvBlockHasContent(b)) && !sparkHtml) return "";
  const inner = b && asvBlockHasContent(b) ? buildAsvPdfInnerHtml(b, lang) : "";
  const photosHtml = b
    ? buildSourcePhotoGroupsPdfHtml(b.photoGroups, b.photos, photoDataUrls, normalizeAsvPhotoGroups)
    : "";
  const comments = (b?.comments ?? "").trim();
  if (!inner && !photosHtml && !comments && !sparkHtml) return "";
  const head = sectionHeadBrand(
    sectionIconPdfHtml("flag"),
    ASV_PDF_TITLE,
    sourceRecordCountBadgeHtml(b ? countAsvRecords(b) : 0),
  );
  const bodyParts = [sparkHtml, inner, photosHtml, comments ? pdfAvotuCommentIsland(comments) : ""].filter(
    Boolean,
  );
  return `<div class="pdf-unified-mileage-zone pdf-surface-card ${sourceZoneClass(ASV_PDF_SOURCE_LABEL)}" role="region">${head}<div class="pdf-source-section-body">${bodyParts.join("\n")}</div></div>`;
}

/** Trešās puses avots - komentāri + reģistru īsie fakti (īpašnieki, statuss, piezīmes). */
function buildVendorAvotuSubsection(
  b: ClientManualVendorBlockPdf,
  vis: PdfVisibilitySettings,
  sparkHtml = "",
  photoDataUrls?: Map<string, string>,
): string {
  const L = SOURCE_BLOCK_LABELS;
  if (b.title === L.autodna && !vis.autodna) return "";
  if (b.title === L.carvertical && !vis.carvertical) return "";
  // CARFAX nav vendor sadaļa - to būvē `buildCarfaxAvotuSubsection`.
  if (b.title === L.carfax) return "";
  if (b.title === L.tjekbil && !vis.tjekbil) return "";
  if (b.title === L.mnt_ee && !vis.mnt_ee) return "";
  if (b.title === L.lkf_ee && !vis.lkf_ee) return "";
  if (b.title === L.carinfo && !vis.carinfo) return "";
  if (b.title === L.traficom_fi && !vis.traficom_fi) return "";
  const omitOwners = b.title === L.carinfo;
  // Igaunijas reģistru teksti vecajos melnrakstos var būt netulkoti - tulko drukāšanas brīdī.
  const etText = (v: string | undefined) => {
    const t = (v ?? "").trim();
    return b.title === L.mnt_ee || b.title === L.lkf_ee
      ? t.split("\n").map((line) => translateTextLv(line, "et") || line).join("\n")
      : t;
  };
  const commentBlock = mergePdfChecklistAndComments(b.pdfChecklist, etText(b.comments));
  const owners = omitOwners ? "" : stripRegistryPersonNames(etText(b.ownersSummary));
  const status = stripRegistryPersonNames(etText(b.statusRecords));
  const notes = stripRegistryPersonNames(etText(b.autoNotes));
  const hasComments = commentBlock.trim().length > 0;
  const photosHtml = buildSourcePhotoGroupsPdfHtml(
    b.photoGroups,
    b.photos,
    photoDataUrls,
    normalizeSourceBlockPhotoGroups,
  );
  const factsHtml = buildPdfFactCardHtml(
    collectRegistryFactCardRows({
      ownersSummary: owners,
      statusRecords: status,
      autoNotes: notes,
    }),
    "Transportlīdzekļa informācija",
    b.title === L.traficom_fi ? { columns: 1 } : undefined,
  );
  const searchesHtml = b.title === L.autodna ? buildAutodnaPreviousSearchesPdfHtml(b.previousSearches ?? []) : "";
  if (!hasComments && !factsHtml && !photosHtml && !sparkHtml && !searchesHtml) return "";
  const head = sectionHeadBrand(
    vendorSectionIconHtml(b.title),
    b.title,
    sourceRecordCountBadgeHtml(b.mileageRows.length + b.incidentRows.length),
  );
  const bodyParts: string[] = [];
  if (sparkHtml) bodyParts.push(sparkHtml);
  if (factsHtml) bodyParts.push(factsHtml);
  if (searchesHtml) bodyParts.push(searchesHtml);
  if (photosHtml) bodyParts.push(photosHtml);
  if (hasComments) bodyParts.push(pdfAvotuCommentIsland(commentBlock));
  const body = `<div class="pdf-source-section-body">${bodyParts.join("\n")}</div>`;
  return `<div class="pdf-unified-mileage-zone pdf-surface-card ${sourceZoneClass(b.title)}" role="region">${head}${body}</div>`;
}

function carfaxPdfTableHtml(head: string[], rows: string[][], extraClass = ""): string {
  if (rows.length === 0) return "";
  const th = head.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join("");
  const body = rows.map((r) => `<tr class="pdf-mileage-history-row">${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("");
  return `<div class="pdf-mileage-history-table-wrap"><table class="pdf-mileage-history-table pdf-carfax-table${extraClass ? ` ${extraClass}` : ""}" role="table"><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table></div>`;
}

/**
 * CARFAX - patstāvīga avota sadaļa (Nila norādījums 25.11): oriģinālais logo, ātrā pārbaude, bojājumi ar zonām
 * (tās pašas kartītes / siluets kā CarVertical negadījumiem), nobraukums, vēsture, īpašnieki, tehniskie dati.
 * Ja payload nav `carfaxBlock` (vecs PDF ceļš), sadaļa tiek būvēta no CARFAX ieraksta kopējo tabulu sarakstā.
 */
function buildCarfaxAvotuSubsection(
  p: ClientReportPayload,
  vis: PdfVisibilitySettings,
  sparkHtml = "",
  photoDataUrls?: Map<string, string>,
): string {
  if (!vis.carfax) return "";
  const entry = getVendorPdfBlock(p, SOURCE_BLOCK_LABELS.carfax);
  const c = p.carfaxBlock ?? null;
  if (!c && !entry) return "";
  const report = c?.report ?? null;
  const mileageRows = c?.mileageRows ?? entry?.mileageRows ?? [];
  const incidentRows = c?.incidentRows ?? entry?.incidentRows ?? [];
  const damageDetails = c?.damageDetails ?? entry?.damageDetails ?? [];
  const timeline = c?.timeline ?? entry?.vehicleHistoryTimeline ?? [];
  const comments = (c?.comments ?? entry?.comments ?? "").trim();
  const facts = report
    ? carfaxPdfFactTexts(report)
    : { ownersSummary: entry?.ownersSummary ?? "", statusRecords: entry?.statusRecords ?? "", autoNotes: entry?.autoNotes ?? "" };

  const parts: string[] = [];
  if (sparkHtml) parts.push(sparkHtml);

  const quick = buildPdfFactCardHtml(
    collectRegistryFactCardRows({ statusRecords: facts.statusRecords }),
    "Ātrā pārbaude",
    { cards: true },
  );
  if (quick) parts.push(quick);

  // Bojājumi - tās pašas negadījumu kartītes (siluets, zonas, grupas, summa) kā CarVertical; avots «CARFAX».
  const pseudo: ClientManualVendorBlockPdf = {
    title: SOURCE_BLOCK_LABELS.carfax,
    mileageRows: [],
    incidentRows,
    comments: "",
    ...(damageDetails.length > 0 ? { damageDetails } : {}),
  };
  const agg = aggregateUnifiedIncidents(
    collectUnifiedIncidentRows({ manualVendorBlocks: [pseudo] }),
    collectUnifiedIncidentDamageDetails([pseudo]),
  );
  const damagesCard = buildIncidentClustersCardHtml(agg);
  if (damagesCard) {
    parts.push(`<p class="pdf-subhead">Bojājumi</p><div class="pdf-carfax-damages">${damagesCard}</div>`);
  } else if (report?.noDamageReported) {
    parts.push(`<p class="pdf-subhead">Bojājumi</p><p class="pdf-ltab-izzi-status">CARFAX bojājumus nav saņēmis</p>`);
  }

  const mileage = carfaxPdfTableHtml(
    ["Datums", "Odometrs (km)", "Valsts"],
    sortAutoRecordsDescending(mileageRows.filter(autoRecordsRowHasData)).map((r) => [
      escapeHtml(formatAutoRecordsDateForOutput(r.date) || "-"),
      `<span class="tabular">${escapeHtml(formatPdfOdometerDisplay(r.odometer) || "-")}</span>`,
      r.country.trim() ? buildPdfCountryFlagCellHtml(r.country) : "-",
    ]),
    "pdf-carfax-table--mileage",
  );
  if (mileage) parts.push(`<p class="pdf-subhead">Nobraukums</p>${mileage}`);

  const history = carfaxPdfTableHtml(
    ["Datums", "Notikums", "Odometrs (km)", "Valsts"],
    timeline
      .filter((r) => r.date.trim() || r.description.trim())
      .map((r) => [
        escapeHtml(r.date.trim() || "-"),
        escapeHtml(stripRegistryPersonNames(r.description.trim()) || "-"),
        r.odometer?.trim() ? `<span class="tabular">${escapeHtml(formatPdfOdometerDisplay(r.odometer))}</span>` : "",
        r.country.trim() ? buildPdfCountryFlagCellHtml(r.country) : "",
      ]),
    "pdf-carfax-table--history",
  );
  if (history) parts.push(`<p class="pdf-subhead">Vēsture</p>${history}`);

  const ownersAndNotes = buildPdfFactCardHtml(
    collectRegistryFactCardRows({ ownersSummary: stripRegistryPersonNames(facts.ownersSummary), autoNotes: facts.autoNotes }),
    "Īpašnieki un piezīmes",
  );
  if (ownersAndNotes) parts.push(ownersAndNotes);

  if (report) {
    const seen = new Set<string>();
    const techRows = [...report.vehicle, ...report.technical]
      .filter((t) => t.label.trim() && t.value.trim() && !isPdfEmptyPlaceholder(t.value) && !carfaxTechValueIsEmpty(t.value))
      .filter((t) => (seen.has(t.label) ? false : (seen.add(t.label), true)))
      .map((t) => ({ k: t.label, v: t.value }));
    const tech = buildPdfFactCardHtml(techRows, "Tehniskie dati");
    if (tech) parts.push(tech);
  }

  const photosHtml = buildSourcePhotoGroupsPdfHtml(
    c?.photoGroups ?? entry?.photoGroups,
    c?.photos ?? entry?.photos,
    photoDataUrls,
    normalizeSourceBlockPhotoGroups,
  );
  if (photosHtml) parts.push(photosHtml);
  if (comments) parts.push(pdfAvotuCommentIsland(comments));

  const hasData = parts.some((x) => x !== sparkHtml);
  if (!hasData && !sparkHtml) return "";
  const head = sectionHeadBrand(
    vendorSectionIconHtml(SOURCE_BLOCK_LABELS.carfax),
    SOURCE_BLOCK_LABELS.carfax,
    sourceRecordCountBadgeHtml(mileageRows.length + incidentRows.length),
  );
  const body = `<div class="pdf-source-section-body">${parts.join("\n")}</div>`;
  return `<div class="pdf-unified-mileage-zone pdf-surface-card pdf-carfax-zone ${sourceZoneClass(SOURCE_BLOCK_LABELS.carfax)}" role="region">${head}${body}</div>`;
}

function buildLtabCertificateHtml(cert: NonNullable<ClientManualLtabBlockPdf["certificate"]>): string {
  // Makets 04.12 (variants A): meta rinda, kartītes, tabula, lomu piezīme, avota kājene.
  const claims = (cert.claims ?? []).filter(ltabCertificateClaimHasData);
  const issuedDate = cert.issuedAt.trim().split(/\s+/)[0] ?? "";
  const meta = issuedDate ? `<p class="pdf-ltab-meta">${escapeHtml(`LTAB izziņa uz ${issuedDate}`)}</p>` : "";

  const cards: string[] = [];
  // 18.12 (Nils): CSDD stila kartītes ar līniju ikonu (kopīgā .pdf-bigcard).
  const card = (k: string, v: string, sub = "") =>
    `<div class="pdf-ltab-stat ${pdfBigcardClass("ok")}">${pdfBigcardIconHtml(k === "Apdrošināts" ? "octa" : pdfBigcardIconForLabel(k))}<div class="pdf-ltab-stat__k pdf-bigcard__lab">${escapeHtml(k)}</div><div class="pdf-ltab-stat__v">${escapeHtml(v)}</div>${
      sub ? `<div class="pdf-ltab-stat__s">${escapeHtml(sub)}</div>` : ""
    }</div>`;
  // Izziņas „Negadījumu skaits” ir LTAB oficiālais skaits - tas paliek arī tad, ja kādai rindai nav summas.
  const declaredCount = Number.parseInt(cert.accidentCount.trim(), 10);
  const accidentCount = Number.isFinite(declaredCount) && declaredCount > 0 ? declaredCount : claims.length;
  const noClaims = claims.length === 0 && ltabCertificateIsNoClaims(cert);
  if (accidentCount > 0) {
    cards.push(card("Negadījumi", String(accidentCount)));
    const totalCents = sumLtabCertificateAmountCents(claims);
    if (totalCents > 0) cards.push(card("Zaudējumu summa", formatLtabCentsAsEur(totalCents)));
  }
  const period = ltabCertificateInsuredPeriod(cert);
  if (period) cards.push(card("Apdrošināts", formatLtabInsuredDuration(period), `Kopš ${period.since}`));
  const stats = cards.length
    ? `<div class="pdf-ltab-stats pdf-ltab-stats--${Math.min(cards.length, 3)}">${cards.join("")}</div>`
    : "";
  const status = noClaims ? `<p class="pdf-ltab-izzi-status">${escapeHtml(LTAB_PDF_NO_CLAIMS_LV)}</p>` : "";

  let table = "";
  let notes = "";
  let writeOff = "";
  if (claims.length > 0) {
    const roles = new Set<string>();
    const body = claims
      .map((row) => {
        const role = ltabClaimRole(row.status);
        roles.add(role);
        const amt = formatLtabCertificateAmountEur(row.amount) || row.amount.trim() || "-";
        const label =
          role === "victim"
            ? LTAB_PDF_ROLE_VICTIM_LV
            : role === "guilty"
              ? LTAB_PDF_ROLE_GUILTY_LV
              : row.status.trim() || "-";
        const chip = `<span class="pdf-ltab-chip${role === "guilty" ? " pdf-ltab-chip--dark" : ""}">${escapeHtml(label)}</span>`;
        return `<tr><td>${escapeHtml(row.date.trim() || "-")}</td><td>${chip}</td><td class="pdf-ltab-tbl__amt">${escapeHtml(amt)}</td></tr>`;
      })
      .join("");
    table = `<table class="pdf-ltab-tbl" role="table"><tr><th>Datums</th><th>Loma</th><th class="pdf-ltab-tbl__r">Summa</th></tr>${body}</table>`;
    const noteRows: string[] = [];
    if (roles.has("victim")) {
      noteRows.push(`<div><b>${LTAB_PDF_ROLE_VICTIM_LV}</b> - <span>${escapeHtml(LTAB_PDF_ROLE_NOTE_VICTIM_LV)}</span></div>`);
    }
    if (roles.has("guilty")) {
      noteRows.push(`<div><b>${LTAB_PDF_ROLE_GUILTY_LV}</b> - <span>${escapeHtml(LTAB_PDF_ROLE_NOTE_GUILTY_LV)}</span></div>`);
    }
    if (noteRows.length) notes = `<div class="pdf-ltab-remarks">${noteRows.join("")}</div>`;
    // „Norakstāms” rādām tikai kā reālu faktu (statuss rindā), nevis kā standarta tabulas galviņas frāzi.
    if (roles.has("writeOff")) writeOff = `<p class="pdf-ltab-izzi-line">${escapeHtml(LTAB_PDF_WRITE_OFF_LV)}</p>`;
  }
  // «Avots:» tulko statiskā vārdnīca atsevišķi; pārējā frāze - lv-terms (citādi jaukts mezgls tiek atcelts).
  const footer = `<p class="pdf-ltab-izzi-footer"><span>Avots:</span> ${escapeHtml(LTAB_PDF_SOURCE_NOTE_LV.replace(/^Avots:\s*/, ""))}</p>`;
  return `<div class="pdf-ltab-cert">${meta}${status}${stats}${table}${notes}${writeOff}${footer}</div>`;
}

function buildLtabAvotuSubsection(
  b: ClientManualLtabBlockPdf | null | undefined,
  vis: PdfVisibilitySettings,
  sparkHtml = "",
  photoDataUrls?: Map<string, string>,
): string {
  if (!vis.ltab) return "";
  if (!b && !sparkHtml) return "";
  const hasComments = Boolean(b?.comments.trim());
  const certHtml =
    b && ltabCertificateHasContent(b.certificate) ? buildLtabCertificateHtml(b.certificate!) : "";
  const photosHtml = b
    ? buildSourcePhotoGroupsPdfHtml(b.photoGroups, b.photos, photoDataUrls, normalizeSourceBlockPhotoGroups)
    : "";
  const statusNote = !certHtml ? (b?.statusNote ?? "").trim() : "";
  const statusHtml = statusNote
    ? `<div class="pdf-ltab-izzi pdf-ltab-izzi--muted"><p class="pdf-ltab-izzi-status">${escapeHtml(statusNote)}</p></div>`
    : "";
  if (!hasComments && !certHtml && !photosHtml && !sparkHtml && !statusHtml) return "";
  const head = sectionHeadBrand(
    ltabSectionIconHtml(),
    SOURCE_BLOCK_LABELS.ltab,
    sourceRecordCountBadgeHtml(b ? b.rows.filter(ltabRowHasData).length : 0),
  );
  const inner = [sparkHtml, certHtml, statusHtml, photosHtml, hasComments && b ? pdfAvotuCommentIsland(b.comments) : ""]
    .filter(Boolean)
    .join("");
  const body = `<div class="pdf-source-section-body">${inner}</div>`;
  return `<div class="pdf-unified-mileage-zone pdf-surface-card ${sourceZoneClass(SOURCE_BLOCK_LABELS.ltab)}" role="region">${head}${body}</div>`;
}

/**
 * Sludinājuma analīze - patstāvīgs bloks: vispirms „Sludinājuma vēsture” (tirgus dati), tad pārējās apakšsadaļas.
 */
function buildListingAnalysisPhotosPdfHtml(
  photoGroups: { title: string; photos: { id: string }[] }[] | null | undefined,
  legacyPhotos: { id: string }[] | null | undefined,
  dataUrls: Map<string, string> | undefined,
): string {
  return buildSourcePhotoGroupsPdfHtml(
    photoGroups,
    legacyPhotos,
    dataUrls,
    normalizeListingAnalysisPhotoGroups,
  );
}

/** 31.12 (Nils): pārdevēja iesniegtie ieraksti - pelēka tabula ar atrunu, zem tās secinājumi. */
function buildSellerRecordsPdfHtml(b: ListingAnalysisBlockState): string {
  const rows = (b.sellerRecords ?? []).filter(sellerRecordRowHasData);
  const noteBox = pdfReportCommentBox(b.sellerRecordsNote ?? "");
  if (rows.length === 0 && !noteBox) return "";
  const time = (d: string) => parseMileageDateForSort(d.trim());
  const body = [...rows]
    .sort((x, y) => time(y.date) - time(x.date))
    .map((r) => {
      const km = r.odometer.trim() ? `${escapeHtml(formatPdfOdometerDisplay(r.odometer))} km` : "-";
      const country = r.country.trim() ? buildPdfCountryFlagCellHtml(r.country) : "-";
      return `<tr><td class="tabular pdf-seller-c-date">${escapeHtml(r.date.trim() || "-")}</td><td class="tabular pdf-seller-c-km">${km}</td><td class="pdf-seller-c-flag">${country}</td><td>${escapeHtml(r.works.trim() || "-")}</td></tr>`;
    })
    .join("");
  const table = rows.length
    ? `<table class="pdf-seller-table"><thead><tr><th scope="col">Datums</th><th scope="col" class="pdf-seller-c-km">Nobraukums</th><th scope="col">Valsts</th><th scope="col">Darbi</th></tr></thead><tbody>${body}</tbody></table>`
    : "";
  return `<div class="pdf-seller-records"><p class="pdf-seller-note">${escapeHtml(SELLER_RECORDS_NOTE_LV)}</p>${table}</div>${noteBox}`;
}

function buildListingAnalysisPriorityHtml(
  p: ClientReportPayload,
  vis: PdfVisibilitySettings,
  listingAnalysisPhotoDataUrls?: Map<string, string>,
  sourceBlockPhotoDataUrls?: Map<string, string>,
): string {
  if (!vis.sludinajums) return "";
  const tirgusBody = buildTirgusListingHistoryBodyHtml(p, sourceBlockPhotoDataUrls);
  const b = p.listingAnalysis;
  const hasListingFields = Boolean(b && listingAnalysisHasContent(b));

  const inner: string[] = [];
  if (tirgusBody) {
    inner.push(pdfFieldLabelWithIcon(sectionIconPdfHtml("history"), LISTING_HISTORY_SUBSECTION_TITLE));
    inner.push(`<div class="pdf-listing-analysis-chunk pdf-listing-history-frame">${tirgusBody}</div>`);
  }
  if (b && hasListingFields) {
    const L = LISTING_ANALYSIS_SUBSECTIONS;
    const cat = (title: string, text: string) => {
      const box = pdfReportCommentBox(text);
      if (!box) return;
      inner.push(pdfFieldLabelWithIcon(pdfListingAnalysisFieldIconHtml(title), title));
      inner.push(box);
    };
    cat(L.sellerPortrait, b.sellerPortrait);
    const photosHtml = buildListingAnalysisPhotosPdfHtml(b.photoGroups, b.photos, listingAnalysisPhotoDataUrls);
    const photoCommentBox = pdfReportCommentBox(b.photoAnalysis);
    if (photoCommentBox || photosHtml) {
      inner.push(pdfFieldLabelWithIcon(pdfListingAnalysisFieldIconHtml(L.photoAnalysis), L.photoAnalysis));
      if (photoCommentBox) inner.push(photoCommentBox);
      if (photosHtml) inner.push(photosHtml);
    }
    const seller = buildSellerRecordsPdfHtml(b);
    if (seller) {
      inner.push(pdfFieldLabelWithIcon(sectionIconPdfHtml("history"), L.sellerRecords));
      inner.push(seller);
    }
  }
  if (inner.length === 0) return "";
  const parts: string[] = [];
  parts.push(`<div class="pdf-unified-mileage-zone pdf-surface-card pdf-listing-analysis-root ${listingSourceZoneClass(p.listingUrl)}" role="region">`);
  parts.push(sectionHeadBrand(listingAnalysisSectionIconHtml(p.listingUrl), PDF_SECTION_LISTING_ANALYSIS));
  parts.push(`<div class="pdf-source-section-body pdf-listing-analysis-stack">${inner.join("\n")}</div>`);
  parts.push(`</div>`);
  return parts.join("\n");
}

/** Citi avoti - tīri komentāri (nobraukums un negadījumi ir vienotajās tabulās augšā). */
function buildCitiAvotiAvotuSubsection(
  p: ClientReportPayload,
  vis: PdfVisibilitySettings,
  sparkHtml = "",
  photoDataUrls?: Map<string, string>,
): string {
  if (!vis.citi_avoti) return "";
  const b = p.citiAvoti;
  if (!b?.sections?.length && !sparkHtml) return "";
  const islands: string[] = [];
  const total = b?.sections?.length ?? 0;
  for (const [i, section] of (b?.sections ?? []).entries()) {
    const comments = section.comments.trim();
    const photosHtml = buildSourcePhotoGroupsPdfHtml(
      section.photoGroups,
      section.photos,
      photoDataUrls,
      normalizeSourceBlockPhotoGroups,
    );
    if (!comments && !photosHtml) continue;
    const subheadLabel = section.label?.trim() || (total > 1 ? `Avots ${i + 1}` : "");
    // 18.12 (Urus): sludinājuma teksts pirms tā bildēm - citādi teksts nonāca tikai aiz vairākām foto lapām.
    const body = `${comments ? pdfAvotuCommentIsland(comments) : ""}${photosHtml}`;
    islands.push(subheadLabel ? `<p class="pdf-subhead">${escapeHtml(subheadLabel)}</p>${body}` : body);
  }
  if (islands.length === 0 && !sparkHtml) return "";
  // 04.12 (lints): tikai apakšvirsraksts bez satura (tukšas bilžu grupas / komentārs) - sadaļu nedrukā.
  if (!pdfHtmlHasVisibleContent(`${sparkHtml}${islands.join("").replace(/<p class="pdf-subhead">[\s\S]*?<\/p>/g, "")}`)) return "";
  const citiRecords = (b?.sections ?? []).reduce(
    (sum, s) =>
      sum +
      (s.serviceHistory ?? []).filter(autoRecordsRowHasData).length +
      (s.incidents ?? []).filter(ltabRowHasData).length,
    0,
  );
  const head = sectionHeadBrand(
    sectionIconPdfHtml("layers"),
    SOURCE_BLOCK_LABELS.citi_avoti,
    sourceRecordCountBadgeHtml(citiRecords),
  );
  const body = `<div class="pdf-source-section-body">${sparkHtml}${islands.join("\n")}</div>`;
  return `<div class="pdf-unified-mileage-zone pdf-surface-card pdf-citi-avoti-plain ${sourceZoneClass(SOURCE_BLOCK_LABELS.citi_avoti)}" role="region">${head}${body}</div>`;
}

/**
 * Avotu apakšsadaļas (PDF): katra patstāvīga pilna platuma zona - CSDD, AutoDNA, CarVertical, utt.
 * Nav kopējā „Avotu bloki“ mātes sadaļas.
 */
function buildAvotuDatiSectionHtml(
  p: ClientReportPayload,
  vis: PdfVisibilitySettings,
  autoRecordsPhotoDataUrls?: Map<string, string>,
  ccVinPhotoDataUrls?: Map<string, string>,
  asvPhotoDataUrls?: Map<string, string>,
  sourceBlockPhotoDataUrls?: Map<string, string>,
  lang: ClientReportLang = "lv",
  opts: {
    /** Nobraukuma mini-grafikiem - kuri avoti skaitās (EXTRA: dīleris + izvēlētie). */
    sparkVis?: PdfVisibilitySettings;
    /** EXTRA: sadaļas secība/atlase pēc atslēgām un vispārīgs virsraksts katrai. */
    extra?: { keys: readonly DealerExtraSourceKey[]; lang: ClientReportLang };
  } = {},
): string {
  const sparkCtx = collectPdfMileageSparkContext(p, opts.sparkVis ?? vis);
  const spark = (key: MileagePdfSourceKey) => sourceMileageSparkHtml(sparkCtx, key);

  const csdd = buildCsddAvotuSubsection(
    p,
    vis,
    spark("csdd"),
    sourceBlockPhotoDataUrls,
    lang,
    ownerMileageReadingsFromUnifiedRows(collectOwnerMileageRows(p)),
    sparkCtx.rows,
  );
  const ltab = buildLtabAvotuSubsection(p.manualLtabBlock, vis, spark("ltab"), sourceBlockPhotoDataUrls);
  const citiAvoti = buildCitiAvotiAvotuSubsection(p, vis, spark("cits"), sourceBlockPhotoDataUrls);

  const vendors = p.manualVendorBlocks ?? [];
  const byTitle = new Map(vendors.map((b) => [b.title, b]));
  const vendorHtml = (title: string) => {
    const b = byTitle.get(title);
    return b
      ? buildVendorAvotuSubsection(b, vis, spark(mileageSourceLabelToPdfKey(title)), sourceBlockPhotoDataUrls)
      : "";
  };
  const autodna = vendorHtml(SOURCE_BLOCK_LABELS.autodna);
  const carvertical = vendorHtml(SOURCE_BLOCK_LABELS.carvertical);
  // CARFAX - sava sadaļa ar savām tabulām (ne AutoDNA / CarVertical sadaļa).
  const carfax = buildCarfaxAvotuSubsection(p, vis, spark(mileageSourceLabelToPdfKey(SOURCE_BLOCK_LABELS.carfax)), sourceBlockPhotoDataUrls);
  const autoRecords = buildAutoRecordsAvotuSubsection(
    resolvedDealerBlock(p),
    { ...vis, auto_records: dealerPdfVisible(p, vis) },
    autoRecordsPhotoDataUrls,
    reportVehicleMakeHint(p),
    spark("dealer"),
    dealerPdfProductScope(p),
    p.isDemo === true,
    lang,
    p.dealerMajorWorkOverrides,
    countryEvidenceFromRows(sparkCtx.rows),
    latestMileageReading(sparkCtx.rows),
    { fuel: p.csddForm?.fuelType ?? null },
    p.vin ?? null,
    opts.extra ? "" : buildDealerSignalsHeroChipsHtml(p, lang),
    p.factsSource ? resolvedDealerBlock(p.factsSource) : null,
  );
  const ccVin = buildCcVinAvotuSubsection(
    p.ccVinBlock ?? null,
    vis,
    ccVinPhotoDataUrls,
    // Nils 27.11: viena punkta grafiks izsoļu sadaļā nav informatīvs - nerāda.
    sourceMileageSparkHtml(sparkCtx, "intl", 2),
    collectPdfPhotoKeys([
      ...(p.autoRecordsBlock?.photoGroups ?? []),
      ...(p.asvBlock?.photoGroups ?? []),
      ...(p.listingAnalysis?.photoGroups ?? []),
      ...(p.manualVendorBlocks ?? []).flatMap((block) => block.photoGroups ?? []),
      ...(p.citiAvoti?.sections ?? []).flatMap((section) => section.photoGroups ?? []),
    ]),
    lang,
    payloadIsVan(p),
  );
  const asv = buildAsvAvotuSubsection(p.asvBlock ?? null, vis, asvPhotoDataUrls, spark("asv"), lang);
  const tjekbil = vendorHtml(SOURCE_BLOCK_LABELS.tjekbil);
  const mntEe = vendorHtml(SOURCE_BLOCK_LABELS.mnt_ee);
  const lkfEe = vendorHtml(SOURCE_BLOCK_LABELS.lkf_ee);
  const carinfo = vendorHtml(SOURCE_BLOCK_LABELS.carinfo);
  const traficomFi = vendorHtml(SOURCE_BLOCK_LABELS.traficom_fi);

  if (opts.extra) {
    const byKey: Record<DealerExtraSourceKey, string> = {
      csdd,
      autodna,
      carvertical,
      carfax,
      ltab,
      cc_vin: ccVin,
      tjekbil,
      mnt_ee: mntEe,
      lkf_ee: lkfEe,
      carinfo,
      traficom_fi: traficomFi,
      finnik: vis.finnik ? vendorHtml(SOURCE_BLOCK_LABELS.finnik) : "",
      asv,
      citi_avoti: citiAvoti,
    };
    const extraLang = opts.extra.lang;
    return opts.extra.keys
      .map((k) =>
        byKey[k]
          ? genericizeSectionHead(byKey[k], sectionIconPdfHtml(DEALER_EXTRA_PDF_ICONS[k]), DEALER_EXTRA_PDF_TITLES[k][extraLang])
          : "",
      )
      .filter(Boolean)
      .join("\n");
  }

  const stack = [
    csdd,
    autodna,
    carvertical,
    carfax,
    autoRecords,
    ccVin,
    asv,
    tjekbil,
    mntEe,
    lkfEe,
    carinfo,
    traficomFi,
    ltab,
    citiAvoti,
  ].filter(Boolean);
  if (stack.length === 0) return "";
  return stack.join("\n");
}

function buildExpertPdfSectionHtml(icon: string, title: string, html: string): string {
  // PROVIN atskaitē nekad nav IRISS zīmoga („Inspected by IRISS”) - arī vecajos melnrakstos.
  const body = adminRichHtmlToPdfSafeHtml(stripIrissBrandStamp(html), { keepParagraphBreaks: true }).trim();
  if (!body) return "";
  const boxes = buildPdfCommentBoxes(body);
  if (!boxes.first) return "";
  const head = sectionHeadBrand(icon, title);
  return `<div class="pdf-page-flow-chunk pdf-unified-mileage-zone pdf-surface-card pdf-listing-analysis-root pdf-expert-section" role="region"><div class="pdf-keep-head">${head}${boxes.first}</div>${boxes.rest}</div>`;
}

/** Eksperta sadaļas - trīs nenumurēti bloki, bez „Approved by IRISS” apvalka. */
function buildApprovedByIrissHtml(p: ClientReportPayload, vis: PdfVisibilitySettings): string {
  const techHtml = vis.irissTechnicalRisks ? (p.tehniskoRiskuAnalize ?? "").trim() : "";
  const irissHtml = vis.irissSummary ? (p.iriss ?? "").trim() : "";
  // C33 (Business audits 23.11): Business / dīlera datu atskaitē nav ieteikumu - «Ieteikumi klātienes apskatei»
  // (arī statiskais krāsas biezuma bloks) tur nedrukājas.
  // 28.11 (Nils): arī dīlera datu pasūtījumam, kura PDF ģenerēts kā pilnā atskaite - bez ieteikumiem.
  const dataOnly =
    isBusinessBrandReport(p) ||
    isDealerOnlyReport(p) ||
    p.checkoutLine === "business" ||
    isDealerDataOnlyProduct(dealerPdfProductScope(p));
  const planHtml =
    vis.irissInspection && !dataOnly ? applyPaintGaugeStaticBlock((p.apskatesPlāns ?? "").trim()) : "";
  return [
    techHtml ? buildExpertPdfSectionHtml(sectionIconPdfHtml("wrench"), PDF_IRISS_SECTION_TECHNICAL_RISKS, techHtml) : "",
    planHtml ? buildExpertPdfSectionHtml(sectionIconPdfHtml("car"), PDF_IRISS_SECTION_INSPECTION, planHtml) : "",
    irissHtml ? buildExpertPdfSectionHtml(sectionIconPdfHtml("fileSearch"), PDF_IRISS_SECTION_SUMMARY, irissHtml) : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function reportFontGuardScript(): string {
  return `<script>
(function(){
  function loadInter(){
    if(!document.fonts||!document.fonts.load) return Promise.resolve();
    return Promise.all([
      document.fonts.load("400 12px Inter"),
      document.fonts.load("600 12px Inter"),
      document.fonts.load("700 12px Inter")
    ]);
  }
  function initLifeCardMore(){
    var blocks=document.querySelectorAll(".pdf-life-card__body");
    for(var i=0;i<blocks.length;i++){
      (function(wrap){
        if(wrap.getAttribute("data-more-ready")) return;
        var text=wrap.querySelector(".pdf-life-card__body-text");
        var btn=wrap.querySelector(".pdf-life-card__more");
        if(!text||!btn) return;
        wrap.setAttribute("data-more-ready","1");
        if(text.scrollHeight>text.clientHeight+1){
          btn.hidden=false;
          btn.addEventListener("click",function(){
            var open=wrap.classList.toggle("is-expanded");
            btn.setAttribute("aria-expanded",open?"true":"false");
          });
        }
      })(blocks[i]);
    }
  }
  ${pdfTop6FitScriptBody()}
  var ready=loadInter().catch(function(){}).then(function(){
    try{provinFitTop6();}catch(e){}
  });
  window.__provinReportReady=ready;
  ready.then(function(){
    document.documentElement.setAttribute("data-provin-fonts","ready");
    initLifeCardMore();
  });
  if(document.readyState==="loading"){
    document.addEventListener("DOMContentLoaded",initLifeCardMore);
  }else{
    initLifeCardMore();
  }
})();
</script>`;
}

/**
 * Priekšskatījums ekrānā = A4 lapa (Nils 25.11, iPhone): saturs 186 mm kā PDF (210 mm - 2 × 12 mm malas),
 * telefonā viewport 794 px, ko Safari mērogo uz ekrāna platumu - izkārtojums identisks PDF, nekas nepārplūst.
 * Drukā (`@media print`) nemainās nekas.
 */
export const CLIENT_REPORT_A4_VIEWPORT_META = '<meta name="viewport" content="width=794"/>';
export const CLIENT_REPORT_SCREEN_A4_CSS = `
      @media screen{
        body.provin-report-doc{width:210mm;max-width:none;padding:10mm 12mm;margin:0 auto;}
      }
`;

/** Admin iframe priekšskatam - pilns PDF drukas CSS (izolēts iframe). */
export function getClientReportPrintCss(): string {
  return clientReportPrintCss();
}

function clientReportPageChromeCss(running?: {
  header?: string;
  footer?: string;
  lang?: ClientReportLang;
  footerNote?: string;
}): string {
  return clientReportRunningPageCss(running);
}

/** Avotu krāsas vienā vietā: punkti + sadaļu augšmalas akcents. */
function sourceDotColorCss(): string {
  return MILEAGE_PDF_SOURCE_LEGEND_ORDER.map((k) => {
    const hex = MILEAGE_PDF_SOURCE_COLOR[k];
    const wash = PDF_SOURCE_WASH[k];
    return `      .pdf-src-dot--${k}{background:${hex};}\n      .provin-report-doc .pdf-src-zone--${k}{border-top-color:${hex};background:linear-gradient(180deg,${wash} 0%,#fff 42%)!important;}`;
  }).join("\n");
}

function clientReportPrintCss(running?: {
  header?: string;
  footer?: string;
  lang?: ClientReportLang;
  footerNote?: string;
}): string {
  return `
${clientReportPageChromeCss(running)}
      :root{
        --pdf-radius-outer:12px;
        --pdf-radius-inner:8px;
        --pdf-line:#E9EDF3;
        --pdf-line-soft:#F1F5F9;
        --pdf-shadow:0 1px 3px rgba(15,23,42,.06);
        --pdf-pad-outer:16px 18px;
        --pdf-pad-inner:12px 14px;
        ${PDF_TIGHT_GAP_CSS_ROOT}
        --pdf-fs-sec:13px;
        --pdf-fs-base:11.5px;
        --pdf-fs-table:10.5px;
        --pdf-fs-label:9.5px;
        --pdf-fs-fine:8.5px;
        --pdf-gap-row:3px;
        --pdf-ink:#0f172a;
        --pdf-ink-muted:#64748b;
        --pdf-comment-bg:#F7F9FB;
        --pdf-comment-line:#E3E8EF;
        --pdf-comment-edge:#C6DAF6;
      }
      *{box-sizing:border-box;}
      html,body,.provin-report-doc{font-family:Inter,sans-serif!important;}
      .provin-report-doc .pdf-vin,.provin-report-doc code,.provin-report-doc kbd,.provin-report-doc samp,.provin-report-doc tt{
        font-family:Inter,sans-serif!important;font-variant-numeric:normal!important;
      }
      .provin-report-doc .pdf-vin{background:transparent!important;padding:0!important;}
      body{
        font-size:12px;
        line-height:1.62;
        max-width:190mm;
        margin:0 auto;
        padding:10mm 12mm;
        color:#0f172a;
        background:#fff!important;
        -webkit-font-smoothing:antialiased;
      }
      .provin-report-doc .pdf-v1-panel--clean,
      .provin-report-doc .pdf-summary-tile,
      .provin-report-doc .pdf-doc-footer{
        break-inside:avoid;
        page-break-inside:avoid;
        -webkit-column-break-inside:avoid;
      }
      .provin-report-doc .pdf-page-flow-chunk{
        break-inside:auto;
        page-break-inside:auto;
        -webkit-column-break-inside:auto;
      }
      .provin-report-doc .pdf-unified-mileage-zone__body,
      .provin-report-doc .pdf-unified-incidents-zone__body{
        display:block;
        width:100%;
      }
      .provin-report-doc .pdf-unified-mileage-zone__body > * + *,
      .provin-report-doc .pdf-unified-incidents-zone__body > * + *,
      .provin-report-doc .pdf-source-section-body > * + *{
        margin-top:var(--pdf-gap-block);
      }
      .provin-report-doc .pdf-source-count-note--mileage + .pdf-report-comment-note{
        margin-top:1em;
      }
      .provin-report-doc .pdf-report-comment-note{margin-top:var(--pdf-gap-block);}
      .sheet{background:#fff;padding:0;}
      .pdf-sec-head,.pdf-subhead,.pdf-life-year,.pdf-svc-year,.pdf-csdd-ta-year-heading,.pdf-incident-dmg__lab{
        break-after:avoid;page-break-after:avoid;
      }
      .pdf-sec-head,.pdf-keep-head{break-inside:avoid;page-break-inside:avoid;}
      .pdf-keep-head--dealer + .pdf-source-section-body{margin-top:var(--pdf-gap-block);}
      .pdf-sec-head + .pdf-unified-mileage-zone__body > :first-child,
      .pdf-sec-head + .pdf-unified-incidents-zone__body > :first-child,
      .pdf-sec-head + .pdf-source-section-body > :first-child,
      .pdf-life-year + .pdf-life-item,
      .pdf-life-year + .pdf-life-break,
      .pdf-svc-year + .pdf-svc-visit,
      .pdf-subhead + .pdf-v1-kv-pair,
      .pdf-subhead + .pdf-v1-kv,
      .pdf-subhead + .pdf-dealer-vehicle-kv{
        break-before:avoid;page-break-before:avoid;
      }
      .pdf-sec-head{display:flex;align-items:center;gap:10px;margin:0 0 14px;}
      .pdf-sec-head--nobar{margin-top:0;}
      .pdf-sec-head .pdf-ico{color:${PDF_BRAND_BLUE_HEX};width:16px;height:16px;flex-shrink:0;}
      h2.pdf-sec{
        font-size:var(--pdf-fs-sec);font-weight:700;margin:0;flex:1;color:#0f172a;letter-spacing:0.08em;line-height:1.3;
        padding:0;border:0;text-transform:uppercase;
      }
      h2.pdf-sec--nobar{border-left:none;padding-left:0;}
      h3.pdf-sub{font-size:0.75rem;font-weight:700;margin:var(--pdf-gap-heading) 0 8px;color:#000;text-transform:uppercase;letter-spacing:0.05em;}
      h3.pdf-sub:first-child{margin-top:0;}
      .pdf-subhead-ico{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;}
      .pdf-subhead-ico .pdf-ico{width:14px;height:14px;}
      h3.pdf-sub.pdf-sub--with-ico{margin:0;border-left:none;padding:0;}
      .pdf-sec-head--brand{
        align-items:center;gap:10px;margin:0 0 16px;padding-bottom:10px;
        border-bottom:1px solid var(--pdf-line);
      }
      .pdf-life-list{margin:0;padding:0;list-style:none;}
      .pdf-life-year{
        display:block;margin:8px 0 6px;padding:5px 12px;border-radius:10px;border:1px solid #E3E8EF;
        /* 18.12 (Nils, 3A): gada josla un kartītes galva vienā neitrālā gradienta saimē. */
        background:linear-gradient(180deg,#EDF1F6 0%,#F5F7FA 60%,#FAFBFC 100%);
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-life-list > li:first-child.pdf-life-year{margin-top:0;}
      .pdf-life-year__num{
        display:block;font-size:13px;font-weight:700;color:#0f172a;letter-spacing:0.04em;line-height:1.3;
        font-variant-numeric:tabular-nums;
      }
      .pdf-life-item,
      .pdf-life-break{
        display:grid;grid-template-columns:78px 18px minmax(0,1fr);gap:0 12px;
        align-items:stretch;margin:0;
      }
      .pdf-life-rail{
        position:relative;display:block;align-self:stretch;justify-self:center;width:1px;
        background:#D5DBE4;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-life-item{break-inside:avoid;page-break-inside:avoid;}
      /* 18.12 (Nils «nav nocentrēts»): datums, aplītis un kartītes saturs vertikāli centrēti. */
      .pdf-life-dot{
        position:absolute;left:50%;top:50%;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;
        border-radius:999px;background:#fff;border:2px solid #93C5FD;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      /* 18.12 (Nils, 3A): parastie aplīši pelēki un mazāki; bojājumu aplīši (oranžs/bordo) paliek kā bija. */
      .pdf-life-item:not(.pdf-life-item--warn):not(.pdf-life-item--alert):not(.pdf-life-item--incident):not(.pdf-life-item--incident-warn):not(.pdf-life-item--flag) .pdf-life-dot{
        width:7px;height:7px;margin:-3.5px 0 0 -3.5px;border:1.5px solid #B8C1CD;
      }
      .pdf-life-item--warn .pdf-life-dot{border-color:#B45309;}
      /* 18.12 (Nils): bojājums līdz 1 000 € - oranžs #B45309, virs un odometra pretruna - bordo #8A1C1C. */
      .pdf-life-item--alert .pdf-life-dot,
      .pdf-life-item--incident .pdf-life-dot{
        background:#8A1C1C;border-color:#8A1C1C;
      }
      .pdf-life-item--incident-warn .pdf-life-dot{background:#B45309;border-color:#B45309;}
      /* 18.12 (Nils, V1): brīdinājuma kartīte kā lielās kartītes - maigs gradients tonī, 1 px rāmis tonī, ikona tonī. */
      .pdf-life-card.pdf-life-card--alert{background:linear-gradient(180deg,#F8EAE8 0%,#FCF5F4 40%,#fff 78%);border-color:rgba(138,28,28,.42);}
      .pdf-life-card.pdf-life-card--warn{background:linear-gradient(180deg,#FBF0E4 0%,#FDF8F2 40%,#fff 78%);border-color:rgba(180,83,9,.42);}
      .pdf-life-card.pdf-life-card--sale{background:linear-gradient(180deg,#EDF1F6 0%,#F7F9FB 40%,#fff 78%);}
      .pdf-life-ico--line{width:15px;height:15px;color:#8A1C1C;}
      .pdf-life-card--warn .pdf-life-ico--line{color:#B45309;}
      .pdf-line-ico{display:block;width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;}
      .pdf-life-item--flag.pdf-life-item--warn .pdf-life-dot{background:#B45309;border-color:#B45309;}
      /* Tonētās kartītēs summa/km/cena bez balta fona un rāmja - teksts tieši uz kartītes (Nils 18.12). */
      .pdf-life-card--alert .pdf-life-km,.pdf-life-card--warn .pdf-life-km,.pdf-life-card--sale .pdf-life-km{
        background:none!important;border:0!important;
      }
      .pdf-life-card--alert .pdf-data-alert-ico,.pdf-life-card--warn .pdf-data-alert-ico{display:none!important;}
      .pdf-life-card--alert .pdf-life-kms,.pdf-life-card--warn .pdf-life-kms,.pdf-life-kms--row{flex-direction:row!important;align-items:baseline!important;gap:2px!important;}
      .pdf-life-km--drop,.pdf-life-km--price{color:#0f172a;}
      .pdf-life-km--muted,.pdf-life-card--alert .pdf-life-kms > .pdf-life-km:not(.pdf-life-km--loss),.pdf-life-card--warn .pdf-life-kms > .pdf-life-km:not(.pdf-life-km--loss){font-weight:500!important;color:#64748b!important;}
      .pdf-life-item--alert .pdf-life-date,
      .pdf-life-item--incident .pdf-life-date,
      .pdf-life-item--incident .pdf-life-card__kind,
      .pdf-life-card--alert .pdf-life-card__kind{
        color:#0f172a;
      }
      .pdf-life-item--alert .pdf-num-warn-digits{color:#0f172a!important;font-weight:700;}
      .pdf-life-date{
        align-self:center;padding:6px 0;font-size:var(--pdf-fs-base);font-weight:600;color:#0f172a;white-space:nowrap;
        font-variant-numeric:tabular-nums;line-height:1.3;text-align:right;
      }
      .pdf-life-card{
        align-self:center;margin:4px 0;padding:8px 12px;border:1px solid #E9EDF3;border-radius:10px;background:#fff;
        min-width:0;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-life-card__grid{
        display:grid;grid-template-columns:minmax(7.5rem,10rem) minmax(0,1fr) auto;
        gap:6px 14px;align-items:center;
      }
      .pdf-life-card__kind{
        margin:0;display:flex;align-items:center;gap:8px;font-size:var(--pdf-fs-base);font-weight:700;color:#0f172a;line-height:1.3;
      }
      .pdf-life-ico{display:inline-flex;color:#64748b;flex-shrink:0;}
      .pdf-life-ico .pdf-ico{width:14px;height:14px;}
      .pdf-life-ico--brand .pdf-ico--brand-logo{width:${BRAND_LOGO_PDF_LIFE_PX}px;height:${BRAND_LOGO_PDF_LIFE_PX}px;object-fit:contain;display:block;}
      .pdf-life-card__fact{min-width:0;}
      .pdf-life-card__sub{margin:0;font-size:var(--pdf-fs-table);color:#475569;line-height:1.4;}
      .pdf-life-card__body{margin:6px 0 0;min-width:0;width:100%;}
      .pdf-life-card__body-text{
        margin:0;font-size:11px;color:#64748b;line-height:1.4;
        display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden;
      }
      .pdf-life-card__body.is-expanded .pdf-life-card__body-text{
        -webkit-line-clamp:unset;line-clamp:unset;overflow:visible;
      }
      .pdf-life-card__more{
        margin:4px 0 0;padding:0;border:0;background:none;color:#0f172a;
        font:inherit;font-size:11px;font-weight:650;cursor:pointer;
      }
      @media print{
        .pdf-life-card__body-text{
          -webkit-line-clamp:unset!important;line-clamp:unset!important;overflow:visible!important;
          font-size:10px;color:#64748b;
        }
        .pdf-life-card__more{display:none!important;}
      }
      .pdf-life-price-delta{margin-left:0.35em;font-weight:700;font-variant-numeric:tabular-nums;}
      .pdf-life-price-delta--up{color:#0f172a;}
      .pdf-life-price-delta--down{color:#0f172a;}
      .pdf-life-ta{margin:0;font-size:var(--pdf-fs-table);font-weight:650;line-height:1.35;}
      .pdf-life-ta--ok{color:#0f172a;}
      .pdf-life-ta--warn{color:#0f172a;}
      /* 03.12 (Nils): bez krāsainiem burtiem - statuss ar punktu. */
      .pdf-life-ta--ok::before,.pdf-life-ta--warn::before{content:"";display:inline-block;width:6px;height:6px;border-radius:999px;margin-right:6px;vertical-align:1px;
        background:#2E9D5A;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
      .pdf-life-ta--warn::before{background:#B45309;}
      /* 03.12 (Nils, lēmums A): datu trūkums bez riska - neitrāli pelēks; sarkans tikai nobraukuma kritumam. */
      /* 04.12 (Nils): trūkstoša vērtība kā parasta vērtība, bez fona čipa. */
      .pdf-svc-km--nodata,.pdf-svc-empty--nodata{background:#F9F0EF;border-radius:4px;padding:0 5px;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;}
      .pdf-life-meta{
        margin:3px 0 0;display:flex;align-items:center;flex-wrap:wrap;gap:8px;
        font-size:11px;color:#64748b;line-height:1.3;min-width:0;
      }
      .pdf-life-country{display:inline-flex;align-items:center;gap:6px;white-space:nowrap;}
      .pdf-life-country-note{font-style:italic;color:#94a3b8;white-space:normal;}
      .pdf-life-meta .pdf-country-flag{font-size:13px;line-height:1;}
      /* 18.12 (Nils «dažādi izmēri»): visi labās puses skaitļi (km, €, starpība) - viens izmērs, svars un fonts. */
      .pdf-life-km{
        flex:none;padding:3px 8px;border-radius:6px;background:#F1F5F9;
        font-family:Inter,sans-serif;font-size:11.5px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:0;line-height:1.3;color:#0f172a;white-space:nowrap;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-life-km--loss{background:#F1F5F9;}
      .pdf-life-kms{display:flex;flex-direction:column;align-items:flex-end;gap:4px;}
      .pdf-life-km--loss,
      .pdf-life-km--loss .pdf-num-warn,
      .pdf-life-km--loss .pdf-num-warn-digits{
        color:#0f172a!important;font-weight:700!important;font-size:11.5px!important;line-height:1.3!important;
      }
      .pdf-life-meta-km{color:#64748b;font-variant-numeric:tabular-nums;white-space:nowrap;}
      .pdf-life-meta-km::before{content:"·";margin-right:6px;color:#94a3b8;}
      .pdf-life-km--loss .pdf-warn-tri-ico{width:15px!important;height:15px!important;}
      .pdf-life-srcs{
        display:inline-flex;align-items:center;align-content:center;
        gap:4px;flex-wrap:wrap;line-height:1;
      }
      .pdf-life-card--import{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:14px 16px;}
      .pdf-life-imp__note{margin:0;font-size:var(--pdf-fs-table);font-weight:500;color:#64748b;line-height:1.3;}
      .pdf-life-imp{
        margin:0;display:flex;align-items:center;justify-content:center;gap:12px;
        font-size:var(--pdf-fs-base);font-weight:650;color:#0f172a;line-height:1.3;
      }
      .pdf-life-imp__side{display:inline-flex;align-items:center;gap:8px;}
      .pdf-life-imp__side .pdf-country-flag{font-size:22px;line-height:1;}
      .pdf-life-imp__arrow{font-size:16px;font-weight:700;color:#94a3b8;line-height:1;}
      .pdf-life-break{
        padding:10px 0 12px;
        break-inside:avoid;page-break-inside:avoid;
      }
      .pdf-life-break .pdf-life-rail{grid-column:2;}
      .pdf-life-rail--dash{
        background:none!important;width:0;border-left:1px dashed #C9D1DC;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-life-break__chip{
        grid-column:3;justify-self:center;
        display:flex;flex-direction:column;align-items:center;gap:5px;
        max-width:100%;padding:2px 0;
      }
      .pdf-life-break--gap .pdf-life-break__chip{color:#64748b;}
      .pdf-life-break__lead{
        display:flex;align-items:center;justify-content:center;gap:8px;
      }
      .pdf-life-break__title{
        font-size:var(--pdf-fs-base);font-weight:700;line-height:1.3;text-align:center;
        white-space:nowrap;
      }
      .pdf-lifecycle-zone .pdf-src-legend{
        margin-top:14px;padding-top:12px;border-top:1px solid var(--pdf-line);
      }
      .pdf-summary-identity{margin:0 0 14px;}
      .pdf-summary-identity__model{
        margin:0;font-size:22px;font-weight:750;letter-spacing:-0.03em;line-height:1.15;color:#0f172a;
      }
      .pdf-summary-identity__vin{
        margin:6px 0 0;font-size:16px;font-weight:700;letter-spacing:0.06em;line-height:1.2;color:#0f172a;
      }
      .pdf-summary-tiles{
        display:grid;grid-template-columns:1fr 1fr;gap:8px 10px;margin:0;padding:0;list-style:none;
      }
      .pdf-summary-tile{
        padding:12px 14px;border:1px solid var(--pdf-line);border-radius:10px;background:#fff;min-width:0;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-summary-tile__label{
        display:flex;align-items:center;gap:7px;margin:0;font-size:var(--pdf-fs-label);font-weight:600;
        color:#86868b;letter-spacing:0.06em;text-transform:uppercase;line-height:1.3;
      }
      .pdf-summary-tile__label::before{
        content:"";width:7px;height:7px;border-radius:999px;background:#cbd5e1;flex-shrink:0;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-summary-tile--ok .pdf-summary-tile__label::before{background:#16a34a;}
      .pdf-summary-tile--warn .pdf-summary-tile__label::before{background:#B45309;}
      .pdf-summary-tile--alert .pdf-summary-tile__label::before{background:#8A1C1C;}
      .pdf-summary-tile--ok,
      .pdf-summary-tile--warn,
      .pdf-summary-tile--alert{background:#fff;}
      .pdf-summary-tile--alert .pdf-summary-tile__value{color:#0f172a;}
      .pdf-summary-tile__value{
        margin:6px 0 0;font-size:15px;font-weight:700;color:#0f172a;line-height:1.2;letter-spacing:-0.01em;
      }
      .pdf-summary-tile__note{margin:4px 0 0;font-size:var(--pdf-fs-table);color:#64748b;line-height:1.4;}
      .pdf-summary-tile__sep{
        display:inline-block;width:1px;height:0.75em;margin:0 0.7em;background:#94a3b8;vertical-align:0.14em;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      /* Gara teksta kartīte (manuālie ieraksti) - abas kolonnas, teksts vērtības vietā. */
      .pdf-summary-tile--wide{grid-column:1 / -1;}
      .pdf-summary-tile--wide .pdf-summary-tile__note{
        margin-top:6px;font-size:var(--pdf-fs-base);color:#3f4750;
      }
      .pdf-sources-checked-label{margin:18px 0 8px;}
      .pdf-sources-checked-grid{margin:0;padding:0;list-style:none;}
      .pdf-sources-checked-item{
        display:flex;align-items:center;gap:9px;padding:5px 0;border-bottom:1px solid var(--pdf-line-soft);
        font-size:var(--pdf-fs-base);line-height:1.35;
      }
      .pdf-sources-checked-item:last-child{border-bottom:none;}
      .pdf-sources-checked-name{flex:1;color:#0f172a;font-weight:500;}
      .pdf-sources-checked-count{color:#86868b;white-space:nowrap;font-size:var(--pdf-fs-table);}
      .pdf-src-count-badge{
        flex-shrink:0;padding:3px 9px;border-radius:999px;background:#F1F5F9;color:#475569;
        font-size:var(--pdf-fs-label);font-weight:600;letter-spacing:0.01em;line-height:1.3;white-space:nowrap;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-src-count-badge--ok{background:#F1F5F9;color:#334155;}
      .provin-report-doc .pdf-src-zone{border-top:2px solid #94a3b8;}
      .pdf-sec-ico-wrap,
      .pdf-v1-panel-ico-wrap{
        display:inline-flex;align-items:center;justify-content:center;color:${PDF_BRAND_BLUE_HEX};flex-shrink:0;
        width:26px;height:26px;border-radius:999px;background:rgba(0,97,210,0.1);
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-sec-ico-wrap .pdf-ico{width:16px;height:16px;}
      .pdf-sec-brand-mark{
        display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;
        width:${BRAND_LOGO_PDF_SECTION_SLOT_PX}px;height:${BRAND_LOGO_PDF_SECTION_SLOT_PX}px;
      }
      .pdf-sec-brand-mark .pdf-ico--brand-logo{width:${BRAND_LOGO_PDF_SECTION_PX}px;height:${BRAND_LOGO_PDF_SECTION_PX}px;object-fit:contain;display:block;transform:scale(1.12);transform-origin:center;}
      .pdf-source-section-body{width:100%;margin:0;padding:0;}
      .pdf-ltab-izzi{
        margin:0;padding:12px 14px;border:1px solid var(--pdf-line);
        border-radius:10px;background:#fff;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-ltab-izzi .pdf-ltab-loss-history{margin:12px 0 0;}
      /* 18.12: izziņas statuss un meta nepaliek lapas apakšā atrauti no kartītēm. */
      .pdf-ltab-meta,.pdf-ltab-izzi-status{break-after:avoid;page-break-after:avoid;}
      .pdf-ltab-cert{margin:0;}
      .pdf-ltab-meta{margin:0 0 12px;font-size:var(--pdf-fs-table);color:#64748b;font-weight:500;}
      .pdf-ltab-stats{display:grid;gap:8px;margin:0 0 12px;}
      .pdf-ltab-stats--1{grid-template-columns:1fr;}
      .pdf-ltab-stats--2{grid-template-columns:repeat(2,1fr);}
      .pdf-ltab-stats--3{grid-template-columns:repeat(3,1fr);}
      .pdf-ltab-stat{padding:11px 12px 10px;}
      .pdf-ltab-stat__v{margin-top:5px;font-size:15px;font-weight:800;line-height:1.25;font-variant-numeric:tabular-nums;color:var(--pdf-ink);}
      .pdf-ltab-stat__s{margin-top:4px;font-size:var(--pdf-fs-table);font-weight:500;line-height:1.35;color:#64748b;}
      .pdf-ltab-tbl{width:100%;border-collapse:separate;border-spacing:0;font-size:var(--pdf-fs-table);border:1px solid var(--pdf-line);border-radius:var(--pdf-radius-inner);overflow:hidden;}
      .pdf-ltab-tbl th{padding:8px 12px;text-align:left;font-size:var(--pdf-fs-label);font-weight:600;color:#86868b;letter-spacing:0.07em;text-transform:uppercase;background:#F7F9FC;border-bottom:1px solid var(--pdf-line-soft);}
      .pdf-ltab-tbl td{padding:8px 12px;border-bottom:1px solid var(--pdf-line-soft);font-variant-numeric:tabular-nums;font-weight:500;}
      .pdf-ltab-tbl tr:last-child td{border-bottom:0;}
      .pdf-ltab-tbl .pdf-ltab-tbl__r,.pdf-ltab-tbl td.pdf-ltab-tbl__amt{text-align:right;}
      .pdf-ltab-tbl td.pdf-ltab-tbl__amt{font-weight:700;}
      .pdf-ltab-chip{display:inline-block;padding:2px 9px;border-radius:999px;background:#F1F5F9;color:#475569;font-size:var(--pdf-fs-label);font-weight:600;line-height:1.4;white-space:nowrap;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
      .pdf-ltab-chip--dark{background:#334155;color:#fff;}
      .pdf-ltab-remarks{margin:12px 0 0;padding:8px 12px;background:#F7F9FC;border-radius:var(--pdf-radius-inner);font-size:var(--pdf-fs-table);color:#475569;line-height:1.5;}
      .pdf-ltab-remarks div+div{margin-top:4px;}
      .pdf-ltab-remarks b{color:var(--pdf-ink);font-weight:600;}
      .pdf-ltab-izzi-line{margin:0 0 4px;font-size:var(--pdf-fs-base);line-height:1.5;color:#0f172a;}
      .pdf-ltab-izzi-status{margin:0 0 8px;font-size:var(--pdf-fs-base);line-height:1.45;font-weight:600;color:#334155;}
      .pdf-ltab-izzi--muted .pdf-ltab-izzi-status{margin:0;font-weight:500;color:#64748b;}
      .pdf-ltab-izzi-footer{margin:12px 0 0;font-size:9px;line-height:1.4;color:#94a3b8;}
      ${AUTODNA_PREVIOUS_SEARCHES_PDF_CSS}
      /* Viens apakšvirsrakstu stils visās sadaļās (CSDD, dīleris, LTAB, sludinājums, foto). */
      .pdf-subhead{
        display:flex;align-items:center;gap:7px;margin:var(--pdf-gap-heading) 0 8px;
        font-size:var(--pdf-fs-label);font-weight:600;color:#86868b;
        letter-spacing:0.07em;text-transform:uppercase;line-height:1.3;
      }
      .pdf-source-section-body > .pdf-subhead:first-child:not(.pdf-subhead--boxed),
      .pdf-outvin-dealer-stack > .pdf-subhead:first-child:not(.pdf-subhead--boxed){margin-top:0;}
      .pdf-source-section-body > * + .pdf-subhead,
      .pdf-outvin-dealer-stack > * + .pdf-subhead,
      .pdf-listing-analysis-stack > * + .pdf-subhead{margin-top:var(--pdf-gap-heading);}
      .pdf-subhead--flush{margin-top:0;}
      .pdf-subhead__ico{flex-shrink:0;line-height:0;color:#94a3b8;}
      .pdf-subhead__ico .pdf-ico{width:13px;height:13px;}
      .pdf-listing-analysis-stack{width:100%;}
      .pdf-listing-analysis-chunk{
        margin:0 0 16px;padding:8px 0;background:#fff;border-bottom:1px solid #f1f5f9;
      }
      .pdf-listing-analysis-stack > .pdf-report-comment-note{margin:0 0 var(--pdf-gap-block);}
      .pdf-listing-analysis-stack > .pdf-subhead + .pdf-report-comment-note{margin-top:0;}
      .pdf-listing-photo-grid{
        display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 8px;
      }
      .pdf-listing-photo-grid--full{grid-template-columns:1fr;gap:12px;}
      .pdf-listing-photo-grid--appendix{grid-template-columns:1fr 1fr;gap:10px;}
      .pdf-listing-photo-group{
        margin:0 0 22px;padding:12px 12px 14px;
        border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;
        -webkit-box-decoration-break:clone;box-decoration-break:clone;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-listing-photo-group:last-child{margin-bottom:0;}
      .pdf-listing-photo-group.pdf-photo-group--head{margin-bottom:0;border-bottom:0;border-bottom-left-radius:0;border-bottom-right-radius:0;padding-bottom:10px;}
      .provin-report-doc .pdf-listing-photo-group.pdf-photo-group--cont{margin-top:0 !important;border-top:0;border-top-left-radius:0;border-top-right-radius:0;padding-top:0;}
      .pdf-subhead--photo{
        margin:0 0 10px;font-size:13px;font-weight:750;letter-spacing:-0.015em;
        text-transform:none;color:#0f172a;
      }
      .pdf-subhead--photo .pdf-ico{width:15px;height:15px;color:#334155;}
      .pdf-listing-photo-cell{margin:0;break-inside:avoid;}
      .pdf-listing-photo-img{
        width:100%;height:auto;max-height:220px;object-fit:contain;
        border-radius:6px;border:1px solid #e2e8f0;display:block;background:#f8fafc;
      }
      .pdf-cover-photo{
        margin:0 0 14px;break-inside:avoid;background:#fff;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-cover-photo__img{
        display:block;width:100%;max-height:360px;object-fit:contain;object-position:center top;
        border-radius:10px;border:1px solid #e2e8f0;background:#fff;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-incident-photos{margin:10px 0 0;}
      .pdf-listing-photo-grid--full .pdf-listing-photo-img{
        max-height:none;width:100%;height:auto;object-fit:contain;
      }
      .pdf-listing-photo-cell--appendix{
        border:1px solid var(--pdf-line);border-radius:8px;overflow:hidden;background:#F8FAFC;
      }
      .pdf-listing-photo-grid--appendix .pdf-listing-photo-img{
        max-height:none;width:100%;height:168px;object-fit:cover;border:0;border-radius:0;
      }
      .pdf-listing-photo-grid--tc{grid-template-columns:repeat(4,1fr);gap:6px;}
      .pdf-listing-photo-grid--tc .pdf-listing-photo-img{
        width:100%;height:30mm;max-height:none;object-fit:cover;border:0;border-radius:0;
      }
      .pdf-listing-photo-grid--tc .pdf-listing-photo-cap{padding:3px 5px;font-size:8px;letter-spacing:0;}
      .pdf-listing-photo-cap{
        padding:5px 8px;font-size:9px;font-weight:600;color:#64748b;letter-spacing:0.02em;
      }
      .pdf-dealer-cover{
        margin:0;padding:18px 20px 16px;border-radius:12px;overflow:hidden;
        /* 18.12 (Nils, makets D): bez zilā laukuma - ļoti maigs neitrāls gradients, dīleri izceļ logo un tipogrāfija. */
        background:linear-gradient(180deg,#F3F5F8 0%,#FAFBFC 70px,#fff 160px);border:1px solid #E3E8EF;
        font-family:Inter,-apple-system,"Segoe UI",system-ui,sans-serif;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-dealer-cover__kicker{
        margin:0;font-size:var(--pdf-fs-label);font-weight:700;letter-spacing:0.08em;
        text-transform:uppercase;color:#6e6e73;
      }
      .pdf-dealer-cover__model{
        margin:0;font-size:22px;font-weight:800;letter-spacing:-0.02em;line-height:1.15;color:#0f172a;
      }
      .pdf-dealer-cover__meta{margin:4px 0 0;font-size:12px;line-height:1.4;color:#475569;}
      .pdf-dealer-cover__lbl{
        margin:12px 0 0;font-size:9.5px;font-weight:700;color:#64748b;
        text-transform:uppercase;letter-spacing:0.09em;
      }
      .pdf-dealer-cover-curve{display:block;width:100%;height:auto;margin:10px 0 0;}
      .pdf-dealer-cover-ax{font-size:10px;fill:#64748b;font-variant-numeric:tabular-nums;}
      .pdf-dealer-cover-unit{font-size:11px;font-weight:600;fill:#475569;}
      .pdf-dealer-cover-pl{font-size:11px;font-weight:650;fill:#0f172a;}
      .pdf-dealer-cover-year-heading{font-size:10.5px;font-weight:650;fill:#475569;letter-spacing:0.06em;}
      .pdf-dealer-cover-year{font-size:8.5px;fill:#64748b;font-variant-numeric:tabular-nums;}
      .pdf-dealer-cover-partial{font-size:7px;fill:#64748b;}
      .pdf-dealer-cover-leg{
        display:flex;flex-wrap:wrap;column-gap:18px;row-gap:8px;align-items:center;
        margin-top:6px;font-size:11px;color:#64748b;line-height:1.4;
      }
      .pdf-dealer-cover-leg span{white-space:nowrap;}
      .pdf-dealer-cover-leg i{
        display:inline-block;width:18px;height:2px;margin-right:6px;vertical-align:middle;
        background:${PDF_BRAND_BLUE_HEX};border-radius:1px;
      }
      .pdf-dealer-cover-leg b{
        display:inline-block;width:8px;height:8px;border-radius:50%;background:${PDF_BRAND_BLUE_HEX};
        margin-right:6px;vertical-align:middle;box-shadow:0 0 0 2px #fff,0 0 0 3.5px rgba(0,97,210,.25);
      }
      .pdf-dealer-cover-bar-key{
        display:inline-block;width:10px;height:11px;margin-right:6px;vertical-align:-1px;
        border-radius:2px 2px 0 0;background:#3884DC;
      }
      .pdf-dealer-cover-bar-key--estimated{
        border:1px solid #9EC3EE;
        background:#F6F9FD ${pdfHatchCssImage("#A6C8EF")};
      }
      .pdf-dealer-cover-bar-key--partial{
        border:1px solid #66A0E4;background:#F0F6FC;
      }
      .pdf-dealer-cover-leg--line{margin:8px 0 0;}
      .pdf-dealer-cover-leg--line + .pdf-dealer-cover-curve{margin-top:6px;}
      .pdf-dealer-cover-leg--bars{margin-top:8px;flex-wrap:nowrap;}
      /* Nils 09.12 (makets #p3 A): apvienota vizīšu kopsavilkuma + nobraukuma kartiņa. */
      .pdf-dealer-cover .pdf-dsum{
        margin:10px 0 0;background:#fff;border-radius:10px;padding:12px 14px;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-dsum__row{display:flex;justify-content:space-between;align-items:flex-end;gap:14px;}
      .pdf-dsum__pt{min-width:0;flex:0 0 auto;}
      .pdf-dsum__pt b{display:block;font-size:15px;font-weight:750;color:#0f172a;font-variant-numeric:tabular-nums;white-space:nowrap;}
      .pdf-dsum__pt i{display:block;margin-top:2px;font-style:normal;font-size:11px;color:#64748b;white-space:nowrap;}
      .pdf-dsum__pt--end{text-align:right;}
      .pdf-dsum__mid{flex:1 1 auto;min-width:0;margin-bottom:11px;border-top:2px solid ${PDF_BRAND_BLUE_HEX};position:relative;height:0;}
      .pdf-dsum__mid span{
        position:absolute;left:50%;bottom:4px;transform:translateX(-50%);padding:0 6px;background:#fff;
        font-size:10px;color:#64748b;white-space:nowrap;
      }
      .pdf-dsum__facts{
        display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;
        margin-top:12px;padding-top:10px;border-top:1px solid var(--pdf-line);
      }
      .pdf-dsum__fact{min-width:0;}
      .pdf-dsum__fact span{
        display:block;font-size:9px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:#64748b;
        white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.3;
      }
      .pdf-dsum__fact b{display:block;margin-top:2px;font-size:12px;font-weight:750;color:#0f172a;line-height:1.3;white-space:nowrap;}
      .pdf-dsum__fact b.pdf-dsum__v--compact{font-size:10.5px;letter-spacing:-0.01em;}
      /* Trūkstošu datu vērtības - neitrāli pelēks, bez fona (Nils 09.12). */
      .pdf-dsum__fact--nd b{color:#64748b;font-weight:500;}
      .pdf-dealer-cover-note{margin-top:8px;font-size:10px;line-height:1.55;color:#78879a;}
      .pdf-dealer-cover .pdf-svc-span{
        margin:10px 0 0;background:#fff;border-radius:10px;padding:10px 14px;
      }
      .pdf-dealer-cover .pdf-svc-span__pt b{font-size:15px;font-variant-numeric:tabular-nums;}
      .pdf-dealer-cover .pdf-svc-span__pt i{font-size:11px;}
      .provin-report-doc .pdf-listing-tint--auto24{background:linear-gradient(180deg,#E8F0FA 0%,#fff 42%)!important;}
      .provin-report-doc .pdf-listing-tint--mobilede{background:linear-gradient(180deg,#F3EAF8 0%,#fff 42%)!important;}
      .provin-report-doc .pdf-hub-tint--mileage{background:linear-gradient(180deg,#E8F1FC 0%,#fff 42%)!important;}
      .provin-report-doc .pdf-hub-tint--incidents{background:linear-gradient(180deg,#FDECEC 0%,#fff 42%)!important;}
      .pdf-dealer-eq{display:flex;flex-wrap:wrap;gap:5px;margin:0;padding:0;list-style:none;}
      .pdf-dealer-eq li{
        padding:4px 8px;border:1px solid #E2E8F0;border-radius:8px;background:#F8FAFC;
        font-size:var(--pdf-fs-table);line-height:1.35;
      }
      .pdf-dealer-eq b{margin-right:6px;font-weight:750;color:#0f172a;}
      .pdf-dealer-vehicle-kv{margin:0 0 8px;}
      /* 18.12 (Nils, makets C): transportlīdzekļa informācija - CSDD/bigcard kartītes ar neitrālo gradientu. */
      .pdf-dealer-vehicle-kv .pdf-csddx-grid li{border:1px solid #E3E8EF;border-radius:10px;padding:8px 11px;
        background:linear-gradient(180deg,#EDF1F6 0%,#F7F9FB 40%,#fff 78%);-webkit-print-color-adjust:exact;print-color-adjust:exact;}
      .pdf-dealer-vehicle-kv .pdf-csddx-gk{font-size:8.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#64748b;}
      .pdf-dealer-vehicle-kv .pdf-csddx-gv{margin-top:3px;font-size:12px;font-weight:700;color:#0f172a;}
      .pdf-dealer-vehicle-kv .pdf-v1-kv td{padding:5px 0;}
      .pdf-dealer-vehicle-kv .pdf-v1-kv td:first-child{width:34%;padding-right:18px;}
      ${oilChangeIntervalPdfBlockCss()}
      ${PDF_BIGCARD_CSS}
      ${CSDD_BLOKI_PDF_CSS}
      ${PDF_DATA_GRID_CSS}
      ${EQUIPMENT_PDF_CSS}
      ${OWNER_MILEAGE_BLOCK_CSS}
      .pdf-listing-history-frame{
        border:1px solid var(--pdf-line);
        border-radius:var(--pdf-radius-inner);
        background:#fff;
        padding:var(--pdf-pad-inner);
      }
      .pdf-listing-analysis-chunk:last-child{margin-bottom:0;border-bottom:none;}
      .pdf-listing-analysis-chunk-pre{margin:0;}
      .pdf-unified-mileage-zone{margin:0 0 var(--pdf-gap-section);padding:var(--pdf-pad-outer);background:#fff!important;border:1px solid var(--pdf-line);border-radius:var(--pdf-radius-outer);box-shadow:var(--pdf-shadow);}
      .pdf-unified-mileage-zone .pdf-sec-head{margin-top:0;}
      .pdf-provin-sources-wrap{margin:0 0 var(--pdf-gap-section);}
      h2.pdf-sec--provin-sources{text-transform:uppercase;letter-spacing:0.06em;}
      .pdf-provin-sources-wrap .pdf-v1-kv td:last-child{text-align:right;font-weight:600;}
      .pdf-v1-panel-title--provin-sources{
        text-transform:none;
        letter-spacing:0.02em;
        color:#0f172a;
        font-size:0.9rem;
        font-weight:700;
        line-height:1.3;
      }
      .pdf-provin-sources-wrap .pdf-provin-sources-total td{
        padding-top:8px;
        color:#0f172a;
        font-weight:700;
        border-bottom:none;
      }
      .pdf-provin-sources-wrap .pdf-provin-sources-total td:first-child{
        color:#0f172a;
        font-weight:700;
      }
      /* D41: «KAS TIKA PĀRBAUDĪTS» nepielīp «Kopā» rindai (.pdf-subhead pārrakstīja atstarpi). */
      .pdf-provin-sources-wrap .pdf-sources-checked-label{margin:22px 0 8px;}
      .pdf-listing-analysis-root.pdf-surface-card{
        border:1px solid var(--pdf-line);border-radius:var(--pdf-radius-outer);
        box-shadow:var(--pdf-shadow);
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-unified-incidents-zone{margin:0 0 var(--pdf-gap-section);padding:var(--pdf-pad-outer);background:#fff!important;border:1px solid var(--pdf-line);border-radius:var(--pdf-radius-outer);box-shadow:var(--pdf-shadow);}
      .pdf-unified-incidents-zone .pdf-sec-head{margin-top:0;}
      .pdf-unified-incidents-zone__body > .pdf-report-comment-note:last-child,
      .pdf-unified-mileage-zone__body > .pdf-report-comment-note:last-child{
        margin-bottom:0;
      }
      .pdf-mileage-history-table--incidents tbody tr.pdf-mileage-history-row:nth-child(4n+1),
      .pdf-mileage-history-table--incidents tbody tr.pdf-mileage-history-row:nth-child(4n+2){
        background:#fafbfc;
      }
      .pdf-source-section-body > .pdf-report-comment-note:first-child{margin-top:0;}
      .pdf-report-comment-note,
      .pdf-incident-internal-note,
      .pdf-mileage-comment-note{
        margin:var(--pdf-gap-block) 0 0;padding:var(--pdf-pad-inner);border:1px solid var(--pdf-comment-line);
        /* 18.12 (Nils, makets B1 -> 1B): ļoti gaišs gradients pa visu kartes augstumu - nav šķautnes un melnbaltā drukā netraucē tekstu. */
        border-radius:12px;background:linear-gradient(180deg,#F4F6F9 0%,#F8F9FB 30%,#FCFDFD 65%,#fff 100%);
        box-decoration-break:clone;-webkit-box-decoration-break:clone;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-report-comment-note .pdf-subhead{margin:0 0 0.35em;break-after:avoid;}
      .pdf-cmt-p{margin:0;overflow-wrap:anywhere;break-inside:avoid;page-break-inside:avoid;orphans:3;widows:3;}
      .pdf-cmt-p + .pdf-cmt-p{margin-top:var(--pdf-gap-block);}
      .pdf-cmt-p + .pdf-cmt-p:has(> .pdf-cmt-h){margin-top:12px;padding-top:12px;border-top:.75px solid #E3E8EF;}
      .pdf-report-comment-note-body{line-height:1.6;}
      .pdf-cmt-ul{margin:4px 0 6px;padding:0;list-style:none;}
      .pdf-cmt-ul li{position:relative;margin:0 0 4px;padding-left:16px;}
      .pdf-cmt-ul li::before{content:"";position:absolute;left:3px;top:.68em;width:6px;height:1.25px;background:#64748b;}
      .pdf-cmt-p--long{break-inside:auto;page-break-inside:auto;}
      .pdf-cmt-h{display:block;margin:0 0 6px;font-size:9px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#475569;line-height:1.35;break-after:avoid;}
      .pdf-cmt-lead{display:block;margin:0 0 var(--pdf-gap-block);}
      .pdf-report-comment-note.pdf-cmt-split-a{border-bottom:0;border-bottom-left-radius:0;border-bottom-right-radius:0;padding-bottom:0;margin-bottom:0;}
      .provin-report-doc .pdf-report-comment-note.pdf-cmt-split-b{margin-top:0!important;border-top:0;border-top-left-radius:0;border-top-right-radius:0;padding-top:var(--pdf-gap-block);background:linear-gradient(180deg,#FBFCFD 0%,#fff 40%);}
      .pdf-report-comment-note-body br + strong,
      .pdf-incident-internal-note-body br + strong,
      .pdf-mileage-comment-note-body br + strong{
        display:inline-block;margin-top:var(--pdf-gap-block);
      }
      .pdf-report-comment-note-body,
      .pdf-incident-internal-note-body,
      .pdf-mileage-comment-note-body{margin:0;font-size:11px;line-height:1.45;color:#0f172a;font-family:Inter,sans-serif!important;}
      .pdf-report-comment-note-body strong, .pdf-report-comment-note-body b,
      .pdf-incident-internal-note-body strong, .pdf-incident-internal-note-body b,
      .pdf-mileage-comment-note-body strong, .pdf-mileage-comment-note-body b{font-weight:700;}
      .pdf-report-comment-note-body em, .pdf-report-comment-note-body i,
      .pdf-incident-internal-note-body em, .pdf-incident-internal-note-body i,
      .pdf-mileage-comment-note-body em, .pdf-mileage-comment-note-body i{font-style:italic;}
      .pdf-report-comment-note-body u,
      .pdf-incident-internal-note-body u,
      .pdf-mileage-comment-note-body u{text-decoration:underline;}
      .pdf-report-comment-note-body s, .pdf-report-comment-note-body del,
      .pdf-incident-internal-note-body s, .pdf-incident-internal-note-body del,
      .pdf-mileage-comment-note-body s, .pdf-mileage-comment-note-body del{text-decoration:line-through;}
      /* Krāsas un marķiera izcēlums drukā pazūd bez print-color-adjust. */
      .pdf-report-comment-note-body span, .pdf-report-comment-note-body mark,
      .pdf-incident-internal-note-body span, .pdf-incident-internal-note-body mark,
      .pdf-mileage-comment-note-body span, .pdf-mileage-comment-note-body mark{
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-report-comment-note-body mark,
      .pdf-incident-internal-note-body mark,
      .pdf-mileage-comment-note-body mark{background:#fde68a;color:inherit;}
      .pdf-report-comment-note-body span[style*="background"],
      .pdf-incident-internal-note-body span[style*="background"],
      .pdf-mileage-comment-note-body span[style*="background"]{
        padding:0 2px;border-radius:2px;box-decoration-break:clone;-webkit-box-decoration-break:clone;
      }
      .pdf-mileage-dual{
        display:grid;grid-template-columns:1fr 1fr;gap:10px 12px;align-items:start;margin:8px 0 0;
      }
      .pdf-mileage-dual__cell{min-width:0;}
      .pdf-mileage-smart-note{
        margin:8px 0 0;font-size:0.62rem;color:#64748b;line-height:1.45;font-style:italic;
      }
      .pdf-mileage-smart-note__ico{
        display:inline-block;vertical-align:-2px;margin-right:5px;
      }
      .pdf-mileage-smart-note__ico svg{width:10px;height:10px;}
      .pdf-carfax-table{table-layout:auto!important;}
      .pdf-carfax-table--history td:nth-child(2){width:46%;}
      .pdf-carfax-damages{margin:4px 0 2px;}
      .pdf-mileage-history-table-wrap{
        width:100%;margin:6px 0 0;border-radius:6px;overflow:hidden;border:1px solid #f1f5f9;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-mileage-history-table{
        width:100%;border-collapse:collapse;table-layout:fixed;
        font-family:Inter,sans-serif!important;font-size:11px;line-height:1.35;
        -webkit-font-feature-settings:"tnum" 1;font-feature-settings:"tnum" 1;
      }
      .pdf-mileage-history-table col.pdf-mileage-col-date{width:33.333%;}
      .pdf-mileage-history-table col.pdf-mileage-col-odo{width:33.334%;}
      .pdf-mileage-history-table col.pdf-mileage-col-flag{width:33.333%;}
      .pdf-mileage-history-table--mileage-rows col.pdf-mileage-col-date{width:24%!important;}
      .pdf-mileage-history-table--mileage-rows col.pdf-mileage-col-odo{width:36%!important;}
      .pdf-mileage-history-table--mileage-rows col.pdf-mileage-col-src{width:10%!important;}
      .pdf-mileage-history-table--mileage-rows col.pdf-mileage-col-flag{width:30%!important;}
      .pdf-mileage-history-table thead th{
        font-weight:700!important;color:#64748b!important;
        letter-spacing:0.04em!important;text-transform:none;
        padding:8px 10px 6px 10px!important;border-bottom:1px solid #E0E0E0!important;
        font-family:Inter,sans-serif!important;font-size:11px!important;
        vertical-align:bottom!important;
      }
      .pdf-mileage-history-table.pdf-mileage-history-table--mileage-rows thead th{
        vertical-align:middle!important;
      }
      .pdf-mileage-history-table tbody td{
        padding:7px 10px!important;border-bottom:1px solid #E0E0E0!important;
        border-left:none!important;border-right:none!important;border-top:none!important;
        font-family:Inter,sans-serif!important;font-size:11px!important;
        vertical-align:middle!important;
      }
      .pdf-mileage-history-table tbody tr:nth-child(even):not(.pdf-mileage-history-row--anomaly){
        background:#f9fafb!important;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-mileage-history-table tbody tr.pdf-mileage-history-row--approx td{
        background:#f0faf2!important;color:#3a3a3c;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-mileage-history-row--approx td.pdf-mileage-cell-date{font-style:italic;}
      .pdf-mileage-approx-note{font-style:normal;}
      .pdf-mileage-history-row--anomaly td{
        background:#F9F0EF!important;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      /* 03.12 (Nila «jā» maketam v4 A): nobraukuma vēsture - brīdinājums, 4 skaitļi, viens grafiks, tabula ar starpību.
         Teksts tikai melns/pelēks; sarkans tikai kritumam (fons, punkts, ikona). */
      .pdf-mh-alert-wrap{margin:0 0 12px;break-inside:avoid;page-break-inside:avoid;}
      /* 18.12 (Nils): kā lielās kartītes - maigs gradients tonī, 1 px rāmis, līniju ikona; bez rozā laukuma un pildīta trīsstūra. */
      .pdf-mh-alert{
        padding:14px 16px;border-radius:10px;border:1px solid rgba(138,28,28,.42);
        background:linear-gradient(180deg,#F8EAE8 0%,#FCF5F4 40%,#fff 78%);
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-mh-alert--warn{border-color:rgba(180,83,9,.42);background:linear-gradient(180deg,#FBF0E4 0%,#FDF8F2 40%,#fff 78%);}
      .pdf-mh-alert-ico{flex:none;display:block;width:20px;height:20px;}
      .pdf-mh-alert-ico .pdf-line-ico{stroke:#8A1C1C;}
      .pdf-mh-alert--warn .pdf-mh-alert-ico .pdf-line-ico{stroke:#B45309;}
      .pdf-mh-alert-top{display:flex;align-items:center;gap:10px;}
      .pdf-mh-alert-ttl{min-width:0;}
      .pdf-mh-alert-title{margin:0;font-size:13px;font-weight:600;color:#0f172a;line-height:1.35;}
      .pdf-mh-alert-sub{margin:0;font-size:12px;color:#475569;line-height:1.35;}
      .pdf-mh-alert-num{margin:0 0 0 auto;font-size:28px;line-height:1;font-weight:700;letter-spacing:-.01em;color:#0f172a;white-space:nowrap;}
      .pdf-mh-alert-pair{display:flex;flex-wrap:wrap;gap:8px 28px;margin-top:12px;padding-top:10px;border-top:.75px solid rgba(15,23,42,.1);}
      .pdf-mh-alert-rdg{flex:0 1 auto;min-width:0;}
      .pdf-mh-alert-rdg__km{display:block;font-size:16px;font-weight:600;color:#0f172a;}
      .pdf-mh-alert-rdg__dt{display:block;font-size:12px;color:#475569;}
      .pdf-mh-alert .pdf-country-flag{margin-right:5px;}
      .pdf-mh-alert-prov{
        margin:8px 0 0;padding:8px 12px;border-radius:6px;background:#f3f4f6;font-size:12.5px;color:#475569;line-height:1.45;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-mh-alert-prov b{font-weight:600;color:#0f172a;}
      .pdf-mh-alert--list{padding:10px 16px;}
      .pdf-mh-alert-head{display:flex;align-items:center;gap:8px;margin-bottom:4px;}
      .pdf-mh-alert-list{margin:0;padding:0;list-style:none;}
      .pdf-mh-alert-item{display:flex;align-items:center;gap:8px;padding:7px 0;border-top:.75px solid rgba(15,23,42,.1);font-size:13px;color:#0f172a;}
      .pdf-mh-alert-item:first-child{border-top:0;}
      .pdf-mh-alert-drop{flex:0 0 78px;font-weight:700;font-size:16px;color:#0f172a;}
      .pdf-mh-alert-path{flex:1 1 auto;min-width:0;}
      .pdf-mh-alert-path__km{display:block;}
      .pdf-mh-alert-path__dt{display:block;font-size:12px;color:#475569;}
      .pdf-mh-alert-arrow{color:#64748b;margin:0 2px;}
      .pdf-mh-alert-kind{color:#64748b;font-size:11px;}
      .pdf-mh-alert-tx{margin:8px 0 0;font-size:12px;color:#475569;line-height:1.45;}
      @media screen and (max-width:480px){.pdf-mh-alert-num{font-size:26px;}.pdf-mh-alert-item{flex-wrap:wrap;}}
      /* 18.12 (Nils): atsevišķas CSDD stila kartītes (rāmis, gradients, ikona - .pdf-bigcard). */
      .pdf-mh-kpis{
        display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 12px;
        break-inside:avoid;page-break-inside:avoid;
      }
      .pdf-mh-kpis--3{grid-template-columns:repeat(3,minmax(0,1fr));}
      .pdf-mh-kpis--2{grid-template-columns:repeat(2,minmax(0,1fr));}
      .pdf-mh-kpi{padding:11px 12px 10px;min-width:0;}
      .pdf-mh-kpi__l{margin:0;}
      .pdf-mh-kpi__v{margin:5px 0 0;font-size:15px;font-weight:800;letter-spacing:-.015em;color:#0f172a;white-space:nowrap;}
      .pdf-mh-kpi__s{margin:3px 0 0;font-size:9.5px;color:#64748b;display:flex;align-items:center;gap:5px;flex-wrap:wrap;}
      .pdf-mh-kpi-flag{display:inline-flex;align-items:center;gap:3px;}
      .pdf-mh-kpi-flag .pdf-country-code{font-size:10px;color:#64748b;}
      .pdf-mh-chart-wrap{margin:0 0 8px;break-inside:avoid;page-break-inside:avoid;}
      .pdf-mh-chart{display:block;width:100%;height:auto;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
      .pdf-mileage-history-table.pdf-mh-table col.pdf-mileage-col-date{width:23%!important;}
      .pdf-mileage-history-table.pdf-mh-table col.pdf-mileage-col-odo{width:21%!important;}
      .pdf-mileage-history-table.pdf-mh-table col.pdf-mh-col-diff{width:21%!important;}
      .pdf-mileage-history-table.pdf-mh-table col.pdf-mileage-col-flag{width:15%!important;}
      .pdf-mileage-history-table.pdf-mh-table col.pdf-mileage-col-src{width:20%!important;}
      .pdf-mileage-history-table.pdf-mh-table thead th{padding:6px 6px 5px!important;font-size:10px!important;}
      .pdf-mileage-history-table.pdf-mh-table tbody td{padding:4px 6px!important;font-size:10.5px!important;}
      .pdf-mileage-history-table.pdf-mh-table th.pdf-mileage-th-odo,
      .pdf-mileage-history-table.pdf-mh-table td.pdf-mileage-cell-odo,
      .pdf-mileage-history-table.pdf-mh-table th.pdf-mh-th-diff,
      .pdf-mileage-history-table.pdf-mh-table td.pdf-mh-cell-diff{text-align:right!important;}
      .pdf-mileage-history-table.pdf-mh-table th.pdf-mileage-th-flag,
      .pdf-mileage-history-table.pdf-mh-table td.pdf-mileage-cell-flag{text-align:left!important;padding-left:10px!important;}
      .pdf-mileage-history-table.pdf-mh-table td.pdf-mileage-cell-odo{font-weight:600!important;color:#0f172a!important;white-space:nowrap;}
      .pdf-mileage-history-table.pdf-mh-table td.pdf-mh-cell-diff{color:#64748b!important;font-size:10px!important;white-space:nowrap;}
      .pdf-mileage-history-table.pdf-mh-table tbody tr:nth-child(even){background:transparent!important;}
      .pdf-mh-km-alert{display:inline-flex;align-items:center;gap:4px;}
      .pdf-mh-km-ico{line-height:0;}
      .pdf-mh-km-ico svg{width:11px;height:11px;}
      .pdf-mileage-history-table.pdf-mh-table tbody tr.pdf-mh-row--drop td{background:#F9F0EF!important;}
      .pdf-mileage-history-table.pdf-mh-table tbody tr.pdf-mh-row--drop td.pdf-mileage-cell-odo{font-weight:700!important;}
      .pdf-mileage-history-table.pdf-mh-table tbody tr.pdf-mh-row--err td{background:#F8FAFC!important;color:#64748b!important;}
      .pdf-mileage-history-table.pdf-mh-table tbody tr.pdf-mh-row--err td.pdf-mileage-cell-odo{
        font-weight:500!important;color:#64748b!important;text-decoration:line-through;text-decoration-color:#94a3b8;
      }
      .pdf-mileage-history-table.pdf-mh-table tbody tr.pdf-mh-row--warn td{background:#FBF4EC!important;}
      .pdf-mileage-history-table.pdf-mh-table tbody tr.pdf-mh-row--seller td,
      .pdf-mileage-history-table.pdf-mh-table tbody tr.pdf-mh-row--seller td *{color:#94a3b8!important;font-weight:500!important;}
      .pdf-mileage-history-table.pdf-mh-table tbody tr.pdf-mh-row--seller .pdf-country-flag{opacity:.55;}
      .pdf-mh-legend .pdf-mh-sw--seller{width:8px;height:8px;border-radius:0;background:#fff;border:1px solid #94a3b8;}
      .pdf-seller-records{margin:0 0 10px;}
      .pdf-seller-note{margin:2px 0 8px;font-size:var(--pdf-fs-table);color:#64748b;}
      .pdf-seller-table{width:100%;border-collapse:collapse;font-size:var(--pdf-fs-table);}
      .pdf-seller-table th,.pdf-seller-table td{padding:5px 10px 5px 0;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top;color:#94a3b8!important;font-weight:500;}
      .pdf-seller-table td *{color:#94a3b8!important;font-weight:500!important;}
      .pdf-seller-table th{font-weight:600;color:#64748b!important;}
      .pdf-seller-table .pdf-seller-c-date,.pdf-seller-table .pdf-seller-c-km,.pdf-seller-table .pdf-seller-c-flag{white-space:nowrap;}
      .pdf-seller-table .pdf-country-flag{opacity:.55;}
      .pdf-seller-table tr{break-inside:avoid;page-break-inside:avoid;}
      .pdf-mh-legend{display:flex;flex-wrap:wrap;align-items:center;gap:2px 16px;margin:8px 0 0;}
      .pdf-mh-legend .pdf-src-legend{margin:0;}
      .pdf-mh-legend__status{display:flex;flex-wrap:wrap;gap:4px 16px;margin:0;padding:0;list-style:none;font-size:var(--pdf-fs-table);color:#475569;}
      .pdf-mh-legend__item{display:inline-flex;align-items:center;gap:6px;font-weight:600;}
      .pdf-mh-sw{display:inline-block;width:12px;height:9px;border-radius:2px;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
      .pdf-mh-sw--drop{background:#F9F0EF;border:1px solid rgba(138,28,28,.35);}
      .pdf-mh-sw--err{background:#F8FAFC;border:1px solid #CBD5E1;}
      .pdf-mh-sw--warn{background:#FBF4EC;border:1px solid rgba(180,83,9,.35);}
      .pdf-mh-diff-note{margin-top:6px!important;}
      .pdf-dealer-signals{break-inside:avoid;page-break-inside:avoid;}
      /* Nils 29.11 (makets v3): tabula - «2. variants · atskaites kartīte ar ikonu apļiem»; žetoni - «1. variants». Burti tumši. */
      .pdf-dealer-signals-card{
        border:1px solid #E9EDF3;border-radius:14px;overflow:hidden;box-shadow:0 2px 0 rgba(15,23,42,.06);background:#fff;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-dealer-signals-table{
        width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed;
        font-family:Inter,sans-serif!important;font-size:11px;line-height:1.45;
      }
      .pdf-dealer-signals-table col.pdf-dealer-signal-col-title{width:40%;}
      .pdf-dealer-signals-table td{
        padding:9px 10px!important;border-bottom:1px solid #E9EDF3;vertical-align:middle;color:#0F172A;background:#fff;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-dealer-signals-table tr:last-child td{border-bottom:none;}
      .pdf-dealer-signal-row{--sig-bg:#F8FAFC;--sig-edge:#E2E8F0;--sig-ic:#475569;}
      .pdf-dealer-signal-row--alert{--sig-bg:#F9F0EF;--sig-edge:rgba(138,28,28,.35);--sig-ic:#8A1C1C;}
      .pdf-dealer-signal-row--warn{--sig-bg:#FBF4EC;--sig-edge:rgba(180,83,9,.35);--sig-ic:#B45309;}
      .pdf-dealer-signal-row--info{--sig-bg:#E8F1FC;--sig-edge:#D7E4F5;--sig-ic:#0061D2;}
      .pdf-dealer-signal-row--ok{--sig-bg:#EAF7EF;--sig-edge:#DCEFE1;--sig-ic:#15803D;}
      .pdf-dealer-signals-table td.pdf-dealer-signal-title{
        font-weight:700;color:#0F172A;background:linear-gradient(90deg,var(--sig-bg) 0%,#fff 85%)!important;
      }
      .pdf-dealer-signal-title__in{display:flex;align-items:center;gap:7px;}
      .pdf-dealer-signal-ic{
        width:24px;height:24px;flex:none;border-radius:999px;background:#fff;border:1px solid var(--sig-edge);color:var(--sig-ic);
        display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;
      }
      .pdf-dealer-signal-ic svg{width:12px;height:12px;display:block;}
      .pdf-dealer-signals-table td.pdf-dealer-signal-text{color:#475569;font-weight:400;}
      .pdf-dealer-chips{margin:12px 0 0;break-inside:avoid;page-break-inside:avoid;}
      .pdf-dealer-chips__lbl{
        margin:0 0 7px;font-size:9px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#475569;
      }
      .pdf-dealer-chips__row{display:flex;flex-wrap:wrap;gap:5px;}
      .pdf-dealer-chip{
        display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;
        background:#F8FAFC;border:1px solid #E2E8F0;font-size:10.5px;font-weight:600;line-height:1.3;color:#0F172A;
        white-space:nowrap;-webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-dealer-chip__ic{display:inline-flex;color:#475569;}
      .pdf-dealer-chip__ic svg{width:11px;height:11px;display:block;}
      .pdf-dealer-chip--red{background:#F9F0EF;border-color:rgba(138,28,28,.35);}
      .pdf-dealer-chip--red .pdf-dealer-chip__ic{color:#8A1C1C;}
      .pdf-dealer-chip--orange{background:#FBF4EC;border-color:rgba(180,83,9,.35);}
      .pdf-dealer-chip--orange .pdf-dealer-chip__ic{color:#B45309;}
      .pdf-dealer-chip--blue{background:#E8F1FC;border-color:#D7E4F5;}
      .pdf-dealer-chip--blue .pdf-dealer-chip__ic{color:#0061D2;}
      .pdf-dealer-chip--green{background:#EAF7EF;border-color:#DCEFE1;}
      .pdf-dealer-chip--green .pdf-dealer-chip__ic{color:#15803D;}
      .pdf-dealer-chips__more{margin:7px 0 0;font-size:9.5px;color:#475569;}
      .pdf-dealer-chips__more a{color:#475569;text-decoration:none;}
      .pdf-dealer-signals-info{margin:16px 0 28px;font-size:10px;line-height:1.4;color:#64748b;display:flex;align-items:center;gap:5px;}
      .pdf-dealer-signals-info__ic{display:inline-flex;color:#94a3b8;}
      .pdf-dealer-signals-info__ic svg{width:11px;height:11px;display:block;}
      .pdf-dealer-signals-info a{color:#0f172a;text-decoration:underline;text-underline-offset:2px;text-decoration-thickness:1px;}
      .pdf-mileage-history-table th.pdf-mileage-th-date{text-align:left!important;}
      .pdf-mileage-history-table th.pdf-mileage-th-odo{text-align:center!important;}
      .pdf-mileage-history-table th.pdf-mileage-th-src{text-align:center!important;}
      .pdf-mileage-history-table th.pdf-mileage-th-flag{text-align:right!important;}
      .pdf-mileage-history-table.pdf-mileage-history-table--mileage-rows th.pdf-mileage-th-src{
        text-align:center!important;vertical-align:middle!important;
        padding-left:4px!important;padding-right:4px!important;
      }
      .pdf-mileage-history-table td.pdf-mileage-cell-date{
        color:#374151!important;font-weight:500!important;white-space:nowrap;text-align:left!important;
      }
      .pdf-mileage-history-table td.pdf-mileage-cell-odo{text-align:center!important;}
      .pdf-mileage-history-table td.pdf-mileage-cell-src{
        text-align:center!important;vertical-align:middle!important;
        padding:7px 4px!important;
      }
      .pdf-mileage-history-table.pdf-mileage-history-table--mileage-rows td.pdf-mileage-cell-src{
        text-align:center!important;vertical-align:middle!important;
        padding:7px 4px!important;
      }
      .pdf-mileage-history-table.pdf-mileage-history-table--mileage-rows .pdf-mileage-cell-src-inner{
        display:flex!important;justify-content:center!important;align-items:center!important;
        width:100%!important;margin:0 auto!important;box-sizing:border-box!important;
      }
      .pdf-src-dot{
        display:inline-block;width:8px;height:8px;border-radius:999px;flex-shrink:0;background:#64748B;
        vertical-align:middle;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
${sourceDotColorCss()}
      .pdf-src-dots{
        display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;
        flex-wrap:nowrap;flex-shrink:0;gap:4px;
      }
      .pdf-src-tag{display:inline-flex;align-items:center;gap:6px;line-height:1.3;}
      .pdf-src-tag__name{font-weight:600;color:#475569;}
      .pdf-src-tag__val{color:#0f172a;font-weight:600;}
      .pdf-src-tags{display:flex;flex-wrap:wrap;gap:3px 14px;margin:0;padding:0;list-style:none;}
      .pdf-src-tags__item{font-size:var(--pdf-fs-table);}
      .pdf-src-legend{
        display:flex;flex-wrap:wrap;gap:4px 16px;margin:8px 0 0;padding:0;list-style:none;
        font-size:var(--pdf-fs-table);
      }
      .pdf-mileage-history-table td.pdf-mileage-cell-loss{
        text-align:center!important;
      }
      .pdf-mileage-history-table td.pdf-mileage-cell-loss .pdf-data-alert-wrap{
        display:inline-flex!important;
        align-items:center!important;
        justify-content:center!important;
        flex-wrap:wrap!important;
        gap:8px!important;
        max-width:100%!important;
        text-align:center!important;
        vertical-align:middle!important;
      }
      .pdf-mileage-history-table td.pdf-mileage-cell-flag{
        text-align:right!important;vertical-align:middle!important;
      }
      .pdf-service-works-zone{margin:0;}
      .pdf-svc-span{
        display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:center;
        margin:0 0 12px;padding:10px 12px;border-radius:8px;background:#FCFDFF;border:1px solid var(--pdf-line);
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-svc-span__pt{min-width:0;}
      .pdf-svc-span__pt b{display:block;font-size:13px;font-weight:750;color:#0f172a;}
      .pdf-svc-span__pt i{display:block;margin-top:2px;font-style:normal;font-size:var(--pdf-fs-label);color:#64748b;}
      .pdf-svc-span__pt--end{text-align:right;}
      .pdf-svc-year{
        margin:10px 0 6px;padding:5px 12px;border-radius:10px;border:1px solid #E3E8EF;
        background:linear-gradient(180deg,#EDF1F6 0%,#F5F7FA 60%,#FAFBFC 100%);
        font-size:13px;font-weight:700;color:#0f172a;letter-spacing:0.04em;
        font-variant-numeric:tabular-nums;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-svc-year:first-child,
      .pdf-svc-span + .pdf-svc-year{margin-top:0;}
      /* D36 (Business audits 23.11): dīlera vāks (SVG grafiks nedalās), kopsavilkuma režģis un grafiki nepārlūzt pāri lapām. */
      .pdf-dealer-cover,.pdf-svc-summary,.pdf-mileage-chart-wrap,.pdf-src-mileage-spark,.pdf-dealer-vehicle-kv{
        break-inside:avoid;page-break-inside:avoid;
      }
      .pdf-svc-summary{
        display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;
        margin:10px 0 12px;padding:10px 12px;border-radius:8px;background:#FCFDFF;border:1px solid var(--pdf-line);
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      /* Etiķete vienmēr vienā rindā (Nils 27.11): gara etiķete nedrīkst nobīdīt vērtību un lauzt rindu līdzinājumu. */
      .pdf-svc-summary__cell{min-width:0;}
      .pdf-svc-summary__cell span{
        display:block;font-size:9px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:#64748b;
        white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.3;
      }
      .pdf-svc-summary__cell b{display:block;margin-top:2px;font-size:12px;font-weight:750;color:#0f172a;line-height:1.3;}
      .pdf-svc-summary__cell--nodata b{color:#0f172a;}
      .pdf-svc-summary__cell b{white-space:nowrap;}
      .pdf-svc-summary__cell b.pdf-svc-summary__v--compact{font-size:10.5px;letter-spacing:-0.01em;}
      /* 18.12 (Nils): dīlera kopsavilkums kā CSDD stila kartītes (rāmis, gradients, ikona - .pdf-bigcard). */
      .pdf-svc-summary--cards{padding:0;border:0;background:none;gap:8px;}
      .pdf-svc-summary--cards .pdf-svc-summary__cell{padding:11px 12px 10px;}
      /* Etiķete netiek nogriezta («…»): drīkst 2 rindās, vērtības visās kartītēs vienā augstumā (2 rindu vieta). */
      .pdf-svc-summary--cards .pdf-svc-summary__cell span.pdf-bigcard__lab{font-size:8px;font-weight:700;letter-spacing:.07em;padding-right:20px;
        white-space:normal;overflow:visible;text-overflow:clip;min-height:2.6em;}
      .pdf-svc-summary--cards .pdf-svc-summary__cell b{margin-top:5px;font-size:14px;font-weight:800;}
      .pdf-svc-summary--cards .pdf-svc-summary__cell b.pdf-svc-summary__v--compact{font-size:11px;}
      .pdf-svc-summary__sub{display:block;margin-top:1px;font-style:normal;font-size:var(--pdf-fs-label);font-weight:500;color:var(--pdf-ink-muted);line-height:1.3;}
      .pdf-svc-major{margin:0 0 12px;padding:12px 14px;border:1px solid #E3E8EF;border-radius:12px;
        background:linear-gradient(180deg,#EDF1F6 0%,#F7F9FB 40%,#fff 78%);-webkit-print-color-adjust:exact;print-color-adjust:exact;}
      .pdf-svc-major__list{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px;}
      .pdf-svc-major__item{display:flex;justify-content:space-between;gap:10px;align-items:baseline;}
      .pdf-svc-major__item b{font-size:12px;font-weight:750;color:#0f172a;}
      .pdf-svc-major__item span,.pdf-svc-major__meta{font-size:10.5px;color:#64748b;font-variant-numeric:tabular-nums;}
      .pdf-svc-major__item--accident b{color:#0f172a;}
      .pdf-svc-year-block{break-before:auto;break-after:auto;page-break-after:auto;break-inside:auto;page-break-inside:auto;}
      .pdf-svc-visit{
        display:grid;grid-template-columns:78px 18px minmax(0,1fr);gap:0 12px;align-items:stretch;
        break-inside:avoid;page-break-inside:avoid;
      }
      .pdf-svc-date{
        align-self:center;padding:0;font-size:var(--pdf-fs-base);font-weight:600;color:#0f172a;
        white-space:nowrap;font-variant-numeric:tabular-nums;line-height:1.3;text-align:right;
      }
      .pdf-svc-rail{
        position:relative;display:block;align-self:stretch;justify-self:center;width:1px;background:#D5DBE4;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-svc-dot{
        position:absolute;left:50%;top:50%;width:7px;height:7px;margin:-3.5px 0 0 -3.5px;
        border-radius:999px;background:#fff;border:1.5px solid #B8C1CD;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-svc-box{
        margin:var(--pdf-gap-row) 0;padding:6px 12px;min-width:0;
      }
      .pdf-svc-box-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;min-height:22px;}
      .pdf-svc-main{flex:1 1 auto;min-width:0;padding-top:3px;}
      .pdf-svc-place{margin:3px 0 0;min-width:0;font-size:var(--pdf-fs-label);font-weight:500;line-height:1.35;color:#64748b;}
      .pdf-svc-place span{font-weight:500;color:#64748b;}
      .pdf-svc-chips{
        display:flex;flex:none;align-items:center;justify-content:flex-end;gap:6px;margin-left:auto;height:22px;
      }
      .pdf-svc-km,.pdf-svc-tag{
        display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;height:22px;margin:0;
        line-height:1;white-space:nowrap;vertical-align:middle;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-svc-km{
        padding:0 8px;border-radius:6px;background:#F1F5F9;
        font-size:11.5px;font-weight:700;font-variant-numeric:tabular-nums;color:#0f172a;
      }
      /* 18.12 (Nils): birku nav - darba veids kā neitrāls pelēks teksts. */
      .pdf-svc-tag{
        padding:0 4px;border-radius:0;font-size:10.5px;font-weight:500;letter-spacing:0;text-transform:none;
        background:none!important;border:0!important;color:#64748b!important;
      }
      .pdf-svc-tag--maintenance{background:#E8F1FC;color:#0f172a;}
      .pdf-svc-tag--repair{background:#F1F5F9;color:#475569;}
      .pdf-svc-tag--campaign{background:#E8EEEC;color:#0f172a;}
      .pdf-svc-tag--warranty{background:#F8FAFC;color:#334155;border:1px solid #E2E8F0;}
      .pdf-svc-tag--key_read{background:#F8FAFC;color:#64748b;}
      .pdf-svc-tag--record{background:#F8FAFC;color:#64748b;}
      .pdf-svc-tag--info{background:#F8FAFC;color:#64748b;}
      .pdf-svc-tag--delivery{background:#F8FAFC;color:#64748b;}
      .pdf-svc-tag--other{background:#F8FAFC;color:#475569;border:1px solid #E2E8F0;}
      .pdf-svc-tag-plus{font-size:10px;font-weight:700;color:#94a3b8;margin:0 -2px;}
      .pdf-svc-tag--accessories{background:#F8FAFC;color:#334155;border:1px solid #E2E8F0;}
      .pdf-svc-km--nodata{color:#0f172a;}
      .pdf-svc-box--hl{
        margin:var(--pdf-gap-row) 0;padding:0;border-radius:10px;overflow:hidden;border:1px solid #E3E8EF;
        background:linear-gradient(180deg,#EDF1F6 0%,#F7F9FB 38%,#fff 72%);
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-svc-box--accident{border-color:rgba(138,28,28,.42);}
      .pdf-svc-box-in{padding:6px 12px;}
      .pdf-svc-hl{
        display:flex;flex-wrap:wrap;align-items:center;gap:2px 14px;padding:4px 12px;
        font-size:9.5px;line-height:1.3;background:transparent;color:#334155;border-bottom:.75px solid #E3E8EF;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-svc-box--accident .pdf-svc-hl{background:transparent;color:#0f172a;border-bottom-color:rgba(138,28,28,.25);}
      .pdf-svc-hl__item{display:inline-flex;align-items:center;gap:6px;}
      .pdf-svc-hl__item--accident{color:#0f172a;}
      .pdf-svc-hl__item--mechanical{color:#334155;}
      .pdf-svc-hl__item b{font-weight:750;letter-spacing:0.05em;text-transform:uppercase;}
      .pdf-svc-hl__detail{font-weight:500;}
      .pdf-svc-hl__ico{width:12px;height:12px;flex:none;display:block;}
      .pdf-svc-gap{
        display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 10px;
        margin:4px 0 4px 106px;padding:6px 10px;border-radius:8px;background:#F8FAFC;border:1px solid #D9DDE3;
        color:#64748b;font-size:10.5px;line-height:1.35;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-svc-gap__tag{font-weight:700;letter-spacing:0.04em;text-transform:uppercase;font-size:9px;color:#7A828C;}
      .pdf-svc-gap__val{font-weight:700;font-variant-numeric:tabular-nums;color:#334155;}
      .pdf-svc-gap__note{color:#94a3b8;}
      .pdf-svc-works{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:2px;}
      .pdf-svc-work{
        margin:0;padding:0 0 0 12px;position:relative;
        font-size:11px;font-weight:600;color:#334155;line-height:1.4;
        overflow-wrap:anywhere;word-break:break-word;white-space:normal;max-width:100%;
      }
      .pdf-svc-work:before{content:"·";position:absolute;left:0;color:#94a3b8;}
      .pdf-svc-work-note{font-weight:400;color:#64748b;}
      .pdf-svc-empty{margin:0;font-size:var(--pdf-fs-table);color:var(--pdf-ink-muted);font-style:normal;line-height:1.4;}
      .pdf-svc-main + .pdf-svc-chips + .pdf-svc-empty,.pdf-svc-box-top + .pdf-svc-empty{margin-top:3px;}
      .pdf-svc-empty--nodata{color:#0f172a;font-style:normal;}
      @media screen and (max-width: 520px){
        .pdf-svc-summary{grid-template-columns:1fr 1fr;}
        .pdf-dsum__facts{grid-template-columns:1fr 1fr;}
        .pdf-svc-visit{display:flex;flex-direction:column;gap:4px;margin:0 0 10px;padding:10px 12px;border:1px solid var(--pdf-line);border-radius:10px;background:#fff;}
        .pdf-svc-date{text-align:left;padding:0;}
        .pdf-svc-rail{display:none;}
        .pdf-svc-box{margin:0;padding:0;}
        .pdf-svc-box--hl{margin:0;padding:0;}
        .pdf-svc-box--hl .pdf-svc-box-in{padding:6px 10px 8px;}
        .pdf-svc-hl{padding:4px 10px;}
        .pdf-svc-gap{margin-left:0;}
        /* Telefona priekšskatījums (Nils 22.11): divu kolonnu tabula un leģenda negriežas ārpus ekrāna. PDF (print) nemainās. */
        .provin-report-doc .pdf-v1-kv-pair{grid-template-columns:minmax(0,1fr);column-gap:0;}
        .provin-report-doc .pdf-v1-kv{table-layout:fixed;width:100%;}
        .provin-report-doc .pdf-v1-kv td{overflow-wrap:anywhere;word-break:break-word;}
        .pdf-dealer-cover-leg span{white-space:normal;}
        .pdf-svc-span__pt b{white-space:nowrap;}
      }
      .pdf-mileage-odo-value{color:#1d1d1f;font-weight:500;}
      .pdf-country-flag-wrap{
        display:inline-flex;align-items:center;justify-content:flex-end;gap:8px;
        font-family:Inter,sans-serif!important;font-size:11px!important;
        font-weight:500!important;color:#374151!important;line-height:1.2;
      }
      .pdf-country-flag{
        font-style:normal;font-variant:normal;letter-spacing:0;
        font-size:1.2075em;line-height:1;display:inline-flex;align-items:center;justify-content:center;
        flex-shrink:0;
        font-family:"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",Inter,sans-serif;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-country-code{
        letter-spacing:0.04em;font-variant-numeric:tabular-nums;text-transform:uppercase;
        font-family:Inter,sans-serif!important;font-size:11px!important;font-weight:500!important;
        color:#374151!important;
      }
      .pdf-mileage-chart-wrap{
        margin:0 0 8px;padding:0;border:0;background:transparent;box-shadow:none;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-mileage-chart-wrap--compact .pdf-mileage-chart-svg{max-height:128px;}
      .pdf-mileage-chart-svg{display:block;width:100%;max-width:none;height:auto;margin:0;}
      .pdf-mileage-chart-fill{fill:url(#pdfMileageBlendFade);stroke:none;}
      .pdf-mileage-chart-path{
        stroke:${PDF_MILEAGE_CHART_LINE};stroke-width:2.2;fill:none;stroke-linecap:round;stroke-linejoin:round;
      }
      .pdf-mileage-chart-dot{
        fill:#fff;stroke:${PDF_MILEAGE_CHART_LINE};stroke-width:1.75;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-mileage-chart-year{
        fill:${PDF_MILEAGE_CHART_AXIS};font-family:Inter,sans-serif;font-size:8px;font-weight:500;
      }
      .pdf-mileage-chart-wrap--compact .pdf-mileage-chart-year{font-size:7.5px;}
      .pdf-mileage-chart-legend{
        display:flex;align-items:center;gap:6px;padding:0 10px 8px 12px;
        font-size:var(--pdf-fs-table);color:#64748b;
      }
      .pdf-mileage-chart-legend-line{
        display:inline-block;width:14px;height:3px;border-radius:2px;background:${PDF_MILEAGE_CHART_LINE};
        flex-shrink:0;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-mileage-chart-legend-text{font-weight:600;color:#475569;}
      .pdf-source-count-note{
        margin:8px 0 0;
        font-size:0.62rem;
        color:#64748b;
        line-height:1.4;
      }
      .pdf-source-count-note--mileage{
        font-size:9.5px!important;
        line-height:1.35!important;
        letter-spacing:0!important;
        color:#64748b!important;
      }
      .pdf-mileage-source-count-title{
        display:block!important;
        margin:0!important;
        font-weight:500!important;
      }
      .pdf-mileage-chart-rollback{
        stroke:#8A1C1C!important;stroke-width:3!important;stroke-linecap:round;fill:none;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-mileage-chart-wrap--has-anomaly .pdf-mileage-chart-path{stroke-width:2.6;}
      .pdf-mileage-chart-legend-anomaly{
        display:inline-flex;align-items:center;gap:5px;margin-left:14px;
      }
      .pdf-mileage-chart-marker{
        fill:#8A1C1C;stroke:#fff;stroke-width:1.2;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-mileage-chart-legend-rollback{
        display:inline-block;width:14px;height:3px;border-radius:2px;background:#8A1C1C;
        flex-shrink:0;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-src-mileage-spark{
        margin:0 0 8px;padding:0;border:0;background:transparent;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-src-mileage-spark-svg{display:block;width:100%;max-width:none;height:auto;margin:0;}
      .pdf-src-mileage-spark-svg .pdf-src-mileage-spark-year{font-size:6px;}
      .pdf-src-mileage-spark-grid{stroke:#EEF1F5;stroke-width:1;}
      .pdf-src-mileage-spark-axis{stroke:#B8C1CD;stroke-width:1;}
      .pdf-src-mileage-spark-nodata{stroke:#94A3B8;stroke-width:1.4;stroke-dasharray:2.5 3.5;stroke-linecap:round;fill:none;}
      .pdf-src-mileage-spark-path{
        stroke-width:2.2;fill:none;stroke-linecap:round;stroke-linejoin:round;
      }
      .pdf-src-mileage-spark .pdf-svc-span,
      .pdf-mileage-chart-wrap .pdf-svc-span{
        margin:8px 0 0;background:#fff;
      }
      .pdf-mileage-chart-wrap .pdf-svc-span{margin:8px 10px 8px 12px;}
      .pdf-data-alert-wrap{
        display:inline-flex;align-items:center;gap:8px;max-width:100%;vertical-align:middle;
      }
      .pdf-data-alert-ico{flex-shrink:0;display:block;line-height:0;}
      .pdf-csdd-alert-wrap{
        display:flex;align-items:center;gap:8px;width:100%;
      }
      .pdf-num-warn{font-size:var(--pdf-fs-table)!important;line-height:1.2;font-family:Inter,sans-serif!important;vertical-align:middle;}
      .pdf-num-warn--yellow .pdf-num-warn-digits{
        color:#000!important;font-weight:600!important;
      }
      .pdf-num-warn--red .pdf-num-warn-digits{
        color:#0f172a!important;font-weight:700!important;
      }
      .pdf-loss-amt-ico,.pdf-warn-tri-ico{flex-shrink:0;display:block;width:13px;height:13px;}
      .pdf-warn-tri-ico--lg{width:17px!important;height:17px!important;}
      .pdf-price-drop-wrap{display:inline-flex;align-items:center;gap:6px;vertical-align:middle;}
      .pdf-price-drop-val{color:#000!important;font-weight:600!important;}
      .pdf-price-drop-ico{display:inline-flex;align-items:center;justify-content:center;line-height:0;}
      .pdf-price-drop-arrow{flex-shrink:0;display:block;width:17px;height:17px;}
      .pdf-listing-price-history,.pdf-ltab-loss-history{margin:0 0 10px;border:1px solid var(--pdf-line);border-radius:var(--pdf-radius-inner);overflow:hidden;background:#fff;}
      /* Sludinājuma cenu vēsture - smalks zaļgans tonis (ss.lv iedvesmots), bez pilna fona akcenta. */
      .pdf-listing-price-history--tirgus{
        border-color:var(--pdf-line);background:#fff;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-listing-price-history--tirgus .pdf-subhead--boxed{color:#0f172a;}
      .pdf-lh-hd{display:flex;justify-content:space-between;align-items:baseline;gap:12px;}
      .pdf-listing-price-history .pdf-lh-hd .pdf-subhead.pdf-subhead--boxed{margin:18px 0 8px 12px;}
      .pdf-lh-meta{margin:18px 12px 8px 0;font-size:var(--pdf-fs-table);color:#64748b;font-weight:500;white-space:nowrap;}
      .pdf-lh-table td{width:auto;}
      .pdf-lh-table td:nth-child(2){text-align:left;}
      .pdf-lh-table td:last-child{text-align:right;color:#64748b;font-weight:500;}
      .pdf-lh-table td.pdf-lh-dc{width:84px;}
      .pdf-lh-table tr.pdf-lh-same td{padding-top:5px;padding-bottom:5px;color:#94a3b8;font-weight:500;}
      .pdf-lh-km-gap{margin-left:4px;font-size:0.62rem;color:#64748b;font-weight:500;}
      .pdf-lh-table tr.pdf-lh-same .pdf-lh-km-gap{color:#94a3b8;}
      .pdf-lh-chip{
        display:inline-block;padding:2px 9px;border-radius:999px;background:#F1F5F9;color:#475569;
        font-size:var(--pdf-fs-label);font-weight:600;line-height:1.4;white-space:nowrap;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      /* LTAB zaudējumu tabula - tā pati baltā kartīte; sarkans paliek tikai summām. */
      .pdf-ltab-loss-history{
        border-color:var(--pdf-line);background:#fff;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-ltab-loss-history .pdf-subhead--boxed{color:#86868b;}
      /* Specifiskāks par .pdf-subhead:first-child - citādi virsraksts pielīp pie kartītes malas. */
      .pdf-subhead.pdf-subhead--boxed{margin:18px 12px 8px;}
      .pdf-listing-price-history-table{width:100%;border-collapse:collapse;font-size:var(--pdf-fs-table);font-weight:600;color:#0f172a;}
      .pdf-listing-price-history-table td{padding:7px 12px;border-bottom:1px solid var(--pdf-line-soft);width:33.33%;font-variant-numeric:tabular-nums;}
      .pdf-listing-price-history-table tr:last-child td{border-bottom:none;}
      .pdf-listing-price-history-table td:nth-child(2){text-align:center;}
      .pdf-listing-price-history-table td:last-child{text-align:right;color:#64748b;font-weight:500;}
      .pdf-listing-price-delta{margin-left:4px;font-size:0.62rem;font-weight:600;}
      .pdf-listing-price-delta--down{color:#0f172a;}
      .pdf-listing-price-delta--up{color:#0f172a;}
      .pdf-listing-price-delta--note{color:#64748b;font-weight:500;}
      .pdf-incident-source-vals{display:block;margin-top:3px;font-size:0.62rem;font-weight:500;color:#64748b;line-height:1.35;}
      .pdf-incident-count{
        flex-shrink:0;padding:3px 9px;border-radius:999px;background:#F8FAFC;color:#0f172a;
        font-size:var(--pdf-fs-label);font-weight:700;letter-spacing:0.01em;line-height:1.3;white-space:nowrap;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-inc-list{margin:0;padding:0;list-style:none;}
      /* 03.12 (Nila «jā» maketam v4 A): kompakta kartīte - shēma bez fona rāmja, summa neitrālā laukā. */
      .pdf-inc-item{display:block;margin:0 0 8px;break-inside:avoid;page-break-inside:avoid;}
      .pdf-inc-item:last-child{margin-bottom:0;}
      .pdf-incident-history-card{padding:0;border:none;background:transparent;overflow:visible;}
      .pdf-incident-card{padding:8px 14px 8px 8px;border:1px solid #E9EDF3;border-radius:12px;}
      /* 18.12 (Nils, makets A): bojājuma kartīte kā laika joslā - maigs gradients tonī, 1 px rāmis, līniju ikona tonī. */
      .pdf-life-card.pdf-incident-card--alert{background:linear-gradient(180deg,#F8EAE8 0%,#FCF5F4 40%,#fff 78%);border-color:rgba(138,28,28,.42);}
      .pdf-life-card.pdf-incident-card--warn{background:linear-gradient(180deg,#FBF0E4 0%,#FDF8F2 40%,#fff 78%);border-color:rgba(180,83,9,.42);}
      .pdf-incident-card .pdf-incident-kind-ico{display:inline-flex;width:15px;height:15px;}
      .pdf-incident-card .pdf-incident-kind-ico .pdf-line-ico{stroke:#8A1C1C;}
      .pdf-incident-card--warn .pdf-incident-kind-ico .pdf-line-ico{stroke:#B45309;}
      /* 18.12 (Nils, 5A): siluets bez baltās plāksnes - bilde ir caurspīdīga un stāv uz kartītes toņa. */
      .pdf-incident-card__main{
        display:grid;grid-template-columns:50px minmax(0,1fr) auto;gap:6px 14px;align-items:center;
      }
      .pdf-incident-card__car{display:flex;align-items:center;justify-content:center;background:transparent;border:none;padding:0;}
      .pdf-incident-card__car .pdf-dmg-sil{width:50px;}
      .pdf-incident-card__body{min-width:0;}
      .pdf-incident-card .pdf-life-card__kind{
        display:flex;align-items:center;gap:7px;margin:0;font-size:12px;font-weight:700;color:#0f172a;
      }
      .pdf-incident-kind-ico{flex:none;display:block;}
      .pdf-incident-card__meta{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:2px 0 0;font-size:10.5px;color:#64748b;}
      .pdf-incident-card__meta .pdf-life-date{font-size:10.5px;font-weight:600;color:#334155;}
      .pdf-incident-card__sep{color:#94a3b8;}
      .pdf-incident-card__meta .pdf-life-country{display:inline-flex;align-items:center;gap:4px;}
      .pdf-incident-dmg{margin:5px 0 0;display:grid;gap:2px;}
      .pdf-incident-dmg__row{
        display:grid;grid-template-columns:minmax(62px,min-content) minmax(0,1fr);gap:8px;margin:0;font-size:10.5px;line-height:1.4;color:#0f172a;
      }
      .pdf-incident-dmg__lab{
        font-size:8.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#64748B;padding-top:2px;
      }
      .pdf-incident-dmg__val{overflow-wrap:anywhere;}
      .pdf-inc-amount{text-align:right;min-width:112px;max-width:210px;}
      .pdf-inc-amount__l{margin:0;font-size:8.5px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#64748b;}
      /* 18.12 (Nils, makets A): summa bez pill - teksts tieši uz kartītes, vienots skaitļu stils. */
      .pdf-inc-amount__v{
        display:block;margin:2px 0 0;padding:0;border-radius:0;background:none;border:0;
        font-size:13px;font-weight:700;color:#0f172a;white-space:nowrap;font-variant-numeric:tabular-nums;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-incident-card__srcs{margin:5px 0 0;padding:0;border:none;display:flex;flex-direction:column;align-items:flex-end;gap:2px;}
      .pdf-incident-card__srcs .pdf-src-tags__item{font-size:10px;}
      .pdf-incident-card__srcs .pdf-src-tag__name{font-weight:500;}
      .pdf-incident-card__srcs .pdf-src-tag__val{display:inline-block;min-width:84px;text-align:right;font-variant-numeric:tabular-nums;}
      .pdf-dmg-sil{display:block;width:120px;height:auto;max-width:100%;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
      .pdf-listing-price-history-foot{
        display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;
        background:#F7F9FC;border-top:1px solid var(--pdf-line-soft);
        padding:8px 12px;font-size:var(--pdf-fs-table);color:#64748b;font-weight:500;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-listing-price-history-foot strong{font-weight:700;color:#0f172a;}
      .pdf-listing-price-history-foot strong.pdf-stat-tone--down{color:#0f172a;}
      .pdf-listing-price-history-foot strong.pdf-stat-tone--up{color:#0f172a;}
      .pdf-listing-price-history-foot strong.pdf-stat-tone--alert{color:#0f172a;}
      .pdf-ltab-loss-history .pdf-listing-price-history-foot{
        background:#F7F9FC;border-top-color:var(--pdf-line-soft);
      }
      .mirror-block{margin:0 0 10px;padding:0 0 8px;border-bottom:1px solid #f1f5f9;}
      .mirror-block.pdf-surface-card{border-bottom:none;padding-bottom:0;margin-bottom:12px;}
      .mirror-block-head{display:flex;align-items:center;gap:8px;margin:0 0 6px;}
      .mirror-ico{color:${PDF_BRAND_BLUE_HEX};}
      .mirror-ico .pdf-ico{width:14px;height:14px;}
      .mirror-pre{
        white-space:pre-wrap;font-size:0.72rem;margin:0;padding:0;font-family:Inter,sans-serif!important;
        color:#1d1d1f;line-height:1.45;
      }
      .mirror-pre.pdf-manual-comment-body{
        display:block;
        box-sizing:border-box;
        width:100%;
        max-width:100%;
        margin:4px 0 0;
        padding:var(--pdf-pad-inner);
        box-decoration-break:clone;-webkit-box-decoration-break:clone;
        border:1px solid var(--pdf-comment-line);
        border-radius:10px;
        background:var(--pdf-comment-bg);
        font-size:calc(0.72rem + 1px)!important;
        font-weight:595!important;
        font-style:normal!important;
        line-height:1.45;
        color:#1d1d1f;
        white-space:pre-wrap;
        font-family:Inter,sans-serif!important;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-listing-analysis-chunk .mirror-pre.pdf-manual-comment-body{margin-top:10px;}
      .provin-report-doc .pdf-expert-section{
        border:1px solid var(--pdf-line)!important;background:#fff!important;
        box-shadow:var(--pdf-shadow)!important;
      }
      .pdf-expert-section .pdf-sec-head--brand{border-bottom-color:var(--pdf-line);}
      .pdf-expert-section h2.pdf-sec{font-size:var(--pdf-fs-sec);}
      .mirror-line{font-size:0.72rem;margin:0.25rem 0;line-height:1.45;}
      /* Faktu saraksti (CSDD, dīleris, transportlīdzekļa dati) - viena režģa un tipogrāfijas valoda. */
      .mirror-table{width:100%;border-collapse:collapse;font-size:var(--pdf-fs-table);margin:0;}
      .mirror-table td,.mirror-table th{
        padding:7px 0;border-bottom:1px solid var(--pdf-line-soft);vertical-align:top;text-align:left;
        line-height:1.45;
      }
      .mirror-table tr:last-child td{border-bottom:none;}
      .mirror-table thead th{
        font-size:var(--pdf-fs-label);font-weight:600;color:#86868b;text-transform:uppercase;letter-spacing:0.06em;
      }
      .mirror-table td:first-child{width:38%;color:#86868b;font-weight:500;padding-right:12px;}
      .mirror-table td:nth-child(2){color:#0f172a;}
      .mirror-table--csdd td.pdf-csdd-alert-td{
        width:100%!important;max-width:none!important;padding:5px 0!important;
      }
      .pdf-csdd-alert{
        flex:1;display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:4px;font-size:var(--pdf-fs-table)!important;line-height:1.25;
        border:1px solid #e8eaed;background:#fff;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-csdd-alert--red{background:#F9F0EF;border-color:rgba(138,28,28,.35);}
      .pdf-csdd-alert--yellow{background:#FBF4EC;border-color:rgba(180,83,9,.35);}
      .pdf-csdd-alert-label{width:38%;color:#86868b;font-weight:500;white-space:nowrap;}
      .pdf-csdd-alert-val{color:#0f172a;text-align:left;flex:1;min-width:0;}
      .pdf-csdd-alert-note{color:#0f172a;font-weight:600;}
      .mirror-table--csdd td.pdf-csdd-tech-compact{
        width:auto;max-width:none;white-space:normal;padding:5px 0 6px;
        font-size:var(--pdf-fs-table);line-height:1.35;color:#0f172a;text-align:left;
      }
      .pdf-csdd-tech-line{font-size:var(--pdf-fs-table);line-height:1.25;margin:0 0 3px;}
      .pdf-csdd-tech-line:last-child{margin-bottom:0;}
      .pdf-csdd-tech-bit{color:#1d1d1f;}
      .mirror-pre--csdd-dense{font-size:var(--pdf-fs-table)!important;line-height:1.3!important;margin:0 0 4px!important;}
      .mirror-table--csdd-defect-current{font-size:var(--pdf-fs-table)!important;margin:2px 0 6px!important;}
      .mirror-table--csdd-defect-current td,.mirror-table--csdd-defect-current th{padding:3px 5px!important;line-height:1.25!important;border-bottom:1px solid #f1f5f9!important;}
      .mirror-table--csdd-defect-historic{font-size:var(--pdf-fs-table)!important;margin:2px 0 4px!important;color:#64748b!important;}
      .mirror-table--csdd-defect-historic td,.mirror-table--csdd-defect-historic th{
        padding:3px 4px!important;line-height:1.25!important;border-bottom:1px solid #eef2f7!important;
        color:#64748b!important;
      }
      .mirror-table--csdd-defect-historic .pdf-csdd-defect-rating--1{color:#0f172a!important;font-weight:700;}
      .mirror-table--csdd-defect-historic .pdf-csdd-defect-rating--2{color:#0f172a!important;font-weight:700;}
      .mirror-table--csdd-defect-historic .pdf-csdd-defect-rating--3{color:#0f172a!important;font-weight:700;}
      .mirror-table--csdd-mh{font-size:var(--pdf-fs-table)!important;margin:2px 0 4px!important;}
      .mirror-table--csdd-mh td,.mirror-table--csdd-mh th{padding:3px 4px!important;line-height:1.25!important;border-bottom:1px solid #f1f5f9!important;}
      .mirror-table--csdd-mh thead th{font-size:var(--pdf-fs-table)!important;}
      .pdf-csdd-ta-section{margin-top:var(--pdf-gap-heading);}
      .pdf-csdd-ta-table-wrap{display:flex;flex-direction:column;gap:10px;}
      .pdf-csdd-ta-year-block{break-inside:avoid;page-break-inside:avoid;margin:0 0 16px;}
      /* Gads pie apskatēm - tā pati zilā skaitļa valoda kā laikposmā. */
      .pdf-csdd-ta-year-heading{
        margin:0 0 8px;font-size:13px;font-weight:700;letter-spacing:0.06em;color:#0f172a;
        font-variant-numeric:tabular-nums;
      }
      .pdf-csdd-ta-year-frame{
        padding:var(--pdf-pad-inner);border:1px solid var(--pdf-line);border-radius:var(--pdf-radius-inner);
        background:#FCFDFF;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-csdd-ta-warnings{margin:0 0 8px;display:flex;flex-direction:column;gap:6px;}
      .pdf-csdd-ta-warnings:last-child{margin-bottom:0;}
      .pdf-csdd-ta-warn{
        margin:0;padding:6px 8px;border-radius:4px;font-size:var(--pdf-fs-table);line-height:1.35;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-csdd-ta-warn--gray{border:1px solid #E2E8F0;background:#f8fafc;color:#0f172a;}
      .pdf-csdd-ta-warn--yellow{border:1px solid rgba(180,83,9,.35);background:#FBF4EC;color:#0f172a;}
      .pdf-csdd-ta-warn--red{border:1px solid rgba(138,28,28,.35);background:#F9F0EF;color:#0f172a;}
      .pdf-csdd-ta-inspection{margin:0 0 8px;}
      .pdf-csdd-ta-inspection:last-child{margin-bottom:0;}
      .pdf-csdd-ta-inspection-meta{
        margin:0 0 3px;font-size:var(--pdf-fs-table);font-weight:600;line-height:1.3;color:#1d1d1f;
      }
      .pdf-csdd-ta-extras{margin:0 0 4px;}
      .mirror-table--csdd-defect-2col{table-layout:fixed;width:100%;}
      .mirror-table--csdd-defect-2col .pdf-csdd-defect-col-nov{width:7.5em;}
      .mirror-table--csdd-defect-2col th.pdf-csdd-defect-th-nov{white-space:nowrap;padding-right:10px;}
      .mirror-table--csdd-defect-1col{table-layout:fixed;width:100%;}
      .mirror-table--csdd-defect-2col .pdf-csdd-defect-col-desc{width:auto;}
      .pdf-csdd-defect-rating{
        width:2.25em;min-width:2.25em;max-width:2.75em;text-align:left!important;white-space:nowrap;
        padding:3px 12px 3px 0!important;
      }
      .pdf-csdd-defect-desc{text-align:left!important;white-space:normal;width:auto;padding:3px 0 3px 4px!important;}
      .pdf-csdd-defect-empty{color:#64748b;font-style:italic;}
      .pdf-csdd-defect-rating--1{color:#0f172a!important;font-weight:700;}
      .pdf-csdd-defect-rating--2{color:#0f172a!important;font-weight:700;}
      .pdf-csdd-defect-rating--3{color:#0f172a!important;font-weight:700;}
      .mirror-table--csdd-defect-2col th:nth-child(1){
        width:2.25em;min-width:2.25em;text-align:left!important;white-space:nowrap;
        padding:3px 12px 3px 0!important;
      }
      .mirror-table--csdd-defect-2col th:nth-child(2){width:auto;text-align:left!important;padding:3px 0 3px 4px!important;}
      .mirror-table--csdd-defect-2col td.pdf-csdd-defect-rating{
        padding-right:12px!important;
      }
      .mirror-table--csdd-defect-2col td.pdf-csdd-defect-desc{
        padding-left:4px!important;
      }
      .pdf-csdd-owner-timeline{
        margin:var(--pdf-gap-heading) 0 0;padding:var(--pdf-pad-inner);border-radius:var(--pdf-radius-inner);
        background:#FCFDFF;border:1px solid var(--pdf-line);
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }
      .pdf-cv-subsection-title{
        margin:var(--pdf-gap-heading) 0 8px;font-size:var(--pdf-fs-label);font-weight:600;letter-spacing:0.07em;
        text-transform:uppercase;color:#86868b;
      }
      .pdf-cv-subsection-title:first-child{margin-top:0;}
      .pdf-csdd-owner-count{margin:0 0 6px;font-size:var(--pdf-fs-table);color:#1d1d1f;}
      .pdf-csdd-owner-events{display:flex;flex-direction:column;gap:3px;}
      .pdf-csdd-owner-event{display:flex;gap:8px;font-size:var(--pdf-fs-table);line-height:1.35;}
      .pdf-csdd-owner-date{min-width:72px;font-weight:600;color:#475569;}
      .pdf-csdd-owner-label{color:#1d1d1f;}
      .pdf-outvin-dealer-stack{margin:0;}
      .pdf-outvin-plain{font-size:var(--pdf-fs-base);line-height:1.5;color:#0f172a;margin:0;}
      .tabular{font-variant-numeric:tabular-nums;}
      .mirror-font-error{padding:16px;color:#0f172a;font-size:13px;}
${pdfDocFooterCss()}
      code{font-family:Inter,sans-serif!important;font-variant-numeric:normal!important;font-size:0.72rem;background:#f5f5f7;padding:1px 6px;border-radius:4px;}
      .pdf-vin{font-family:Inter,sans-serif!important;font-variant-numeric:normal!important;font-size:0.72rem;background:transparent;padding:0;}
      .pdf-flag-num{font-weight:600;}
      @media print{
        html,body{
          margin:0!important;
          padding:0!important;
          max-width:none!important;
          background:#fff!important;
          -webkit-print-color-adjust:exact!important;
          print-color-adjust:exact!important;
          color-adjust:exact!important;
        }
        body{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;}
        .no-print,.pdf-print-chrome,.pdf-print-ink-banner{display:none!important;visibility:hidden!important;height:0!important;margin:0!important;padding:0!important;overflow:hidden!important;}
        thead{display:table-header-group;}
        tfoot{display:table-footer-group;}
        .pdf-v1-panel--clean,.pdf-summary-tile,.pdf-doc-footer,.pdf-page-flow-chunk--avoid{
          break-inside:avoid-page!important;
          page-break-inside:avoid!important;
        }
      }
    ` +
    pdfLayoutDraftExtraCss() +
    CC_VIN_PDF_CSS +
    ASV_PDF_CSS +
    `
      .provin-report-doc .pdf-unified-mileage-zone.pdf-surface-card,
      .provin-report-doc .pdf-unified-incidents-zone.pdf-surface-card{
        margin:0 0 var(--pdf-gap-section)!important;padding:var(--pdf-pad-outer)!important;
        border:1px solid var(--pdf-line)!important;border-radius:var(--pdf-radius-outer)!important;
        background:#fff!important;box-shadow:var(--pdf-shadow)!important;
      }
    ` +
    PDF_CONSISTENCY_LAYER_CSS;
}

/**
 * 04.12 (Nils: «sakārto atstarpes, nobīdes, izmērus starp blokiem»): vienots mērogs pēdējā CSS slānī.
 * Sadaļas ķermenī katram blokam viena atstarpe (--pdf-gap-block), apakšvirsraksts -> saturs 8px, piezīmes 6px;
 * bloku pašu apakšējās atstarpes netiek skaitītas klāt (citādi 9/10/11/14/16 px dažādās sadaļās).
 * Apakšvirsraksti vienā stilā; «nav datu» un piezīmes bez kursīva; krāsu un fontu shēma nemainās.
 */
const PDF_CONSISTENCY_LAYER_CSS = `
      .provin-report-doc .pdf-source-section-body > *,
      .provin-report-doc .pdf-unified-mileage-zone__body > *,
      .provin-report-doc .pdf-unified-incidents-zone__body > *{margin-bottom:0!important;}
      .provin-report-doc .pdf-source-section-body > :first-child,
      .provin-report-doc .pdf-unified-mileage-zone__body > :first-child,
      .provin-report-doc .pdf-unified-incidents-zone__body > :first-child{margin-top:0!important;}
      .provin-report-doc .pdf-source-section-body > * + *,
      .provin-report-doc .pdf-unified-mileage-zone__body > * + *,
      .provin-report-doc .pdf-unified-incidents-zone__body > * + *{margin-top:var(--pdf-gap-block)!important;}
      .provin-report-doc .pdf-source-section-body > .pdf-subhead + *,
      .provin-report-doc .pdf-unified-mileage-zone__body > .pdf-subhead + *,
      .provin-report-doc .pdf-unified-incidents-zone__body > .pdf-subhead + *{margin-top:8px!important;}
      .provin-report-doc .pdf-source-section-body > .pdf-mileage-smart-note,
      .provin-report-doc .pdf-unified-mileage-zone__body > .pdf-mileage-smart-note,
      .provin-report-doc .pdf-source-section-body > .ah-foot,
      .provin-report-doc .pdf-unified-mileage-zone__body > .ah-foot{margin-top:6px!important;}
      .provin-report-doc .pdf-subhead{margin:0 0 8px;color:var(--pdf-ink-muted);}
      .provin-report-doc .pdf-top6{margin-bottom:0!important;}
      .provin-report-doc .pdf-top6 + *{margin-top:28px!important;}
      /* Nils 09.12 (makets #p1 B): ritms sadaļa-sadaļa 32 px, virsraksts-saturs 14 px - tikai šīs divas pārejas. */
      .provin-report-doc .pdf-top6 + .pdf-lifecycle-zone.pdf-unified-mileage-zone.pdf-surface-card{margin-top:32px!important;}
      .provin-report-doc .pdf-dealer-cover + .pdf-outvin-dealer-stack > .pdf-keep-head--vehicle:first-child,
      .provin-report-doc .pdf-svc-summary + .pdf-outvin-dealer-stack > .pdf-keep-head--vehicle:first-child,
      .provin-report-doc .pdf-svc-major + .pdf-outvin-dealer-stack > .pdf-keep-head--vehicle:first-child,
      .provin-report-doc .pdf-svc-empty + .pdf-outvin-dealer-stack > .pdf-keep-head--vehicle:first-child,
      .provin-report-doc .pdf-keep-head--dealer + .pdf-source-section-body > .pdf-outvin-dealer-stack:first-child > .pdf-keep-head--vehicle:first-child{margin-top:32px;}
      .provin-report-doc .pdf-keep-head--vehicle > .pdf-subhead{margin-bottom:14px!important;}
      .provin-report-doc .pdf-svc-empty,
      .provin-report-doc .pdf-csdd-defect-empty,
      .provin-report-doc .pdf-life-country-note,
      .provin-report-doc .pdf-mileage-smart-note,
      .provin-report-doc .pdf-mileage-cell-date{font-style:normal!important;}
      .provin-report-doc .pdf-csdd-defect-empty{color:var(--pdf-ink-muted);}
`;

/**
 * 02.12 (kļūda): dīleris ieslēgts, bet «OneAuto PDF» izslēgts - OneAuto dati ielādē tiek ieplūdināti dīlera
 * blokā, tāpēc slēdzis tika ignorēts. Tagad OneAuto rindas / komplektācija no PDF tiek izņemtas.
 */
function withOneautoPdfToggle(p: ClientReportPayload): ClientReportPayload {
  const vis = resolveReportDocVisibility(p);
  if (!vis.auto_records || vis.oneauto) return p;
  return {
    ...p,
    autoRecordsBlock: p.autoRecordsBlock ? stripOneautoFromAutoRecords(p.autoRecordsBlock) : p.autoRecordsBlock,
    oneautoBlock: null,
  };
}

/** Admin ķeksītis «Izvilkums» (pdfVisibility.izvilkums); dīlera un ASV atskaitēm nav. */
/** Izsoļu pārdošanas rindām - noslēguma cena no izsoles ieraksta (nevis publiskā cena ar maksām). */
function withAuctionPricesPayload(raw: ClientReportPayload): ClientReportPayload {
  const src = withOneautoPdfToggle(raw);
  return src.ccVinBlock?.thecarapiRecords?.length
    ? {
        ...src,
        ccVinBlock: {
          ...src.ccVinBlock,
          sales: salesWithAuctionFinalPrice(src.ccVinBlock.sales ?? [], src.ccVinBlock.thecarapiRecords),
        },
      }
    : src;
}

/** Tā pati redzamība, ko lieto PDF dokuments (dīlera / ASV / pilnā). */
function resolveReportDocVisibility(p: ClientReportPayload): PdfVisibilitySettings {
  const savedVis = mergePdfVisibility(p.pdfVisibility);
  if (isDealerOnlyReport(p)) {
    return {
      ...DEALER_ONLY_PDF_VISIBILITY,
      autoRecordsOilInterval: savedVis.autoRecordsOilInterval,
      autoRecordsEquipment: savedVis.autoRecordsEquipment,
    };
  }
  if (isAsvOnlyReport(p)) return ASV_ONLY_PDF_VISIBILITY;
  return savedVis;
}

function mileageOptsForVisibility(p: ClientReportPayload, vis: PdfVisibilitySettings): CollectUnifiedMileageOptions {
  return {
    omitCsddMileage: !vis.csdd || !vis.csddMileageTable,
    omitAutoRecords: !dealerPdfVisible(p, vis),
    omitCcVin: !vis.cc_vin,
    omitAsv: !vis.asv,
    omitVendorBlockTitles: vendorTitlesOmittedForPdf(vis),
    omitListingMileage: !vis.sludinajums,
  };
}

/** Dīlera PDF EXTRA: izvēle no payload; tukša, ja nav dīlera atskaite. */
function dealerExtraOf(p: ClientReportPayload): DealerExtraKey[] {
  return isDealerOnlyReport(p) ? normalizeDealerExtra(p.dealerExtra) : [];
}

/**
 * NOBRAUKUMA VĒSTURE + BOJĀJUMU VĒSTURE tieši tā, kā tās drukājas PDF (pilnā atskaite vai dīlera EXTRA).
 * Lieto gan PDF dokuments, gan admin «Priekšskats» - abos vienāda redzamība un avotu atlase.
 */
export function buildReportHistoryTablesHtml(
  rawPayload: ClientReportPayload,
  incidentPhotoDataUrls?: Map<string, string>,
): { mileageHtml: string; incidentsHtml: string } {
  const p = withAuctionPricesPayload(rawPayload);
  const vis = resolveReportDocVisibility(p);
  if (isDealerOnlyReport(p)) {
    const extra = dealerExtraOf(p);
    if (extra.length === 0) return { mileageHtml: "", incidentsHtml: "" };
    const cv = dealerExtraCombinedVisibility(vis, extra);
    // Tikai dīleris + izvēlētie avoti; admin komentāri / foto tikai, ja izvēlēti «+ Extra».
    const pX = payloadForPdfVisibility(p, cv);
    const mileageHtml = cv.unifiedMileage
      ? buildUnifiedMileageTableHtml(
          cv.mileageComment ? pX : { ...pX, mileageComment: "" },
          mileageOptsForVisibility(pX, cv),
        )
      : "";
    const incidentsHtml = cv.unifiedIncidents
      ? buildUnifiedIncidentsTableHtml(
          {
            ...pX,
            internalComment: cv.incidentsSummary ? p.internalComment : "",
            incidentPhotoGroups: cv.incidentPhotos ? p.incidentPhotoGroups : [],
            incidentPhotos: cv.incidentPhotos ? p.incidentPhotos : [],
          },
          cv,
          cv.incidentPhotos ? incidentPhotoDataUrls : undefined,
        )
      : "";
    return { mileageHtml, incidentsHtml };
  }
  if (isAsvOnlyReport(p)) return { mileageHtml: "", incidentsHtml: "" };
  const pVis = payloadForPdfVisibility(p, vis, { keepCsdd: true });
  const mileageHtml = buildUnifiedMileageTableHtml(
    vis.mileageComment ? p : { ...p, mileageComment: "" },
    mileageOptsForVisibility(p, vis),
  );
  const incidentsHtml = buildUnifiedIncidentsTableHtml(
    {
      ...pVis,
      internalComment: vis.incidentsSummary ? p.internalComment : "",
      incidentPhotoGroups: vis.incidentPhotos ? p.incidentPhotoGroups : [],
      incidentPhotos: vis.incidentPhotos ? p.incidentPhotos : [],
    },
    vis,
    vis.incidentPhotos ? incidentPhotoDataUrls : undefined,
  );
  return { mileageHtml, incidentsHtml };
}

/**
 * «Signāli ārpus dīlera datiem» - dīlera PDF pēc dīlera datiem (pirms EXTRA un kājenes).
 * Tikai ja admins ieslēdzis un ir vismaz viens ķeksēts signāls. Bez skaitļiem, avotiem un verdikta.
 */
export function buildDealerSignalsSectionHtml(
  p: Pick<ClientReportPayload, "pdfReportKind" | "dealerSignals" | "dealerSignalsAuditLink" | "dealerSignalsTranslated">,
  lang: ClientReportLang,
): string {
  if (p.pdfReportKind !== "dealer") return "";
  const rows = dealerSignalsPdfRows(p.dealerSignals, lang, p.dealerSignalsTranslated);
  if (rows.length === 0) return "";
  const head = sectionHeadBrand(sectionIconPdfHtml("flag"), DEALER_SIGNALS_SECTION_TITLE[lang]);
  const body = rows
    .map(
      (r) =>
        `<tr class="pdf-dealer-signal-row${DEALER_SIGNAL_ROW_TONE_CLASS[r.tone]}" data-signal="${escapeHtml(r.kind)}" data-signal-tone="${r.tone}"><td class="pdf-dealer-signal-title"><span class="pdf-dealer-signal-title__in"><span class="pdf-dealer-signal-ic">${dealerSignalChipIconSvg(r.kind)}</span><span>${escapeHtml(r.title)}</span></span></td><td class="pdf-dealer-signal-text">${escapeHtml(r.text)}</td></tr>`,
    )
    .join("");
  const url = (p.dealerSignalsAuditLink?.url ?? "").trim();
  const info = DEALER_SIGNALS_AUDIT_INFO[lang];
  // Nils 28.11 (makets B): pieticīga info rinda, zils un saite tikai vārds «pasūtīt»; bez cenas.
  const cta = /^https:\/\//.test(url)
    ? `<p class="pdf-dealer-signals-info"><span class="pdf-dealer-signals-info__ic"><svg ${DEALER_SIGNAL_CHIP_SVG_ATTRS}><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg></span><span>${escapeHtml(info.lead)}<a href="${escapeHtml(url)}">${escapeHtml(info.link)}</a></span></p>`
    : "";
  return `<section id="dealer-signals" class="pdf-dealer-signals pdf-page-flow-chunk" data-dealer-signals="${escapeHtml(rows.map((r) => r.kind).join(","))}">${head}<div class="pdf-dealer-signals-card"><table class="pdf-dealer-signals-table"><colgroup><col class="pdf-dealer-signal-col-title"/><col/></colgroup><tbody>${body}</tbody></table></div>${cta}</section>`;
}

/** Rindas klase pēc toņa (sarkans / oranžs / zils / zaļš; parasts - bez modifikatora). */
const DEALER_SIGNAL_ROW_TONE_CLASS: Record<DealerSignalTone, string> = {
  red: " pdf-dealer-signal-row--alert",
  orange: " pdf-dealer-signal-row--warn",
  blue: " pdf-dealer-signal-row--info",
  green: " pdf-dealer-signal-row--ok",
  neutral: "",
};

/** Žetona klase pēc toņa. */
const DEALER_SIGNAL_CHIP_TONE_CLASS: Record<DealerSignalTone, string> = {
  red: " pdf-dealer-chip--red",
  orange: " pdf-dealer-chip--orange",
  blue: " pdf-dealer-chip--blue",
  green: " pdf-dealer-chip--green",
  neutral: "",
};

const DEALER_SIGNAL_CHIP_SVG_ATTRS =
  'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

/** Žetona ikona pēc signāla tipa (makets B); noklusējums - karodziņš. */
const DEALER_SIGNAL_CHIP_ICON_PATHS: Partial<Record<DealerSignalItemKind, string>> & { flag: string } = {
  special_status:
    '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
  incidents:
    '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  us_history:
    '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  foreign_registry:
    '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  auction_photos:
    '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  archive_photos: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
  extra_history: '<path d="M3 12a9 9 0 1 0 3-6.7"/><polyline points="3 3 3 9 9 9"/><polyline points="12 7 12 12 15 14"/>',
  mileage_mismatch: '<path d="M4.9 19a9 9 0 1 1 14.2 0"/><path d="M12 14l4-5"/><circle cx="12" cy="14" r="1.5"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
};

function dealerSignalChipIconSvg(kind: DealerSignalItemKind): string {
  // Brīvajam ierakstam (Nils 01.12) - karogs.
  const paths = DEALER_SIGNAL_CHIP_ICON_PATHS[kind] ?? DEALER_SIGNAL_CHIP_ICON_PATHS.flag;
  return `<svg ${DEALER_SIGNAL_CHIP_SVG_ATTRS}>${paths}</svg>`;
}

/**
 * Nils 28.11 (makets B, «uzreiz produkcijā»): dīlera PDF 1. lapā zem «VIN · jauda» - signālu žetoni.
 * Tie paši nosaukumi kā pilnajā sadaļā; bez skaitļiem, avotiem un verdikta. Pilnā tabula paliek savā vietā.
 */
export function buildDealerSignalsHeroChipsHtml(
  p: Pick<ClientReportPayload, "pdfReportKind" | "dealerSignals" | "dealerSignalsAuditLink" | "dealerSignalsTranslated">,
  lang: ClientReportLang,
): string {
  if (p.pdfReportKind !== "dealer") return "";
  const rows = dealerSignalsPdfRows(p.dealerSignals, lang, p.dealerSignalsTranslated);
  if (rows.length === 0) return "";
  const chips = rows
    .map((r) => {
      const tone = DEALER_SIGNAL_CHIP_TONE_CLASS[r.tone];
      return `<span class="pdf-dealer-chip${tone}" data-signal="${escapeHtml(r.kind)}"><span class="pdf-dealer-chip__ic">${dealerSignalChipIconSvg(r.kind)}</span>${escapeHtml(r.title)}</span>`;
    })
    .join("");
  return `<div class="pdf-dealer-chips" data-dealer-signal-chips="${escapeHtml(rows.map((r) => r.kind).join(","))}"><p class="pdf-dealer-chips__lbl">${escapeHtml(DEALER_SIGNALS_SECTION_TITLE[lang])}</p><div class="pdf-dealer-chips__row">${chips}</div><p class="pdf-dealer-chips__more"><a href="#dealer-signals">${escapeHtml(DEALER_SIGNALS_HERO_MORE[lang])}</a></p></div>`;
}

/** CSDD papildu bloki bez CSDD ķekša - CSDD sadaļa tik un tā drukājas (bloki ir tās daļa). */
function srcExtraKeys(extra: readonly DealerExtraKey[]): DealerExtraKey[] {
  return extra.includes(DEALER_EXTRA_CSDD_BLOKI_KEY) && !extra.includes("csdd") ? [...extra, "csdd"] : [...extra];
}

/**
 * «+ Extra» - Ieteikumi un analīze (Nils 29.11): sludinājuma analīze un eksperta teksti ar tiem pašiem
 * renderētājiem kā AUDITS PDF. Skaidra izvēle ir pārāka par dīlera noklusējumu (arī «Ieteikumi klātienes
 * apskatei», kas dīlera PDF automātiski nedrukājas). Virsraksti vispārīgi, bez portālu logo.
 */
function buildDealerExtraAnalysisHtml(
  p: ClientReportPayload,
  extra: readonly DealerExtraKey[],
  lang: ClientReportLang,
  listingAnalysisPhotoDataUrls?: Map<string, string>,
  sourceBlockPhotoDataUrls?: Map<string, string>,
): string {
  const has = (k: DealerExtraKey) => extra.includes(k);
  const head = (html: string, k: keyof typeof DEALER_EXTRA_ANALYSIS_PDF_TITLES) =>
    html
      ? genericizeSectionHead(
          html,
          sectionIconPdfHtml(DEALER_EXTRA_ANALYSIS_PDF_ICONS[k]),
          DEALER_EXTRA_ANALYSIS_PDF_TITLES[k][lang],
        )
      : "";
  const listing = has("sludinajums")
    ? buildListingAnalysisPriorityHtml(
        { ...p, tirgusForm: p.tirgusForm ?? null },
        { ...DEALER_ONLY_PDF_VISIBILITY, sludinajums: true },
        listingAnalysisPhotoDataUrls,
        sourceBlockPhotoDataUrls,
      )
    : "";
  const expert = (k: "irissTechnicalRisks" | "irissInspection" | "irissSummary", raw: string, icon: SectionIconId) => {
    if (!has(k)) return "";
    const text = (k === "irissInspection" ? applyPaintGaugeStaticBlock(raw.trim()) : raw).trim();
    return text ? head(buildExpertPdfSectionHtml(sectionIconPdfHtml(icon), DEALER_EXTRA_ANALYSIS_PDF_TITLES[k].lv, text), k) : "";
  };
  return [
    head(listing, "sludinajums"),
    expert("irissTechnicalRisks", p.tehniskoRiskuAnalize ?? "", "wrench"),
    expert("irissInspection", p.apskatesPlāns ?? "", "car"),
    expert("irissSummary", p.iriss ?? "", "fileSearch"),
  ]
    .filter(Boolean)
    .join("\n");
}

/** «EXTRA · Papildu dati» - dīlera PDF beigās (pirms kājenes). Tukšs, ja nekas nav izvēlēts vai nav datu. */
function buildDealerExtraSectionHtml(
  rawPayload: ClientReportPayload,
  args: {
    lang: ClientReportLang;
    ccVinPhotoDataUrls?: Map<string, string>;
    asvPhotoDataUrls?: Map<string, string>;
    sourceBlockPhotoDataUrls?: Map<string, string>;
    incidentPhotoDataUrls?: Map<string, string>;
    listingAnalysisPhotoDataUrls?: Map<string, string>;
  },
): string {
  const p = withAuctionPricesPayload(rawPayload);
  const extra = dealerExtraOf(p);
  if (extra.length === 0) return "";
  const tables = buildReportHistoryTablesHtml(rawPayload, args.incidentPhotoDataUrls);
  const srcVis = dealerExtraSourcesOnlyVisibility(extra);
  const cv = dealerExtraCombinedVisibility(resolveReportDocVisibility(p), extra);
  const pSrc = payloadForPdfVisibility(p, srcVis);
  const sourcesHtml = buildAvotuDatiSectionHtml(
    pSrc,
    srcVis,
    undefined,
    args.ccVinPhotoDataUrls,
    args.asvPhotoDataUrls,
    args.sourceBlockPhotoDataUrls,
    args.lang,
    { sparkVis: cv, extra: { keys: dealerExtraSourceKeys(srcExtraKeys(extra)), lang: args.lang } },
  );
  const analysisHtml = buildDealerExtraAnalysisHtml(
    p,
    extra,
    args.lang,
    args.listingAnalysisPhotoDataUrls,
    args.sourceBlockPhotoDataUrls,
  );
  const parts = [tables.mileageHtml, tables.incidentsHtml, sourcesHtml, analysisHtml].filter(Boolean);
  if (parts.length === 0) return "";
  const head = `<div class="pdf-page-flow-chunk pdf-dealer-extra-head" role="heading" aria-level="1">${sectionHeadBrand(
    sectionIconPdfHtml("layers"),
    DEALER_EXTRA_SECTION_TITLE[args.lang],
  )}</div>`;
  return `<div class="pdf-dealer-extra" data-dealer-extra="${escapeHtml(extra.join(","))}">${head}\n${parts.join("\n")}</div>`;
}

/**
 * Admin izvēlne «+ Extra»: kurām sadaļām šim pasūtījumam ir dati un cik ierakstu (kopējām tabulām - ar pašreizējo
 * avotu izvēli, jo tabulās nonāk tikai izvēlētie avoti + dīleris).
 */
export function dealerExtraAvailability(
  rawPayload: ClientReportPayload,
  selected: readonly DealerExtraKey[] = [],
): DealerExtraAvailability[] {
  const p = withAuctionPricesPayload({ ...rawPayload, pdfReportKind: "dealer" });
  const out: DealerExtraAvailability[] = [];
  const badgeCount = (html: string): number => {
    const m = html.match(/class="pdf-src-count-badge[^"]*">(\d+)/);
    return m ? Number(m[1]) : 0;
  };
  const sourceHtml = (keys: DealerExtraKey[]): string => {
    const srcVis = dealerExtraSourcesOnlyVisibility(keys);
    return buildAvotuDatiSectionHtml(
      payloadForPdfVisibility(p, srcVis),
      srcVis,
      undefined,
      undefined,
      undefined,
      undefined,
      "lv",
      { extra: { keys: dealerExtraSourceKeys(srcExtraKeys(keys)), lang: "lv" } },
    );
  };
  const textOf = (html: string | null | undefined) =>
    adminRichHtmlToPdfSafeHtml(stripIrissBrandStamp(html ?? ""))
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .trim();
  const tableSel = (key: DealerExtraKey) =>
    normalizeDealerExtra([...selected.filter((k) => dealerExtraGroupOf(k) !== "tables"), key]);
  for (const key of DEALER_EXTRA_MENU_KEYS) {
    let count = 0;
    let has = false;
    if (key === "unifiedMileage" || key === "unifiedIncidents") {
      const sel = tableSel(key);
      const cv = dealerExtraCombinedVisibility(resolveReportDocVisibility(p), sel);
      const pX = payloadForPdfVisibility(p, cv);
      if (key === "unifiedMileage") {
        const rows = prepareUnifiedMileageDisplayRows(
          collectUnifiedMileageRows(
            {
              csddForm: pX.csddForm,
              autoRecordsBlock: pX.autoRecordsBlock,
              oneautoBlock: pX.oneautoBlock ?? null,
              ccVinBlock: pX.ccVinBlock ?? null,
              asvBlock: pX.asvBlock ?? null,
              manualVendorBlocks: pX.manualVendorBlocks,
              citiAvotiBlock: pX.citiAvoti ?? null,
              tirgusForm: pX.tirgusForm ?? null,
              listingUrl: pX.listingUrl ?? null,
            },
            mileageOptsForVisibility(pX, cv),
          ),
        );
        count = rows.length;
      } else {
        const collected = collectUnifiedIncidentRows({
          manualVendorBlocks: pX.manualVendorBlocks ?? null,
          manualLtabBlock: pX.manualLtabBlock ?? null,
          ccVinBlock: cv.cc_vin ? pX.ccVinBlock ?? null : null,
          asvBlock: cv.asv ? pX.asvBlock ?? null : null,
        });
        count = collected.length
          ? aggregateUnifiedIncidents(collected, collectUnifiedIncidentDamageDetails(pX.manualVendorBlocks ?? null)).uniqueCount
          : 0;
      }
      has = count > 0;
    } else if (key === "mileageComment") {
      has = textOf(p.mileageComment).length > 0;
    } else if (key === "incidentsSummary") {
      has = textOf(p.internalComment).length > 0;
    } else if (key === "incidentPhotos") {
      count =
        (p.incidentPhotos ?? []).length + (p.incidentPhotoGroups ?? []).reduce((n, g) => n + (g.photos?.length ?? 0), 0);
      has = count > 0;
    } else if (key === "irissTechnicalRisks") {
      has = textOf(p.tehniskoRiskuAnalize).length > 0;
    } else if (key === "irissInspection") {
      has = textOf(p.apskatesPlāns).length > 0;
    } else if (key === "irissSummary") {
      has = textOf(p.iriss).length > 0;
    } else if (key === "sludinajums") {
      const la = p.listingAnalysis;
      const photoN = (la?.photos?.length ?? 0) + (la?.photoGroups ?? []).reduce((n, g) => n + (g.photos?.length ?? 0), 0);
      has = photoN > 0 || buildDealerExtraAnalysisHtml(p, ["sludinajums"], "lv").trim().length > 0;
    } else if (key === DEALER_EXTRA_CSDD_BLOKI_KEY) {
      // Bloki ir CSDD sadaļas daļa - pieejami, ja ar tiem CSDD sadaļa atšķiras.
      const withBloki = sourceHtml([key]);
      has = withBloki.trim().length > 0 && withBloki !== sourceHtml(["csdd"]);
    } else {
      const html = sourceHtml([key]);
      has = html.trim().length > 0;
      count = has ? badgeCount(html) : 0;
    }
    if (has) out.push({ key, label: DEALER_EXTRA_ADMIN_LABELS[key], count, group: dealerExtraGroupOf(key) });
  }
  return out;
}

/** Admin «Priekšskats»: cilnes saturs ar PDF CSS (bez Chromium, bez PDF faila). */
export type ReportPreviewTab = "all" | "mileage" | "incidents";

/**
 * «Priekšskats» (Nils 27.11): rāda VISUS pasūtījumā esošos datus - arī dīlera datu pasūtījumam (agrāk dīlera
 * payload bez «+ Extra» atgrieza tukšas tabulas -> «Nav datu», lai gan CSDD/avotu/dīlera dati bija).
 * Pilnā atskaite, visas sadaļas un visi avoti ieslēgti; «Izvilkums» kā pasūtījumā.
 */
/** Dīlera PDF titulbilde zem augšējās joslas - tā pati figūra kā audita titulbildei. */
export function buildDealerPhotosCoverHtml(
  p: Pick<ClientReportPayload, "pdfReportKind" | "dealerPhotos">,
  dataUrls: Map<string, string> | undefined,
): string {
  if (p.pdfReportKind !== "dealer") return "";
  const id = p.dealerPhotos?.coverId?.trim() ?? "";
  const src = id ? (dataUrls?.get(id) ?? "") : "";
  if (!src.startsWith("data:image/") || /["<>\s]/.test(src)) return "";
  return `<figure class="pdf-cover-photo"><img class="pdf-cover-photo__img" src="${src}" alt=""/></figure>`;
}

/** Dīlera PDF galerija «Fotogrāfijas» (atlasītās «Sūtīt klientam») - tas pats režģis kā audita foto pielikumam. */
export function buildDealerPhotosGalleryHtml(
  p: Pick<ClientReportPayload, "pdfReportKind" | "dealerPhotos">,
  dataUrls: Map<string, string> | undefined,
  lang: ClientReportLang,
): string {
  if (p.pdfReportKind !== "dealer") return "";
  const ids = (p.dealerPhotos?.galleryIds ?? []).filter((id) => dataUrls?.get(id));
  if (ids.length === 0) return "";
  const inner = buildSourcePhotoGroupsPdfHtml(
    [{ title: "", photos: ids.map((id) => ({ id })) }],
    [],
    dataUrls,
    (g) => g as { title: string; photos: { id: string }[] }[],
    "appendix",
  );
  if (!inner) return "";
  const head = sectionHeadBrand(sectionIconPdfHtml("camera"), dealerPhotosGalleryTitle(lang));
  return `<div class="pdf-unified-mileage-zone pdf-surface-card pdf-dealer-photos" role="region">${head}<div class="pdf-source-section-body">${inner}</div></div>`;
}

export function reportPreviewPayload(p: ClientReportPayload): ClientReportPayload {
  const vis = mergePdfVisibility(p.pdfVisibility);
  // `fields` / `values` (lauku slēdži, labojumi) nav boolean - priekšskatījumā bloku līmenī viss ieslēgts.
  const allOn = Object.fromEntries(
    Object.keys(vis)
      .filter((k) => k !== "fields" && k !== "values")
      .map((k) => [k, true]),
  ) as unknown as PdfVisibilitySettings;
  allOn.izvilkums = vis.izvilkums === true;
  return {
    ...p,
    pdfReportKind: p.pdfReportKind === "business" ? "business" : "full",
    dealerExtra: null,
    pdfVisibility: allOn,
  };
}

const PREVIEW_DATE_FMT = new Intl.DateTimeFormat("lv-LV", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Riga",
});

function previewFormatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function buildReportPreviewDocumentHtml(
  rawPayload: ClientReportPayload,
  tab: ReportPreviewTab = "all",
): string {
  const payload = reportPreviewPayload(rawPayload);
  if (tab === "all") {
    return buildClientReportDocumentHtml({
      payload,
      portfolio: [],
      pdfInsights: [],
      dateFmt: PREVIEW_DATE_FMT,
      formatBytes: previewFormatBytes,
      lang: "lv",
    });
  }
  const { mileageHtml, incidentsHtml } = buildReportHistoryTablesHtml(payload);
  const body = (tab === "mileage" ? mileageHtml : incidentsHtml) || '<p class="pdf-preview-empty">Nav datu</p>';
  return `<!DOCTYPE html><html lang="lv"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><meta name="color-scheme" content="light"/>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet"/>
<style>${clientReportPrintCss()}
${CLIENT_REPORT_SCREEN_A4_CSS}
.pdf-preview-empty{font:500 13px Inter,system-ui,sans-serif;color:#b42318;padding:24px 4px;}
</style></head><body class="provin-report-doc"><div class="sheet">${body}</div></body></html>`;
}

export function isIzvilkumsReport(p: Pick<ClientReportPayload, "pdfVisibility" | "pdfReportKind">): boolean {
  if (p.pdfReportKind === "dealer" || p.pdfReportKind === "asv") return false;
  return mergePdfVisibility(p.pdfVisibility).izvilkums === true;
}

export function buildClientReportDocumentHtml(args: ClientReportDocumentArgs): string {
  // 03.12 (Nils): furgoniem visās shēmās (negadījumi, izsoles, lakas karte) furgona siluets.
  // 04.12 (Nils): viens tīrīšanas solis visam gatavajam HTML - etiķetes ar lielo burtu, bez garajām defisēm.
  // 23.12 (Nils): drukai tīri melns / neitrāli pelēks teksts un nekādas caurspīdības.
  return applyPdfPrintPalette(
    applyPdfTextNormalization(
      withVehicleSilhouette(payloadIsVan(args.payload), () => buildClientReportDocumentHtmlInner(args)),
    ),
  );
}

export type ClientReportDocumentArgs = {
  payload: ClientReportPayload;
  portfolio: ClientReportPortfolioRow[];
  pdfInsights: PdfPortfolioFileInsight[];
  dateFmt: Intl.DateTimeFormat;
  formatBytes: (n: number) => string;
  listingAnalysisPhotoDataUrls?: Map<string, string>;
  autoRecordsPhotoDataUrls?: Map<string, string>;
  ccVinPhotoDataUrls?: Map<string, string>;
  asvPhotoDataUrls?: Map<string, string>;
  incidentPhotoDataUrls?: Map<string, string>;
  sourceBlockPhotoDataUrls?: Map<string, string>;
  /** Dīlera PDF atlasītās bildes (jau saspiestas, ar blur), sk. `payload.dealerPhotos`. */
  dealerPhotoDataUrls?: Map<string, string>;
  /** Papīra versija ar palielinātu kontrastu - digitālo PDF CSS nemaina. */
  printInk?: boolean;
  /** EN/RU: statiskais apvalks tiek tulkots ar "sweep" pāri gatavajam HTML. Dinamiskais teksts (✨ komentāri)
   * jātulko UN jāieliek `payload` PIRMS šī izsaukuma (sk. lib/client-report-translatable-fields.ts). */
  lang?: ClientReportLang;
};

function buildClientReportDocumentHtmlInner(args: ClientReportDocumentArgs): string {
  const {
    payload: rawPayload,
    dateFmt,
    lang = "lv",
    listingAnalysisPhotoDataUrls,
    autoRecordsPhotoDataUrls,
    ccVinPhotoDataUrls,
    asvPhotoDataUrls,
    incidentPhotoDataUrls,
    sourceBlockPhotoDataUrls,
    dealerPhotoDataUrls,
    printInk = false,
  } = args;
  const withAuctionPrices = withAuctionPricesPayload;
  const p: ClientReportPayload = withAuctionPrices(rawPayload);
  // Fakti no oriģinālā (LV) payload pirms AI tulkojuma - skaitļi vienādi visās valodās (25.11).
  const pFacts: ClientReportPayload = rawPayload.factsSource
    ? withAuctionPrices({ ...rawPayload.factsSource, factsSource: null })
    : p;
  const dealerOnly = isDealerOnlyReport(p);
  const asvOnly = isAsvOnlyReport(p);
  const businessBrand = isBusinessBrandReport(p);
  const b2bInternational = isB2bInternationalClientReport(p);
  const izvilkums = !dealerOnly && !asvOnly && isIzvilkumsReport(p);
  const includeLvSuffix = !b2bInternational;
  const logoSvg = provincLogoSvg({ includeLvSuffix });
  const vis = resolveReportDocVisibility(p);

  const money =
    p.amountTotal == null
      ? "-"
      : new Intl.NumberFormat(clientReportDateLocale(lang), {
          style: "currency",
          currency: p.currency ?? "EUR",
        }).format(p.amountTotal / 100);

  const lines: string[] = [];
  lines.push('<div class="sheet">');
  const now = new Date();
  // Dīlera atskaitei 1. lapas kopsavilkuma nav - tikai tā pati augšējā josla (logo, veids, datums).
  if (dealerOnly) {
    lines.push(buildPdfTopBarOnlyHtml({ logoSvg, ...pdfTopKind(p, lang), dateLabel: pdfTopDateLabel(now) }));
    const dealerCover = buildDealerPhotosCoverHtml(rawPayload, dealerPhotoDataUrls);
    if (dealerCover) lines.push(dealerCover);
  }

  // Kopsavilkums, laikjosla, negadījumi: tikai PDF iekļautie avoti (CSDD identitātei kopsavilkumā paliek).
  const pVis = dealerOnly ? p : payloadForPdfVisibility(p, vis, { keepCsdd: true });
  const pVisFacts = pFacts === p ? pVis : dealerOnly ? pFacts : payloadForPdfVisibility(pFacts, vis, { keepCsdd: true });
  const pVisTimeline = dealerOnly ? pFacts : payloadForPdfVisibility(pFacts, vis);

  // Viena kartīšu valoda kopsavilkumā: manuālās (admin) → automātiskie brīdinājumi → informatīvās.
  const summaryBannerTiles = vis.alerts
    ? buildPdfSummaryBannerTiles({
        manualBanners: mergeProvinManualBanners(pVis.manualBanners),
        alertBanners: filterAlertBannersForPdf(
          computeProvinAlertBannersFromPayloadSlice({
            csddForm: pVisFacts.csddForm,
            autoRecordsBlock: pVisFacts.autoRecordsBlock ?? null,
            oneautoBlock: pVisFacts.oneautoBlock ?? null,
            ccVinBlock: pVisFacts.ccVinBlock ?? null,
            asvBlock: pVisFacts.asvBlock ?? null,
            manualVendorBlocks: pVisFacts.manualVendorBlocks ?? null,
            citiAvotiBlock: pVisFacts.citiAvoti ?? null,
            manualLtabBlock: pVisFacts.manualLtabBlock ?? null,
            tirgusForm: pVisFacts.tirgusForm ?? null,
            listingUrl: pVisFacts.listingUrl ?? null,
          }),
          pVis.pdfBannerInclude,
        ),
        infoBanners: filterInfoBannersForPdf(
          computeProvinInfoBannersFromPayloadSlice({
            csddForm: pVisFacts.csddForm,
            autoRecordsBlock: pVisFacts.autoRecordsBlock ?? null,
            oneautoBlock: pVisFacts.oneautoBlock ?? null,
            ccVinBlock: pVisFacts.ccVinBlock ?? null,
            asvBlock: pVisFacts.asvBlock ?? null,
            manualVendorBlocks: pVisFacts.manualVendorBlocks ?? null,
            manualLtabBlock: pVisFacts.manualLtabBlock ?? null,
            citiAvotiBlock: pVisFacts.citiAvoti ?? null,
          }, undefined, lang),
          pVis.pdfBannerInclude,
        ),
      })
    : [];
  // e.csdd brīdinājumi (23.11) - tikai ar admin ķeksi, pirms esošajām kartītēm.
  const csddWarningTiles =
    !dealerOnly && vis.csddPdfWarnings ? buildCsddWarningSummaryTiles(pVis.csddForm, lang) : [];
  // 1. lapas augšdaļa (makets 6a): aizstāj «ATSKAITES KOPSAVILKUMS» un «izmantotie avoti» bloku.
  const topPhoto = dealerOnly
    ? null
    : resolvePdfTopPhoto({
        ccVinBlock: pVis.ccVinBlock ?? null,
        ccVinPhotoDataUrls,
        listingAnalysis: vis.sludinajums ? (p.listingAnalysis ?? null) : null,
        listingAnalysisPhotoDataUrls,
        tirgusForm: vis.sludinajums ? (p.tirgusForm ?? null) : null,
        sourceBlockPhotoDataUrls,
        listingUrl: p.listingUrl,
      });
  if (!dealerOnly) {
    lines.push(
      buildPdfTopHtml({
        p,
        pVis,
        pVisFacts,
        vis,
        lang,
        logoSvg,
        leadTiles: csddWarningTiles,
        bannerTiles: summaryBannerTiles,
        photo: topPhoto,
        now,
      }),
    );
  }
  // Sludinājuma titulbilde paliek zem augšdaļas, ja augšā ir cita (izsoles) foto - dati nepazūd.
  // Dīlera PDF: sludinājuma titulbilde nekad (sludinājums var nonākt tikai «+ Extra» sadaļā).
  const coverPhotoHtml =
    dealerOnly || topPhoto?.listingCoverId ? "" : buildPdfCoverPhotoHtml(p, listingAnalysisPhotoDataUrls);
  if (coverPhotoHtml) lines.push(coverPhotoHtml);

  const aboutBlock = dealerOnly
    ? ""
    : buildPdfAboutReportBlock({
        order: p,
        money,
        dateFmt,
        show: { payment: vis.payment, vehicle: vis.vehicle, client: vis.client, notes: vis.notes },
        titleIconHtml: sectionIconPdfHtml("fileText"),
      });


  if (!dealerOnly) {
    const lifecycleHtml = buildPdfLifecycleTimelineHtml(pVisTimeline);
    if (lifecycleHtml) lines.push(lifecycleHtml);

    const tables = buildReportHistoryTablesHtml(rawPayload, incidentPhotoDataUrls);
    if (tables.mileageHtml) lines.push(tables.mileageHtml);
    if (tables.incidentsHtml) lines.push(tables.incidentsHtml);
  }

  const avotuHtml = buildAvotuDatiSectionHtml(
    p,
    vis,
    autoRecordsPhotoDataUrls,
    ccVinPhotoDataUrls,
    asvPhotoDataUrls,
    sourceBlockPhotoDataUrls,
    lang,
  );
  if (avotuHtml) lines.push(avotuHtml);

  if (dealerOnly) {
    const signalsHtml = buildDealerSignalsSectionHtml(rawPayload, lang);
    if (signalsHtml) lines.push(signalsHtml);
  }

  if (dealerOnly) {
    const extraHtml = buildDealerExtraSectionHtml(rawPayload, {
      lang,
      ccVinPhotoDataUrls,
      asvPhotoDataUrls,
      sourceBlockPhotoDataUrls,
      incidentPhotoDataUrls,
      listingAnalysisPhotoDataUrls,
    });
    if (extraHtml) lines.push(extraHtml);
  }

  const listingPriorityHtml = buildListingAnalysisPriorityHtml(
    p,
    vis,
    listingAnalysisPhotoDataUrls,
    sourceBlockPhotoDataUrls,
  );
  if (listingPriorityHtml) lines.push(listingPriorityHtml);

  const approvedHtml = buildApprovedByIrissHtml(p, vis);
  if (approvedHtml) lines.push(approvedHtml);

  if (p.isDemo) {
    lines.push('<p class="mirror-line"><strong>Demonstrācijas dati</strong> - daļa lauku ir parauga rakstura.</p>');
  }

  if (dealerOnly) {
    const galleryHtml = buildDealerPhotosGalleryHtml(rawPayload, dealerPhotoDataUrls, lang);
    if (galleryHtml) lines.push(galleryHtml);
  }

  if (aboutBlock) lines.push(aboutBlock);

  lines.push(
    buildPdfDocFooterHtml({
      vin: p.vin,
      amountTotalCents: p.amountTotal,
      generatedLabel: `Ģenerēts ${dateFmt.format(new Date())}`,
      productBrand: dealerOnly ? "PROVIN_DILERIS" : businessBrand ? "PROVIN_BUSINESS" : undefined,
      includeLvSuffix,
      productLabel: izvilkums ? izvilkumsWordUpper(lang) : undefined,
    }),
  );
  lines.push("</div>");

  const printBtnLabel = printInk ? "Drukāt (augsts kontrasts)" : "Drukāt / PDF";
  const chrome: string[] = ['<div class="no-print pdf-print-chrome">'];
  if (printInk) {
    chrome.push(
      '<p class="pdf-print-ink-banner">Drukājamā versija - palielināts kontrasts papīram. Digitālajam PDF lietojiet „Ģenerēt PDF”.</p>',
    );
  }
  chrome.push(
    `<p><button type="button" style="padding:7px 14px;font-size:12px;border-radius:6px;border:1px solid #94a3b8;background:#fff;color:#475569;cursor:pointer;font-family:Inter,sans-serif;font-weight:600" onclick="window.print()">${printBtnLabel}</button></p>`,
  );
  chrome.push("</div>");

  const vinForFile = (p.vin?.trim().replace(/[^A-Za-z0-9]/g, "_") || "nav_VIN").slice(0, 48);
  const docTitle = `Atskaite_${vinForFile}.pdf`;
  const htmlClass = printInk ? ` class="${PROVIN_REPORT_PRINT_INK_CLASS}"` : "";
  const inkCss = printInk ? clientReportPrintInkCss() : "";
  const runningCss = clientReportPrintCss({
    header: buildPdfRunningHeaderLine(
      resolvePdfReportMakeModelFromPayload(p),
      p.vin ?? "",
      b2bInternational ? B2B_CLIENT_BRAND : "PROVIN.LV",
    ),
    footer: buildPdfRunningFooterLine({
      vin: p.vin ?? "",
      dateLabel: dateFmt.format(new Date()),
      preparedBy: formatPdfPreparedByName(p.customerName ?? ""),
      lang,
    }),
    lang,
    footerNote: izvilkums ? izvilkumsFooterNote(lang) : undefined,
  });
  const html = `<!DOCTYPE html><html lang="lv"${htmlClass}><head><meta charset="utf-8"/>
${CLIENT_REPORT_A4_VIEWPORT_META}
<meta name="color-scheme" content="light"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet"/>
<title>${escapeHtml(docTitle)}</title><style>${runningCss}${CLIENT_REPORT_SCREEN_A4_CSS}${PDF_TOP6_CSS}${izvilkums ? PDF_IZVILKUMS_CSS : ""}${inkCss}</style></head><body class="provin-report-doc">${chrome.join("\n")}${izvilkums ? buildIzvilkumsWatermarkHtml(lang) : ""}${lines.join("\n")}${reportFontGuardScript()}</body></html>`;
  const translated = applyClientReportSweepTranslations(sweepClientSourceNames(applyCarinfoMarketTitle(html, p), lang), lang);
  return b2bInternational ? applyB2bInternationalReportChrome(translated) : translated;
}

/**
 * 03.12 (Saab YS3, DK→LV): car.info bloks ar Dānijas (vai cita) tirgus lapu klientam nav «ZVIEDRIJAS REĢISTRI».
 * Iekšējais bloka nosaukums paliek (pēc tā meklē avotu), mainās tikai gatavā HTML teksts (arī aria-label).
 */
function applyCarinfoMarketTitle(html: string, p: ClientReportPayload): string {
  const carinfo = (p.manualVendorBlocks ?? []).find((b) => b.title === SOURCE_BLOCK_LABELS.carinfo);
  const display = carinfo?.displayTitle?.trim();
  if (!display) return html;
  const from = SOURCE_BLOCK_LABELS.carinfo;
  const to = escapeHtml(display);
  // Vienīgais «ZVIEDRIJAS REĢISTRI» avots ir car.info bloks, tāpēc aizstāj visur (virsraksti, leģendas, 1. lapa).
  return html.split(from).join(to);
}
