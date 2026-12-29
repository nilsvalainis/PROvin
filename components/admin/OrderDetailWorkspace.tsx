"use client";

import type { OrderDraftOrderEdits } from "@/lib/admin-order-draft-types";
import { adminErrorLv } from "@/lib/admin-error-lv";
import type { EmailSignalRow } from "@/lib/email/dealer-email-signals";
import { translateRegistryForeignTextsForPdf } from "@/lib/registry-foreign-text-client";
import {
  applyFeedbackToFactFlags,
  applyFeedbackToSourceIssues,
  contradictionFeedbackSnapshotField,
  feedbackFor,
  odometerFingerprint,
  upsertContradictionFeedback,
  type ContradictionFeedbackEntry,
  type ContradictionVerdict,
} from "@/lib/contradiction-feedback";
import {
  ContradictionFeedbackContext,
  type ContradictionFeedbackContextValue,
  type ContradictionFeedbackTarget,
} from "@/components/admin/ContradictionFeedbackContext";
import { useAdminMobileViewport } from "@/components/admin/useAdminMobileViewport";

import { AdminSaveButton } from "@/components/admin/AdminSaveButton";
import type { ReactNode } from "react";
import { orderVinScanKfzContext } from "@/lib/kfzgutachten/order-kfz-context";
import { useCallback, useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ListingCoverPickContext, type ListingCoverPick } from "@/components/admin/ListingCoverPickContext";
import { isCurrentListingCover } from "@/lib/listing-cover-photo";
import { useModalBackdropClose } from "@/hooks/useModalBackdropClose";
import {
  PDF_PREPARING_HTML,
  openGeneratedHtmlDocument,
  openGeneratedHtmlInPreopened,
  openWindowSyncThen,
  type SyncOpenedWindow,
} from "@/lib/admin-open-window";
import { useAdminScrollLock } from "@/lib/admin-scroll-lock";
import { flushSync } from "react-dom";
import { createPortal } from "react-dom";
import { AdminSavablePortfolioFileRow } from "@/components/admin/AdminSavablePortfolioFileRow";
import { AdminOrderCountryTimelineStrip } from "@/components/admin/AdminOrderCountryTimelineStrip";
import { ADMIN_PRO_TONE, adminProBtn } from "@/lib/admin-pro-tones";
import { AdminAutoIngestChipProvider } from "@/components/admin/AdminSourceBlockHeader";
import { AdminCsddSourceBlock } from "@/components/admin/AdminCsddSourceBlock";
import { autoIngestChipsWithCsddCountry, type AutoIngestStatus } from "@/lib/admin-auto-ingest";
import { AdminLtabSourceBlock } from "@/components/admin/AdminLtabSourceBlock";
import { AdminAutoRecordsSourceBlock } from "@/components/admin/AdminAutoRecordsSourceBlock";
import type { DealerSendBridge } from "@/components/admin/AdminDealerSendDialog";
import { MOBILE_DEALER_SEND_EVENT, MobileDealerOrderPanel } from "@/components/admin/mobile/MobileDealerOrderPanel";
import { MobileOrderMoreSheet, type MobileOrderMoreGroup } from "@/components/admin/mobile/MobileOrderMoreSheet";
import { generateAuctionArchiveReportPdf } from "@/components/admin/AdminAuctionArchiveReport";
import { AdminMobileGlassSaveStatus } from "@/components/admin/mobile/AdminMobileGlass";
import { AdminClientReportLinkControl } from "@/components/admin/AdminClientReportLinkControl";
import { isDealerDataAutoFetchOrder } from "@/lib/dealer-data-job-types";
import { AdminCcVinSourceBlock } from "@/components/admin/AdminCcVinSourceBlock";
import { AdminAsvSourceBlock } from "@/components/admin/AdminAsvSourceBlock";
import { makeCcVinPhotoGroupId, syncCcVinPhotoGroupsAndFlat } from "@/lib/cc-vin-photo-types";
import { mergeImportedPhotoGroups } from "@/lib/auction-photo-group-merge";
import { syncAsvPhotoGroupsAndFlat } from "@/lib/asv-photo-types";
import { ccVinBlockToPlainText, type CcVinBlockState } from "@/lib/cc-vin-report";
import { ccVinAuctionTextsToTranslate } from "@/lib/cc-vin-pdf-html";
import { asvBlockToPlainText, type AsvBlockState } from "@/lib/asv-report";
import { AdminVendorAvotuSourceBlock } from "@/components/admin/AdminVendorAvotuSourceBlock";
import { AdminCarfaxSourceBlock } from "@/components/admin/AdminCarfaxSourceBlock";
import { AdminTirgusSourceBlock } from "@/components/admin/AdminTirgusSourceBlock";
import { type ListingAiBackgroundRunner, AdminListingAnalysisSourceBlock } from "@/components/admin/AdminListingAnalysisSourceBlock";
import { AdminListingCoverPhoto } from "@/components/admin/AdminListingCoverPhoto";
import { AdminCitiAvotiSourceBlock } from "@/components/admin/AdminCitiAvotiSourceBlock";
import { useAdminVinHandoff } from "@/components/admin/AdminVinHandoffContext";
import { assessVinBeforePurchase, vinPurchaseWarningText } from "@/lib/vin-purchase-check";
import { AdminOrderVinScanCard } from "@/components/admin/AdminOrderVinScanCard";
import { useAdminIsPhone } from "@/lib/use-admin-is-phone";
import { MobileEmptySourcesToggle } from "@/components/admin/mobile/MobileEmptySourcesToggle";
import {
  MobileCommentsView,
  MobileOrderViewTabs,
  type MobileCommentRow,
} from "@/components/admin/mobile/MobileCommentsView";
import { AdminSourceCommentField } from "@/components/admin/AdminSourceCommentField";
import {
  buildMobileSourceCommentFields,
  mobileCommentFilled,
  type MobileCommentField,
  type MobileCommentView,
} from "@/lib/admin-mobile-comment-fields";
import { useLiveElementById } from "@/lib/use-live-element-by-id";
import {
  ADMIN_MOBILE_ORDER_SECTIONS,
  ADMIN_MOBILE_PAID_SOURCE_BLOCK,
  requestOpenAdminBlock,
  type AdminMobileOrderSectionId,
} from "@/lib/admin-mobile-ds";
import { copyTextToClipboard } from "@/components/admin/AdminClipboardButton";
import type { AdminMobileDockStatus } from "@/components/admin/mobile/AdminMobileChrome";
import { AdminMobileSectionNav, AdminMobileTopBar } from "@/components/admin/mobile/AdminMobileChrome";
import { AdminOrderAiKnowledgeUsed } from "@/components/admin/AdminOrderAiKnowledgeUsed";
import { applyVinScanAuctionsToCcVin, type OrderVinScanRecord } from "@/lib/order-vin-scan";
import { applyVinScanCsddToBlock, applyVinScanListingToBlock } from "@/lib/order-vin-scan-apply";
import { collectVinScanAuctionPhotoGroups } from "@/lib/order-vin-scan-photos";
import {
  AdminEstoniaVinRegistryPair,
  AdminVinRegistrySourceBlock,
} from "@/components/admin/AdminVinRegistrySourceBlock";
import {
  SOURCE_BLOCK_KEYS,
  SOURCE_BLOCK_LABELS,
  SOURCE_BLOCK_ADMIN_TITLE_SIZE_CLASS,
  collectWorkspaceSourceBlockPhotoIds,
  blocksToLegacyFlatFields,
  citiAvotiToPlainText,
  createDefaultSourceBlocks,
  csddFormToPlainText,
  emptyCitiAvotiSection,
  emptyVendorAvotuBlock,
  hydrateWorkspaceFromStorage,
  listingAnalysisToPlainText,
  ltabBlockToPlainText,
  LISTING_HISTORY_SUBSECTION_TITLE,
  mergeSourceBlocksWithDefaults,
  oneautoBlockToPlainText,
  autoRecordsBlockToPlainText,
  standardBlockToPlainText,
  vendorAvotuBlockToPlainText,
  carfaxBlockToPlainText,
  vinRegistryBlockToPlainText,
  vinRegistryBlockHasContent,
  tirgusFormToPlainText,
  toPdfLtabManualBlock,
  toPdfManualVendorBlocks,
  toPdfCarfaxBlock,
  type SourceBlockKey,
  type ListingAnalysisBlockState,
  type AutoRecordsBlockState,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import { collectWorkspaceRecordDates } from "@/lib/csdd-first-registration-guard";
import { syncListingAnalysisPhotoGroupsAndFlat } from "@/lib/listing-analysis-photo-types";
import { emptyAutoRecordsPhotoGroup, syncAutoRecordsPhotoGroupsAndFlat } from "@/lib/auto-records-photo-types";
import { appendUploadedPhotosToGroup } from "@/lib/photo-group-append";
import {
  sourceBlockPhotoMaxForKey,
  syncSourceBlockPhotoGroupsAndFlat,
  type SourceBlockPhotoGroup,
} from "@/lib/source-block-photo-types";
import {
  emptyIncidentPhotoGroup,
  INCIDENT_MAX_PHOTOS,
  syncIncidentPhotoGroupsAndFlat,
  type IncidentPhotoGroup,
} from "@/lib/incident-photo-types";
import { AdminListingAnalysisPhotos } from "@/components/admin/AdminListingAnalysisPhotos";
import {
  idbDeletePortfolio,
  idbGetPortfolio,
  idbSetPortfolio,
  migrateLegacyPortfolioFromLocalStorage,
  type StoredPortfolioBlob,
} from "@/lib/admin-portfolio-idb";
import {
  coalesceOrderWorkspacePersistBody,
  isRegressiveWorkspacePersist,
  normalizeOrderWorkspacePersistBody,
  serializeOrderWorkspaceSnapshotFromRef,
  sourceBlockIsEmpty,
  workspaceHydrationFillScore,
  type OrderWorkspacePersistBody,
} from "@/lib/admin-order-workspace-persist";
import {
  addSourceBlockWipe,
  dropSourceBlockWipe,
  parseSourceBlockWipes,
  sourceBlockWipesSnapshotField,
} from "@/lib/admin-source-block-wipes";
import { deletedPhotoIdsSnapshotField, mergeDeletedPhotoIds, removedPhotoIds } from "@/lib/admin-photo-tombstones";
import { clearedFieldsSnapshotField, mergeClearedFields, nextClearedFields } from "@/lib/admin-cleared-fields";
import { resolveOrderWorkspaceHydration, shouldAutosaveHydratedLocalDraft } from "@/lib/admin-order-workspace-hydrate";
import {
  changedWorkspaceEditKeys,
  countWorkspaceFilled,
  fillEmptyServerFieldsFromLocal,
  mergeStaleLocalWithServer,
  staleMergeNotice,
  shouldWarnWorkspaceUnsaved,
  workspaceUnsavedReason,
  type WorkspaceUnsavedReason,
} from "@/lib/admin-workspace-safety";
import { sendWorkspaceClientEvent } from "@/lib/admin-workspace-client-signal";
import {
  isLocalRestoreDismissed,
  pickLocalRestoreCandidate,
  rememberLocalRestoreDismissed,
  snapshotRawToPersistBody,
} from "@/lib/admin-workspace-local-restore";
import { AdminWorkspaceSafetyBanners, type LocalRestoreOffer } from "@/components/admin/AdminWorkspaceSafetyBanners";
import { useOrderPresence } from "@/components/admin/useOrderPresence";
import { AdminWorkspaceRestoreMenu } from "@/components/admin/AdminWorkspaceRestoreMenu";
import {
  bumpWorkspaceSaveGeneration,
  fetchCanonicalWorkspace,
  isOwnWorkspaceChecksum,
  isWorkspaceRevisionConflict,
  noteKnownServerWorkspace,
  persistWorkspaceSafeMerge,
  persistWorkspaceState,
  serverWorkspaceChecksumFromJson,
  WORKSPACE_SAVE_FAILED_LABEL,
  workspacePersistFromDraftWorkspace,
} from "@/lib/admin-workspace-persist-client";
import { AdminWorkspaceRevisionConflictBanner } from "@/components/admin/AdminWorkspaceRevisionConflictBanner";
import { workspaceDebugLog } from "@/lib/admin-workspace-debug-log";
import { usePathname, useRouter } from "next/navigation";
import {
  analyzeVinAndKm,
  segmentTextForPreview,
  stripListingFluff,
  type PreviewSegment,
  type SegmentOptions,
} from "@/lib/admin-workspace-preview-format";
import {
  analyzePdfBuffer,
  extractPdfTextLayer,
  mergeKmForChart,
  type PdfPortfolioFileInsight,
} from "@/lib/admin-portfolio-pdf-analysis";
import { attachPdfTextsToVendorBlocks } from "@/lib/vendor-damage-hydrate";
import {
  buildClientReportDocumentHtml,
  dealerExtraAvailability,
  isIzvilkumsReport,
  type ClientReportLang,
  type ClientReportPayload,
} from "@/lib/client-report-html";
import {
  translateClientReportHtmlResidue,
  translateClientReportPayloadForPrint,
} from "@/lib/client-report-translate-client";
import type { ClientReportTranslationCache } from "@/lib/client-report-translate-client";
import { applyPdfTextNormalization } from "@/lib/client-report-pdf-lint";
import { normalizeEnglishLitreDecimals } from "@/lib/client-report-en-decimal";
import { PdfFieldTogglesProvider } from "@/components/admin/AdminPdfFieldToggle";
import { applyPdfFieldToggles, migratePdfRowTogglesOnEdit, PDF_FIELD_ROWS } from "@/lib/pdf-field-toggles-apply";
import { filterPdfRows, pdfFieldOn, setPdfFieldToggle, setPdfFieldValue } from "@/lib/pdf-field-toggles";
import { AdminPdfIncludeToggle } from "@/components/admin/AdminPdfIncludeToggle";
import { AdminPhoneSectionCollapse } from "@/components/admin/AdminPhoneSectionCollapse";
import { AdminPartnerArchivePdfButton } from "@/components/admin/AdminPartnerArchivePdfButton";
import { isPartnerHighlightAdminOrder } from "@/lib/b2b-partner-orders";
import { ReportRecipientMismatchError } from "@/lib/report-recipient-guard";
import { isB2bInternationalClientReport } from "@/lib/b2b-pdf-brand";
import { parseB2bWalletOrderMarks } from "@/lib/b2b-wallet";
import { confirmUnlockB2bReportLang } from "@/lib/b2b-report-lang-lock";
import {
  applyOrderPdfVisibilityDefaults,
  isMiniPdfVisibilityOrder,
  ASV_ONLY_PDF_VISIBILITY,
  DEALER_ONLY_PDF_VISIBILITY,
  mergePdfVisibility,
  type PdfVisibilitySettings,
} from "@/lib/pdf-visibility";
import {
  ListingAnalysisMainBlockTitleRow,
  ListingAnalysisSubsectionHeading,
} from "@/components/admin/AdminListingAnalysisSectionChrome";
import { buildPdfReportSummaryTiles } from "@/lib/pdf-report-summary";
import { checkPrePdfContradictions, type PrePdfContradictionInput } from "@/lib/pre-pdf-contradiction-check";
import { dealerEquipmentNames, fetchEquipmentTranslations } from "@/lib/equipment-translate-client";
import { buildLawOrderContext } from "@/lib/law-order-context";
import { timingCheckContextFromOrder } from "@/lib/tech-risk-verify";
import { odometerCorrectionConfirmedDropsFromBlocks } from "@/lib/canonical-facts-sheet";
import type { ConfirmedOdometerDrop } from "@/lib/odometer-correction-estimate";
import { checkSourceConsistency, criticalSourceIssues } from "@/lib/source-consistency";
import { AdminSourceConsistencyBar, CriticalSourceIssuesAlert } from "@/components/admin/AdminSourceConsistencyBar";
import {
  collectUnifiedMileageRows,
  prepareUnifiedMileageDisplayRows,
} from "@/lib/unified-mileage";
import { lifecycleDatedCountryRecords, vendorTimelineAutoPdfKeysByBlock } from "@/lib/vehicle-lifecycle-timeline";
import {
  odometerAnomalyOverridesSnapshotField,
  type OdometerAnomalyOverride,
} from "@/lib/odometer-anomaly-classify";
import {
  dealerMajorWorkOverridesSnapshotField,
  type DealerMajorWorkOverride,
} from "@/lib/dealer-major-works-override-persist";
import { dealerSignalsSnapshotField } from "@/lib/dealer-signals-persist";
import { AdminOdometerAnomalyPanel } from "@/components/admin/AdminOdometerAnomalyPanel";
import { AdminManualBannersEditor } from "@/components/admin/AdminManualBannersEditor";
import { AdminProvinAlertBanners } from "@/components/admin/AdminProvinAlertBanners";
import { useAdminBannerCardsHidden } from "@/components/admin/use-admin-banner-cards-hidden";
import {
  computeProvinAlertBannersFromWorkspace,
  computeProvinInfoBannersFromWorkspace,
  mergeProvinBannerPdfInclude,
  mergeProvinManualBanners,
  type ProvinBannerKind,
  type ProvinBannerPdfInclude,
  type ProvinManualBanner,
} from "@/lib/provin-alert-banners";
import { IRISS_CHROME_LUCIDE, LISTING_ANALYSIS_CHROME_LUCIDE } from "@/lib/admin-lucide-registry";
import {
  TRAFFIC_HEADER_STRIP_CLASS,
  autoRecordsTrafficLevel,
  oneautoTrafficLevel,
  ccVinTrafficLevel,
  asvTrafficLevel,
  citiAvotiTrafficLevel,
  csddTrafficLevel,
  expertSummaryTrafficLevel,
  listingSectionTrafficLevel,
  ltabTrafficLevel,
  type TrafficFillLevel,
  vendorAvotuTrafficLevel,
  carfaxTrafficLevel,
  vinRegistryTrafficLevel,
} from "@/lib/admin-block-traffic-status";
import type { ListingAiSnapshot, ListingMarketSnapshot } from "@/lib/listing-scrape";
import {
  formatListingSnapshotForPasteField,
  parseListingHtmlForUrl,
  unwrapListingHistoryLink,
} from "@/lib/listing-scrape";
import {
  CarFront,
  Check,
  ClipboardList,
  Globe,
  Landmark,
  LayoutDashboard,
  Layers,
  Link2,
  ListChecks,
  Loader2,
  MessageSquare,
  Newspaper,
  FileText,
  Flag,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { AdminProvinLucide } from "@/components/admin/AdminProvinLucide";
import { AdminAiFieldError } from "@/components/admin/AdminAiFieldError";
import {
  commentsNeedPowertrainRegenerate,
  POWERTRAIN_REGENERATE_PROMPT_LV,
  stampDealerCommentBlock,
  stampGeneratedAgainstOnBlocks,
} from "@/lib/comment-powertrain-guard";
import {
  AdminFactCheckButton,
  AdminFactCheckPanel,
  type FactCheckAiFixConfig,
  AdminFactCheckPublishConfirm,
} from "@/components/admin/AdminFactCheckPanel";
import { AdminTechnicalRiskMapPanel } from "@/components/admin/AdminTechnicalRiskMapPanel";
import { AdminAiPolishRichCommentShell } from "@/components/admin/AdminAiPolishRichCommentShell";
import { AdminAiGenerateWithPrefill } from "@/components/admin/AdminAiGenerateWithPrefill";
import { AdminFlashMaxButton } from "@/components/admin/AdminFlashMaxButton";
import { AdminFlashMaxReviewPanel } from "@/components/admin/AdminFlashMaxReviewPanel";
import { AdminFlashMaxStatusChip, AdminFlashMaxStatusDetails } from "@/components/admin/AdminFlashMaxStatus";
import { AdminResponsiveModal } from "@/components/admin/AdminResponsiveModal";
import { AdminOrderMobileDock } from "@/components/admin/AdminOrderMobileDock";
import { useAdminOverlayCover, useHoldAdminOverlayCover } from "@/lib/admin-overlay-cover";
import { AdminPdfClientLangContext, AdminPdfLangSplitButton } from "@/components/admin/AdminPdfLangSplitButton";
import { decideOrderClientLang, type ClientLangStoredSignals } from "@/lib/client-lang-detect";
import { AdminClientLangChip, AdminClientLangControlContext, type AdminClientLangControl } from "@/components/admin/AdminClientLangControl";
import { AdminDealerExtraMenu } from "@/components/admin/AdminDealerExtraMenu";
import { AdminDealerSignalsMenu } from "@/components/admin/AdminDealerSignalsMenu";
import {
  dealerSignalsAuditLinkFromOffer,
  dealerSignalsEffective,
  dealerSignalsFallbackAuditUrl,
  dealerSignalsPdfNeedsOffer,
  dealerSignalsSectionOn,
  dealerSignalsWithKnown,
  type DealerSignalsAuditLink,
  type DealerSignalsState,
} from "@/lib/dealer-signals";
import {
  collectDealerPhotoGalleries,
  dealerPhotosPdfPayload,
  dealerPhotosPdfPlan,
  emptyDealerPhotos,
  type DealerPhotosPdfPayload,
} from "@/lib/dealer-photos";
import type { DealerPhotosUpdater } from "@/components/admin/AdminDealerPhotos";
import { loadDealerPhotoDataUrls } from "@/lib/dealer-photos-client";
import { detectDealerSignalsFull, type DealerSignalsDetection } from "@/lib/dealer-signals-detect";
import { isWithinBlackFridayWindow } from "@/lib/promo/black-friday";
import { BF_DEALER_TO_AUDIT_CHARGE_CENTS } from "@/lib/order-upsell";
import { ADMIN_ORDERS_LIST_HREF, dealerSentFlashText, writeOrdersListFlash } from "@/lib/admin-orders-list-flash";
import { AdminReportPreviewDialog, type ReportPreviewHtml } from "@/components/admin/AdminReportPreviewDialog";
import {
  DEALER_EXTRA_VENDOR_KEYS,
  normalizeDealerExtra,
  type DealerExtraAvailability,
  type DealerExtraKey,
} from "@/lib/dealer-pdf-extra";
import { AdminOtherPdfMenu, orderOtherPdfEntries } from "@/components/admin/AdminOtherPdfMenu";
import { renderReportPdfOnServer, uploadReportHtmlForServerPdf, type ServerReportPdfResult } from "@/lib/report-pdf-client";
import {
  AdminSendReportDialog,
  type PreSendChecker,
  type SendReportKind,
  type SendReportPrepared,
  type SendReportRecipientRole,
  type SendReportResult,
} from "@/components/admin/AdminSendReportDialog";
import { postAdminAuditComplete } from "@/lib/admin-audit-complete-client";
import { parseOrderClientMarks } from "@/lib/order-client-marks";
import { dealerExtraFileMime } from "@/lib/dealer-send-extra-files";
import { isDealerHighlightAdminOrder, isMiniHighlightAdminOrder } from "@/lib/admin-customer-identity";
import { AdminAuditSendDialog, type AuditSendInput } from "@/components/admin/AdminAuditSendDialog";
import {
  assertPreparedReportFresh,
  assertTabFreshForReport,
  fetchServerReportState,
  reportBasisFromServer,
  StaleReportError,
  type ReportBasis,
  type ServerReportState,
} from "@/lib/report-send-freshness";
import { checkPreparedReportHtml, preSendCheck, type PreparedReportCheck } from "@/lib/pre-send-check";
import { auditSendInitialLang, auditSendOrderKind, isAuditSendB2b } from "@/lib/audits-send-message";
import { AdminOrderStickyActionRail } from "@/components/admin/AdminOrderStickyActionRail";
import type { AdminAiSourceCommentSlot } from "@/components/admin/AdminSourceCommentField";
import {
  applySourceBlockGeneratedComment,
  citiAvotiSectionPlainTextExcludingComments,
  orderHasOilIntervalDataForAi,
  sourceBlockCommentsPlainForAi,
  sourceCommentAiBusyKey,
  type AiSourceCommentBlockKey,
  type AiSourceCommentTargetField,
  sourceBlockHasDataExcludingComments,
} from "@/lib/admin-source-comment-blocks";
import { whatsappPrefillForOrder } from "@/lib/admin-whatsapp-messages";
import { AdminWhatsAppIconButton } from "@/components/admin/AdminWhatsAppOpenButton";
import { normalizeWhatsAppPhoneDigits, openWhatsAppChat } from "@/lib/admin-whatsapp-phone";
import {
  AdminCommonPhrasesDrawer,
  AdminCommonPhrasesDrawerTrigger,
} from "@/components/admin/AdminCommonPhrasesDrawer";
import {
  AdminOrderCopilotPanel,
  type CopilotAuditFieldPatch,
  AdminOrderCopilotTrigger,
} from "@/components/admin/AdminOrderCopilotPanel";
import type { CopilotSourceKey } from "@/lib/admin-copilot-types";
import { applyCcVinDefaultCommentPolicy } from "@/lib/admin-cc-vin-comment-presets";
import { workspaceWizardProgressPct } from "@/lib/admin-workspace-progress";
import { adminRichHtmlToPlainText, aiExpertSourceCommentToRichHtml, plainTextToMinimalRichHtml } from "@/lib/admin-rich-comment-html";
import {
  ADMIN_INCIDENTS_SUMMARY_LABEL,
  ADMIN_MILEAGE_HISTORY_COMMENT_LABEL,
  ADMIN_SOURCES_COMPARISON_LABEL,
  ADMIN_SUMMARY_SECTION_INSPECTION_HEADING,
  ADMIN_SUMMARY_SECTION_RISK_HEADING,
  ADMIN_SUMMARY_SECTION_SUMMARY_HEADING,
  ADMIN_TECHNICAL_RISKS_LABEL,
} from "@/lib/admin-workspace-field-labels";
import {
  orderHasIncidentDataForAi,
  orderHasMileageDataForAi,
  orderHasSourceDataForAi,
} from "@/lib/admin-ai-data-availability";
import {
  buildOemDealerPdfFilename,
  buildProvinAsvPdfFilename,
  buildProvinAuditPdfFilename,
  buildProvinBusinessPdfFilename,
  buildProvinDilerisPdfFilename,
} from "@/lib/audit-report-pdf-filename";
import { buildOemDealerDocumentHtml } from "@/lib/pdf-dealer-oem";
import {
  countUntranslatedDealerWorkRows,
  shouldTranslateDealerWorksBeforePdf,
} from "@/lib/dealer-admin-service-rows";
import type { AutoRecordsServiceWorkRow } from "@/lib/auto-records-service-works";
import { NOTIFY_REPORT_MAX_ATTACHMENTS_BYTES } from "@/lib/notify-report-email-limits";
import { isValidHttpUrl, isValidOrderEmail, normalizeVin } from "@/lib/order-field-validation";
import {
  canNotifyClientOrder,
  isManualNotifyClientOrder,
  notifyClientBlockedMessage,
  notifyClientSendBlockedReason,
} from "@/lib/admin-notify-client-eligibility";
import {
  buildNotifyReportReadyBody,
  isNotifyBlobUploadEnabled,
  postNotifyReportReadyMultipart,
  postNotifyReportReadyViaBlob,
  type NotifyPortfolioUploadItem,
} from "@/lib/admin-notify-report-ready-client";
import { preferServerBlocks } from "@/lib/admin-order-draft-block-write-core";
import {
  BG_JOBS_CHANGED_EVENT,
  BgJobsUnavailableError,
  createReportSendJob,
  ORDER_DRAFT_SERVER_UPDATED_EVENT,
  fetchBgJobs,
  bgJobAction,
  fetchOrderBgJobs,
  notifyOrderDraftServerUpdated,
  preflightReportSendJob,
  runOrderTaskJob,
  startOrderTaskJob,
  trackBgJob,
  type OrderDraftServerUpdatedDetail,
} from "@/lib/admin-bg-jobs-client";
import { isBgJobActive } from "@/lib/admin-bg-jobs-core";
import {
  buildFlashMaxChainSteps,
  findResumableFlashMaxChain,
  FLASHMAX_CHAIN_JOB_TYPE,
  FLASHMAX_RESUME_ON_START_CONFIRM,
  flashMaxChainPhase,
  flashMaxChainResults,
  flashMaxFinishedSteps,
  flashMaxProgress,
  flashMaxRunJobForRunId,
} from "@/lib/admin-bg-jobs-flashmax";
import {
  AI_FIELD_JOB_TYPE,
  isAiFieldOrderEditsField,
  VIN_SCAN_PHOTOS_JOB_TYPE,
  type AiFieldJobField,
  type OrderTaskJobResult,
} from "@/lib/admin-bg-jobs-order-tasks";
import type { BgJobView } from "@/lib/admin-bg-jobs-core";
import { AdminBgJobsOrderLog } from "@/components/admin/AdminBgJobsOrderLog";
import {
  applyGeneratedAdminAiText,
  formatAdminAiFetchError,
  parseAdminAiResponse,
  readGeneratedAdminAiText,
  type GeneratedAdminAiText,
} from "@/lib/admin-ai-client-errors";
import {
  generateAdminAiText,
  generateAdminAiTextWithNetworkRetry,
  isTransientNetworkError,
} from "@/lib/admin-ai-stream-client";
import {
  technicalRiskMapSnapshotField,
  type TechnicalRiskMap,
} from "@/lib/admin-ai-technical-risk-map-types";
import {
  expandFlashMaxRunJobs,
  flashMaxJobBreadth,
  flashMaxJobTier,
  flashMaxSelectedJobs,
  formatFlashMaxNetworkError,
  formatFlashMaxNotice,
  formatFlashMaxSkipLabel,
  isFlashMaxEmptyDataError,
  shouldSkipFlashMaxJob,
  summarizeFlashMaxStatus,
  type FlashMaxJobResult,
  type FlashMaxRunJob,
  type FlashMaxSelection,
} from "@/lib/admin-flash-max";
import {
  applyFlashMaxReviewFinding,
  formatFlashMaxReviewNotice,
  type FlashMaxReviewField,
  type FlashMaxReviewFinding,
  type FlashMaxReviewState,
} from "@/lib/flash-max-final-review";
import { postFlashMaxFinalReview } from "@/lib/flash-max-final-review-client";
import {
  applySsLvAdifyAutofill,
  shouldAutofillSsLvListing,
} from "@/lib/admin-ss-lv-adify-autofill";
import { checkHistoryVehicle, orderReferenceFacts } from "@/lib/listing-same-vehicle";
import { isListingAutofillUrl } from "@/lib/listing-host";
import {
  fetchListingPageHtmlViaUserscript,
  loadListingPriceHistorySnapshot,
} from "@/lib/admin-listing-history-client";
import { AdminAiSessionCostBar } from "@/components/admin/AdminAiSessionCostBar";
import { AI_ADMIN_FIELD_DEFAULT_TIER } from "@/lib/ai-admin-field-defaults";
import { emitAdminAiUsage, isAiUsageSummary } from "@/lib/ai-usage";
import type { AiAdminModelTier } from "@/lib/ai-admin-model-tier";
import { AdminPersistenceHealthBanner } from "@/components/admin/AdminPersistenceHealthBanner";
import type { VehicleAIExtraction, VehicleAiExtractionMeta } from "@/lib/vehicle-ai-extraction-types";
import {
  collectFilledFactCheckFields,
  collectPdfExtraFactCheckFields,
  collectPrePdfClientTextFields,
  factCheckDismissKey,
  openErrorFactCheckFlags,
  parseVehicleYear,
  PDF_TEXT_FACT_FIELD_PREFIX,
  pdfTextFactFlags,
  postAdminFactCheck,
  withAiSkippedNotice,
} from "@/lib/admin-fact-check-client";
import { checkTranslatedPdfTexts, checkTranslatedResidueTexts } from "@/lib/pdf-translation-fact-check";
import { collectClientReportTranslatableTexts } from "@/lib/client-report-translatable-fields";
import { applyFactCheckFixToField } from "@/lib/fact-check-suggested-fix";
import type { FactCheckFlag, FactCheckResult } from "@/lib/unit-facts/types";
import { collectWorkspaceCountryTimeline } from "@/lib/workspace-country-timeline";
import { lifecycleInputFromWorkspaceBlocks } from "@/lib/lifecycle-input-from-blocks";

/** Faktu lapas apstiprinātie kritumi PDF krituma blokam; kļūdas gadījumā null (PDF tad bez filtra, kā līdz šim). */
function pdfConfirmedDropsOrNull(blocks: WorkspaceSourceBlocks): ConfirmedOdometerDrop[] | null {
  try {
    return odometerCorrectionConfirmedDropsFromBlocks(blocks);
  } catch {
    return null;
  }
}

function aiFetchErrorMessage(
  res: Response,
  data: { error?: string; detail?: string; text?: string },
  parseFailed: boolean,
  fallback: string,
): string {
  if (parseFailed) return `AI: servera atbilde nav lasāma (HTTP ${res.status})`;
  return formatAdminAiFetchError(data, res, fallback);
}

export type OrderWorkspacePayload = {
  sessionId: string;
  isDemo: boolean;
  /** Vai AI pogas drīkst strādāt (pēc noklusējuma visiem pasūtījumiem). */
  aiAllowed: boolean;
  vin: string | null;
  created: number;
  amountTotal: number | null;
  currency: string | null;
  paymentStatus: string;
  isManual?: boolean;
  /** Stripe checkout line — PDF faila nosaukumam (MINI vs AUDITS). */
  checkoutLine?: string | null;
  /** Stripe `session.locale` - vietnes valoda pasūtot; klienta PDF / e-pasta noklusētā valoda. */
  locale?: string | null;
  /** Latvijas signāli (valstu kodi, numurzīme) - EN/DE vietne -> LV noklusējums. */
  clientLangSignals?: ClientLangStoredSignals | null;
  /** Admina izvēlētā klienta valoda melnrakstā (`orderEdits.clientLangOverride`). */
  clientLangOverride?: string | null;
  /** Melnraksta `orderEdits.licensePlate` (pasūtīts pēc LV numura). */
  licensePlate?: string | null;
  partnerCompanyName?: string | null;
  partnerId?: string | null;
  /** OneAuto licences 9. p.: RU/BY klients. */
  oneautoRegionBlocked?: "RU" | "BY" | null;
  listingUrl: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  customerName: string | null;
  contactMethod: string | null;
  notes: string | null;
  serverInternalComment: string | null;
  serverAttachments: { label: string; fileName: string }[];
  autoIngest?: AutoIngestStatus | null;
  vinScan?: OrderVinScanRecord | null;
};

type PortfolioEntry = {
  id: string;
  name: string;
  size: number;
  mime: string;
  addedAt: string;
  blobUrl: string;
};

type WorkspacePersist = {
  sourceBlocks: WorkspaceSourceBlocks;
  iriss: string;
  /** §7 PDF — personalizēts apskates plāns klātienē. */
  apskatesPlāns: string;
  tehniskoRiskuAnalize: string;
  cenasAtbilstiba: string;
  previewConfirmed: boolean;
  vehicleAiExtraction: VehicleAIExtraction | null;
  vehicleAiExtractionMeta: VehicleAiExtractionMeta | null;
  incidentPhotoGroups: IncidentPhotoGroup[];
  incidentPhotos: { id: string }[];
  sourceBlockWipes?: SourceBlockKey[];
  deletedPhotoIds?: string[];
  clearedFields?: Record<string, number>;
  technicalRiskMap?: TechnicalRiskMap;
  odometerAnomalyOverrides?: OdometerAnomalyOverride[];
  contradictionFeedback?: import("@/lib/contradiction-feedback").ContradictionFeedbackEntry[];
  dealerMajorWorkOverrides?: DealerMajorWorkOverride[];
  dealerSignals?: import("@/lib/dealer-signals-persist").DealerSignalsState;
};

const EMPTY_WORKSPACE: WorkspacePersist = {
  sourceBlocks: createDefaultSourceBlocks(),
  iriss: "",
  apskatesPlāns: "",
  tehniskoRiskuAnalize: "",
  cenasAtbilstiba: "",
  previewConfirmed: false,
  vehicleAiExtraction: null,
  vehicleAiExtractionMeta: null,
  incidentPhotoGroups: [],
  incidentPhotos: [],
  sourceBlockWipes: [],
};

const FLASH_MAX_STATUS_DETAILS_ID = "admin-flash-max-status-details";
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_TOTAL_BYTES = 80 * 1024 * 1024;

/** Pielikumu kolonnā pēc noklusējuma redzams pirmā fails; pārējie — modālā. */
const PORTFOLIO_INLINE_VISIBLE_MAX = 1;

const ADMIN_CONTENT_MAX = "max-w-[min(76.8rem,calc(100vw-1.25rem))]";

const workspaceToolbarBtn =
  "rounded-md border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-elevated)] px-2 py-1 text-[11px] font-semibold tracking-tight text-[var(--color-apple-text)] shadow-sm transition hover:bg-black/[0.04] dark:hover:bg-white/[0.06]";

const PDF_FOOTER_NEUTRAL_TONE =
  "provin-tone provin-tone-neutral border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-elevated)] text-[var(--color-apple-text)] shadow-sm hover:bg-black/[0.04] dark:hover:bg-white/[0.06]";

function adminCommentFieldLabel(icon: LucideIcon, title: string, extra?: ReactNode) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <span className="inline-flex items-center gap-1.5">
        <AdminProvinLucide icon={icon} />
        <span className="text-[10px] font-medium uppercase tracking-wide text-slate-600">{title}</span>
      </span>
      {extra}
    </span>
  );
}

const workspaceSectionTitle = `font-medium uppercase tracking-wide text-[var(--color-provin-muted)] ${SOURCE_BLOCK_ADMIN_TITLE_SIZE_CLASS}`;

const workspaceSectionShell =
  "rounded-xl bg-[var(--admin-surface-elevated)] p-2 shadow-sm ring-1 ring-[var(--admin-border-subtle)]";

/** Cilne "Kopsavilkums" (wizardStepsUi pēdējā). 17.11: bija 12 = "Sludinājums", tāpēc poga un FLASH MAX beigas atvēra nepareizo cilni. */
const WIZARD_SUMMARY_STEP = 13;
/** CARFAX - sava cilne (indekss beigās, lai esošie soļu numuri nemainās; vizuāli 1. rindā). */
const WIZARD_CARFAX_STEP = 14;

const WIZARD_STEP_DOT: Record<TrafficFillLevel, string> = {
  empty: "bg-zinc-400",
  partial: "bg-amber-400",
  complete: "bg-emerald-500",
};

function dashboardWizardTrafficLevel(p: OrderWorkspacePayload): TrafficFillLevel {
  const vin = (p.vin ?? "").trim();
  const listing = (p.listingUrl ?? "").trim();
  const email = (p.customerEmail ?? "").trim();
  if (vin && listing && email) return "complete";
  if (vin || listing || email) return "partial";
  return "empty";
}

function worstTrafficLevel(a: TrafficFillLevel, b: TrafficFillLevel): TrafficFillLevel {
  const order: Record<TrafficFillLevel, number> = { empty: 0, partial: 1, complete: 2 };
  return order[a] <= order[b] ? a : b;
}

function storageKeyWorkspace(sessionId: string) {
  return `provin-admin-workspace-v3-${sessionId}`;
}

function storageKeyWorkspaceBackup(sessionId: string) {
  return `provin-admin-workspace-backup-v1-${sessionId}`;
}

const LEGACY_WORKSPACE_V2_PREFIX = "provin-admin-workspace-v2-";
const WORKSPACE_BACKUP_LIMIT = 20;
/** Blob rezerve — localStorage katru reizi; serveris debounce (nav katras rakstzīmes). */
const WORKSPACE_SERVER_AUTOSAVE_MS = 3500;

/** Vecais viena lauka komentārs */
function storageKeyInternalLegacy(sessionId: string) {
  return `provin-admin-internal-v1-${sessionId}`;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function orderSourceBlockPlainText(key: SourceBlockKey, blocks: WorkspaceSourceBlocks): string {
  switch (key) {
    case "csdd":
      return csddFormToPlainText(blocks.csdd);
    case "ltab":
      return ltabBlockToPlainText(blocks.ltab);
    case "tirgus":
      return tirgusFormToPlainText(blocks.tirgus);
    case "citi_avoti":
      return citiAvotiToPlainText(blocks.citi_avoti);
    case "listing_analysis":
      return listingAnalysisToPlainText(blocks.listing_analysis);
    case "auto_records":
      return autoRecordsBlockToPlainText(blocks.auto_records);
    case "oneauto":
      return oneautoBlockToPlainText(blocks.oneauto);
    case "cc_vin":
      return ccVinBlockToPlainText(blocks.cc_vin);
    case "asv":
      return asvBlockToPlainText(blocks.asv);
    case "autodna":
    case "carvertical":
      return vendorAvotuBlockToPlainText(blocks[key] ?? null);
    case "carfax":
      return carfaxBlockToPlainText(blocks.carfax ?? null);
    case "tjekbil":
    case "mnt_ee":
    case "lkf_ee":
    case "carinfo":
    case "traficom_fi":
      return vinRegistryBlockToPlainText(blocks[key]);
    case "finnik":
      return vinRegistryBlockToPlainText(blocks.finnik, { omitRaw: true });
  }
}

function workspaceToPersistBody(ws: WorkspacePersist): OrderWorkspacePersistBody {
  return {
    sourceBlocks: ws.sourceBlocks,
    iriss: ws.iriss,
    apskatesPlāns: ws.apskatesPlāns,
    tehniskoRiskuAnalize: ws.tehniskoRiskuAnalize,
    cenasAtbilstiba: ws.cenasAtbilstiba,
    previewConfirmed: ws.previewConfirmed,
    vehicleAiExtraction: ws.vehicleAiExtraction,
    vehicleAiExtractionMeta: ws.vehicleAiExtractionMeta,
    incidentPhotoGroups: ws.incidentPhotoGroups,
    incidentPhotos: ws.incidentPhotos,
    ...sourceBlockWipesSnapshotField(ws.sourceBlockWipes),
  ...deletedPhotoIdsSnapshotField(ws.deletedPhotoIds),
  ...clearedFieldsSnapshotField(ws.clearedFields),
  ...technicalRiskMapSnapshotField(ws.technicalRiskMap),
  ...odometerAnomalyOverridesSnapshotField(ws.odometerAnomalyOverrides),
  ...contradictionFeedbackSnapshotField(ws.contradictionFeedback),
  ...dealerMajorWorkOverridesSnapshotField(ws.dealerMajorWorkOverrides),
  ...dealerSignalsSnapshotField(ws.dealerSignals),
  };
}

function serializeWorkspaceState(
  ws: WorkspacePersist,
  pdf: PdfVisibilitySettings,
  bannerInclude: ProvinBannerPdfInclude,
  savedAt?: string,
  manualBanners: ProvinManualBanner[] = [],
  workspaceRevision?: number,
): string {
  return serializeOrderWorkspaceSnapshotFromRef(
    workspaceToPersistBody(ws),
    pdf,
    bannerInclude,
    savedAt,
    manualBanners,
    workspaceRevision,
  );
}

const NOTIFY_ALLOWED_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

function fileMimeForPortfolio(p: PortfolioEntry, blob: Blob): string {
  const fromEntry = (p.mime ?? "").trim().toLowerCase();
  if (NOTIFY_ALLOWED_MIME.has(fromEntry)) return fromEntry;
  const n = p.name.toLowerCase();
  if (n.endsWith(".pdf")) return "application/pdf";
  if (n.endsWith(".png")) return "image/png";
  if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
  if (n.endsWith(".webp")) return "image/webp";
  if (n.endsWith(".gif")) return "image/gif";
  const bt = (blob.type || "").trim().toLowerCase();
  return NOTIFY_ALLOWED_MIME.has(bt) ? bt : "application/octet-stream";
}

function PreviewSegmentView({
  seg,
  showTirgusPriceHistoryHeader,
}: {
  seg: PreviewSegment;
  showTirgusPriceHistoryHeader?: boolean;
}) {
  if (seg.type === "subheading") {
    return (
      <h4 className="mt-3 border-b border-slate-100 pb-1 text-xs font-semibold tracking-wide text-[var(--color-provin-accent)] first:mt-0">
        {seg.title}
      </h4>
    );
  }
  if (seg.type === "kv") {
    return (
      <div className="overflow-x-auto rounded-lg border border-slate-200/90">
        <table className="w-full min-w-[280px] border-collapse text-left text-xs">
          <tbody>
            {seg.rows.map(([k, v], ri) => (
              <tr key={ri} className="border-b border-slate-100 last:border-0">
                <td className="w-[38%] max-w-[44%] whitespace-pre-wrap bg-slate-50/90 px-2.5 py-1.5 font-medium text-[var(--color-apple-text)] align-top">
                  {k}
                </td>
                <td className="whitespace-pre-wrap px-2.5 py-1.5 text-[var(--color-provin-muted)] align-top">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (seg.type === "grid") {
    return (
      <div className="overflow-x-auto rounded-lg border border-slate-200/90">
        <table className="w-full min-w-[280px] border-collapse text-left text-xs">
          {showTirgusPriceHistoryHeader && seg.rows[0]?.length === 3 ? (
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/95 text-[10px] font-bold uppercase tracking-wide text-[var(--color-provin-muted)]">
                <th className="px-2.5 py-2 text-left font-semibold">Datums</th>
                <th className="px-2.5 py-2 text-left font-semibold">Cena</th>
                <th className="px-2.5 py-2 text-left font-semibold">Nobraukums</th>
              </tr>
            </thead>
          ) : null}
          <tbody>
            {seg.rows.map((row, ri) => (
              <tr key={ri} className="border-b border-slate-100 last:border-0">
                {row.map((cell, ci) => (
                  <td
                    key={ci}
                    className="whitespace-pre-wrap px-2.5 py-1.5 text-[var(--color-provin-muted)] align-top first:bg-slate-50/90 first:font-medium first:text-[var(--color-apple-text)]"
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <pre className="whitespace-pre-wrap rounded-lg border border-slate-100 bg-slate-50/50 px-2.5 py-2 text-xs leading-relaxed text-[var(--color-provin-muted)]">
      {seg.lines.join("\n")}
    </pre>
  );
}

/** Priekšskata saturs bez virsraksta (virsrakstu dod saraksta elements). */
function PreviewWorkspaceBody({
  text,
  variant = "default",
}: {
  text: string;
  variant?: SegmentOptions["variant"];
}) {
  const trimmed = text.trim();
  if (!trimmed) {
    return <p className="mt-1 text-sm italic text-slate-500">Informācija nav pieejama</p>;
  }
  const segments = segmentTextForPreview(text, { variant });
  const firstTirgusHistoryGridIdx =
    variant === "tirgus"
      ? segments.findIndex((s) => s.type === "grid" && s.rows[0]?.length === 3)
      : -1;
  return (
    <div className="mt-2 space-y-3">
      {segments.length === 0 ? (
        <pre className="whitespace-pre-wrap text-sm text-[var(--color-provin-muted)]">{stripListingFluff(trimmed)}</pre>
      ) : (
        segments.map((seg, idx) => (
          <PreviewSegmentView
            key={idx}
            seg={seg}
            showTirgusPriceHistoryHeader={idx === firstTirgusHistoryGridIdx}
          />
        ))
      )}
    </div>
  );
}

function KmMergeChart({ points }: { points: { km: number; label: string }[] }) {
  if (points.length < 2) return null;
  const w = 520;
  const h = 168;
  const padL = 44;
  const padR = 12;
  const padT = 14;
  const padB = 28;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const kms = points.map((p) => p.km);
  const minK = Math.min(...kms);
  const maxK = Math.max(...kms);
  const span = Math.max(maxK - minK, 1);
  const coords = points.map((p, i) => {
    const x = padL + (i / Math.max(points.length - 1, 1)) * innerW;
    const y = padT + innerH - ((p.km - minK) / span) * innerH;
    return { x, y, ...p };
  });
  const poly = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  return (
    <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-[10px] font-medium text-[var(--color-provin-muted)]">
        Nobraukuma paraugi no PDF (secība: paraugu kārta pēc apstrādes; nav laika asses)
      </p>
      <svg viewBox={`0 0 ${w} ${h}`} className="mt-1 w-full max-w-xl text-[var(--color-provin-accent)]" aria-hidden>
        <line x1={padL} y1={padT + innerH} x2={padL + innerW} y2={padT + innerH} stroke="#d4d4d8" strokeWidth="1" />
        <polyline fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" points={poly} />
        <text x={padL} y={h - 6} fontSize="9" fill="#71717a">
          min {minK.toLocaleString("lv-LV")} km - max {maxK.toLocaleString("lv-LV")} km
        </text>
      </svg>
    </div>
  );
}

export function OrderDetailWorkspace({
  payload,
  adminDark,
  internalCommentDraft,
  onInternalCommentChange,
  mileageCommentDraft,
  onMileageCommentChange,
  sourcesComparisonCommentDraft,
  onSourcesComparisonCommentChange,
  onOrderEditsPatch,
  flushOrderEdits,
  serverOrderEditsNewer,
  pullServerOrderEdits,
  dashboardSlot,
  mobileHeaderExtra,
  portfolioPortalDomId,
  portfolioPortalTargetInParent = false,
  serverWorkspaceJson = null,
  orderDraftPersistenceEnabled = false,
  pdfVisibility,
  onPdfVisibilityChange,
  alertsPortalDomId,
  reviewRow,
}: {
  payload: OrderWorkspacePayload;
  adminDark: boolean;
  internalCommentDraft: string;
  onInternalCommentChange: (value: string) => void;
  mileageCommentDraft: string;
  onMileageCommentChange: (value: string) => void;
  sourcesComparisonCommentDraft: string;
  onSourcesComparisonCommentChange: (value: string) => void;
  /** VIN un citi meta lauki no AI importa. */
  onOrderEditsPatch?: (patch: { vin?: string }) => void;
  /** 02.12: saglabā `orderEdits` tūlīt (pirms fona AI darba, kas raksta negadījumu / nobraukuma / salīdzinājuma lauku). */
  flushOrderEdits?: () => Promise<boolean>;
  /** Sūtāmā PDF svaigums: vai serverī ir jaunāki `orderEdits`, un to ielāde («Atsvaidzini»). */
  serverOrderEditsNewer?: (server: OrderDraftOrderEdits) => boolean;
  pullServerOrderEdits?: () => Promise<boolean>;
  /** 0. solis — maksājums, transports, klients, pielikumi, komentārs (vecāka 2×2 režģis). */
  dashboardSlot?: ReactNode;
  /** Telefonā galvenes otrā rinda (rezultāta krāsa, produkts, summa) - makets 06.11. */
  mobileHeaderExtra?: ReactNode;
  /** Ja norādīts, „1. Pielikumi” tiek renderēts šajā DOM elementā (kreisās kolonnas augšā). */
  portfolioPortalDomId?: string;
  /** Ja `true`, vecāka komponents jau renderē `<div id={portfolioPortalDomId} />` (bez dublikāta ID). */
  portfolioPortalTargetInParent?: boolean;
  /** SSR ielādēts darba zonas JSON (prioritāte pār localStorage). */
  serverWorkspaceJson?: string | null;
  orderDraftPersistenceEnabled?: boolean;
  pdfVisibility: PdfVisibilitySettings;
  onPdfVisibilityChange: (patch: Partial<PdfVisibilitySettings>) => void;
  /** Brīdinājumu bloks virs „Maksājums” (vecākā kolonnā). */
  alertsPortalDomId?: string;
  /** 03.12 (makets A): datorā joslas 3. rinda zem rīkjoslas (Atsauksme, Nelūgt, WhatsApp lūgums, Visiem). */
  reviewRow?: ReactNode;
}) {
  const fileInputId = useId();
  const [ws, setWs] = useState<WorkspacePersist>(EMPTY_WORKSPACE);
  const powertrainCommentStale = useMemo(
    () =>
      commentsNeedPowertrainRegenerate({
        sourceBlocks: ws.sourceBlocks,
        comments: [
          { field: "technical_risks", text: ws.tehniskoRiskuAnalize },
          { field: "summary", text: ws.iriss },
          { field: "dealer_comment", text: (ws.sourceBlocks.auto_records?.comments as string | undefined) ?? "" },
        ],
        vin: payload.vin,
      }),
    [payload.vin, ws.iriss, ws.sourceBlocks, ws.tehniskoRiskuAnalize],
  );
  const [workspaceHydrated, setWorkspaceHydrated] = useState(false);
  const [workspaceSaveFlash, setWorkspaceSaveFlash] = useState(false);
  const [workspaceSaveServerOk, setWorkspaceSaveServerOk] = useState(true);
  const [workspaceSaveBusy, setWorkspaceSaveBusy] = useState(false);
  const [workspaceAutosaveStatus, setWorkspaceAutosaveStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [workspaceRevisionConflict, setWorkspaceRevisionConflict] = useState<
    "stale_revision" | "overwrite_blocked" | null
  >(null);
  const [workspaceConflictBusy, setWorkspaceConflictBusy] = useState(false);
  const [unsavedWarn, setUnsavedWarn] = useState<{ reason: WorkspaceUnsavedReason; message?: string | null } | null>(null);
  const [saveNowBusy, setSaveNowBusy] = useState(false);
  const [localRestoreOffer, setLocalRestoreOffer] = useState<LocalRestoreOffer | null>(null);
  const localRestoreBodyRef = useRef<OrderWorkspacePersistBody | null>(null);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);
  const workspaceRevisionConflictRef = useRef(false);
  const pathname = usePathname();
  const router = useRouter();
  const pathnameRef = useRef(pathname);
  const [portfolio, setPortfolio] = useState<PortfolioEntry[]>([]);
  const portfolioRef = useRef<PortfolioEntry[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [pdfInsights, setPdfInsights] = useState<PdfPortfolioFileInsight[]>([]);
  const [pdfScanning, setPdfScanning] = useState(false);
  const [pdfScanError, setPdfScanError] = useState<string | null>(null);
  const [wizardStep, setWizardStep] = useState(0);
  const phoneStack = useAdminIsPhone();
  /** Telefons (makets 6A): «Dati» = esošais skats; «Komentāri» / «Kopsavilkumi» = visi komentāru lauki vienuviet. */
  const [mobileCommentView, setMobileCommentView] = useState<MobileCommentView>("dati");
  const commentView: MobileCommentView = phoneStack ? mobileCommentView : "dati";
  const [mobileMore, setMobileMore] = useState(false);
  /** Telefons: FLASH MAX izvēles atvēršana no „Darbības” un īss paziņojums virs doka. */
  const [mobileFlashRequest, setMobileFlashRequest] = useState(0);
  const [mobilePdfRequest, setMobilePdfRequest] = useState(0);
  const [mobileNotice, setMobileNotice] = useState<AdminMobileDockStatus | null>(null);
  const mobileNoticeTimer = useRef<number | null>(null);
  const showMobileNotice = useCallback((next: AdminMobileDockStatus | null, ms = 0) => {
    if (mobileNoticeTimer.current) window.clearTimeout(mobileNoticeTimer.current);
    mobileNoticeTimer.current = null;
    setMobileNotice(next);
    if (next && ms > 0) mobileNoticeTimer.current = window.setTimeout(() => setMobileNotice(null), ms);
  }, []);
  const [mobileSection, setMobileSection] = useState<AdminMobileOrderSectionId>(ADMIN_MOBILE_ORDER_SECTIONS[0].id);
  const [phrasesOpen, setPhrasesOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [copilotBusy, setCopilotBusy] = useState(false);
  const [vinBarCopyFlash, setVinBarCopyFlash] = useState(false);
  // 17.11: mērķis seko līdzi lapai - sk. lib/use-live-element-by-id.ts ("Pielikumi" tikai pēc pārlādes).
  const portfolioPortalEl = useLiveElementById(portfolioPortalDomId, payload.sessionId);
  const [alertsPortalEl, setAlertsPortalEl] = useState<HTMLElement | null>(null);
  const bannerCards = useAdminBannerCardsHidden();
  const [portfolioAllFilesModalOpen, setPortfolioAllFilesModalOpen] = useState(false);
  const [portfolioPersistFlash, setPortfolioPersistFlash] = useState(false);
  const [portfolioUploadNotice, setPortfolioUploadNotice] = useState<string | null>(null);
  const [notifyDialogOpen, setNotifyDialogOpen] = useState(false);
  const [pdfLangUnlocked, setPdfLangUnlocked] = useState(false);
  const [notifyLang, setNotifyLang] = useState<ClientReportLang>("lv");
  /**
   * Klienta valoda (Nils 27.11): partnera izvēle, admina izvēle, EN/DE vietne + Latvijas signāli -> LV,
   * citādi vietnes valoda pasūtot, citādi LV.
   */
  const [clientLangOverride, setClientLangOverride] = useState<string>(() => payload.clientLangOverride ?? "");
  const [clientLangBusy, setClientLangBusy] = useState(false);
  const clientLangDecision = useMemo(
    () =>
      decideOrderClientLang({
        notes: payload.notes,
        locale: payload.locale,
        override: clientLangOverride,
        signals: {
          ...(payload.clientLangSignals ?? {}),
          plates: [payload.licensePlate, payload.vin],
          phones: [payload.customerPhone],
          emails: [payload.customerEmail],
          customerName: payload.customerName,
        },
      }),
    [
      payload.notes,
      payload.locale,
      clientLangOverride,
      payload.clientLangSignals,
      payload.licensePlate,
      payload.vin,
      payload.customerPhone,
      payload.customerEmail,
      payload.customerName,
    ],
  );
  const orderClientLang = clientLangDecision.lang;
  const setClientLang = useCallback(
    (lang: ClientReportLang | null) => {
      const next = lang ?? "";
      const prev = clientLangOverride;
      setClientLangOverride(next);
      setClientLangBusy(true);
      void fetch("/api/admin/order-draft", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: payload.sessionId, orderEdits: { clientLangOverride: next } }),
      })
        .then((res) => {
          if (!res.ok) throw new Error(String(res.status));
        })
        .catch(() => {
          setClientLangOverride(prev);
          window.alert("Valodu neizdevās saglabāt.");
        })
        .finally(() => setClientLangBusy(false));
    },
    [clientLangOverride, payload.sessionId],
  );
  const [notifyPhase, setNotifyPhase] = useState<"idle" | "loading" | "sent" | "error">("idle");
  const [notifyErr, setNotifyErr] = useState<string | null>(null);
  const [notifyLastSentTo, setNotifyLastSentTo] = useState<string | null>(null);
  const [aiInspectionBusy, setAiInspectionBusy] = useState(false);
  const [aiInspectionErr, setAiInspectionErr] = useState<string | null>(null);
  const [aiTechnicalRisksBusy, setAiTechnicalRisksBusy] = useState(false);
  const [aiTechnicalRisksErr, setAiTechnicalRisksErr] = useState<string | null>(null);
  const [aiTechnicalRisksLintWarning, setAiTechnicalRisksLintWarning] = useState<string | null>(null);
  const [aiTechnicalRisksOperatorFlags, setAiTechnicalRisksOperatorFlags] = useState<string[]>([]);
  const [aiTirgusMarketBusy, setAiTirgusMarketBusy] = useState(false);
  const [aiTirgusMarketErr, setAiTirgusMarketErr] = useState<string | null>(null);
  const [aiSummaryBusy, setAiSummaryBusy] = useState(false);
  const [aiSummaryErr, setAiSummaryErr] = useState<string | null>(null);
  const [aiIncidentsSummaryBusy, setAiIncidentsSummaryBusy] = useState(false);
  const [aiIncidentsSummaryErr, setAiIncidentsSummaryErr] = useState<string | null>(null);
  const [aiMileageCommentBusy, setAiMileageCommentBusy] = useState(false);
  const [aiMileageCommentErr, setAiMileageCommentErr] = useState<string | null>(null);
  const [aiSourcesComparisonBusy, setAiSourcesComparisonBusy] = useState(false);
  const [aiSourcesComparisonErr, setAiSourcesComparisonErr] = useState<string | null>(null);
  const [aiSourceCommentBusy, setAiSourceCommentBusy] = useState<ReadonlySet<string>>(() => new Set());
  const aiSourceCommentBusyRef = useRef<Set<string>>(new Set());
  const [aiSourceCommentErr, setAiSourceCommentErr] = useState<Record<string, string>>({});
  const notifyReportPdfExtraRef = useRef<HTMLInputElement>(null);
  /** Papildu audita PDF meta dialoga priekšskatam (nosaukums pēc pārdēvēšanas). */
  const [notifyExtraPdfMeta, setNotifyExtraPdfMeta] = useState<{ name: string; size: number } | null>(null);
  const [notifyExtraPdfSaveBusy, setNotifyExtraPdfSaveBusy] = useState(false);
  const [notifyExtraPdfSaveMsg, setNotifyExtraPdfSaveMsg] = useState<string | null>(null);
  const [notifyExtraPdfSaveOk, setNotifyExtraPdfSaveOk] = useState(false);
  const [portfolioDropActive, setPortfolioDropActive] = useState(false);
  const [prepareDraftBusy, setPrepareDraftBusy] = useState(false);
  const [prepareDraftPhase, setPrepareDraftPhase] = useState<string | null>(null);
  const [prepareDraftErr, setPrepareDraftErr] = useState<string | null>(null);
  const [prepareDraftNotice, setPrepareDraftNotice] = useState<string | null>(null);
  const [flashMaxBusy, setFlashMaxBusy] = useState(false);
  const [flashMaxPhase, setFlashMaxPhase] = useState<string | null>(null);
  const [flashMaxErr, setFlashMaxErr] = useState<string | null>(null);
  const [flashMaxNotice, setFlashMaxNotice] = useState<string | null>(null);
  /** Pēdējā FLASH MAX gājiena rezultāti pa laukiem - kompaktajai čipai un detaļu panelim. */
  const [flashMaxResults, setFlashMaxResults] = useState<FlashMaxJobResult[] | null>(null);
  const [flashMaxStatusOpen, setFlashMaxStatusOpen] = useState(false);
  /** FLASH MAX noslēguma pārbaude (Opus): ieteikumi pa laukiem, tikai ar operatora klikšķi. */
  const [flashReview, setFlashReview] = useState<FlashMaxReviewState>({ status: "idle" });
  const [flashReviewOpen, setFlashReviewOpen] = useState(false);
  const [flashReviewHandled, setFlashReviewHandled] = useState<Record<string, "accepted" | "rejected">>({});
  const [flashReviewStale, setFlashReviewStale] = useState<Set<string>>(() => new Set());
  const flashReviewJobsRef = useRef<Map<string, FlashMaxRunJob>>(new Map());
  /** FlashMax fonā (soļu ķēde serverī): ķēdes darba id, ko šī lapa seko. */
  const [flashMaxChainId, setFlashMaxChainId] = useState<string | null>(null);
  /** Cik ķēdes soļu jau redzēti pabeigti (pēc katra jauna - ielādē servera melnrakstu). `-1` - vēl nav redzēts. */
  const flashMaxChainSeenRef = useRef(-1);
  /** `true` - ķēdi sāka šī lapa (beigās: kopsavilkuma solis, faktu pārbaude, pārbaudes panelis). */
  const flashMaxChainLiveRef = useRef(false);
  const flashMaxChainFinalRef = useRef<string | null>(null);
  const adifyAutofillAttemptedRef = useRef(false);
  const portfolioDragDepth = useRef(0);
  const hydrationSnapshotRef = useRef("");
  const workspaceDirtyRef = useRef(false);
  const suppressHydrateAutosaveRef = useRef(true);
  const pendingHydrateAutosaveRef = useRef(false);
  const lastNavigationFlushAtRef = useRef(0);
  const workspaceHydratedOnceRef = useRef(false);
  const workspaceServerSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const workspaceServerSaveGenRef = useRef(0);
  const lastGoodPersistBodyRef = useRef<OrderWorkspacePersistBody | null>(null);
  const workspaceRevisionRef = useRef(0);
  const wsPersistRef = useRef(ws);
  /** 25.11 datu drošība: servera versija, ko šī cilne pēdējo reizi redzēja/saglabāja (trīspusējai apvienošanai pēc 409). */
  const serverBaseBodyRef = useRef<OrderWorkspacePersistBody | null>(null);
  const prevTrackedWsRef = useRef<WorkspacePersist | null>(null);
  const suppressEditTrackRef = useRef(false);
  /** Pirmā lokālā izmaiņa, kas vēl nav serverī (null = viss saglabāts). */
  const unsavedSinceRef = useRef<number | null>(null);
  const lastLocalEditAtRef = useRef(0);
  const saveInFlightRef = useRef(false);
  const unsavedBeaconSentRef = useRef<string | null>(null);
  const lastForcedFlushAtRef = useRef(0);
  /** Apvienošanas laikā paralēls PATCH ar to pašu expectedRevision nav atļauts. */
  const mergeInFlightRef = useRef(false);
  /** Fona darbu gaidīšana beidzas, kad pasūtījums aizvērts (darbs turpinās serverī). */
  const workspaceMountedRef = useRef(true);
  useEffect(() => {
    workspaceMountedRef.current = true;
    return () => {
      workspaceMountedRef.current = false;
    };
  }, []);
  /** Cik reižu šī cilne ielādējusi svešus datus - PDF, kas veidots pa vidu, ir jāveido no jauna. */
  const serverMergeCountRef = useRef(0);
  const autoMergeAfterConflictRef = useRef<(ctx: string, opts?: { serverWinsBlocks?: string[] }) => Promise<boolean>>(
    async () => false,
  );
  /** EN/DE/RU PDF: keš pēc pēdējā tulkojuma, lai nesauktu AI atkārtoti, ja LV teksts nav mainījies. */
  const reportTranslationCacheRef = useRef<ClientReportTranslationCache>({});
  const pdfBusyRef = useRef(false);
  /** Dīlera «Signāli»: kura audita saite nonāca pēdējā PDF (lai sūtīšana zinātu, vai jāpārveido ar piedāvājumu). */
  const dealerSignalsPdfLinkRef = useRef<DealerSignalsAuditLink | null>(null);
  /** Pēdējā sūtāmā PDF satura pārbaude (tulkojuma atlikumi u.c.) - brīdinājumam sūtīšanas logā. */
  const preparedReportCheckRef = useRef<PreparedReportCheck | null>(null);
  const pdfTargetRef = useRef(0);
  /** Dīlera PDF «+ Extra» (Nils 26.11): tikai lapas stāvoklis - pasūtījumā netiek saglabāts, sākumā tukšs. */
  const [dealerExtra, setDealerExtraState] = useState<DealerExtraKey[]>([]);
  const dealerExtraRef = useRef<DealerExtraKey[]>([]);
  const setDealerExtra = useCallback((next: DealerExtraKey[]) => {
    const clean = normalizeDealerExtra(next);
    dealerExtraRef.current = clean;
    setDealerExtraState(clean);
  }, []);
  const [reportPreview, setReportPreview] = useState<{
    busy: boolean;
    html: ReportPreviewHtml | null;
    error: string | null;
  } | null>(null);
  const [pdfJob, setPdfJob] = useState<{ key: string; pct: number } | null>(null);
  const [factCheckByField, setFactCheckByField] = useState<Record<string, FactCheckResult>>({});
  /** 28.11: «pdf:» lauku nosaukumi (kartītes, signāli) paneļa «PDF teksti» ziņām. */
  const [pdfTextFieldLabels, setPdfTextFieldLabels] = useState<Record<string, string>>({});
  const [factCheckBusy, setFactCheckBusy] = useState<Record<string, boolean>>({});
  const [factCheckDismissed, setFactCheckDismissed] = useState<string[]>([]);
  const [factCheckPublishItems, setFactCheckPublishItems] = useState<
    { label: string; sentence: string; message: string }[] | null
  >(null);
  // 22.11 (Nils, iPhone): kamēr atvērts kāds šīs lapas logs, telefona doks paslēpjas un nenosedz loga pogas.
  // 22.11 (Nils, dators): kamēr atvērts logs (piem. «Sūtīt klientam»), apakšējā PDF pogu josla paslēpta.
  const adminOverlayCovered = useAdminOverlayCover();
  useHoldAdminOverlayCover(
    previewOpen || portfolioAllFilesModalOpen || notifyDialogOpen || factCheckPublishItems != null,
  );
  const factCheckPdfSkipRef = useRef(false);
  const pendingPrintOptsRef = useRef<
    | {
        printInk?: boolean;
        dealerOnly?: boolean;
        asvOnly?: boolean;
        businessBrand?: boolean;
        lang?: ClientReportLang;
        serverPdf?: boolean;
        onServerPdf?: (r: ServerReportPdfResult | null, err?: string) => void;
        serverHtmlOnly?: boolean;
      }
    | undefined
  >(undefined);

  useEffect(() => {
    if (!pdfJob) return;
    const timer = window.setInterval(() => {
      setPdfJob((cur) => {
        if (!cur || cur.pct >= pdfTargetRef.current) return cur;
        return { key: cur.key, pct: Math.min(pdfTargetRef.current, cur.pct + 1) };
      });
    }, 140);
    return () => window.clearInterval(timer);
  }, [pdfJob?.key]);

  const factCheckDismissedHydratedRef = useRef(false);
  useEffect(() => {
    factCheckDismissedHydratedRef.current = false;
    try {
      const raw = sessionStorage.getItem(`provin-fact-check-dismissed:${payload.sessionId}`);
      if (!raw) {
        setFactCheckDismissed([]);
      } else {
        const parsed = JSON.parse(raw) as unknown;
        setFactCheckDismissed(Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : []);
      }
    } catch {
      setFactCheckDismissed([]);
    }
    factCheckDismissedHydratedRef.current = true;
    setPdfLangUnlocked(false);
  }, [payload.sessionId]);

  useEffect(() => {
    if (!factCheckDismissedHydratedRef.current) return;
    try {
      sessionStorage.setItem(
        `provin-fact-check-dismissed:${payload.sessionId}`,
        JSON.stringify(factCheckDismissed),
      );
    } catch {
      /* kvota / privātais režīms */
    }
  }, [factCheckDismissed, payload.sessionId]);

  const odometerAnomalyOverrides = ws.odometerAnomalyOverrides ?? [];
  // 24.11 mācīšanās: šī VIN lēmumi citos pasūtījumos + automātiski pazeminātie noteikumi (Blob žurnāls).
  const [vinFeedback, setVinFeedback] = useState<{ entries: ContradictionFeedbackEntry[]; downgraded: string[] }>({
    entries: [],
    downgraded: [],
  });
  useEffect(() => {
    const vin = (payload.vin ?? "").trim();
    if (!vin) return;
    let cancelled = false;
    void fetch(`/api/admin/contradiction-feedback?vin=${encodeURIComponent(vin)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { entries?: ContradictionFeedbackEntry[]; downgraded?: string[] } | null) => {
        if (cancelled || !j) return;
        setVinFeedback({ entries: Array.isArray(j.entries) ? j.entries : [], downgraded: Array.isArray(j.downgraded) ? j.downgraded : [] });
      })
      .catch(() => {
        /* mācīšanās nav obligāta */
      });
    return () => {
      cancelled = true;
    };
  }, [payload.vin]);
  const feedbackEntries = useMemo(
    () => [...(ws.contradictionFeedback ?? []), ...vinFeedback.entries],
    [ws.contradictionFeedback, vinFeedback.entries],
  );
  const feedbackOpts = useMemo(
    () => ({ vin: payload.vin ?? null, entries: feedbackEntries, downgraded: vinFeedback.downgraded }),
    [payload.vin, feedbackEntries, vinFeedback.downgraded],
  );
  const feedbackOptsRef = useRef(feedbackOpts);
  feedbackOptsRef.current = feedbackOpts;
  const dealerMajorWorkOverrides = ws.dealerMajorWorkOverrides ?? [];
  const wsStateRef = useRef(ws);
  wsStateRef.current = ws;
  const orderEditsRef = useRef({
    internal: internalCommentDraft,
    mileage: mileageCommentDraft,
    sourcesComparison: sourcesComparisonCommentDraft,
  });
  orderEditsRef.current = {
    internal: internalCommentDraft,
    mileage: mileageCommentDraft,
    sourcesComparison: sourcesComparisonCommentDraft,
  };
  const pdfVisibilityRef = useRef(pdfVisibility);
  pdfVisibilityRef.current = pdfVisibility;
  /** Lauku / rindu PDF slēdži (`pdfVisibility.fields`, 02.12). */
  const setPdfFieldToggleCb = useCallback(
    (key: string, on: boolean) => {
      const fields = setPdfFieldToggle(pdfVisibilityRef.current.fields, key, on);
      pdfVisibilityRef.current = { ...pdfVisibilityRef.current, fields };
      onPdfVisibilityChange({ fields });
    },
    [onPdfVisibilityChange],
  );
  /** API / PDF ielasītu vērtību labojumi (`pdfVisibility.values`, 02.12); `null` - atjaunot oriģinālu. */
  const setPdfFieldValueCb = useCallback(
    (key: string, value: string | null, original: string) => {
      const values = setPdfFieldValue(pdfVisibilityRef.current.values, key, value, original);
      pdfVisibilityRef.current = { ...pdfVisibilityRef.current, values };
      onPdfVisibilityChange({ values });
    },
    [onPdfVisibilityChange],
  );
  const [pdfBannerInclude, setPdfBannerInclude] = useState<ProvinBannerPdfInclude>({});
  const pdfBannerIncludeRef = useRef(pdfBannerInclude);
  pdfBannerIncludeRef.current = pdfBannerInclude;
  const [manualBanners, setManualBanners] = useState<ProvinManualBanner[]>([]);
  const manualBannersRef = useRef(manualBanners);
  manualBannersRef.current = manualBanners;
  const portfolioBytes = useMemo(() => portfolio.reduce((a, p) => a + p.size, 0), [portfolio]);
  /**
   * Nils 01.12 (A5/A7): VIN SCAN kartītes jaunākais ieraksts un AutoDNA priekšpārbaude «Signāliem» - bez tiem
   * «Pārģenerēt no datiem» redzēja tikai lapas ielādes brīža datus.
   */
  const [vinScanLive, setVinScanLive] = useState<OrderVinScanRecord | null>(null);
  const [autodnaPrecheckLive, setAutodnaPrecheckLive] = useState<{ vin: string; photos: number | null; history: number | null } | null>(
    null,
  );
  const onAutodnaPrecheck = useCallback((p: { photos: number | null; history: number | null } | null, vin: string) => {
    setAutodnaPrecheckLive((cur) => {
      if (!p || (p.photos == null && p.history == null)) return cur && cur.vin === vin ? null : cur;
      if (cur && cur.vin === vin && cur.photos === p.photos && cur.history === p.history) return cur;
      return { vin, photos: p.photos, history: p.history };
    });
  }, []);

  /** Sanitizēti bloki — jāaprēķina pirms jebkuras plain-text / VIN / km heuristikas. */
  const blocksDisplaySafe = useMemo(
    () => mergeSourceBlocksWithDefaults(ws.sourceBlocks as unknown),
    [ws.sourceBlocks],
  );
  /** Klienta PDF bloki: izslēgtie lauki tukši, izslēgtās rindas izņemtas. Admin skats paliek `blocksDisplaySafe`. */
  const blocksForPdf = useMemo(
    () => applyPdfFieldToggles(blocksDisplaySafe, pdfVisibility.fields, pdfVisibility.values),
    [blocksDisplaySafe, pdfVisibility.fields, pdfVisibility.values],
  );
  /** 18.12: laikposma rindas, ko PDF rāda pēc noklusējuma (bojājumi, nobraukuma krituma rādījumi) - admin ķekšiem. */
  const autoPdfTimelineKeysByBlock = useMemo(() => {
    try {
      return vendorTimelineAutoPdfKeysByBlock(lifecycleInputFromWorkspaceBlocks(blocksForPdf));
    } catch {
      return new Map<string, Set<string>>();
    }
  }, [blocksForPdf]);
  /** Pretrunas starp avotiem (josla pie «Ģenerēt PDF», brīdinājums sūtīšanas dialogā). Rakstīšanu nebremzē. */
  const dSourceBlocks = useDeferredValue(ws.sourceBlocks);
  /** 22.12 (W212): VIN pretruna / neviens avots nav apstiprinājis - brīdinājums pie maksas pogām (nebloķē). */
  const setPurchaseWarning = useAdminVinHandoff()?.setPurchaseWarning;
  const vinPurchaseWarning = useMemo(
    () =>
      vinPurchaseWarningText(
        assessVinBeforePurchase({
          vin: payload.vin,
          scan: vinScanLive ?? payload.vinScan ?? null,
          blocks: mergeSourceBlocksWithDefaults(dSourceBlocks as unknown),
        }),
      ),
    [payload.vin, payload.vinScan, vinScanLive, dSourceBlocks],
  );
  useEffect(() => {
    setPurchaseWarning?.(vinPurchaseWarning);
    return () => setPurchaseWarning?.("");
  }, [setPurchaseWarning, vinPurchaseWarning]);
  /** VIN SCAN v4 Austrija §57a: datums no blokiem, CSDD iepriekšējā valsts, jau ielasītās apskates. */
  const vinScanKfz = useMemo(
    () => orderVinScanKfzContext(mergeSourceBlocksWithDefaults(dSourceBlocks as unknown), payload.sessionId, payload.listingUrl),
    [dSourceBlocks, payload.sessionId, payload.listingUrl],
  );
  const dRisks = useDeferredValue(ws.tehniskoRiskuAnalize);
  const dSummary = useDeferredValue(ws.iriss);
  const dInspection = useDeferredValue(ws.apskatesPlāns);
  const dInternal = useDeferredValue(internalCommentDraft);
  const dMileage = useDeferredValue(mileageCommentDraft);
  const dComparison = useDeferredValue(sourcesComparisonCommentDraft);
  const sourceIssues = useMemo(() => {
    const blocks = mergeSourceBlocksWithDefaults(dSourceBlocks as unknown);
    const texts = collectPrePdfClientTextFields({
      tehniskoRiskuAnalize: dRisks,
      iriss: dSummary,
      apskatesPlāns: dInspection,
      mileageComment: dMileage,
      incidentsComment: dInternal,
      sourcesComparisonComment: dComparison,
      sourceBlocks: blocks,
    });
    return applyFeedbackToSourceIssues(
      checkSourceConsistency({
        vin: payload.vin,
        sourceBlocks: blocks,
        texts,
        listingUrl: payload.listingUrl ?? null,
      }),
      feedbackOpts,
    );
  }, [dSourceBlocks, dRisks, dSummary, dInspection, dInternal, dMileage, dComparison, payload.vin, payload.listingUrl, feedbackOpts]);
  const criticalIssues = useMemo(() => criticalSourceIssues(sourceIssues), [sourceIssues]);
  /** Citu avotu valstu laika josla - dīlera vizītēm bez valsts (tikai attēlošana). */
  const workspaceCountryEvidence = useMemo(
    () => collectWorkspaceCountryTimeline(blocksDisplaySafe),
    [blocksDisplaySafe],
  );

  const narrowPortfolioLayout = Boolean(portfolioPortalDomId);


  // Telefonā baneri zem pasūtījuma galvenes (makets 06.11), datorā - kā agrāk virs darba virsmas.
  const isMobileViewport = useAdminMobileViewport();
  useLayoutEffect(() => {
    if (!alertsPortalDomId || typeof document === "undefined") {
      setAlertsPortalEl(null);
      return;
    }
    const mobileSlot = isMobileViewport ? document.getElementById(`${alertsPortalDomId}-m`) : null;
    setAlertsPortalEl(mobileSlot ?? document.getElementById(alertsPortalDomId));
  }, [alertsPortalDomId, payload.sessionId, isMobileViewport]);
  /** 02.12 (3): datorā «Rādīt kartītes» + PDF slēdzis pasūtījuma galvenes rindā (AdminOrderDetailView). */
  const alertsToolsEl = useLiveElementById(
    alertsPortalDomId && !isMobileViewport ? `${alertsPortalDomId}-tools` : undefined,
    payload.sessionId,
  );

  useAdminScrollLock(portfolioAllFilesModalOpen);

  useEffect(() => {
    if (!portfolioAllFilesModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPortfolioAllFilesModalOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [portfolioAllFilesModalOpen]);

  useEffect(() => {
    if (portfolio.length <= PORTFOLIO_INLINE_VISIBLE_MAX) setPortfolioAllFilesModalOpen(false);
  }, [portfolio.length]);

  const mergedKmPoints = useMemo(() => mergeKmForChart(pdfInsights), [pdfInsights]);

  const previewAnalysis = useMemo(() => {
    try {
      return analyzeVinAndKm({
        orderVin: payload.vin,
        blocks: SOURCE_BLOCK_KEYS.map((key) => ({
          label: SOURCE_BLOCK_LABELS[key],
          text: orderSourceBlockPlainText(key, blocksDisplaySafe),
        })),
        fileNames: portfolio.map((p) => p.name),
        autoRecordsBlock: blocksDisplaySafe.auto_records,
      });
    } catch {
      return { vins: [], vinIssues: [], kmByBlock: [], kmIssues: [] };
    }
  }, [payload.vin, blocksDisplaySafe, portfolio]);

  const pushWorkspaceBackup = useCallback(
    (snapshot: string) => {
      try {
        const key = storageKeyWorkspaceBackup(payload.sessionId);
        const raw = localStorage.getItem(key);
        const prev = raw ? (JSON.parse(raw) as { savedAt: string; data: string }[]) : [];
        if (Array.isArray(prev) && prev[0]?.data === snapshot) return;
        const next = [{ savedAt: new Date().toISOString(), data: snapshot }, ...(Array.isArray(prev) ? prev : [])].slice(
          0,
          WORKSPACE_BACKUP_LIMIT,
        );
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* quota */
      }
    },
    [payload.sessionId],
  );

  const syncWsPersistRefFromState = useCallback(() => {
    wsPersistRef.current = wsStateRef.current;
  }, []);

  const commitWorkspaceLocalNow = useCallback(
    (opts?: { force?: boolean }) => {
      if (!opts?.force && !workspaceHydrated) return;
      syncWsPersistRefFromState();
      const normalized = normalizeOrderWorkspacePersistBody(workspaceToPersistBody(wsPersistRef.current));
      lastGoodPersistBodyRef.current = normalized;
      const snapshot = serializeOrderWorkspaceSnapshotFromRef(
        normalized,
        pdfVisibilityRef.current,
        pdfBannerIncludeRef.current,
        new Date().toISOString(),
        manualBannersRef.current,
        workspaceRevisionRef.current,
      );
      try {
        localStorage.setItem(storageKeyWorkspace(payload.sessionId), snapshot);
        const leg = localStorage.getItem(storageKeyInternalLegacy(payload.sessionId));
        if (leg) localStorage.removeItem(storageKeyInternalLegacy(payload.sessionId));
      } catch {
        return;
      }
      pushWorkspaceBackup(snapshot);
      hydrationSnapshotRef.current = snapshot;
    },
    [payload.sessionId, pushWorkspaceBackup, syncWsPersistRefFromState, workspaceHydrated],
  );

  /** Sinhrons `localStorage` — navigācijas / link klikšķa brīdī (bez gaidīšanas uz React unmount). */
  const flushWorkspaceLocalStorageSync = useCallback(() => {
    syncWsPersistRefFromState();
    commitWorkspaceLocalNow({ force: true });
  }, [commitWorkspaceLocalNow, syncWsPersistRefFromState]);

  const applyPersistBodyToWs = useCallback((merged: OrderWorkspacePersistBody, opts?: { trackDeletes?: boolean }): WorkspacePersist => {
    // K1: bildes, kas bija iepriekšējā stāvoklī, bet nav jaunajā → kapakmenis (dzēšana uzvar apvienošanā).
    const prevWs = wsPersistRef.current;
    const tombstones = mergeDeletedPhotoIds(
      opts?.trackDeletes === false
        ? []
        : removedPhotoIds(
            { b: prevWs.sourceBlocks, i: prevWs.incidentPhotoGroups },
            { b: merged.sourceBlocks, i: merged.incidentPhotoGroups },
          ),
      merged.deletedPhotoIds,
      prevWs.deletedPhotoIds,
    );
    // K2: lietotājs iztukšoja lauku → marķieris, lai saglabāšana neatjauno veco tekstu.
    const cleared =
      opts?.trackDeletes === false
        ? mergeClearedFields(prevWs.clearedFields, merged.clearedFields)
        : nextClearedFields(
            prevWs as unknown as Record<string, unknown>,
            merged as unknown as Record<string, unknown>,
            mergeClearedFields(prevWs.clearedFields, merged.clearedFields),
            Date.now(),
          );
    const normalized = normalizeOrderWorkspacePersistBody({
      ...merged,
      ...deletedPhotoIdsSnapshotField(tombstones),
      clearedFields: cleared,
    });
    const next: WorkspacePersist = {
      sourceBlocks: normalized.sourceBlocks,
      iriss: normalized.iriss,
      apskatesPlāns: normalized.apskatesPlāns,
      tehniskoRiskuAnalize: normalized.tehniskoRiskuAnalize,
      cenasAtbilstiba: normalized.cenasAtbilstiba,
      previewConfirmed: normalized.previewConfirmed,
      vehicleAiExtraction: normalized.vehicleAiExtraction,
      vehicleAiExtractionMeta: normalized.vehicleAiExtractionMeta,
      incidentPhotoGroups: normalized.incidentPhotoGroups ?? [],
      incidentPhotos: normalized.incidentPhotos ?? [],
      ...sourceBlockWipesSnapshotField(normalized.sourceBlockWipes),
    ...deletedPhotoIdsSnapshotField(normalized.deletedPhotoIds),
    ...clearedFieldsSnapshotField(normalized.clearedFields),
    ...technicalRiskMapSnapshotField(normalized.technicalRiskMap),
    ...odometerAnomalyOverridesSnapshotField(normalized.odometerAnomalyOverrides),
    ...contradictionFeedbackSnapshotField(normalized.contradictionFeedback),
    ...dealerMajorWorkOverridesSnapshotField(normalized.dealerMajorWorkOverrides),
    ...dealerSignalsSnapshotField(normalized.dealerSignals),
    };
    wsPersistRef.current = next;
    lastGoodPersistBodyRef.current = normalized;
    return next;
  }, []);

  const updateWs = useCallback(
    (patch: Partial<WorkspacePersist>) => {
      workspaceDirtyRef.current = true;
      setWs((prev) => {
        const next = normalizeOrderWorkspacePersistBody({
          ...workspaceToPersistBody(prev),
          ...patch,
          sourceBlocks: patch.sourceBlocks ?? prev.sourceBlocks,
        });
        return applyPersistBodyToWs(next);
      });
      commitWorkspaceLocalNow({ force: true });
    },
    [applyPersistBodyToWs, commitWorkspaceLocalNow],
  );

  const persistFullWorkspaceRef = useCallback(
    async (logContext: string, ui?: { showFlash?: boolean }): Promise<boolean> => {
      if (!orderDraftPersistenceEnabled) {
        workspaceDebugLog("persist_failed", {
          sessionId: payload.sessionId,
          source: "unknown",
          error: "storage_not_durable",
          detail: "ADMIN_ORDER_DRAFT_BLOB_PREFIX + BLOB_READ_WRITE_TOKEN required on Vercel",
        });
        setWorkspaceSaveServerOk(false);
        setWorkspaceAutosaveStatus("error");
        return false;
      }
      if (!workspaceHydratedOnceRef.current) return false;
      if (mergeInFlightRef.current) return false;
      if (workspaceRevisionConflictRef.current) {
        setWorkspaceAutosaveStatus("error");
        return false;
      }
      syncWsPersistRefFromState();
      const myGen = bumpWorkspaceSaveGeneration();
      workspaceServerSaveGenRef.current = myGen;
      if (ui?.showFlash !== false) setWorkspaceAutosaveStatus("saving");
      let body = normalizeOrderWorkspacePersistBody(workspaceToPersistBody(wsPersistRef.current));
      const baseline = lastGoodPersistBodyRef.current;
      if (baseline && isRegressiveWorkspacePersist(body, baseline)) {
        workspaceDebugLog("overwrite_detected", {
          sessionId: payload.sessionId,
          source: "client_patch",
          fillScore: workspaceHydrationFillScore(body),
          extra: {
            context: logContext,
            baselineScore: workspaceHydrationFillScore(baseline),
            action: "coalesced_with_last_good",
          },
        });
        body = coalesceOrderWorkspacePersistBody(body, baseline);
        wsPersistRef.current = {
          sourceBlocks: body.sourceBlocks,
          iriss: body.iriss,
          apskatesPlāns: body.apskatesPlāns,
          tehniskoRiskuAnalize: body.tehniskoRiskuAnalize,
          cenasAtbilstiba: body.cenasAtbilstiba,
          previewConfirmed: body.previewConfirmed,
          vehicleAiExtraction: body.vehicleAiExtraction,
          vehicleAiExtractionMeta: body.vehicleAiExtractionMeta,
          incidentPhotoGroups: body.incidentPhotoGroups ?? [],
          incidentPhotos: body.incidentPhotos ?? [],
          ...sourceBlockWipesSnapshotField(body.sourceBlockWipes),
        ...deletedPhotoIdsSnapshotField(body.deletedPhotoIds),
        ...clearedFieldsSnapshotField(body.clearedFields),
        ...technicalRiskMapSnapshotField(body.technicalRiskMap),
        ...odometerAnomalyOverridesSnapshotField(body.odometerAnomalyOverrides),
        ...contradictionFeedbackSnapshotField(body.contradictionFeedback),
        ...dealerMajorWorkOverridesSnapshotField(body.dealerMajorWorkOverrides),
        ...dealerSignalsSnapshotField(body.dealerSignals),
        };
        wsStateRef.current = wsPersistRef.current;
      }
      let result;
      const saveStartedAt = Date.now();
      saveInFlightRef.current = true;
      try {
        result = await persistWorkspaceState({
          sessionId: payload.sessionId,
          body,
          baseline: lastGoodPersistBodyRef.current,
          pdfVisibility: pdfVisibilityRef.current,
          pdfBannerInclude: pdfBannerIncludeRef.current,
          manualBanners: manualBannersRef.current,
          expectedWorkspaceRevision: workspaceRevisionRef.current,
          saveGeneration: myGen,
          logContext,
          fetchKeepalive: logContext === "navigation_flush",
        });
      } catch (e) {
        saveInFlightRef.current = false;
        workspaceDebugLog("persist_failed", {
          sessionId: payload.sessionId,
          source: "client_patch",
          error: e instanceof Error ? e.message : "persist_threw",
          extra: { context: logContext },
        });
        commitWorkspaceLocalNow({ force: true });
        if (myGen === workspaceServerSaveGenRef.current) {
          setWorkspaceSaveServerOk(false);
          setWorkspaceAutosaveStatus("error");
        }
        return false;
      }
      saveInFlightRef.current = false;
      if (result.ok && lastLocalEditAtRef.current <= saveStartedAt) {
        unsavedSinceRef.current = null;
      }
      if (result.ok && typeof result.workspaceRevision === "number") {
        if (result.workspaceRevision > workspaceRevisionRef.current) {
          workspaceRevisionRef.current = result.workspaceRevision;
        }
      }
      if (result.generation !== workspaceServerSaveGenRef.current) {
        if (!result.ok) commitWorkspaceLocalNow({ force: true });
        return result.ok;
      }
      if (!result.ok) {
        commitWorkspaceLocalNow({ force: true });
        if (isWorkspaceRevisionConflict(result.error) && !logContext.startsWith("conflict_merge")) {
          // 25.11: cita cilne/pārlūks saglabāja jaunāku versiju - ielādē to un apvieno, nekad nepārraksta aklā.
          if (await autoMergeAfterConflictRef.current(logContext)) return true;
        }
        if (isWorkspaceRevisionConflict(result.error)) {
          workspaceRevisionConflictRef.current = true;
          setWorkspaceRevisionConflict(result.error === "overwrite_blocked" ? "overwrite_blocked" : "stale_revision");
          workspaceDebugLog("overwrite_blocked", {
            sessionId: payload.sessionId,
            source: "client_patch",
            error: result.error,
            revision: result.currentRevision,
            extra: { context: logContext },
          });
        }
        setWorkspaceSaveServerOk(false);
        setWorkspaceAutosaveStatus("error");
        return false;
      }
      lastGoodPersistBodyRef.current = normalizeOrderWorkspacePersistBody(workspaceToPersistBody(wsPersistRef.current));
      serverBaseBodyRef.current = body;
      workspaceRevisionRef.current = result.workspaceRevision;
      commitWorkspaceLocalNow({ force: true });
      setWorkspaceSaveServerOk(true);
      setWorkspaceAutosaveStatus("saved");
      if (ui?.showFlash !== false) {
        setWorkspaceSaveFlash(true);
      }
      return true;
    },
    [commitWorkspaceLocalNow, orderDraftPersistenceEnabled, payload.sessionId, syncWsPersistRefFromState],
  );

  const clearWorkspaceRevisionConflict = useCallback(() => {
    workspaceRevisionConflictRef.current = false;
    setWorkspaceRevisionConflict(null);
  }, []);

  const reloadCanonicalWorkspaceFromServer = useCallback(async () => {
    setWorkspaceConflictBusy(true);
    try {
      const fresh = await fetchCanonicalWorkspace(payload.sessionId);
      const body = fresh.workspace ? workspacePersistFromDraftWorkspace(fresh.workspace) : null;
      if (body) {
        const nextWs = applyPersistBodyToWs(body, { trackDeletes: false });
        suppressEditTrackRef.current = true;
        wsStateRef.current = nextWs;
        setWs(nextWs);
      }
      serverBaseBodyRef.current = body;
      workspaceRevisionRef.current = fresh.workspaceRevision;
      unsavedSinceRef.current = null;
      commitWorkspaceLocalNow({ force: true });
      clearWorkspaceRevisionConflict();
      setWorkspaceSaveServerOk(true);
      setWorkspaceAutosaveStatus("saved");
    } catch {
      setWorkspaceAutosaveStatus("error");
    } finally {
      setWorkspaceConflictBusy(false);
    }
  }, [applyPersistBodyToWs, clearWorkspaceRevisionConflict, commitWorkspaceLocalNow, payload.sessionId]);

  const mergeWorkspaceRevisionConflict = useCallback(async () => {
    if (!orderDraftPersistenceEnabled) return;
    setWorkspaceConflictBusy(true);
    workspaceRevisionConflictRef.current = false;
    try {
      syncWsPersistRefFromState();
      const body = normalizeOrderWorkspacePersistBody(workspaceToPersistBody(wsPersistRef.current));
      const result = await persistWorkspaceSafeMerge({
        sessionId: payload.sessionId,
        body,
        baseline: lastGoodPersistBodyRef.current,
        pdfVisibility: pdfVisibilityRef.current,
        pdfBannerInclude: pdfBannerIncludeRef.current,
        manualBanners: manualBannersRef.current,
        expectedWorkspaceRevision: workspaceRevisionRef.current,
        logContext: "safe_merge",
      });
      if (!result.ok) {
        workspaceRevisionConflictRef.current = true;
        if (isWorkspaceRevisionConflict(result.error)) {
          setWorkspaceRevisionConflict(result.error === "overwrite_blocked" ? "overwrite_blocked" : "stale_revision");
        }
        setWorkspaceSaveServerOk(false);
        setWorkspaceAutosaveStatus("error");
        return;
      }
      setWs(applyPersistBodyToWs(result.mergedBody, { trackDeletes: false }));
      serverBaseBodyRef.current = result.mergedBody;
      workspaceRevisionRef.current = result.workspaceRevision;
      commitWorkspaceLocalNow({ force: true });
      clearWorkspaceRevisionConflict();
      setWorkspaceSaveServerOk(true);
      setWorkspaceAutosaveStatus("saved");
      setWorkspaceSaveFlash(true);
    } catch {
      workspaceRevisionConflictRef.current = true;
      setWorkspaceAutosaveStatus("error");
    } finally {
      setWorkspaceConflictBusy(false);
    }
  }, [
    applyPersistBodyToWs,
    clearWorkspaceRevisionConflict,
    commitWorkspaceLocalNow,
    orderDraftPersistenceEnabled,
    payload.sessionId,
    syncWsPersistRefFromState,
  ]);

  /**
   * 25.11: 409 (cita cilne/pārlūks/servera rakstītājs saglabāja jaunāku) - ielādē servera versiju un apvieno
   * trīspusēji pret to, ko šī cilne pēdējo reizi redzēja: šeit mainītie lauki paliek, pārējie - no servera.
   */
  autoMergeAfterConflictRef.current = async (ctx: string, opts?: { serverWinsBlocks?: string[] }): Promise<boolean> => {
    if (!orderDraftPersistenceEnabled) return false;
    if (mergeInFlightRef.current || saveInFlightRef.current) return false;
    const mergeStartedAt = Date.now();
    mergeInFlightRef.current = true;
    saveInFlightRef.current = true;
    try {
      const fresh = await fetchCanonicalWorkspace(payload.sessionId);
      const serverBody = fresh.workspace ? workspacePersistFromDraftWorkspace(fresh.workspace) : null;
      syncWsPersistRefFromState();
      const local = normalizeOrderWorkspacePersistBody(workspaceToPersistBody(wsPersistRef.current));
      const ownWrite = isOwnWorkspaceChecksum(payload.sessionId, fresh.workspaceChecksum);
      const mergeResult = mergeStaleLocalWithServer(local, serverBody, serverBaseBodyRef.current);
      const mergedRaw = mergeResult.body;
      // Fona darba bloki - servera versija (sk. `preferServerBlocks`).
      const merged = preferServerBlocks(mergedRaw, serverBody, opts?.serverWinsBlocks ?? []);
      const nextWs = applyPersistBodyToWs(merged, { trackDeletes: false });
      suppressEditTrackRef.current = true;
      wsStateRef.current = nextWs;
      setWs(nextWs);
      serverMergeCountRef.current += 1;
      workspaceRevisionRef.current = fresh.workspaceRevision;
      commitWorkspaceLocalNow({ force: true });
      lastGoodPersistBodyRef.current = serverBody;
      const result = await persistWorkspaceState({
        sessionId: payload.sessionId,
        body: merged,
        baseline: serverBody,
        pdfVisibility: pdfVisibilityRef.current,
        pdfBannerInclude: pdfBannerIncludeRef.current,
        manualBanners: manualBannersRef.current,
        expectedWorkspaceRevision: fresh.workspaceRevision,
        logContext: `conflict_merge:${ctx}`,
        ...(!ownWrite && mergeResult.serverOverridden.length > 0 ? { keepServerRevision: true } : {}),
      });
      const count = countWorkspaceFilled(merged);
      if (!result.ok) {
        // Šī cilne tagad zina servera versiju - nākamā apvienošana salīdzina pret to.
        lastGoodPersistBodyRef.current = serverBody;
        serverBaseBodyRef.current = serverBody;
        sendWorkspaceClientEvent({
          sessionId: payload.sessionId,
          event: "conflict_merge_failed",
          fields: count.fields,
          blocks: count.blocks,
          revision: fresh.workspaceRevision,
        });
        return false;
      }
      lastGoodPersistBodyRef.current = merged;
      serverBaseBodyRef.current = merged;
      workspaceRevisionRef.current = result.workspaceRevision;
      commitWorkspaceLocalNow({ force: true });
      workspaceRevisionConflictRef.current = false;
      setWorkspaceRevisionConflict(null);
      setWorkspaceSaveServerOk(true);
      setWorkspaceAutosaveStatus("saved");
      if (lastLocalEditAtRef.current <= mergeStartedAt) unsavedSinceRef.current = null;
      // Fona darba ieraksts (paziņojums stūrī jau to pateica) un avota «Pārskenēt» ielāde (bloks pats rāda
      // «atjaunots HH:MM») nav konflikts - brīdinājumu par «citu pārlūku» nerāda.
      const quiet = ctx.startsWith("bg_job") || ctx === "vin_scan_block_refresh";
      const overridden = mergeResult.serverOverridden.filter((k) => !opts?.serverWinsBlocks?.includes(k.replace(/^block:/, "")));
      if (!quiet || overridden.length > 0) {
        const notice = staleMergeNotice({ ...mergeResult, serverOverridden: overridden }, ownWrite);
        if (notice) setConflictNotice(notice);
      }
      sendWorkspaceClientEvent({
        sessionId: payload.sessionId,
        event: "conflict_auto_merged",
        fields: count.fields,
        blocks: count.blocks,
        revision: result.workspaceRevision,
      });
      return true;
    } catch {
      return false;
    } finally {
      saveInFlightRef.current = false;
      mergeInFlightRef.current = false;
    }
  };

  /**
   * 02.12: fona darbs (OneAuto/ASV/Speckr ielāde) ierakstīja šī pasūtījuma melnrakstā - ielādē servera versiju
   * un apvieno trīspusēji (šīs cilnes nesaglabātie labojumi paliek). Ja tieši saglabā - mēģina vēlreiz.
   */
  useEffect(() => {
    const sid = payload.sessionId;
    const timers: number[] = [];
    const run = (attempt: number, blocks: string[]) => {
      if (!workspaceHydratedOnceRef.current) return;
      void autoMergeAfterConflictRef.current(`bg_job:${attempt}`, { serverWinsBlocks: blocks }).then((ok) => {
        if (!ok && attempt < 4) timers.push(window.setTimeout(() => run(attempt + 1, blocks), 1_500 * attempt));
      });
    };
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<OrderDraftServerUpdatedDetail>).detail;
      if (detail?.sessionId === sid) run(1, detail.blocks ?? []);
    };
    window.addEventListener(ORDER_DRAFT_SERVER_UPDATED_EVENT, onUpdated);
    return () => {
      window.removeEventListener(ORDER_DRAFT_SERVER_UPDATED_EVENT, onUpdated);
      for (const t of timers) window.clearTimeout(t);
    };
  }, [payload.sessionId]);

  /**
   * 03.12: avota «Pārskenēt» serverī atjaunoja reģistra bloku (mnt.ee u.c.) - ielādē servera versiju un apvieno
   * ar šīs cilnes nesaglabātajiem labojumiem (tā pati trīspusējā apvienošana kā 409 gadījumā).
   */
  const appliedBlockRefreshRef = useRef<string>(
    payload.vinScan?.blockRefresh?.applied ? `${payload.vinScan.blockRefresh.sourceId}@${payload.vinScan.blockRefresh.at}` : "",
  );
  useEffect(() => {
    const r = vinScanLive?.blockRefresh;
    if (!r?.applied || vinScanLive?.status === "running") return;
    const key = `${r.sourceId}@${r.at}`;
    if (appliedBlockRefreshRef.current === key) return;
    appliedBlockRefreshRef.current = key;
    let cancelled = false;
    const pull = async (attempt: number) => {
      if (cancelled) return;
      const ok = await autoMergeAfterConflictRef.current("vin_scan_block_refresh");
      if (!ok && attempt < 3 && !cancelled) window.setTimeout(() => void pull(attempt + 1), 2_000);
    };
    void pull(0);
    return () => {
      cancelled = true;
    };
  }, [vinScanLive]);

  /** Rezerves izvēlne: pārlūka kopija aizstāj darba zonu (lietotājs apstiprināja). */
  const restoreLocalSnapshotFromMenu = useCallback(
    (snapshot: string): boolean => {
      const body = snapshotRawToPersistBody(snapshot);
      if (!body) return false;
      const nextWs = applyPersistBodyToWs(body);
      wsStateRef.current = nextWs;
      setWs(nextWs);
      suppressHydrateAutosaveRef.current = false;
      workspaceDirtyRef.current = true;
      commitWorkspaceLocalNow({ force: true });
      window.setTimeout(() => void persistFullWorkspaceRef("restore_local", { showFlash: true }), 0);
      return true;
    },
    [applyPersistBodyToWs, commitWorkspaceLocalNow, persistFullWorkspaceRef],
  );
  const [restoreMenuOpenKey, setRestoreMenuOpenKey] = useState(0);

  /** «Saglabāt tagad» no brīdinājuma «Nav saglabāts serverī». */
  const saveNowFromUnsavedWarn = useCallback(async () => {
    if (!workspaceHydratedOnceRef.current) {
      setUnsavedWarn({ reason: "not_hydrated", message: "ielāde nav pabeigta - pārlādē lapu (dati paliek šajā pārlūkā)" });
      return;
    }
    if (!orderDraftPersistenceEnabled) {
      setUnsavedWarn({ reason: "persistence_off", message: "servera glabātuve izslēgta - dati tikai šajā pārlūkā" });
      return;
    }
    setSaveNowBusy(true);
    try {
      commitWorkspaceLocalNow({ force: true });
      let ok: boolean;
      if (workspaceRevisionConflictRef.current) {
        workspaceRevisionConflictRef.current = false;
        ok = await autoMergeAfterConflictRef.current("save_now");
        if (!ok) workspaceRevisionConflictRef.current = true;
      } else {
        ok = await persistFullWorkspaceRef("save_now", { showFlash: true });
      }
      if (ok) {
        unsavedSinceRef.current = null;
        setUnsavedWarn(null);
      } else {
        setUnsavedWarn({ reason: "save_error", message: "neizdevās - mēģini vēlreiz" });
      }
    } finally {
      setSaveNowBusy(false);
    }
  }, [commitWorkspaceLocalNow, orderDraftPersistenceEnabled, persistFullWorkspaceRef]);

  /** Lokālās kopijas atjaunošana: aizpilda tikai tukšos servera laukus, tad saglabā serverī. */
  const applyLocalRestore = useCallback(() => {
    const local = localRestoreBodyRef.current;
    if (!local) return;
    syncWsPersistRefFromState();
    const current = normalizeOrderWorkspacePersistBody(workspaceToPersistBody(wsPersistRef.current));
    const { body, filled } = fillEmptyServerFieldsFromLocal(current, local);
    if (localRestoreOffer) rememberLocalRestoreDismissed(payload.sessionId, localRestoreOffer.savedAtMs);
    setLocalRestoreOffer(null);
    localRestoreBodyRef.current = null;
    if (!filled.length) return;
    const nextWs = applyPersistBodyToWs(body, { trackDeletes: false });
    wsStateRef.current = nextWs;
    setWs(nextWs);
    const now = Date.now();
    lastLocalEditAtRef.current = now;
    if (unsavedSinceRef.current == null) unsavedSinceRef.current = now;
    suppressHydrateAutosaveRef.current = false;
    workspaceDirtyRef.current = true;
    commitWorkspaceLocalNow({ force: true });
    const count = countWorkspaceFilled(body);
    sendWorkspaceClientEvent({
      sessionId: payload.sessionId,
      event: "local_restore",
      fields: count.fields,
      blocks: count.blocks,
    });
    window.setTimeout(() => void persistFullWorkspaceRef("local_restore", { showFlash: true }), 0);
  }, [
    applyPersistBodyToWs,
    commitWorkspaceLocalNow,
    localRestoreOffer,
    payload.sessionId,
    persistFullWorkspaceRef,
    syncWsPersistRefFromState,
  ]);

  const buildAiOrderPayload = useCallback(
    (extra: { operatorNotes?: string; existingDraftPlain?: string } = {}) => {
      const cur = wsPersistRef.current;
      const edits = orderEditsRef.current;
      return {
        sessionId: payload.sessionId,
        vin: payload.vin,
        listingUrl: payload.listingUrl,
        customerName: payload.customerName,
        notes: payload.notes,
        checkoutLine: payload.checkoutLine ?? null,
        amountTotalCents: payload.amountTotal,
        sourceBlocks: cur.sourceBlocks,
        iriss: cur.iriss,
        apskatesPlāns: cur.apskatesPlāns,
        tehniskoRiskuAnalize: cur.tehniskoRiskuAnalize,
        cenasAtbilstiba: cur.cenasAtbilstiba,
        internalComment: edits.internal,
        mileageComment: edits.mileage,
        sourcesComparisonComment: edits.sourcesComparison,
        operatorNotes: extra.operatorNotes,
        existingDraftPlain: extra.existingDraftPlain,
        ...(cur.technicalRiskMap?.hide_cost_bands ? { hideTechnicalRiskCostBands: true } : {}),
      };
    },
    [
      payload.amountTotal,
      payload.checkoutLine,
      payload.customerName,
      payload.listingUrl,
      payload.notes,
      payload.sessionId,
      payload.vin,
    ],
  );

  const buildAiListingPayload = useCallback(() => buildAiOrderPayload(), [buildAiOrderPayload]);

  const runFactCheck = useCallback(
    async (field: string, text: string, opts?: { useAi?: boolean }): Promise<FactCheckResult> => {
      const plain = adminRichHtmlToPlainText(text).trim();
      if (!plain) {
        const empty: FactCheckResult = { flags: [], appliedFactIds: [], checkedAt: new Date().toISOString() };
        setFactCheckByField((prev) => ({ ...prev, [field]: empty }));
        return empty;
      }
      setFactCheckBusy((prev) => ({ ...prev, [field]: true }));
      try {
        const csdd = wsPersistRef.current.sourceBlocks.csdd;
        const useAi = opts?.useAi === true;
        const result = withAiSkippedNotice(
          await postAdminFactCheck({
            ...buildAiOrderPayload(),
            field,
            text: plain,
            vehicleLabel: csdd.makeModel.trim() || undefined,
            year: parseVehicleYear(csdd.modelYear, csdd.firstRegistration),
            // 28.11: AI otrā pārbaude tikai pēc pogas «AI pārbaude».
            ...(useAi ? { useAi: true } : {}),
          }),
          useAi,
        );
        setFactCheckByField((prev) => ({ ...prev, [field]: result }));
        return result;
      } catch {
        const fallback: FactCheckResult = { flags: [], appliedFactIds: [], checkedAt: new Date().toISOString() };
        setFactCheckByField((prev) => ({ ...prev, [field]: fallback }));
        return fallback;
      } finally {
        setFactCheckBusy((prev) => {
          const next = { ...prev };
          delete next[field];
          return next;
        });
      }
    },
    [buildAiOrderPayload],
  );

  const dismissFactCheckFlag = useCallback((flag: FactCheckFlag) => {
    const key = factCheckDismissKey(flag);
    setFactCheckDismissed((prev) => (prev.includes(key) ? prev : [...prev, key]));
  }, []);

  /** 24.11: «Nav pretruna» / «Pareizi» - pasūtījumā (serverī) + kopējā žurnālā (bez personas datiem). */
  const recordContradictionVerdict = useCallback(
    (target: ContradictionFeedbackTarget, verdict: ContradictionVerdict) => {
      const current = wsStateRef.current.contradictionFeedback ?? [];
      const prev = feedbackFor(target.fp, current);
      const entry: ContradictionFeedbackEntry = {
        fp: target.fp,
        rule: target.rule,
        origin: target.origin,
        verdict,
        at: new Date().toISOString(),
        ...(target.pair ? { pair: target.pair } : {}),
      };
      updateWs({ contradictionFeedback: upsertContradictionFeedback(current, entry) });
      // Atkārtots tas pats lēmums = atsaukšana - žurnālā neraksta.
      if (prev?.verdict === verdict) return;
      void fetch("/api/admin/contradiction-feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: payload.sessionId,
          vin: payload.vin ?? "",
          entry,
          severity: target.severity ?? "",
          // 28.11: nedēļas kopsavilkumam (serveris izņem personas datus).
          ...(target.sample ? { sample: target.sample } : {}),
          ...(target.kind ? { kind: target.kind } : {}),
          ...(target.factId ? { factId: target.factId } : {}),
        }),
      }).catch(() => {
        /* žurnāls nav obligāts */
      });
    },
    [payload.sessionId, payload.vin, updateWs],
  );
  const contradictionFeedbackCtx = useMemo<ContradictionFeedbackContextValue>(
    () => ({
      vin: payload.vin ?? null,
      entries: feedbackEntries,
      downgraded: vinFeedback.downgraded,
      onVerdict: recordContradictionVerdict,
    }),
    [payload.vin, feedbackEntries, vinFeedback.downgraded, recordContradictionVerdict],
  );

  const factCheckSlotFor = useCallback(
    (field: string, text: string, applyHtml?: (next: string) => void) => ({
      busy: Boolean(factCheckBusy[field]),
      flags: factCheckByField[field]?.flags ?? [],
      dismissed: factCheckDismissed,
      onCheck: () => void runFactCheck(field, text),
      onAiCheck: payload.aiAllowed ? () => void runFactCheck(field, text, { useAi: true }) : undefined,
      onDismiss: dismissFactCheckFlag,
      onApplyFix: applyHtml
        ? (flag: FactCheckFlag) => {
            applyHtml(applyFactCheckFixToField(text, flag));
            dismissFactCheckFlag(flag);
          }
        : undefined,
      aiFix: { allowed: payload.aiAllowed, buildPayload: () => buildAiOrderPayload() },
    }),
    [
      buildAiOrderPayload,
      dismissFactCheckFlag,
      factCheckBusy,
      factCheckByField,
      factCheckDismissed,
      payload.aiAllowed,
      runFactCheck,
    ],
  );

  /** Faktu pārbaudes «Labot» ar AI lieliem laukiem (diff skatā; nekas netiek mainīts bez «Pieņemt»). */
  const factCheckAiFixFor = useCallback(
    (fieldLabel: string, text: string, applyHtml: (html: string) => void): FactCheckAiFixConfig => ({
      allowed: payload.aiAllowed,
      fieldLabel,
      text,
      buildPayload: () => buildAiOrderPayload(),
      onApplyText: (plain) => applyHtml(aiExpertSourceCommentToRichHtml(plain)),
    }),
    [buildAiOrderPayload, payload.aiAllowed],
  );

  const setIrissSummary = useCallback(
    (next: string) => {
      updateWs({ iriss: next });
    },
    [updateWs],
  );

  /**
   * 02.12 (Nils): AI komentārs fonā serverī - viens lauks vienā darbā, rezultāts ierakstās melnrakstā arī tad,
   * ja pasūtījums aizvērts. Pirms darba saglabā melnrakstu (serveris AI kontekstu ņem no tā).
   * `"unavailable"` - vecais ceļš; `null` - pasūtījums aizvērts (darbs turpinās, paziņojums stūrī).
   * `written` - serveris ierakstīja (atvērtā lapa to saņem apvienojot); citādi tekstu ieliek šī cilne.
   */
  const runAiFieldInBackground = useCallback(
    async (
      field: AiFieldJobField,
      operatorNotes: string,
      modelTier: string,
      existingDraftPlain: string,
      extra: Record<string, unknown> = {},
    ): Promise<"unavailable" | null | (GeneratedAdminAiText & { written: boolean; tirgus?: OrderTaskJobResult["tirgus"] })> => {
      if (!orderDraftPersistenceEnabled) return "unavailable";
      const saved = await persistFullWorkspaceRef("ai_bg_job", { showFlash: false });
      if (!saved) return "unavailable";
      // `orderEdits` lauks: serveris salīdzina ar saglabāto - vispirms saglabā (neizdodas -> lapa ieliek pati).
      if (isAiFieldOrderEditsField(field) && flushOrderEdits) await flushOrderEdits().catch(() => false);
      const p = buildAiOrderPayload({ operatorNotes, existingDraftPlain });
      let bg: Awaited<ReturnType<typeof runOrderTaskJob>>;
      try {
        bg = await runOrderTaskJob(
          {
            type: AI_FIELD_JOB_TYPE,
            sessionId: payload.sessionId,
            input: {
              field,
              existingDraftPlain,
              operatorNotes,
              modelTier,
              vin: p.vin ?? "",
              listingUrl: p.listingUrl ?? "",
              customerName: p.customerName ?? "",
              notes: p.notes ?? "",
              internalComment: p.internalComment ?? "",
              mileageComment: p.mileageComment ?? "",
              sourcesComparisonComment: p.sourcesComparisonComment ?? "",
              ...(p.hideTechnicalRiskCostBands ? { hideTechnicalRiskCostBands: true } : {}),
              ...(p.checkoutLine ? { checkoutLine: p.checkoutLine } : {}),
              ...(typeof p.amountTotalCents === "number" ? { amountTotalCents: p.amountTotalCents } : {}),
              ...extra,
            },
          },
          { isAlive: () => workspaceMountedRef.current },
        );
      } catch {
        return "unavailable";
      }
      if (bg === "unavailable") return "unavailable";
      const job = bg.job;
      if (!job) return null;
      if (job.status !== "done") return { ok: false, error: job.error || "AI: neizdevās ģenerēt", written: false };
      const r = job.result ?? {};
      const text = typeof r.text === "string" ? r.text.trim() : "";
      if (!text) return { ok: false, error: "AI: tukša atbilde", written: false };
      return {
        ok: true,
        text,
        ...(r.technicalRiskMap ? { technicalRiskMap: r.technicalRiskMap as NonNullable<Extract<GeneratedAdminAiText, { ok: true }>["technicalRiskMap"]> } : {}),
        ...(typeof r.lintWarning === "string" ? { lintWarning: r.lintWarning } : {}),
        ...(Array.isArray(r.operatorFlags) ? { operatorFlags: r.operatorFlags.filter((f): f is string => typeof f === "string") } : {}),
        written: r.draftUpdated === true,
        ...(r.tirgus && typeof r.tirgus === "object" ? { tirgus: r.tirgus as OrderTaskJobResult["tirgus"] } : {}),
      };
    },
    [buildAiOrderPayload, flushOrderEdits, orderDraftPersistenceEnabled, payload.sessionId, persistFullWorkspaceRef],
  );

  /** Sludinājuma analīzes AI lauki (foto, pārdevējs) fonā - tas pats viena lauka darbs. */
  const runListingAiInBackground = useCallback<ListingAiBackgroundRunner>(
    (field, operatorNotes, modelTier, existingDraftPlain, extra) =>
      runAiFieldInBackground(field, operatorNotes, modelTier, existingDraftPlain, extra ?? {}),
    [runAiFieldInBackground],
  );

  const runAiTechnicalRiskAnalysis = useCallback(async (operatorNotes = "", modelTier: AiAdminModelTier = AI_ADMIN_FIELD_DEFAULT_TIER.technical_risks) => {
    if (!payload.aiAllowed || aiTechnicalRisksBusy) return;
    setAiTechnicalRisksBusy(true);
    setAiTechnicalRisksErr(null);
    try {
      const cur = wsPersistRef.current;
      const bg = await runAiFieldInBackground(
        "technical_risks",
        operatorNotes,
        modelTier,
        adminRichHtmlToPlainText(cur.tehniskoRiskuAnalize).trim(),
      );
      const generated =
        bg !== "unavailable"
          ? bg
          : await generateAdminAiText(
        "/api/admin/ai/technical-risk-analysis",
        {
          ...buildAiOrderPayload({
            operatorNotes,
            existingDraftPlain: adminRichHtmlToPlainText(cur.tehniskoRiskuAnalize).trim(),
          }),
          modelTier,
        },
        "AI: neizdevās ģenerēt tehnisko risku analīzi",
      );
      if (!generated) return;
      const writtenByServer = bg !== "unavailable" && bg !== null && bg.written;
      const applied = applyGeneratedAdminAiText(
        generated,
        (text) =>
          writtenByServer ||
          updateWs({
            tehniskoRiskuAnalize: aiExpertSourceCommentToRichHtml(text),
            sourceBlocks: stampGeneratedAgainstOnBlocks(wsStateRef.current.sourceBlocks, payload.vin, "technical_risks"),
            ...technicalRiskMapSnapshotField(
              generated.technicalRiskMap
                ? {
                    ...generated.technicalRiskMap,
                    ...(wsPersistRef.current.technicalRiskMap?.hide_cost_bands
                      ? { hide_cost_bands: true }
                      : {}),
                  }
                : generated.technicalRiskMap,
            ),
          }),
        setAiTechnicalRisksErr,
      );
      setAiTechnicalRisksLintWarning(generated.ok ? generated.lintWarning ?? null : null);
      setAiTechnicalRisksOperatorFlags(generated.ok ? generated.operatorFlags ?? [] : []);
      if (applied && generated.text) void runFactCheck("technical_risks", generated.text);
    } catch {
      setAiTechnicalRisksErr("AI: neizdevās savienoties");
    } finally {
      setAiTechnicalRisksBusy(false);
    }
  }, [buildAiOrderPayload, aiTechnicalRisksBusy, payload.aiAllowed, runAiFieldInBackground, runFactCheck, updateWs]);

  const runAiInspectionRecommendations = useCallback(async (operatorNotes = "", modelTier: AiAdminModelTier = AI_ADMIN_FIELD_DEFAULT_TIER.inspection) => {
    if (!payload.aiAllowed || aiInspectionBusy) return;
    setAiInspectionBusy(true);
    setAiInspectionErr(null);
    try {
      const cur = wsPersistRef.current;
      const bg = await runAiFieldInBackground("inspection", operatorNotes, modelTier, adminRichHtmlToPlainText(cur.apskatesPlāns).trim());
      const generated =
        bg !== "unavailable"
          ? bg
          : await generateAdminAiText(
        "/api/admin/ai/inspection-recommendations",
        {
          ...buildAiOrderPayload({
            operatorNotes,
            existingDraftPlain: adminRichHtmlToPlainText(cur.apskatesPlāns).trim(),
          }),
          modelTier,
        },
        "AI: neizdevās ģenerēt",
      );
      if (!generated) return;
      const writtenByServer = bg !== "unavailable" && bg !== null && bg.written;
      const applied = applyGeneratedAdminAiText(
        generated,
        (text) => writtenByServer || updateWs({ apskatesPlāns: aiExpertSourceCommentToRichHtml(text) }),
        setAiInspectionErr,
      );
      if (applied && generated.text) void runFactCheck("inspection", generated.text);
    } catch {
      setAiInspectionErr("AI: neizdevās savienoties");
    } finally {
      setAiInspectionBusy(false);
    }
  }, [buildAiOrderPayload, aiInspectionBusy, payload.aiAllowed, runAiFieldInBackground, runFactCheck, updateWs]);

  const runAiSummaryAnalysis = useCallback(async (operatorNotes = "", modelTier: AiAdminModelTier = AI_ADMIN_FIELD_DEFAULT_TIER.summary) => {
    if (!payload.aiAllowed || aiSummaryBusy) return;
    setAiSummaryBusy(true);
    setAiSummaryErr(null);
    try {
      const cur = wsPersistRef.current;
      const bg = await runAiFieldInBackground("summary", operatorNotes, modelTier, adminRichHtmlToPlainText(cur.iriss).trim());
      const generated =
        bg !== "unavailable"
          ? bg
          : await generateAdminAiText(
        "/api/admin/ai/summary-analysis",
        {
          ...buildAiOrderPayload({
            operatorNotes,
            existingDraftPlain: adminRichHtmlToPlainText(cur.iriss).trim(),
          }),
          modelTier,
        },
        "AI: neizdevās sagatavot atbildi",
      );
      if (!generated) return;
      const writtenByServer = bg !== "unavailable" && bg !== null && bg.written;
      const applied = applyGeneratedAdminAiText(
        generated,
        (text) =>
          writtenByServer ||
          updateWs({
            iriss: aiExpertSourceCommentToRichHtml(text),
            sourceBlocks: stampGeneratedAgainstOnBlocks(wsStateRef.current.sourceBlocks, payload.vin, "summary"),
          }),
        setAiSummaryErr,
      );
      if (applied && generated.text) void runFactCheck("summary", generated.text);
    } catch {
      setAiSummaryErr("AI: neizdevās savienoties");
    } finally {
      setAiSummaryBusy(false);
    }
  }, [buildAiOrderPayload, aiSummaryBusy, payload.aiAllowed, payload.vin, runAiFieldInBackground, runFactCheck, updateWs]);

  const runAiIncidentsSummary = useCallback(async (operatorNotes = "", modelTier: AiAdminModelTier = AI_ADMIN_FIELD_DEFAULT_TIER.incidents) => {
    if (!payload.aiAllowed || aiIncidentsSummaryBusy) return;
    setAiIncidentsSummaryBusy(true);
    setAiIncidentsSummaryErr(null);
    try {
      const existingPlain = adminRichHtmlToPlainText(internalCommentDraft).trim();
      // 02.12: fonā serverī (serveris ieraksta `orderEdits` ar etag; lapa to saņem pa laukiem). Nav pieejams -> vecais ceļš.
      const bg = await runAiFieldInBackground("incidents", operatorNotes, modelTier, existingPlain);
      if (bg === null) return;
      let generated: GeneratedAdminAiText;
      if (bg !== "unavailable") {
        generated = bg;
      } else {
        const res = await fetch("/api/admin/ai/incidents-summary", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...buildAiOrderPayload({ operatorNotes, existingDraftPlain: existingPlain }),
            modelTier,
          }),
        });
        const { data, parseFailed } = await parseAdminAiResponse(res);
        generated = readGeneratedAdminAiText(res, data, parseFailed, "AI: neizdevās sagatavot atbildi");
      }
      const writtenByServer = bg !== "unavailable" && bg.written;
      if (
        !applyGeneratedAdminAiText(
          generated,
          (text) => {
            if (!writtenByServer) onInternalCommentChange(aiExpertSourceCommentToRichHtml(text));
          },
          setAiIncidentsSummaryErr,
        )
      ) {
        return;
      }
      if (generated.text) void runFactCheck("incidents", generated.text);
    } catch {
      setAiIncidentsSummaryErr("AI: neizdevās savienoties");
    } finally {
      setAiIncidentsSummaryBusy(false);
    }
  }, [
    buildAiOrderPayload,
    aiIncidentsSummaryBusy,
    internalCommentDraft,
    onInternalCommentChange,
    payload.aiAllowed,
    runAiFieldInBackground,
    runFactCheck,
  ]);

  const runAiMileageComment = useCallback(async (operatorNotes = "", modelTier: AiAdminModelTier = AI_ADMIN_FIELD_DEFAULT_TIER.mileage) => {
    if (!payload.aiAllowed || aiMileageCommentBusy) return;
    setAiMileageCommentBusy(true);
    setAiMileageCommentErr(null);
    try {
      const existingPlain = adminRichHtmlToPlainText(mileageCommentDraft).trim();
      // 02.12: fonā serverī (serveris ieraksta `orderEdits` ar etag; lapa to saņem pa laukiem). Nav pieejams -> vecais ceļš.
      const bg = await runAiFieldInBackground("mileage", operatorNotes, modelTier, existingPlain);
      if (bg === null) return;
      let generated: GeneratedAdminAiText;
      if (bg !== "unavailable") {
        generated = bg;
      } else {
        const res = await fetch("/api/admin/ai/mileage-comment", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...buildAiOrderPayload({ operatorNotes, existingDraftPlain: existingPlain }),
            modelTier,
          }),
        });
        const { data, parseFailed } = await parseAdminAiResponse(res);
        generated = readGeneratedAdminAiText(res, data, parseFailed, "AI: neizdevās sagatavot atbildi");
      }
      const writtenByServer = bg !== "unavailable" && bg.written;
      if (
        !applyGeneratedAdminAiText(
          generated,
          (text) => {
            if (!writtenByServer) onMileageCommentChange(aiExpertSourceCommentToRichHtml(text));
          },
          setAiMileageCommentErr,
        )
      ) {
        return;
      }
      if (generated.text) void runFactCheck("mileage", generated.text);
    } catch {
      setAiMileageCommentErr("AI: neizdevās savienoties");
    } finally {
      setAiMileageCommentBusy(false);
    }
  }, [
    buildAiOrderPayload,
    aiMileageCommentBusy,
    mileageCommentDraft,
    onMileageCommentChange,
    payload.aiAllowed,
    runAiFieldInBackground,
    runFactCheck,
  ]);

  const runAiSourcesComparison = useCallback(async (operatorNotes = "", modelTier: AiAdminModelTier = AI_ADMIN_FIELD_DEFAULT_TIER.sources_comparison) => {
    if (!payload.aiAllowed || aiSourcesComparisonBusy) return;
    setAiSourcesComparisonBusy(true);
    setAiSourcesComparisonErr(null);
    try {
      const existingPlain = adminRichHtmlToPlainText(sourcesComparisonCommentDraft).trim();
      // 02.12: fonā serverī (serveris ieraksta `orderEdits` ar etag; lapa to saņem pa laukiem). Nav pieejams -> vecais ceļš.
      const bg = await runAiFieldInBackground("sources_comparison", operatorNotes, modelTier, existingPlain);
      if (bg === null) return;
      let generated: GeneratedAdminAiText;
      if (bg !== "unavailable") {
        generated = bg;
      } else {
        const res = await fetch("/api/admin/ai/sources-comparison", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...buildAiOrderPayload({ operatorNotes, existingDraftPlain: existingPlain }),
            modelTier,
          }),
        });
        const { data, parseFailed } = await parseAdminAiResponse(res);
        generated = readGeneratedAdminAiText(res, data, parseFailed, "AI: neizdevās sagatavot avotu salīdzinājumu");
      }
      const writtenByServer = bg !== "unavailable" && bg.written;
      if (
        !applyGeneratedAdminAiText(
          generated,
          (text) => {
            if (!writtenByServer) onSourcesComparisonCommentChange(aiExpertSourceCommentToRichHtml(text));
          },
          setAiSourcesComparisonErr,
        )
      ) {
        return;
      }
      if (generated.text) void runFactCheck("sources_comparison", generated.text);
    } catch {
      setAiSourcesComparisonErr("AI: neizdevās savienoties");
    } finally {
      setAiSourcesComparisonBusy(false);
    }
  }, [
    buildAiOrderPayload,
    aiSourcesComparisonBusy,
    onSourcesComparisonCommentChange,
    payload.aiAllowed,
    runAiFieldInBackground,
    runFactCheck,
    sourcesComparisonCommentDraft,
  ]);

  const updateSourceBlock = useCallback(
    (key: SourceBlockKey, block: WorkspaceSourceBlocks[SourceBlockKey]) => {
      workspaceDirtyRef.current = true;
      // Labota rinda saglabā savu PDF slēdzi (rindas paraksts mainās līdz ar saturu).
      const migratedPdfFields = migratePdfRowTogglesOnEdit(
        pdfVisibilityRef.current.fields,
        key,
        wsStateRef.current.sourceBlocks?.[key],
        block,
      );
      if (migratedPdfFields) {
        pdfVisibilityRef.current = { ...pdfVisibilityRef.current, fields: migratedPdfFields };
        onPdfVisibilityChange({ fields: migratedPdfFields });
      }
      setWs((prev) => {
        const nextBlock =
          key === "cc_vin"
            ? applyCcVinDefaultCommentPolicy(
                block as WorkspaceSourceBlocks["cc_vin"],
                prev.sourceBlocks.cc_vin,
              )
            : block;
        const prevEmpty = sourceBlockIsEmpty(key, prev.sourceBlocks[key]);
        const nextEmpty = sourceBlockIsEmpty(key, nextBlock);
        const wipes = parseSourceBlockWipes(prev.sourceBlockWipes);
        const nextWipes =
          !prevEmpty && nextEmpty
            ? addSourceBlockWipe(wipes, key)
            : !nextEmpty
              ? dropSourceBlockWipe(wipes, key)
              : wipes;
        const next = normalizeOrderWorkspacePersistBody({
          ...workspaceToPersistBody(prev),
          sourceBlocks: mergeSourceBlocksWithDefaults({
            ...prev.sourceBlocks,
            [key]: nextBlock,
          }),
          ...sourceBlockWipesSnapshotField(nextWipes),
          ...deletedPhotoIdsSnapshotField(prev.deletedPhotoIds),
          ...clearedFieldsSnapshotField(prev.clearedFields),
        });
        return applyPersistBodyToWs(next);
      });
      commitWorkspaceLocalNow({ force: true });
    },
    [applyPersistBodyToWs, commitWorkspaceLocalNow, onPdfVisibilityChange],
  );

  const applyCopilotPatchedBlocks = useCallback(
    (patched: Partial<WorkspaceSourceBlocks>, changedKeys: CopilotSourceKey[]) => {
      if (!changedKeys.length) return;
      workspaceDirtyRef.current = true;
      setWs((prev) => {
        const merged = { ...prev.sourceBlocks };
        for (const key of changedKeys) {
          if ((key as string) === "listing_analysis") {
            // Arhīva foto automātiskā titulbilde: tikai coverPhoto un tikai, ja lauks vēl nekad nav aizpildīts.
            const cover = patched.listing_analysis?.coverPhoto;
            const cur = mergeSourceBlocksWithDefaults(prev.sourceBlocks).listing_analysis;
            if (cover?.id && cur.coverPhoto === undefined) merged.listing_analysis = { ...cur, coverPhoto: cover };
            continue;
          }
          if (patched[key] != null) {
            (merged as Record<string, unknown>)[key] =
              key === "cc_vin"
                ? applyCcVinDefaultCommentPolicy(patched.cc_vin!, prev.sourceBlocks.cc_vin)
                : patched[key];
          }
        }
        const next = normalizeOrderWorkspacePersistBody({
          ...workspaceToPersistBody(prev),
          sourceBlocks: mergeSourceBlocksWithDefaults(merged),
        });
        return applyPersistBodyToWs(next);
      });
      commitWorkspaceLocalNow({ force: true });
    },
    [applyPersistBodyToWs, commitWorkspaceLocalNow],
  );

  /** AutoDNA / CarVertical arhīva foto grupa: «Sludinājuma vēsture» <-> izsoļu portālu arhīvs (viens klikšķis). */
  const moveArchivePhotoGroup = useCallback(
    async (groupId: string, to: "cc_vin" | "tirgus"): Promise<string | null> => {
      try {
        const res = await fetch("/api/admin/vendor-archive-photos/move", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: payload.sessionId, groupId, to, sourceBlocks: wsPersistRef.current.sourceBlocks }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          patchedSourceBlocks?: Partial<WorkspaceSourceBlocks>;
          changedKeys?: string[];
        };
        if (!res.ok || !data.ok || !data.patchedSourceBlocks) {
          return data.error === "photo_limit" ? "Mērķa sadaļā sasniegts foto griests." : "Neizdevās pārvietot grupu.";
        }
        applyCopilotPatchedBlocks(data.patchedSourceBlocks, (data.changedKeys ?? []) as CopilotSourceKey[]);
        return null;
      } catch {
        return "Neizdevās pārvietot grupu.";
      }
    },
    [applyCopilotPatchedBlocks, payload.sessionId],
  );

  /** Copilot gudrā režīma audita lauki - tikai pēc operatora «Apstiprināt laukus». */
  const applyCopilotAuditFields = useCallback(
    (patch: CopilotAuditFieldPatch, opts?: { raw?: boolean }) => {
      const html = (t: string) => (opts?.raw ? t : aiExpertSourceCommentToRichHtml(t));
      const wsPatch: Partial<WorkspacePersist> = {};
      if (patch.iriss != null) wsPatch.iriss = html(patch.iriss);
      if (patch.apskatesPlāns != null) wsPatch.apskatesPlāns = html(patch.apskatesPlāns);
      if (patch.tehniskoRiskuAnalize != null) wsPatch.tehniskoRiskuAnalize = html(patch.tehniskoRiskuAnalize);
      if (patch.cenasAtbilstiba != null) wsPatch.cenasAtbilstiba = html(patch.cenasAtbilstiba);
      if (Object.keys(wsPatch).length > 0) updateWs(wsPatch);
      if (patch.internalComment != null) onInternalCommentChange(html(patch.internalComment));
      if (patch.mileageComment != null) onMileageCommentChange(html(patch.mileageComment));
      if (patch.sourcesComparisonComment != null) onSourcesComparisonCommentChange(html(patch.sourcesComparisonComment));
    },
    [onInternalCommentChange, onMileageCommentChange, onSourcesComparisonCommentChange, updateWs],
  );

  const restoreCopilotBlocksSnapshot = useCallback(
    (snapshot: WorkspaceSourceBlocks) => {
      workspaceDirtyRef.current = true;
      setWs((prev) => {
        const next = normalizeOrderWorkspacePersistBody({
          ...workspaceToPersistBody(prev),
          sourceBlocks: mergeSourceBlocksWithDefaults(snapshot),
        });
        return applyPersistBodyToWs(next);
      });
      commitWorkspaceLocalNow({ force: true });
    },
    [applyPersistBodyToWs, commitWorkspaceLocalNow],
  );

  const commitListingPhotoGroupsStructural = useCallback(
    async (nextGroups: ListingAnalysisBlockState["photoGroups"]) => {
      const synced = syncListingAnalysisPhotoGroupsAndFlat(nextGroups);
      workspaceDirtyRef.current = true;
      flushSync(() => {
        setWs((prev) => {
          const blocks = mergeSourceBlocksWithDefaults(prev.sourceBlocks);
          const next = normalizeOrderWorkspacePersistBody({
            ...workspaceToPersistBody(prev),
            sourceBlocks: {
              ...blocks,
              listing_analysis: {
                ...blocks.listing_analysis,
                photoGroups: synced.photoGroups,
                photos: synced.photos,
              },
            },
          });
          return applyPersistBodyToWs(next);
        });
      });
      commitWorkspaceLocalNow({ force: true });
      if (orderDraftPersistenceEnabled) {
        await persistFullWorkspaceRef("listing_photos", { showFlash: false });
      }
    },
    [applyPersistBodyToWs, commitWorkspaceLocalNow, orderDraftPersistenceEnabled, persistFullWorkspaceRef],
  );

  const commitListingCoverPhoto = useCallback(
    async (next: ListingAnalysisBlockState["coverPhoto"]) => {
      workspaceDirtyRef.current = true;
      flushSync(() => {
        setWs((prev) => {
          const blocks = mergeSourceBlocksWithDefaults(prev.sourceBlocks);
          const saved = normalizeOrderWorkspacePersistBody({
            ...workspaceToPersistBody(prev),
            sourceBlocks: {
              ...blocks,
              listing_analysis: {
                ...blocks.listing_analysis,
                coverPhoto: next,
              },
            },
          });
          return applyPersistBodyToWs(saved);
        });
      });
      commitWorkspaceLocalNow({ force: true });
      if (orderDraftPersistenceEnabled) {
        await persistFullWorkspaceRef("listing_cover_photo", { showFlash: false });
      }
    },
    [applyPersistBodyToWs, commitWorkspaceLocalNow, orderDraftPersistenceEnabled, persistFullWorkspaceRef],
  );

  // «Titulbilde» ar vienu klikšķi (Nils 02.12): jebkura galerijas bilde -> sludinājuma titulbilde (PDF titullapā pirmā).
  const [coverBusyPhotoId, setCoverBusyPhotoId] = useState<string | null>(null);
  const [coverPickErrorPhotoId, setCoverPickErrorPhotoId] = useState<string | null>(null);
  const pickListingCoverFromPhoto = useCallback(
    async (photoId: string) => {
      if (coverBusyPhotoId) return;
      const la = mergeSourceBlocksWithDefaults(wsPersistRef.current.sourceBlocks).listing_analysis;
      const prev = la.coverPhoto ?? null;
      const galleryIds = new Set((la.photos ?? []).map((p) => p.id));
      const dropPrev = (keepId: string | null) => {
        // Iepriekšējā titulbilde ir atsevišķa kopija; galerijas bildi nekad nedzēš.
        if (!prev?.id || prev.id === keepId || galleryIds.has(prev.id)) return;
        void fetch("/api/admin/listing-analysis-photo", {
          method: "DELETE",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: payload.sessionId, photoId: prev.id }),
        });
      };
      setCoverPickErrorPhotoId(null);
      setCoverBusyPhotoId(photoId);
      try {
        if (isCurrentListingCover(prev, photoId)) {
          await commitListingCoverPhoto(null);
          dropPrev(null);
          return;
        }
        const res = await fetch("/api/admin/listing-cover-from-photo", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: payload.sessionId, photoId }),
        });
        const data = (await res.json().catch(() => ({}))) as { id?: string };
        if (!res.ok || !data.id) {
          setCoverPickErrorPhotoId(photoId);
          return;
        }
        await commitListingCoverPhoto({ id: data.id, from: photoId, manual: true });
        dropPrev(data.id);
      } catch {
        setCoverPickErrorPhotoId(photoId);
      } finally {
        setCoverBusyPhotoId(null);
      }
    },
    [coverBusyPhotoId, commitListingCoverPhoto, payload.sessionId],
  );
  const coverPickCtx = useMemo<ListingCoverPick>(
    () => ({
      cover: mergeSourceBlocksWithDefaults(ws.sourceBlocks).listing_analysis.coverPhoto ?? null,
      busyPhotoId: coverBusyPhotoId,
      errorPhotoId: coverPickErrorPhotoId,
      disabled: !orderDraftPersistenceEnabled,
      pick: (id) => void pickListingCoverFromPhoto(id),
    }),
    [ws.sourceBlocks, coverBusyPhotoId, coverPickErrorPhotoId, orderDraftPersistenceEnabled, pickListingCoverFromPhoto],
  );

  const commitAutoRecordsPhotoGroupsStructural = useCallback(
    async (nextGroups: AutoRecordsBlockState["photoGroups"]) => {
      const synced = syncAutoRecordsPhotoGroupsAndFlat(nextGroups);
      workspaceDirtyRef.current = true;
      flushSync(() => {
        setWs((prev) => {
          const blocks = mergeSourceBlocksWithDefaults(prev.sourceBlocks);
          const next = normalizeOrderWorkspacePersistBody({
            ...workspaceToPersistBody(prev),
            sourceBlocks: {
              ...blocks,
              auto_records: {
                ...blocks.auto_records,
                photoGroups: synced.photoGroups,
                photos: synced.photos,
              },
            },
          });
          return applyPersistBodyToWs(next);
        });
      });
      commitWorkspaceLocalNow({ force: true });
      if (orderDraftPersistenceEnabled) {
        await persistFullWorkspaceRef("auto_records_photos", { showFlash: false });
      }
    },
    [applyPersistBodyToWs, commitWorkspaceLocalNow, orderDraftPersistenceEnabled, persistFullWorkspaceRef],
  );

  /**
   * Dīlera atskaites foto (atsauces). `uploadedIds` - jaunas dīlera augšupielādes: tās pievieno arī dīlera
   * augšupielāžu galerijai tajā pašā saglabāšanā (oriģinālās galerijas netiek mainītas).
   */
  const commitDealerPhotos = useCallback(
    async (update: DealerPhotosUpdater, uploadedIds?: string[]) => {
      workspaceDirtyRef.current = true;
      flushSync(() => {
        setWs((prev) => {
          const blocks = mergeSourceBlocksWithDefaults(prev.sourceBlocks);
          const ar = blocks.auto_records;
          let groups = ar.photoGroups ?? [];
          if (uploadedIds?.length) {
            const target = groups[0] ?? emptyAutoRecordsPhotoGroup();
            const base = groups.length > 0 ? groups : [target];
            groups = appendUploadedPhotosToGroup(base, target.id, uploadedIds.map((id) => ({ id })));
          }
          const synced = syncAutoRecordsPhotoGroupsAndFlat(groups);
          const next = normalizeOrderWorkspacePersistBody({
            ...workspaceToPersistBody(prev),
            sourceBlocks: {
              ...blocks,
              auto_records: {
                ...ar,
                photoGroups: synced.photoGroups,
                photos: synced.photos,
                dealerPhotos: update(ar.dealerPhotos ?? emptyDealerPhotos()),
              },
            },
          });
          return applyPersistBodyToWs(next);
        });
      });
      commitWorkspaceLocalNow({ force: true });
      if (orderDraftPersistenceEnabled) {
        await persistFullWorkspaceRef("dealer_photos", { showFlash: false });
      }
    },
    [applyPersistBodyToWs, commitWorkspaceLocalNow, orderDraftPersistenceEnabled, persistFullWorkspaceRef],
  );

  const getDealerPhotoGalleries = useCallback(
    () =>
      collectDealerPhotoGalleries({
        sourceBlocks: mergeSourceBlocksWithDefaults(wsPersistRef.current.sourceBlocks) as unknown as Record<string, unknown>,
        incidentPhotoGroups: wsPersistRef.current.incidentPhotoGroups,
        incidentPhotos: wsPersistRef.current.incidentPhotos,
      }),
    [],
  );

  const commitCcVinPhotoGroupsStructural = useCallback(
    async (nextGroups: CcVinBlockState["photoGroups"]) => {
      const synced = syncCcVinPhotoGroupsAndFlat(nextGroups);
      workspaceDirtyRef.current = true;
      flushSync(() => {
        setWs((prev) => {
          const blocks = mergeSourceBlocksWithDefaults(prev.sourceBlocks);
          const next = normalizeOrderWorkspacePersistBody({
            ...workspaceToPersistBody(prev),
            sourceBlocks: {
              ...blocks,
              cc_vin: {
                ...blocks.cc_vin,
                photoGroups: synced.photoGroups,
                photos: synced.photos,
              },
            },
          });
          return applyPersistBodyToWs(next);
        });
      });
      commitWorkspaceLocalNow({ force: true });
      if (orderDraftPersistenceEnabled) {
        await persistFullWorkspaceRef("cc_vin_photos", { showFlash: false });
      }
    },
    [applyPersistBodyToWs, commitWorkspaceLocalNow, orderDraftPersistenceEnabled, persistFullWorkspaceRef],
  );

  const commitAsvPhotoGroupsStructural = useCallback(
    async (nextGroups: AsvBlockState["photoGroups"]) => {
      const synced = syncAsvPhotoGroupsAndFlat(nextGroups);
      workspaceDirtyRef.current = true;
      flushSync(() => {
        setWs((prev) => {
          const blocks = mergeSourceBlocksWithDefaults(prev.sourceBlocks);
          const next = normalizeOrderWorkspacePersistBody({
            ...workspaceToPersistBody(prev),
            sourceBlocks: {
              ...blocks,
              asv: {
                ...blocks.asv,
                photoGroups: synced.photoGroups,
                photos: synced.photos,
              },
            },
          });
          return applyPersistBodyToWs(next);
        });
      });
      commitWorkspaceLocalNow({ force: true });
      if (orderDraftPersistenceEnabled) {
        await persistFullWorkspaceRef("asv_photos", { showFlash: false });
      }
    },
    [applyPersistBodyToWs, commitWorkspaceLocalNow, orderDraftPersistenceEnabled, persistFullWorkspaceRef],
  );

  const commitGenericSourcePhotoGroups = useCallback(
    async (
      key:
        | "csdd"
        | "autodna"
        | "carvertical"
        | "carfax"
        | "tjekbil"
        | "finnik"
        | "mnt_ee"
        | "lkf_ee"
        | "carinfo"
        | "traficom_fi"
        | "ltab"
        | "tirgus"
        | "citi_avoti",
      nextGroups: SourceBlockPhotoGroup[],
      sectionIndex?: number,
    ) => {
      const synced = syncSourceBlockPhotoGroupsAndFlat(nextGroups, sourceBlockPhotoMaxForKey(key));
      workspaceDirtyRef.current = true;
      flushSync(() => {
        setWs((prev) => {
          const blocks = mergeSourceBlocksWithDefaults(prev.sourceBlocks);
          const patched =
            key === "citi_avoti"
              ? {
                  ...blocks,
                  citi_avoti: {
                    sections: (blocks.citi_avoti.sections ?? []).map((section, i) =>
                      i === sectionIndex
                        ? { ...section, photoGroups: synced.photoGroups, photos: synced.photos }
                        : section,
                    ),
                  },
                }
              : {
                  ...blocks,
                  [key]: {
                    ...blocks[key],
                    photoGroups: synced.photoGroups,
                    photos: synced.photos,
                  },
                };
          const next = normalizeOrderWorkspacePersistBody({
            ...workspaceToPersistBody(prev),
            sourceBlocks: patched,
          });
          return applyPersistBodyToWs(next);
        });
      });
      commitWorkspaceLocalNow({ force: true });
      if (orderDraftPersistenceEnabled) {
        await persistFullWorkspaceRef(`${key}_photos`, { showFlash: false });
      }
    },
    [applyPersistBodyToWs, commitWorkspaceLocalNow, orderDraftPersistenceEnabled, persistFullWorkspaceRef],
  );

  const commitIncidentPhotoGroupsStructural = useCallback(
    async (nextGroups: IncidentPhotoGroup[]) => {
      const synced = syncIncidentPhotoGroupsAndFlat(nextGroups);
      workspaceDirtyRef.current = true;
      flushSync(() => {
        setWs((prev) => {
          const next = normalizeOrderWorkspacePersistBody({
            ...workspaceToPersistBody(prev),
            incidentPhotoGroups: synced.photoGroups,
            incidentPhotos: synced.photos,
          });
          return applyPersistBodyToWs(next);
        });
      });
      commitWorkspaceLocalNow({ force: true });
      if (orderDraftPersistenceEnabled) {
        await persistFullWorkspaceRef("incident_photos", { showFlash: false });
      }
    },
    [applyPersistBodyToWs, commitWorkspaceLocalNow, orderDraftPersistenceEnabled, persistFullWorkspaceRef],
  );

  const runAiTirgusMarket = useCallback(
    async (operatorNotes = "", modelTier: AiAdminModelTier = AI_ADMIN_FIELD_DEFAULT_TIER.tirgus) => {
      if (!payload.aiAllowed || aiTirgusMarketBusy) return;
      setAiTirgusMarketBusy(true);
      setAiTirgusMarketErr(null);
      try {
        const cur = wsPersistRef.current;
        const existingPlain = adminRichHtmlToPlainText(cur.sourceBlocks.tirgus.comments).trim();
        // 02.12: fonā serverī (ieraksta tirgus bloku, ja komentārs pa to laiku nav mainīts). Nav pieejams -> vecais ceļš.
        const bg = await runAiFieldInBackground("tirgus", operatorNotes, modelTier, existingPlain);
        if (bg === null) return;
        if (bg !== "unavailable") {
          if (!bg.ok) {
            setAiTirgusMarketErr(bg.error);
            return;
          }
          if (!bg.written) {
            const prevT = wsStateRef.current.sourceBlocks.tirgus;
            updateSourceBlock("tirgus", {
              ...prevT,
              listedForSale: bg.tirgus?.listedForSale || prevT.listedForSale,
              listingCreated: bg.tirgus?.listingCreated || prevT.listingCreated,
              priceDrop: bg.tirgus?.priceDrop || prevT.priceDrop,
              comments: aiExpertSourceCommentToRichHtml(bg.text),
            });
          }
          return;
        }
        const res = await fetch("/api/admin/ai/tirgus-market", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...buildAiOrderPayload({
              operatorNotes,
              existingDraftPlain: existingPlain,
            }),
            modelTier,
          }),
        });
        const { data, parseFailed } = await parseAdminAiResponse(res);
        if (!res.ok) {
          setAiTirgusMarketErr(
            aiFetchErrorMessage(res, data, parseFailed, "AI: neizdevās analizēt tirgu"),
          );
          return;
        }
        const market = data as {
          comments?: string;
          listedForSale?: string;
          listingCreated?: string;
          priceDrop?: string;
        };
        const comments = typeof market.comments === "string" ? market.comments.trim() : "";
        if (!comments) {
          setAiTirgusMarketErr("AI: tukšs komentārs");
          return;
        }
        const prev = cur.sourceBlocks.tirgus;
        updateSourceBlock("tirgus", {
          ...prev,
          listedForSale:
            typeof market.listedForSale === "string" && market.listedForSale.trim()
              ? market.listedForSale.trim()
              : prev.listedForSale,
          listingCreated:
            typeof market.listingCreated === "string" && market.listingCreated.trim()
              ? market.listingCreated.trim()
              : prev.listingCreated,
          priceDrop:
            typeof market.priceDrop === "string" && market.priceDrop.trim()
              ? market.priceDrop.trim()
              : prev.priceDrop,
          comments: aiExpertSourceCommentToRichHtml(comments),
        });
      } catch {
        setAiTirgusMarketErr("AI: neizdevās savienoties");
      } finally {
        setAiTirgusMarketBusy(false);
      }
    },
    [buildAiOrderPayload, aiTirgusMarketBusy, payload.aiAllowed, runAiFieldInBackground, updateSourceBlock],
  );

  const runAiSourceComment = useCallback(
    async (
      blockKey: AiSourceCommentBlockKey,
      operatorNotes = "",
      citiAvotiSectionIndex?: number,
      modelTier: AiAdminModelTier = AI_ADMIN_FIELD_DEFAULT_TIER.source_comment,
      targetField: AiSourceCommentTargetField = "comments",
    ) => {
      const busyKey = sourceCommentAiBusyKey(blockKey, targetField, citiAvotiSectionIndex);
      if (!payload.aiAllowed || aiSourceCommentBusyRef.current.has(busyKey)) return;
      const nextBusy = new Set(aiSourceCommentBusyRef.current);
      nextBusy.add(busyKey);
      aiSourceCommentBusyRef.current = nextBusy;
      setAiSourceCommentBusy(nextBusy);
      setAiSourceCommentErr((prev) => {
        if (!prev[busyKey]) return prev;
        const next = { ...prev };
        delete next[busyKey];
        return next;
      });
      try {
        const cur = wsPersistRef.current;
        const existingComments = sourceBlockCommentsPlainForAi(
          blockKey,
          cur.sourceBlocks,
          citiAvotiSectionIndex,
          targetField,
        );
        const existingPlain = adminRichHtmlToPlainText(existingComments).trim();
        // 02.12: fonā serverī (viens avots / lauks - viens darbs). Nav pieejams -> vecais ceļš.
        const bg = await runAiFieldInBackground("source_comment", operatorNotes, modelTier, existingPlain, {
          blockKey,
          targetField,
          ...(citiAvotiSectionIndex != null ? { citiAvotiSectionIndex } : {}),
        });
        if (bg === null) return;
        const writtenByServer = bg !== "unavailable" && bg.written;
        const generated =
          bg !== "unavailable"
            ? bg
            : await generateAdminAiText(
                "/api/admin/ai/source-comment",
                {
                  ...buildAiOrderPayload({
                    operatorNotes,
                    existingDraftPlain: existingPlain,
                  }),
                  blockKey,
                  targetField,
                  ...(citiAvotiSectionIndex != null ? { citiAvotiSectionIndex } : {}),
                  modelTier,
                },
                "AI: neizdevās ģenerēt komentāru",
              );
        let applied = false;
        flushSync(() => {
          applied = applyGeneratedAdminAiText(
            generated,
            (text) => {
              if (writtenByServer) return;
              const html = aiExpertSourceCommentToRichHtml(text);
              const prevBlock = wsStateRef.current.sourceBlocks[blockKey];
              const nextBlock = stampDealerCommentBlock(
                blockKey,
                targetField,
                applySourceBlockGeneratedComment(blockKey, prevBlock, html, {
                  citiAvotiSectionIndex,
                  targetField,
                }),
                wsStateRef.current.sourceBlocks,
                payload.vin,
              );
              updateSourceBlock(blockKey, nextBlock);
            },
            (error) => setAiSourceCommentErr((prev) => ({ ...prev, [busyKey]: error })),
          );
        });
        if (!applied) return;
        if (generated.text) {
          void runFactCheck(busyKey, generated.text);
        }
        if (orderDraftPersistenceEnabled && !writtenByServer) {
          await persistFullWorkspaceRef("source-comment", { showFlash: false });
        }
      } catch {
        setAiSourceCommentErr((prev) => ({ ...prev, [busyKey]: "AI: neizdevās savienoties" }));
      } finally {
        const cleared = new Set(aiSourceCommentBusyRef.current);
        cleared.delete(busyKey);
        aiSourceCommentBusyRef.current = cleared;
        setAiSourceCommentBusy(cleared);
      }
    },
    [buildAiOrderPayload, orderDraftPersistenceEnabled, payload.aiAllowed, payload.vin, persistFullWorkspaceRef, runAiFieldInBackground, runFactCheck, updateSourceBlock],
  );

  /** FLASH MAX lauka pašreizējais teksts (vienkāršs teksts). */
  const flashMaxJobPlain = useCallback((job: FlashMaxRunJob): string => {
    const cur = wsPersistRef.current;
    const edits = orderEditsRef.current;
    if (job.kind === "source") {
      return adminRichHtmlToPlainText(
        sourceBlockCommentsPlainForAi(job.blockKey, cur.sourceBlocks, job.citiAvotiSectionIndex, job.targetField),
      ).trim();
    }
    if (job.kind === "listing") {
      const listing = cur.sourceBlocks.listing_analysis;
      if (job.id === "seller") return adminRichHtmlToPlainText(listing.sellerPortrait).trim();
      if (job.id === "photo") return adminRichHtmlToPlainText(listing.photoAnalysis).trim();
      if (job.id === "listing_sales") return adminRichHtmlToPlainText(listing.listingSalesContext).trim();
      return "";
    }
    if (job.id === "incidents") return adminRichHtmlToPlainText(edits.internal).trim();
    if (job.id === "mileage") return adminRichHtmlToPlainText(edits.mileage).trim();
    if (job.id === "sources_comparison") return adminRichHtmlToPlainText(edits.sourcesComparison).trim();
    if (job.id === "technical_risks") return adminRichHtmlToPlainText(cur.tehniskoRiskuAnalize).trim();
    if (job.id === "inspection") return adminRichHtmlToPlainText(cur.apskatesPlāns).trim();
    if (job.id === "summary") return adminRichHtmlToPlainText(cur.iriss).trim();
    return "";
  }, []);

  const flashMaxJobPlainRef = useRef(flashMaxJobPlain);
  flashMaxJobPlainRef.current = flashMaxJobPlain;

  /** Noslēguma pārbaudes pieņemtais labojums -> FLASH MAX lauks (bez jaunas ģenerēšanas zīmes). */
  const writeFlashMaxJobHtml = useCallback(
    (job: FlashMaxRunJob, html: string) => {
      if (job.kind === "source") {
        updateSourceBlock(
          job.blockKey,
          applySourceBlockGeneratedComment(job.blockKey, wsStateRef.current.sourceBlocks[job.blockKey], html, {
            targetField: job.targetField,
            citiAvotiSectionIndex: job.citiAvotiSectionIndex,
          }),
        );
        return;
      }
      if (job.kind === "listing") {
        const listing = wsPersistRef.current.sourceBlocks.listing_analysis;
        if (job.id === "seller") updateSourceBlock("listing_analysis", { ...listing, sellerPortrait: html });
        else if (job.id === "photo") updateSourceBlock("listing_analysis", { ...listing, photoAnalysis: html });
        else if (job.id === "listing_sales") updateSourceBlock("listing_analysis", { ...listing, listingSalesContext: html });
        return;
      }
      if (job.id === "incidents") onInternalCommentChange(html);
      else if (job.id === "mileage") onMileageCommentChange(html);
      else if (job.id === "sources_comparison") onSourcesComparisonCommentChange(html);
      else if (job.id === "technical_risks") updateWs({ tehniskoRiskuAnalize: html });
      else if (job.id === "inspection") updateWs({ apskatesPlāns: html });
      else if (job.id === "summary") updateWs({ iriss: html });
    },
    [onInternalCommentChange, onMileageCommentChange, onSourcesComparisonCommentChange, updateSourceBlock, updateWs],
  );

  /** Viens Opus izsaukums pāri visiem šajā FLASH MAX palaišanā ģenerētajiem laukiem. Bez atkārtojumiem. */
  const runFlashMaxFinalReview = useCallback(
    async (jobs: FlashMaxRunJob[]): Promise<FlashMaxReviewState> => {
      const fields: FlashMaxReviewField[] = [];
      const map = new Map<string, FlashMaxRunJob>();
      for (const job of jobs) {
        const text = flashMaxJobPlain(job);
        if (!text) continue;
        fields.push({ id: job.runId, label: job.runLabel, text });
        map.set(job.runId, job);
      }
      flashReviewJobsRef.current = map;
      setFlashReviewHandled({});
      setFlashReviewStale(new Set());
      if (fields.length === 0) {
        const empty: FlashMaxReviewState = { status: "done", findings: [], fieldLabels: {} };
        setFlashReview(empty);
        return empty;
      }
      setFlashReview({ status: "running" });
      const res = await postFlashMaxFinalReview({ ...buildAiOrderPayload(), fields });
      const next: FlashMaxReviewState = res.ok
        ? {
            status: "done",
            findings: res.findings,
            fieldLabels: Object.fromEntries(fields.map((f) => [f.id, f.label])),
          }
        : { status: "error", error: res.error };
      setFlashReview(next);
      if (next.status === "done" && next.findings.length > 0) setFlashReviewOpen(true);
      return next;
    },
    [buildAiOrderPayload, flashMaxJobPlain],
  );

  const acceptFlashReviewFinding = useCallback(
    (finding: FlashMaxReviewFinding) => {
      const job = flashReviewJobsRef.current.get(finding.fieldId);
      const next = job ? applyFlashMaxReviewFinding(flashMaxJobPlain(job), finding) : null;
      if (!job || next == null) {
        setFlashReviewStale((prev) => new Set(prev).add(finding.id));
        return;
      }
      writeFlashMaxJobHtml(job, job.id === "photo" ? plainTextToMinimalRichHtml(next) : aiExpertSourceCommentToRichHtml(next));
      setFlashReviewHandled((prev) => ({ ...prev, [finding.id]: "accepted" }));
    },
    [flashMaxJobPlain, writeFlashMaxJobHtml],
  );

  const rejectFlashReviewFinding = useCallback((finding: FlashMaxReviewFinding) => {
    setFlashReviewHandled((prev) => ({ ...prev, [finding.id]: "rejected" }));
  }, []);

  const flashReviewPending =
    flashReview.status === "done" ? flashReview.findings.filter((f) => !flashReviewHandled[f.id]).length : 0;
  const closeFlashMaxStatus = useCallback(() => setFlashMaxStatusOpen(false), []);
  const flashMaxStatus = summarizeFlashMaxStatus({
    busy: flashMaxBusy,
    phase: flashMaxPhase,
    results: flashMaxResults,
    reviewStatus: flashReview.status,
    reviewPending: flashReviewPending,
  });

  /**
   * 02.12 (Nils): FlashMax fonā - soļu ķēde serverī (katrs solis = AI lauka fona darbs, savs 300 s logs). Darbs
   * turpinās arī, ja pasūtījums aizvērts; paziņojums stūrī rāda «FlashMax: 4/12 …». Šī lapa seko ķēdei.
   */
  const applyFlashMaxChainJob = useCallback(
    (job: BgJobView) => {
      const p = flashMaxProgress(job);
      if (!p) return;
      const finished = flashMaxFinishedSteps(p);
      if (flashMaxChainSeenRef.current < 0) flashMaxChainSeenRef.current = finished;
      else if (finished > flashMaxChainSeenRef.current) {
        flashMaxChainSeenRef.current = finished;
        // Serveris ierakstīja soļa tekstu - ielādē un apvieno (admina nesaglabātie labojumi paliek).
        notifyOrderDraftServerUpdated(payload.sessionId, `${job.id}:${finished}`);
      }
      if (isBgJobActive(job.status)) {
        setFlashMaxBusy(true);
        setFlashMaxPhase(flashMaxChainPhase(p));
        return;
      }
      const finalKey = `${job.id}:${job.status}:${job.finishedAt ?? ""}`;
      if (flashMaxChainFinalRef.current === finalKey) return;
      flashMaxChainFinalRef.current = finalKey;
      const live = flashMaxChainLiveRef.current;
      flashMaxChainLiveRef.current = false;
      setFlashMaxBusy(false);
      setFlashMaxPhase(null);
      const results = flashMaxChainResults(p);
      setFlashMaxResults(results);
      const jobs = new Map<string, FlashMaxRunJob>();
      for (const st of p.steps) {
        const run = flashMaxRunJobForRunId(st.runId, st.label);
        if (run) jobs.set(st.runId, run);
      }
      let reviewNotice = "";
      if (p.review) {
        const state: FlashMaxReviewState =
          p.review.status === "done"
            ? { status: "done", findings: p.review.findings, fieldLabels: p.review.fieldLabels }
            : { status: "error", error: p.review.error };
        flashReviewJobsRef.current = jobs;
        setFlashReviewHandled({});
        setFlashReviewStale(new Set());
        setFlashReview(state);
        if (live && state.status === "done" && state.findings.length > 0) setFlashReviewOpen(true);
        reviewNotice = ` ${formatFlashMaxReviewNotice(state)}`;
      }
      setFlashMaxNotice(`${formatFlashMaxNotice(results)}${reviewNotice}`);
      if (job.status === "error") setFlashMaxErr(job.error || "FlashMax: apstājās");
      else if (job.status === "cancelled") setFlashMaxErr("FlashMax: atcelts");
      else setFlashMaxErr(null);
      if (!live || !results.some((r) => r.status === "ok")) return;
      setWizardStep(WIZARD_SUMMARY_STEP);
      // Faktu pārbaude ģenerētajiem laukiem (kā līdz šim) - pēc servera teksta apvienošanas lapā.
      window.setTimeout(() => {
        for (const r of results) {
          if (r.status !== "ok") continue;
          const run = jobs.get(r.id);
          if (!run) continue;
          const factField =
            run.kind === "source"
              ? sourceCommentAiBusyKey(run.blockKey, run.targetField, run.citiAvotiSectionIndex)
              : run.kind === "summary"
                ? run.id
                : null;
          const text = flashMaxJobPlainRef.current(run);
          if (factField && text) void runFactCheck(factField, text);
        }
      }, 4_000);
    },
    [payload.sessionId, runFactCheck],
  );

  /** Seko ķēdei, kamēr tā aktīva (aptauja); beigās - rezultāti un pārbaudes ieteikumi pasūtījumā. */
  useEffect(() => {
    if (!flashMaxChainId) return;
    let alive = true;
    let timer: number | null = null;
    const ref = { sessionId: payload.sessionId, id: flashMaxChainId };
    let inflight = false;
    let again = false;
    const tick = async (): Promise<void> => {
      if (inflight) {
        again = true;
        return;
      }
      inflight = true;
      const r = await fetchBgJobs([ref]).finally(() => {
        inflight = false;
      });
      if (!alive) return;
      if (again) {
        again = false;
        return tick();
      }
      const job = r?.jobs.find((j) => j.id === ref.id);
      if (job) applyFlashMaxChainJob(job);
      if (r && !job) {
        setFlashMaxBusy(false);
        setFlashMaxPhase(null);
        return;
      }
      if (!job || isBgJobActive(job.status)) timer = window.setTimeout(() => void tick(), 3_000);
    };
    // «Turpināt no šī soļa» / «Atcelt» paziņojumā -> seko atkal.
    const onChanged = () => {
      if (timer) window.clearTimeout(timer);
      timer = null;
      void tick();
    };
    window.addEventListener(BG_JOBS_CHANGED_EVENT, onChanged);
    void tick();
    return () => {
      alive = false;
      window.removeEventListener(BG_JOBS_CHANGED_EVENT, onChanged);
      if (timer) window.clearTimeout(timer);
    };
  }, [applyFlashMaxChainJob, flashMaxChainId, payload.sessionId]);

  /** Atverot pasūtījumu: aktīva (vai neaizvērta) FlashMax ķēde -> seko tai un rāda paziņojumu stūrī. */
  useEffect(() => {
    if (!orderDraftPersistenceEnabled || !payload.sessionId) return;
    let alive = true;
    void (async () => {
      const jobs = await fetchOrderBgJobs(payload.sessionId);
      if (!alive || !jobs) return;
      const chain = jobs.find((j) => j.type === FLASHMAX_CHAIN_JOB_TYPE && !j.dismissedAt);
      if (!chain) return;
      const recent = isBgJobActive(chain.status) || Date.now() - Date.parse(chain.finishedAt ?? chain.updatedAt) < 24 * 3_600_000;
      if (!recent) return;
      trackBgJob({ sessionId: chain.sessionId, id: chain.id });
      setFlashMaxChainId((cur) => cur ?? chain.id);
    })();
    return () => {
      alive = false;
    };
  }, [orderDraftPersistenceEnabled, payload.sessionId]);

  /** `true` - FlashMax sākts fonā (ķēde); `false` - fona darbi nav pieejami, izmanto veco ceļu. */
  const startFlashMaxChain = useCallback(
    async (runs: FlashMaxRunJob[], selection: FlashMaxSelection): Promise<boolean> => {
      if (!orderDraftPersistenceEnabled || !payload.sessionId) return false;
      const steps = buildFlashMaxChainSteps(runs, selection);
      if (steps.length === 0) return false;
      // 04.12: iepriekšējais FlashMax apstājās -> piedāvā turpināt no turienes (pabeigtos neģenerē vēlreiz).
      const prevJobs = await fetchOrderBgJobs(payload.sessionId);
      const resumable = prevJobs ? findResumableFlashMaxChain(prevJobs, Date.now()) : null;
      const resume = resumable ? window.confirm(FLASHMAX_RESUME_ON_START_CONFIRM(resumable)) : false;
      setFlashMaxPhase("Saglabā pasūtījumu…");
      // Serveris AI kontekstu un esošos tekstus ņem no saglabātā melnraksta.
      const saved = await persistFullWorkspaceRef("flash-max", { showFlash: false });
      if (!saved) return false;
      if (flushOrderEdits) await flushOrderEdits().catch(() => false);
      if (resume && resumable) {
        const ref = { sessionId: payload.sessionId, id: resumable.job.id };
        const r = await bgJobAction(ref, "retry");
        if (!r.ok) {
          setFlashMaxBusy(false);
          setFlashMaxPhase(null);
          setFlashMaxErr(`FlashMax: neizdevās turpināt - ${r.message}`);
          return true;
        }
        trackBgJob(ref);
        flashMaxChainSeenRef.current = -1;
        flashMaxChainLiveRef.current = true;
        flashMaxChainFinalRef.current = null;
        setFlashReview({ status: "idle" });
        setFlashReviewOpen(false);
        setFlashMaxChainId(r.job.id);
        applyFlashMaxChainJob(r.job);
        return true;
      }
      const p = buildAiOrderPayload();
      let started: Awaited<ReturnType<typeof startOrderTaskJob>>;
      try {
        started = await startOrderTaskJob({
          type: FLASHMAX_CHAIN_JOB_TYPE,
          sessionId: payload.sessionId,
          label: `FlashMax · ${p.vin || payload.sessionId}`,
          input: {
            steps,
            operatorNotes: selection.operatorNotes?.trim() ?? "",
            ctx: {
              vin: p.vin ?? "",
              listingUrl: p.listingUrl ?? "",
              customerName: p.customerName ?? "",
              notes: p.notes ?? "",
              ...(p.checkoutLine ? { checkoutLine: p.checkoutLine } : {}),
              ...(typeof p.amountTotalCents === "number" ? { amountTotalCents: p.amountTotalCents } : {}),
            },
          },
        });
      } catch {
        return false;
      }
      if (!started) return false;
      flashMaxChainSeenRef.current = started.existing ? -1 : 0;
      flashMaxChainLiveRef.current = true;
      flashMaxChainFinalRef.current = null;
      setFlashReview({ status: "idle" });
      setFlashReviewOpen(false);
      setFlashMaxChainId(started.job.id);
      applyFlashMaxChainJob(started.job);
      return true;
    },
    [applyFlashMaxChainJob, buildAiOrderPayload, flushOrderEdits, orderDraftPersistenceEnabled, payload.sessionId, persistFullWorkspaceRef],
  );

  const runFlashMax = useCallback(async (selection: FlashMaxSelection) => {
    if (!payload.aiAllowed || flashMaxBusy || !workspaceHydrated) return;
    const picked = flashMaxSelectedJobs(selection);
    if (picked.length === 0) return;
    setFlashMaxBusy(true);
    setFlashMaxErr(null);
    setFlashMaxNotice(null);
    setFlashMaxResults(null);
    setFlashMaxStatusOpen(false);
    const results: FlashMaxJobResult[] = [];
    const okJobs: FlashMaxRunJob[] = [];
    const runs = expandFlashMaxRunJobs(picked, wsPersistRef.current.sourceBlocks, selection.selectedIds);
    const total = runs.length;
    // Fona ķēde serverī; nav pieejama -> vecais ceļš (lapā, solis pēc soļa).
    if (await startFlashMaxChain(runs, selection)) return;
    try {
      for (const [i, job] of runs.entries()) {
        const cur = wsPersistRef.current;
        const skip = shouldSkipFlashMaxJob(job, cur.sourceBlocks, {
          citiAvotiSectionIndex: job.citiAvotiSectionIndex,
        });
        if (skip) {
          results.push({
            id: job.runId,
            label: job.runLabel,
            status: "skipped",
            detail: formatFlashMaxSkipLabel(skip),
          });
          setFlashMaxPhase(`${job.runLabel} - izlaists (${i + 1}/${total})`);
          continue;
        }

        setFlashMaxPhase(`${job.runLabel} (${i + 1}/${total})`);
        const existingDraftPlain = flashMaxJobPlain(job);

        const endpoint = job.kind === "source" ? "/api/admin/ai/source-comment" : job.endpoint;
        const operatorNotes = selection.operatorNotes?.trim() ?? "";
        const body = {
          ...buildAiOrderPayload({
            existingDraftPlain,
            ...(operatorNotes ? { operatorNotes } : {}),
          }),
          modelTier: flashMaxJobTier(job, selection),
          commentBreadth: flashMaxJobBreadth(job, selection, job.runId),
          ...(job.kind === "source"
            ? {
                blockKey: job.blockKey,
                targetField: job.targetField,
                ...(job.citiAvotiSectionIndex != null
                  ? { citiAvotiSectionIndex: job.citiAvotiSectionIndex }
                  : {}),
              }
            : {}),
          ...(job.kind === "listing" && job.listingField ? { field: job.listingField } : {}),
        };

        try {
          const generated = await generateAdminAiTextWithNetworkRetry(
            endpoint,
            body,
            `AI: neizdevās ģenerēt (${job.runLabel})`,
          );
          if (!generated.ok && isFlashMaxEmptyDataError(generated.error)) {
            results.push({
              id: job.runId,
              label: job.runLabel,
              status: "skipped",
              detail: formatFlashMaxSkipLabel("no_source_data"),
            });
            continue;
          }
          let applied = false;
          flushSync(() => {
            applied = applyGeneratedAdminAiText(
              generated,
              (text) => {
                // Foto lauks ir 1-2 teikumi bez virsraksta (25.12).
                const html = job.id === "photo" ? plainTextToMinimalRichHtml(text) : aiExpertSourceCommentToRichHtml(text);
                if (job.kind === "source") {
                  const nextBlock = stampDealerCommentBlock(
                    job.blockKey,
                    job.targetField,
                    applySourceBlockGeneratedComment(
                      job.blockKey,
                      wsStateRef.current.sourceBlocks[job.blockKey],
                      html,
                      {
                        targetField: job.targetField,
                        citiAvotiSectionIndex: job.citiAvotiSectionIndex,
                      },
                    ),
                    wsStateRef.current.sourceBlocks,
                    payload.vin,
                  );
                  updateSourceBlock(job.blockKey, nextBlock);
                  return;
                }
                if (job.kind === "listing") {
                  const latest = wsPersistRef.current;
                  if (job.id === "seller") {
                    updateSourceBlock("listing_analysis", {
                      ...latest.sourceBlocks.listing_analysis,
                      sellerPortrait: html,
                    });
                    return;
                  }
                  if (job.id === "photo") {
                    updateSourceBlock("listing_analysis", {
                      ...latest.sourceBlocks.listing_analysis,
                      photoAnalysis: html,
                    });
                    return;
                  }
                  if (job.id === "listing_sales") {
                    updateSourceBlock("listing_analysis", {
                      ...latest.sourceBlocks.listing_analysis,
                      listingSalesContext: html,
                    });
                    return;
                  }
                  return;
                }
                if (job.id === "incidents") {
                  onInternalCommentChange(html);
                  return;
                }
                if (job.id === "mileage") {
                  onMileageCommentChange(html);
                  return;
                }
                if (job.id === "sources_comparison") {
                  onSourcesComparisonCommentChange(html);
                  return;
                }
                if (job.id === "technical_risks") {
                  updateWs({
                    tehniskoRiskuAnalize: html,
                    sourceBlocks: stampGeneratedAgainstOnBlocks(
                      wsStateRef.current.sourceBlocks,
                      payload.vin,
                      "technical_risks",
                    ),
                    ...technicalRiskMapSnapshotField(
                      generated.technicalRiskMap
                        ? {
                            ...generated.technicalRiskMap,
                            ...(wsPersistRef.current.technicalRiskMap?.hide_cost_bands
                              ? { hide_cost_bands: true }
                              : {}),
                          }
                        : generated.technicalRiskMap,
                    ),
                  });
                  setAiTechnicalRisksLintWarning(generated.ok ? generated.lintWarning ?? null : null);
                  setAiTechnicalRisksOperatorFlags(generated.ok ? generated.operatorFlags ?? [] : []);
                  return;
                }
                if (job.id === "inspection") {
                  updateWs({ apskatesPlāns: html });
                  return;
                }
                updateWs({
                  iriss: html,
                  sourceBlocks: stampGeneratedAgainstOnBlocks(wsStateRef.current.sourceBlocks, payload.vin, "summary"),
                });
              },
              (error) => setFlashMaxErr(`${job.runLabel}: ${error}`),
            );
          });
          if (applied) {
            results.push({ id: job.runId, label: job.runLabel, status: "ok" });
            okJobs.push(job);
            if (generated.text) {
              const factField =
                job.kind === "source"
                  ? sourceCommentAiBusyKey(job.blockKey, job.targetField, job.citiAvotiSectionIndex)
                  : job.kind === "summary"
                    ? job.id
                    : null;
              if (factField) void runFactCheck(factField, generated.text);
            }
          } else {
            results.push({
              id: job.runId,
              label: job.runLabel,
              status: "error",
              detail: generated.ok ? "AI: neizdevās" : generated.error,
            });
          }
        } catch (err) {
          // Tīkla kļūda jau atkārtota 2x (generateAdminAiTextWithNetworkRetry). Cits izņēmums - klienta
          // puses kļūme pēc atbildes (piem. ierakstot laukā). Abus žurnālē serverī, lai cēlonis ir redzams.
          const network = isTransientNetworkError(err);
          console.error("[flash-max]", job.runId, err);
          sendWorkspaceClientEvent({
            sessionId: payload.sessionId,
            event: "flash_max_job_failed",
            reason: network ? "network" : "client_exception",
            job: job.runId,
          });
          const message = network
            ? formatFlashMaxNetworkError(job.runLabel)
            : `${job.runLabel}: neizdevās ierakstīt laukā - spied ✨ šim laukam`;
          results.push({
            id: job.runId,
            label: job.runLabel,
            status: "error",
            detail: message.slice(job.runLabel.length + 2),
          });
          setFlashMaxErr(message);
        }
      }
      setFlashMaxResults(results);
      const notice = formatFlashMaxNotice(results);
      setFlashMaxNotice(notice);
      if (results.some((r) => r.status === "ok")) {
        if (orderDraftPersistenceEnabled) {
          await persistFullWorkspaceRef("flash-max", { showFlash: false });
        }
        setWizardStep(WIZARD_SUMMARY_STEP);
        // Noslēguma pārbaude: kļūda neaiztiek FLASH MAX tekstus (tie jau saglabāti), tikai atzīme.
        setFlashMaxPhase("Noslēguma pārbaude (Opus)…");
        const review = await runFlashMaxFinalReview(okJobs);
        setFlashMaxNotice(`${notice} ${formatFlashMaxReviewNotice(review)}`);
      }
    } finally {
      setFlashMaxBusy(false);
      setFlashMaxPhase(null);
    }
  }, [
    buildAiOrderPayload,
    flashMaxBusy,
    flashMaxJobPlain,
    payload.sessionId,
    payload.vin,
    onInternalCommentChange,
    onMileageCommentChange,
    onSourcesComparisonCommentChange,
    orderDraftPersistenceEnabled,
    payload.aiAllowed,
    persistFullWorkspaceRef,
    runFactCheck,
    runFlashMaxFinalReview,
    startFlashMaxChain,
    updateSourceBlock,
    updateWs,
    workspaceHydrated,
  ]);

  const runPrepareDraft = useCallback(async () => {
    if (!payload.aiAllowed || prepareDraftBusy) return;
    const pdfs = portfolioRef.current.filter(
      (p) => p.mime === "application/pdf" || /\.pdf$/i.test(p.name),
    );
    if (pdfs.length === 0) {
      setPrepareDraftErr("Portfelī nav PDF - vispirms pievieno avotu atskaites (CarVertical, AutoDNA u.c.).");
      return;
    }
    setPrepareDraftBusy(true);
    setPrepareDraftErr(null);
    setPrepareDraftNotice(null);
    setPrepareDraftPhase("Analizējam PDF un ģenerējam komentārus…");
    try {
      const cur = wsPersistRef.current;
      const edits = orderEditsRef.current;
      const fd = new FormData();
      fd.set("sessionId", payload.sessionId);
      fd.set("vin", payload.vin ?? "");
      fd.set("listingUrl", payload.listingUrl ?? "");
      fd.set("customerName", payload.customerName ?? "");
      fd.set("notes", payload.notes ?? "");
      fd.set("internalComment", edits.internal);
      fd.set("mileageComment", edits.mileage);
      fd.set("sourcesComparisonComment", edits.sourcesComparison);
      fd.set("sourceBlocks", JSON.stringify(cur.sourceBlocks));
      fd.set("generateComments", "true");
      fd.set("modelTier", AI_ADMIN_FIELD_DEFAULT_TIER.source_comment);
      for (const p of pdfs) {
        const blob = await fetch(p.blobUrl).then((r) => r.blob());
        fd.append(
          "files",
          new File([blob], p.name, { type: p.mime || "application/pdf" }),
        );
      }
      const res = await fetch("/api/admin/prepare-draft", {
        method: "POST",
        body: fd,
        credentials: "include",
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        detail?: string;
        usage?: unknown;
        sourceBlocks?: WorkspaceSourceBlocks;
        orderEdits?: {
          internalComment?: string;
          mileageComment?: string;
          sourcesComparisonComment?: string;
        };
        steps?: { status: string }[];
        warnings?: string[];
      };
      if (isAiUsageSummary(data.usage)) emitAdminAiUsage(data.usage);
      if (!res.ok) {
        setPrepareDraftErr(
          typeof data.detail === "string" && data.detail.trim()
            ? data.detail
            : data.error === "missing_ai_key"
              ? "Nav ANTHROPIC_API_KEY serverī"
              : "Neizdevās sagatavot melnrakstu",
        );
        return;
      }
      if (data.sourceBlocks) {
        updateWs({ sourceBlocks: mergeSourceBlocksWithDefaults(data.sourceBlocks) });
      }
      if (typeof data.orderEdits?.internalComment === "string" && data.orderEdits.internalComment.trim()) {
        onInternalCommentChange(data.orderEdits.internalComment);
      }
      if (typeof data.orderEdits?.mileageComment === "string" && data.orderEdits.mileageComment.trim()) {
        onMileageCommentChange(data.orderEdits.mileageComment);
      }
      if (
        typeof data.orderEdits?.sourcesComparisonComment === "string" &&
        data.orderEdits.sourcesComparisonComment.trim()
      ) {
        onSourcesComparisonCommentChange(data.orderEdits.sourcesComparisonComment);
      }
      const okSteps = (data.steps ?? []).filter((s) => s.status === "ok").length;
      const warn = (data.warnings ?? [])[0];
      setPrepareDraftNotice(
        warn
          ? `Melnraksts sagatavots (${okSteps} soļi). ${warn}`
          : `Melnraksts sagatavots (${okSteps} soļi) - pārskati avotu tabulas un komentārus.`,
      );
      setWizardStep(1);
    } catch {
      setPrepareDraftErr("Neizdevās savienoties ar serveri");
    } finally {
      setPrepareDraftBusy(false);
      setPrepareDraftPhase(null);
    }
  }, [
    onInternalCommentChange,
    onMileageCommentChange,
    onSourcesComparisonCommentChange,
    payload.customerName,
    payload.aiAllowed,
    payload.listingUrl,
    payload.notes,
    payload.sessionId,
    payload.vin,
    prepareDraftBusy,
    updateWs,
  ]);

  useEffect(() => {
    portfolioRef.current = portfolio;
  }, [portfolio]);

  useLayoutEffect(() => {
    setWorkspaceHydrated(false);
    workspaceHydratedOnceRef.current = false;
    unsavedSinceRef.current = null;
    unsavedBeaconSentRef.current = null;
    workspaceDebugLog("hydrate_start", {
      sessionId: payload.sessionId,
      source: "hydrate",
      durable: orderDraftPersistenceEnabled,
    });
    try {
      const keyV3 = storageKeyWorkspace(payload.sessionId);
      const keyV2 = `${LEGACY_WORKSPACE_V2_PREFIX}${payload.sessionId}`;
      const keyBackup = storageKeyWorkspaceBackup(payload.sessionId);
      const rawV3 = localStorage.getItem(keyV3);
      const rawV2 = localStorage.getItem(keyV2);
      const rawBackup = localStorage.getItem(keyBackup);
      let legacyInternal: string | null = null;
      try {
        legacyInternal = localStorage.getItem(storageKeyInternalLegacy(payload.sessionId));
      } catch {
        /* quota */
      }

      const resolved = resolveOrderWorkspaceHydration({
        localRaw: rawV3,
        localRawLegacyV2: rawV2,
        backupRaw: rawBackup,
        serverWorkspaceJson,
        serverInternalComment: payload.serverInternalComment,
        legacyInternalRaw: legacyInternal,
        checkoutLine: payload.checkoutLine,
        amountTotalCents: payload.amountTotal,
        partnerId: payload.partnerId,
        notes: payload.notes,
      });

      const chosen = resolved.hydrated;
      workspaceRevisionRef.current = resolved.workspaceRevision;
      noteKnownServerWorkspace(payload.sessionId, serverWorkspaceChecksumFromJson(serverWorkspaceJson), resolved.workspaceRevision);

      const body: OrderWorkspacePersistBody = {
        sourceBlocks: chosen.sourceBlocks,
        iriss: chosen.iriss,
        apskatesPlāns: chosen.apskatesPlāns,
        tehniskoRiskuAnalize: chosen.tehniskoRiskuAnalize,
        cenasAtbilstiba: chosen.cenasAtbilstiba,
        previewConfirmed: Boolean(chosen.previewConfirmed),
        vehicleAiExtraction: chosen.vehicleAiExtraction ?? null,
        vehicleAiExtractionMeta: chosen.vehicleAiExtractionMeta ?? null,
        incidentPhotoGroups: chosen.incidentPhotoGroups ?? [],
        incidentPhotos: chosen.incidentPhotos ?? [],
        ...sourceBlockWipesSnapshotField(chosen.sourceBlockWipes),
      ...deletedPhotoIdsSnapshotField(chosen.deletedPhotoIds),
      ...clearedFieldsSnapshotField(chosen.clearedFields),
      ...technicalRiskMapSnapshotField(chosen.technicalRiskMap),
      ...odometerAnomalyOverridesSnapshotField(chosen.odometerAnomalyOverrides),
      ...contradictionFeedbackSnapshotField(chosen.contradictionFeedback),
      ...dealerMajorWorkOverridesSnapshotField(chosen.dealerMajorWorkOverrides),
      ...dealerSignalsSnapshotField(chosen.dealerSignals),
      };

      workspaceDebugLog("hydrate_source", {
        sessionId: payload.sessionId,
        source:
          resolved.source === "local" ||
          resolved.source === "backup" ||
          resolved.source === "legacy"
            ? "localStorage"
            : resolved.source === "server"
              ? "server_ssr"
              : "unknown",
        fillScore: workspaceHydrationFillScore(body),
        revision: resolved.workspaceRevision,
      });

      const hydratedWs: WorkspacePersist = {
        sourceBlocks: chosen.sourceBlocks,
        iriss: chosen.iriss,
        apskatesPlāns: chosen.apskatesPlāns,
        tehniskoRiskuAnalize: chosen.tehniskoRiskuAnalize,
        cenasAtbilstiba: chosen.cenasAtbilstiba,
        previewConfirmed: Boolean(chosen.previewConfirmed),
        vehicleAiExtraction: chosen.vehicleAiExtraction ?? null,
        vehicleAiExtractionMeta: chosen.vehicleAiExtractionMeta ?? null,
        incidentPhotoGroups: chosen.incidentPhotoGroups ?? [],
        incidentPhotos: chosen.incidentPhotos ?? [],
        ...sourceBlockWipesSnapshotField(chosen.sourceBlockWipes),
      ...deletedPhotoIdsSnapshotField(chosen.deletedPhotoIds),
      ...clearedFieldsSnapshotField(chosen.clearedFields),
      ...technicalRiskMapSnapshotField(chosen.technicalRiskMap),
      ...odometerAnomalyOverridesSnapshotField(chosen.odometerAnomalyOverrides),
      ...contradictionFeedbackSnapshotField(chosen.contradictionFeedback),
      ...dealerMajorWorkOverridesSnapshotField(chosen.dealerMajorWorkOverrides),
      ...dealerSignalsSnapshotField(chosen.dealerSignals),
      };
      wsPersistRef.current = hydratedWs;
      wsStateRef.current = hydratedWs;
      setWs(hydratedWs);
      lastGoodPersistBodyRef.current = body;
      prevTrackedWsRef.current = hydratedWs;
      serverBaseBodyRef.current = snapshotRawToPersistBody(serverWorkspaceJson);

      // 25.11: šīs ierīces kopijā vairāk aizpildītu lauku nekā redzams - piedāvā atjaunot (nekad automātiski).
      try {
        const offer = pickLocalRestoreCandidate({
          localRaw: rawV3 ?? rawV2,
          backupRaw: rawBackup,
          serverBody: snapshotRawToPersistBody(serverWorkspaceJson),
        });
        if (
          offer &&
          countWorkspaceFilled(body).total < offer.localTotal &&
          !isLocalRestoreDismissed(payload.sessionId, offer.savedAtMs)
        ) {
          localRestoreBodyRef.current = offer.body;
          setLocalRestoreOffer({
            savedAtMs: offer.savedAtMs,
            localTotal: offer.localTotal,
            serverTotal: offer.serverTotal,
          });
        } else {
          localRestoreBodyRef.current = null;
          setLocalRestoreOffer(null);
        }
      } catch {
        setLocalRestoreOffer(null);
      }

      const mergedVisibility = applyOrderPdfVisibilityDefaults(mergePdfVisibility(chosen.pdfVisibility), {
        checkoutLine: payload.checkoutLine,
        amountTotalCents: payload.amountTotal,
        partnerId: payload.partnerId,
        notes: payload.notes,
      });
      const mergedBannerInclude = mergeProvinBannerPdfInclude(chosen.pdfBannerInclude);
      const mergedManualBanners = mergeProvinManualBanners(chosen.manualBanners);
      onPdfVisibilityChange(mergedVisibility);
      setPdfBannerInclude(mergedBannerInclude);
      setManualBanners(mergedManualBanners);

      commitWorkspaceLocalNow({ force: true });
      hydrationSnapshotRef.current = serializeWorkspaceState(
        hydratedWs,
        mergedVisibility,
        mergedBannerInclude,
        undefined,
        mergedManualBanners,
        resolved.workspaceRevision,
      );

      if (rawV2) {
        try {
          localStorage.removeItem(keyV2);
        } catch {
          /* quota */
        }
      }
      pendingHydrateAutosaveRef.current = shouldAutosaveHydratedLocalDraft({
        persistenceEnabled: orderDraftPersistenceEnabled,
        source: resolved.source,
        localRaw: rawV3 ?? rawV2,
        backupRaw: rawBackup,
        serverWorkspaceJson,
      });
    } catch {
      setWs(EMPTY_WORKSPACE);
      wsPersistRef.current = EMPTY_WORKSPACE;
      wsStateRef.current = EMPTY_WORKSPACE;
      const mergedVisibility = applyOrderPdfVisibilityDefaults(mergePdfVisibility(undefined), {
        checkoutLine: payload.checkoutLine,
        amountTotalCents: payload.amountTotal,
        partnerId: payload.partnerId,
        notes: payload.notes,
      });
      onPdfVisibilityChange(mergedVisibility);
      setPdfBannerInclude({});
      setManualBanners([]);
      hydrationSnapshotRef.current = serializeWorkspaceState(EMPTY_WORKSPACE, mergedVisibility, {}, undefined, []);
      pendingHydrateAutosaveRef.current = false;
    }
    workspaceHydratedOnceRef.current = true;
    workspaceDirtyRef.current = false;
    suppressHydrateAutosaveRef.current = true;
    lastNavigationFlushAtRef.current = 0;
    setWorkspaceHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- serverWorkspaceJson apzināti nav deps: localStorage vienmēr uzvar
  }, [payload.sessionId, payload.serverInternalComment, onPdfVisibilityChange, orderDraftPersistenceEnabled]);

  useEffect(() => {
    adifyAutofillAttemptedRef.current = false;
  }, [payload.sessionId]);

  useEffect(() => {
    if (!workspaceHydrated || adifyAutofillAttemptedRef.current) return;
    const url = unwrapListingHistoryLink(payload.listingUrl?.trim() ?? "");
    const tirgus = wsPersistRef.current.sourceBlocks.tirgus;
    const listingPasteEmpty = !wsPersistRef.current.sourceBlocks.listing_analysis.listingPasteRaw.trim();
    if (!shouldAutofillSsLvListing(url, tirgus) && !(listingPasteEmpty && isListingAutofillUrl(url))) return;
    adifyAutofillAttemptedRef.current = true;
    void (async () => {
      try {
        const [snapshot, scrapeRes] = await Promise.all([
          loadListingPriceHistorySnapshot(url),
          fetch("/api/admin/scrape-listing", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url }),
          }).catch(() => null),
        ]);
        let scrape = scrapeRes?.ok
          ? ((await scrapeRes.json().catch(() => null)) as ListingAiSnapshot | null)
          : null;
        // Serveris bloķēts / bez apraksta -> operatora pārlūks (Tampermonkey), tikai atļautie portāli, ne mobile.de.
        if (!scrape?.description && !wsPersistRef.current.sourceBlocks.listing_analysis.listingPasteRaw.trim()) {
          const viaBrowser = await fetchListingPageHtmlViaUserscript(url).catch(() => null);
          if (viaBrowser?.html) {
            const parsed = parseListingHtmlForUrl(viaBrowser.html, url);
            if (parsed.ok && parsed.description) scrape = parsed;
          }
        }
        const latest = wsPersistRef.current.sourceBlocks.tirgus;
        const tirgusShouldFill = shouldAutofillSsLvListing(url, latest);
        // Adify / tirgusdati.lv var atgriezt cita auto sludinājuma vēsturi - to nelieto.
        const csddNow = wsPersistRef.current.sourceBlocks.csdd;
        const historyOk = checkHistoryVehicle(
          snapshot,
          url,
          orderReferenceFacts({
            orderVin: payload.vin,
            csdd: csddNow.registry?.data,
            csddBlock: csddNow,
            clientListing: scrape,
          }),
        ).accepted;
        const next = tirgusShouldFill
          ? applySsLvAdifyAutofill(latest, url, historyOk ? snapshot : null, scrape)
          : null;

        // SLUDINĀJUMA APRAKSTS (IEKOPĒŠANAI): tikai, ja operators to vēl nav ielīmējis ar roku -
        // nekad nepārraksta jau esošu tekstu.
        const listingAnalysis = wsPersistRef.current.sourceBlocks.listing_analysis;
        const pasteText = scrape ? formatListingSnapshotForPasteField(scrape) : "";
        const shouldFillPaste = !listingAnalysis.listingPasteRaw.trim() && Boolean(pasteText);

        if (!next && !shouldFillPaste) return;
        flushSync(() => {
          if (next) updateSourceBlock("tirgus", next);
          if (shouldFillPaste) {
            updateSourceBlock("listing_analysis", {
              ...wsPersistRef.current.sourceBlocks.listing_analysis,
              listingPasteRaw: pasteText,
            });
          }
        });
        if (orderDraftPersistenceEnabled) {
          await persistFullWorkspaceRef("ss-lv-adify-autofill", { showFlash: false });
        }
      } catch {
        /* Adify / scrape var nebūt pieejams — operators joprojām var nospiest „Ielasīt no Adify”. */
      }
    })();
  }, [
    orderDraftPersistenceEnabled,
    payload.listingUrl,
    payload.vin,
    persistFullWorkspaceRef,
    updateSourceBlock,
    workspaceHydrated,
  ]);

  const persistWorkspaceSnapshot = useCallback(
    async (opts?: { showFlash?: boolean; serverOnly?: boolean }): Promise<boolean> => {
      if (!workspaceHydrated) return false;
      const fromRef = normalizeOrderWorkspacePersistBody(workspaceToPersistBody(wsPersistRef.current));
      let localOk = true;
      if (!opts?.serverOnly) {
        lastGoodPersistBodyRef.current = fromRef;
        const snapshot = serializeOrderWorkspaceSnapshotFromRef(
          fromRef,
          pdfVisibilityRef.current,
          pdfBannerIncludeRef.current,
          new Date().toISOString(),
          manualBannersRef.current,
          workspaceRevisionRef.current,
        );
        try {
          localStorage.setItem(storageKeyWorkspace(payload.sessionId), snapshot);
          const leg = localStorage.getItem(storageKeyInternalLegacy(payload.sessionId));
          if (leg) localStorage.removeItem(storageKeyInternalLegacy(payload.sessionId));
        } catch {
          localOk = false;
        }
        pushWorkspaceBackup(snapshot);
        hydrationSnapshotRef.current = snapshot;
      }

      let serverOk = !orderDraftPersistenceEnabled;
      if (orderDraftPersistenceEnabled && workspaceHydratedOnceRef.current) {
        serverOk = await persistFullWorkspaceRef("manual_save");
      }

      if (opts?.showFlash !== false && serverOk) {
        setWorkspaceSaveServerOk(serverOk);
        setWorkspaceSaveFlash(true);
      }
      return localOk && serverOk;
    },
    [orderDraftPersistenceEnabled, payload.sessionId, persistFullWorkspaceRef, pushWorkspaceBackup, workspaceHydrated],
  );

  const flushWorkspaceServerPatch = useCallback(
    (opts?: { keepalive?: boolean; showFlash?: boolean }): Promise<boolean> => {
      if (!orderDraftPersistenceEnabled || !workspaceHydratedOnceRef.current) return Promise.resolve(false);
      if (workspaceServerSaveTimerRef.current) {
        clearTimeout(workspaceServerSaveTimerRef.current);
        workspaceServerSaveTimerRef.current = null;
      }
      const ctx = opts?.keepalive ? "navigation_flush" : "autosave";
      return persistFullWorkspaceRef(ctx, { showFlash: opts?.showFlash !== false });
    },
    [orderDraftPersistenceEnabled, persistFullWorkspaceRef],
  );

  const forceNavigationFlush = useCallback(() => {
    if (!workspaceHydratedOnceRef.current) return;
    const now = Date.now();
    if (now - lastNavigationFlushAtRef.current < 2000) return;
    lastNavigationFlushAtRef.current = now;
    workspaceDirtyRef.current = true;
    if (workspaceServerSaveTimerRef.current) {
      clearTimeout(workspaceServerSaveTimerRef.current);
      workspaceServerSaveTimerRef.current = null;
    }
    flushWorkspaceLocalStorageSync();
    void flushWorkspaceServerPatch({ keepalive: true, showFlash: false });
  }, [flushWorkspaceLocalStorageSync, flushWorkspaceServerPatch]);

  const scheduleWorkspaceServerPatch = useCallback(
    (opts?: { immediate?: boolean; keepalive?: boolean; showFlash?: boolean }) => {
      if (!orderDraftPersistenceEnabled || !workspaceHydratedOnceRef.current) return;
      if (workspaceServerSaveTimerRef.current) {
        clearTimeout(workspaceServerSaveTimerRef.current);
        workspaceServerSaveTimerRef.current = null;
      }
      const run = () => flushWorkspaceServerPatch(opts);
      if (opts?.immediate || opts?.keepalive) {
        run();
        return;
      }
      workspaceServerSaveTimerRef.current = setTimeout(run, WORKSPACE_SERVER_AUTOSAVE_MS);
    },
    [flushWorkspaceServerPatch, orderDraftPersistenceEnabled],
  );

  useEffect(() => {
    if (!workspaceHydrated || !pendingHydrateAutosaveRef.current) return;
    pendingHydrateAutosaveRef.current = false;
    suppressHydrateAutosaveRef.current = false;
    workspaceDirtyRef.current = true;
    scheduleWorkspaceServerPatch({ immediate: true, showFlash: false });
  }, [workspaceHydrated, scheduleWorkspaceServerPatch]);

  const flushPersistWorkspace = useCallback(() => {
    commitWorkspaceLocalNow({ force: true });
    scheduleWorkspaceServerPatch({ immediate: true, showFlash: true });
  }, [commitWorkspaceLocalNow, scheduleWorkspaceServerPatch]);

  const goWizardStep = useCallback(
    (next: number | ((prev: number) => number)) => {
      flushPersistWorkspace();
      setWizardStep(next);
    },
    [flushPersistWorkspace],
  );

  useEffect(() => {
    if (!workspaceSaveFlash) return;
    const u = window.setTimeout(() => setWorkspaceSaveFlash(false), 2200);
    return () => window.clearTimeout(u);
  }, [workspaceSaveFlash]);

  const resetDemoWorkspace = useCallback(() => {
    if (!payload.isDemo) return;
    if (
      !window.confirm(
        "Vai tiešām dzēst visus aizpildītos datus šajā demo pasūtījumā? (avoti, kopsavilkums, komentāri, portfelis)",
      )
    ) {
      return;
    }
    const emptyBlocks = createDefaultSourceBlocks();
    const mergedVisibility = applyOrderPdfVisibilityDefaults(mergePdfVisibility(undefined), {
      checkoutLine: payload.checkoutLine,
      amountTotalCents: payload.amountTotal,
      partnerId: payload.partnerId,
      notes: payload.notes,
    });
    setWs({ ...EMPTY_WORKSPACE, sourceBlocks: emptyBlocks });
    onPdfVisibilityChange(mergedVisibility);
    setPdfBannerInclude({});
    setManualBanners([]);
    onInternalCommentChange("");
    onMileageCommentChange("");
    onSourcesComparisonCommentChange("");
    setAiInspectionErr(null);
    setAiTechnicalRisksErr(null);
    setAiTirgusMarketErr(null);
    setAiSummaryErr(null);
    setAiIncidentsSummaryErr(null);
    setAiMileageCommentErr(null);
    setAiSourcesComparisonErr(null);
    setAiSourceCommentErr({});
    setPreviewOpen(false);
    setWizardStep(0);
    portfolioRef.current.forEach((p) => URL.revokeObjectURL(p.blobUrl));
    setPortfolio([]);
    void idbDeletePortfolio(payload.sessionId);
    try {
      localStorage.removeItem(storageKeyWorkspace(payload.sessionId));
      hydrationSnapshotRef.current = serializeWorkspaceState(EMPTY_WORKSPACE, mergedVisibility, {}, undefined, []);
    } catch {
      /* quota */
    }
    if (orderDraftPersistenceEnabled) {
      void fetch("/api/admin/order-draft", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: payload.sessionId,
          orderEdits: { internalComment: "", mileageComment: "", sourcesComparisonComment: "" },
          workspace: {
            sourceBlocks: emptyBlocks,
            iriss: "",
            apskatesPlāns: "",
            tehniskoRiskuAnalize: "",
            cenasAtbilstiba: "",
            previewConfirmed: false,
            pdfVisibility: mergedVisibility,
            pdfBannerInclude: {},
            manualBanners: [],
          },
        }),
      });
    }
  }, [
    onInternalCommentChange,
    onMileageCommentChange,
    onSourcesComparisonCommentChange,
    onPdfVisibilityChange,
    orderDraftPersistenceEnabled,
    payload.isDemo,
    payload.sessionId,
  ]);

  useEffect(() => {
    const onLeave = () => forceNavigationFlush();
    window.addEventListener("beforeunload", onLeave);
    window.addEventListener("pagehide", onLeave);
    window.addEventListener("popstate", onLeave);
    return () => {
      window.removeEventListener("beforeunload", onLeave);
      window.removeEventListener("pagehide", onLeave);
      window.removeEventListener("popstate", onLeave);
    };
  }, [forceNavigationFlush]);

  /** Link / pogas — sinhrons flush pirms Next.js SPA navigācijas (negaidīt unmount). */
  useEffect(() => {
    const onPointerDownCapture = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const anchor = (e.target as HTMLElement | null)?.closest("a[href]");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
        return;
      }
      const a = anchor as HTMLAnchorElement;
      if (a.target === "_blank" || a.hasAttribute("download")) return;
      try {
        const url = new URL(href, window.location.href);
        if (url.origin !== window.location.origin) return;
        if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      } catch {
        return;
      }
      forceNavigationFlush();
    };
    document.addEventListener("pointerdown", onPointerDownCapture, true);
    return () => document.removeEventListener("pointerdown", onPointerDownCapture, true);
  }, [forceNavigationFlush]);

  useLayoutEffect(() => {
    if (pathnameRef.current === pathname) return;
    forceNavigationFlush();
    pathnameRef.current = pathname;
  }, [pathname, forceNavigationFlush]);

  /** SPA navigācija — dublējošs drošības tīkls. */
  useEffect(() => {
    return () => {
      if (workspaceServerSaveTimerRef.current) {
        clearTimeout(workspaceServerSaveTimerRef.current);
        workspaceServerSaveTimerRef.current = null;
      }
      if (!workspaceHydratedOnceRef.current) return;
      flushWorkspaceLocalStorageSync();
      if (workspaceDirtyRef.current) {
        flushWorkspaceServerPatch({ keepalive: true, showFlash: false });
      }
    };
  }, [payload.sessionId, flushWorkspaceLocalStorageSync, flushWorkspaceServerPatch]);

  /** 25.11: lauku izmaiņu laika zīmogi (409 apvienošanai) + «nesaglabāts kopš». */
  useEffect(() => {
    const prev = prevTrackedWsRef.current;
    prevTrackedWsRef.current = ws;
    if (!workspaceHydrated || !prev) return;
    if (suppressEditTrackRef.current) {
      suppressEditTrackRef.current = false;
      return;
    }
    const keys = changedWorkspaceEditKeys(workspaceToPersistBody(prev), workspaceToPersistBody(ws));
    if (!keys.length) return;
    const now = Date.now();
    lastLocalEditAtRef.current = now;
    if (unsavedSinceRef.current == null) unsavedSinceRef.current = now;
  }, [ws, workspaceHydrated]);

  const autosaveStatusRef = useRef(workspaceAutosaveStatus);
  autosaveStatusRef.current = workspaceAutosaveStatus;

  /** 25.11: lokālas izmaiņas >10 s nav serverī - brīdinājums galvenē + beacon žurnālam (bez satura). */
  useEffect(() => {
    if (!workspaceHydrated) return;
    const tick = () => {
      const now = Date.now();
      const reason = workspaceUnsavedReason({
        persistenceEnabled: orderDraftPersistenceEnabled,
        hydrated: workspaceHydratedOnceRef.current,
        revisionConflict: workspaceRevisionConflictRef.current,
        saveError: autosaveStatusRef.current === "error",
      });
      const since = unsavedSinceRef.current;
      // Debounce bada aizsargs: ja ws mainās biežāk par autosave intervālu, PATCH nekad neaiziet - piespiež ik 30 s.
      if (
        reason === "pending" &&
        since != null &&
        now - since >= 30_000 &&
        !saveInFlightRef.current &&
        now - lastForcedFlushAtRef.current >= 30_000
      ) {
        lastForcedFlushAtRef.current = now;
        void flushWorkspaceServerPatch({ showFlash: false });
      }
      // Parastā gaidīšanā skaita no pēdējās izmaiņas (rakstot autosave debounce vēl nav izpildījies).
      const effectiveSince = since == null ? null : reason === "pending" ? Math.max(since, lastLocalEditAtRef.current) : since;
      const warn = shouldWarnWorkspaceUnsaved({
        unsavedSinceMs: effectiveSince,
        nowMs: now,
        saveInFlight: saveInFlightRef.current,
      });
      if (!warn) {
        // Reiz parādīts brīdinājums paliek, līdz dati tiešām ir serverī (bez mirgošanas rakstot).
        if (since == null) {
          setUnsavedWarn(null);
          unsavedBeaconSentRef.current = null;
        }
        return;
      }
      setUnsavedWarn((cur) => (cur && (cur.reason === reason || cur.message) ? cur : { reason }));
      const beaconKey = `${since}:${reason}`;
      if (unsavedBeaconSentRef.current !== beaconKey) {
        unsavedBeaconSentRef.current = beaconKey;
        const count = countWorkspaceFilled(workspaceToPersistBody(wsStateRef.current));
        sendWorkspaceClientEvent({
          sessionId: payload.sessionId,
          event: "unsaved_not_sent",
          reason,
          fields: count.fields,
          blocks: count.blocks,
          unsavedMs: since == null ? 0 : now - since,
          revision: workspaceRevisionRef.current,
        });
      }
    };
    const t = window.setInterval(tick, 3000);
    return () => window.clearInterval(t);
  }, [flushWorkspaceServerPatch, orderDraftPersistenceEnabled, payload.sessionId, workspaceHydrated]);

  const presenceOthers = useOrderPresence(payload.sessionId, orderDraftPersistenceEnabled && workspaceHydrated);

  /** Katra izmaiņa — tūlītējs lokālais saglabājums; serveris — debounce. */
  useEffect(() => {
    if (!workspaceHydrated) return;
    if (suppressHydrateAutosaveRef.current) {
      workspaceDirtyRef.current = false;
      commitWorkspaceLocalNow({ force: true });
      return;
    }
    workspaceDirtyRef.current = true;
    commitWorkspaceLocalNow({ force: true });
    setWorkspaceAutosaveStatus("saving");
    const t = window.setTimeout(() => {
      scheduleWorkspaceServerPatch({ showFlash: false });
    }, WORKSPACE_SERVER_AUTOSAVE_MS);
    return () => window.clearTimeout(t);
  }, [ws, pdfVisibility, pdfBannerInclude, manualBanners, workspaceHydrated, commitWorkspaceLocalNow, scheduleWorkspaceServerPatch]);

  useEffect(() => {
    if (!workspaceHydrated) return;
    if (suppressHydrateAutosaveRef.current) return;
    workspaceDirtyRef.current = true;
    commitWorkspaceLocalNow({ force: true });
  }, [pdfVisibility, pdfBannerInclude, manualBanners, workspaceHydrated, commitWorkspaceLocalNow]);

  useEffect(() => {
    if (!workspaceHydrated) return;
    suppressHydrateAutosaveRef.current = false;
  }, [workspaceHydrated, ws, pdfVisibility, pdfBannerInclude, manualBanners]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        await migrateLegacyPortfolioFromLocalStorage(payload.sessionId);
        const stored = await idbGetPortfolio(payload.sessionId);
        if (cancelled) return;
        if (!stored?.length) {
          setPortfolio([]);
          return;
        }
        const ui: PortfolioEntry[] = stored.map((s) => ({
          id: s.id,
          name: s.name,
          size: s.size,
          mime: s.mime,
          addedAt: s.addedAt,
          blobUrl: URL.createObjectURL(new Blob([s.buffer], { type: s.mime })),
        }));
        if (cancelled) {
          ui.forEach((p) => URL.revokeObjectURL(p.blobUrl));
          return;
        }
        setPortfolio(ui);
      } catch {
        if (!cancelled) setFileError("Neizdevās ielādēt portfeli (IndexedDB). Pārlādē lapu.");
      }
    })();

    return () => {
      cancelled = true;
      portfolioRef.current.forEach((p) => URL.revokeObjectURL(p.blobUrl));
    };
  }, [payload.sessionId]);

  useEffect(() => {
    let cancelled = false;
    if (!previewOpen) return () => {
      cancelled = true;
    };
    const pdfs = portfolio.filter((p) => p.mime === "application/pdf" || /\.pdf$/i.test(p.name));
    if (pdfs.length === 0) {
      setPdfInsights([]);
      setPdfScanning(false);
      setPdfScanError(null);
      return () => {
        cancelled = true;
      };
    }
    setPdfScanning(true);
    setPdfScanError(null);
    (async () => {
      const out: PdfPortfolioFileInsight[] = [];
      try {
        for (let idx = 0; idx < pdfs.length; idx++) {
          const p = pdfs[idx]!;
          if (cancelled) return;
          const buf = await fetch(p.blobUrl).then((r) => r.arrayBuffer());
          const ins = await analyzePdfBuffer(p.name, buf, idx + 1);
          out.push(ins);
        }
        if (!cancelled) setPdfInsights(out);
      } catch {
        if (!cancelled) {
          setPdfScanError("PDF teksta izvilkšana neizdevās (pārlūks / tīkls).");
          setPdfInsights([]);
        }
      } finally {
        if (!cancelled) setPdfScanning(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [previewOpen, portfolio]);

  const persistPortfolio = useCallback(
    async (next: PortfolioEntry[]): Promise<boolean> => {
      const prev = portfolioRef.current;
      try {
        const stored: StoredPortfolioBlob[] = [];
        for (const p of next) {
          const buffer = await fetch(p.blobUrl).then((r) => r.arrayBuffer());
          stored.push({
            id: p.id,
            name: p.name,
            size: p.size,
            mime: p.mime,
            addedAt: p.addedAt,
            buffer,
          });
        }
        await idbSetPortfolio(payload.sessionId, stored);
        for (const p of prev) {
          if (!next.some((n) => n.id === p.id)) URL.revokeObjectURL(p.blobUrl);
        }
        setPortfolio(next);
        setFileError(null);
        setPortfolioPersistFlash(true);
        window.setTimeout(() => setPortfolioPersistFlash(false), 2000);
        return true;
      } catch {
        const prevIds = new Set(prev.map((p) => p.id));
        for (const p of next) {
          if (!prevIds.has(p.id)) URL.revokeObjectURL(p.blobUrl);
        }
        setFileError(
          "Neizdevās saglabāt portfeli IndexedDB. Ja kvota joprojām pilna, noņem dažus failus vai izmanto mazākus PDF.",
        );
        return false;
      }
    },
    [payload.sessionId],
  );

  const openNotifyClientDialog = useCallback(() => {
    setNotifyErr(null);
    setNotifyPhase("idle");
    setNotifyLastSentTo(null);
    setNotifyExtraPdfMeta(null);
    setNotifyExtraPdfSaveBusy(false);
    setNotifyExtraPdfSaveMsg(null);
    setNotifyExtraPdfSaveOk(false);
    setNotifyLang(orderClientLang);
    if (notifyReportPdfExtraRef.current) notifyReportPdfExtraRef.current.value = "";
    setNotifyDialogOpen(true);
  }, [orderClientLang]);

  const persistNotifyExtraAuditPdf = useCallback(async (file: File, filename: string) => {
    setNotifyExtraPdfSaveBusy(true);
    setNotifyExtraPdfSaveMsg(null);
    setNotifyExtraPdfSaveOk(false);
    try {
      const fd = new FormData();
      fd.set("sessionId", payload.sessionId);
      fd.set("reportPdf", file, filename);
      const res = await fetch("/api/admin/partner-client-report", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        setNotifyExtraPdfSaveMsg(data.message || data.error || "Neizdevās saglabāt PDF.");
        return;
      }
      setNotifyExtraPdfSaveOk(true);
      setNotifyExtraPdfSaveMsg("PDF saglabāts pasūtījumā.");
    } catch {
      setNotifyExtraPdfSaveMsg("Tīkla kļūda. Neizdevās saglabāt PDF.");
    } finally {
      setNotifyExtraPdfSaveBusy(false);
    }
  }, [payload.sessionId]);

  const sendNotifyWithWorkspaceAttachments = useCallback(async () => {
    setNotifyErr(null);
    if (!canNotifyClientOrder(payload, payload.customerEmail)) {
      setNotifyErr(notifyClientBlockedMessage(payload));
      setNotifyPhase("error");
      return;
    }
    const email = (payload.customerEmail ?? "").trim();
    if (!email || !isValidOrderEmail(email)) {
      setNotifyErr("Nepieciešams derīgs klienta e-pasts (sadaļā „Klienta dati”).");
      setNotifyPhase("error");
      return;
    }
    const ESTIMATE_INVOICE = 450 * 1024;
    if (
      !isManualNotifyClientOrder(payload) &&
      portfolioBytes + ESTIMATE_INVOICE > NOTIFY_REPORT_MAX_ATTACHMENTS_BYTES
    ) {
      setNotifyErr(
        `Portfeļa apjoms (~${formatBytes(Math.round(portfolioBytes))}) kopā ar rēķinu var pārsniegt e-pasta limitu (~${formatBytes(NOTIFY_REPORT_MAX_ATTACHMENTS_BYTES)}). Noņem failus no portfeļa vai samazini to izmēru.`,
      );
      setNotifyPhase("error");
      return;
    }
    setNotifyPhase("loading");
    try {
      const extraRaw = notifyReportPdfExtraRef.current?.files?.[0] ?? null;
      const auditName = buildProvinAuditPdfFilename(payload.vin, {
        checkoutLine: payload.checkoutLine,
        amountTotalCents: payload.amountTotal,
        lang: notifyLang,
      });
      const extraReport =
        extraRaw && extraRaw.size > 0
          ? new File([extraRaw], auditName, {
              type: extraRaw.type || "application/pdf",
              lastModified: extraRaw.lastModified,
            })
          : null;
      const uploads: NotifyPortfolioUploadItem[] = [];
      for (const p of portfolio) {
        const blob = await fetch(p.blobUrl).then((r) => r.blob());
        const mime = fileMimeForPortfolio(p, blob);
        if (!NOTIFY_ALLOWED_MIME.has(mime)) {
          setNotifyErr(`Neatbalsts faila veids: „${p.name}”. Atļauti tikai PDF un JPEG/PNG/WEBP/GIF.`);
          setNotifyPhase("error");
          return;
        }
        const buffer = await blob.arrayBuffer();
        uploads.push({
          buffer,
          name: p.name,
          mime,
          lastModified: Number.isFinite(Date.parse(p.addedAt)) ? Date.parse(p.addedAt) : Date.now(),
        });
      }

      const blobOn = await isNotifyBlobUploadEnabled();
      const useBlob =
        blobOn && (uploads.length > 0 || (extraReport && extraReport.size > 0));

      const { res, data } = useBlob
        ? await postNotifyReportReadyViaBlob({
            sessionId: payload.sessionId,
            customerEmail: email,
            uploads,
            extraAuditPdf: extraReport,
            lang: notifyLang,
          })
        : await (async () => {
            const fd = new FormData();
            fd.append("sessionId", payload.sessionId);
            fd.append("customerEmail", email);
            if (notifyLang !== "lv") fd.append("lang", notifyLang);
            if (extraReport) {
              fd.append("reportPdf", extraReport);
            }
            for (const u of uploads) {
              const b = new Blob([u.buffer], { type: u.mime });
              const file = new File([b], u.name, {
                type: u.mime,
                lastModified: u.lastModified ?? Date.now(),
              });
              fd.append("attachment", file);
            }
            return postNotifyReportReadyMultipart(fd);
          })();
      const message = typeof data.message === "string" ? data.message : null;
      const detail = typeof data.detail === "string" ? data.detail : null;
      const composed = [message, detail].filter(Boolean).join(" - ") || null;
      if (!res.ok) {
        const fallback = typeof data.error === "string" ? data.error : "Neizdevās nosūtīt";
        setNotifyErr(composed ?? fallback);
        setNotifyPhase("error");
        return;
      }
      if (notifyReportPdfExtraRef.current) notifyReportPdfExtraRef.current.value = "";
      setNotifyExtraPdfMeta(null);
      setNotifyDialogOpen(false);
      const sentTo = typeof data.sentTo === "string" ? data.sentTo.trim() : null;
      setNotifyLastSentTo(sentTo);
      setNotifyPhase("sent");
      window.setTimeout(() => {
        setNotifyPhase("idle");
        setNotifyLastSentTo(null);
      }, 6000);
    } catch (e) {
      setNotifyErr(adminErrorLv(e, "Tīkla kļūda"));
      setNotifyPhase("error");
    }
  }, [
    payload,
    payload.sessionId,
    payload.customerEmail,
    payload.vin,
    portfolio,
    portfolioBytes,
    notifyLang,
  ]);

  const onPickFiles = async (files: FileList | File[] | null) => {
    setFileError(null);
    setPortfolioUploadNotice(null);
    if (!files?.length) return;
    const picked = Array.from(files);
    const prevIds = new Set(portfolio.map((p) => p.id));
    const next = [...portfolio];
    let total = next.reduce((s, p) => s + p.size, 0);
    for (let i = 0; i < picked.length; i++) {
      const file = picked[i]!;
      if (file.size > MAX_FILE_BYTES) {
        setFileError(`Fails „${file.name}” ir par lielu (max ${formatBytes(MAX_FILE_BYTES)}).`);
        continue;
      }
      if (total + file.size > MAX_TOTAL_BYTES) {
        setFileError(`Kopējais apjoms pārsniedz ${formatBytes(MAX_TOTAL_BYTES)}. Noņem failus vai izvēlies mazākus.`);
        break;
      }
      const buffer = await file.arrayBuffer();
      const mime = file.type || "application/octet-stream";
      const blobUrl = URL.createObjectURL(new Blob([buffer], { type: mime }));
      total += file.size;
      next.unshift({
        id: crypto.randomUUID(),
        name: file.name,
        size: file.size,
        mime,
        addedAt: new Date().toISOString(),
        blobUrl,
      });
    }
    const added = next.filter((p) => !prevIds.has(p.id));
    const ok = await persistPortfolio(next);
    if (ok && added.length > 0) {
      const label =
        added.length === 1
          ? `Pievienots un saglabāts: ${added[0]!.name}`
          : `Pievienoti un saglabāti ${added.length} faili`;
      setPortfolioUploadNotice(label);
      window.setTimeout(() => setPortfolioUploadNotice(null), 4500);
    }
  };

  const removePortfolio = (id: string) => {
    const victim = portfolio.find((p) => p.id === id);
    if (victim) URL.revokeObjectURL(victim.blobUrl);
    void persistPortfolio(portfolio.filter((p) => p.id !== id));
  };

  /** PDF drīkst ģenerēt arī ar tukšiem laukiem — redzamība kontrolēta ar `pdfVisibility`. */
  const canGeneratePdf = true;

  const aiCommentSlot = useCallback(
    (
      key: AiSourceCommentBlockKey,
      citiAvotiSectionIndex?: number,
      targetField: AiSourceCommentTargetField = "comments",
    ): AdminAiSourceCommentSlot => {
      const busyKey = sourceCommentAiBusyKey(key, targetField, citiAvotiSectionIndex);
      const hasSourceData =
        (key === "auto_records" || key === "oneauto") && targetField === "oilChangeIntervalNotes" ?
          orderHasOilIntervalDataForAi(blocksDisplaySafe)
        : key === "citi_avoti" && citiAvotiSectionIndex != null ?
          citiAvotiSectionPlainTextExcludingComments(
            blocksDisplaySafe.citi_avoti.sections[citiAvotiSectionIndex] ?? emptyCitiAvotiSection(),
          ).length > 0
        : sourceBlockHasDataExcludingComments(key, blocksDisplaySafe);
      const currentText = sourceBlockCommentsPlainForAi(
        key,
        blocksDisplaySafe,
        citiAvotiSectionIndex,
        targetField,
      );
      return {
        allowed: payload.aiAllowed,
        busy: aiSourceCommentBusy.has(busyKey),
        error: aiSourceCommentErr[busyKey] ?? null,
        hasSourceData,
        onGenerate: (operatorNotes, modelTier) =>
          void runAiSourceComment(key, operatorNotes, citiAvotiSectionIndex, modelTier, targetField),
        factCheck: factCheckSlotFor(busyKey, currentText),
      };
    },
    [
      blocksDisplaySafe,
      aiSourceCommentBusy,
      aiSourceCommentErr,
      factCheckSlotFor,
      payload.aiAllowed,
      runAiSourceComment,
    ],
  );

  const patchBannerPdfInclude = useCallback((kind: ProvinBannerKind, included: boolean) => {
    setPdfBannerInclude((prev) => ({ ...prev, [kind]: included }));
  }, []);

  const provinAlertBanners = useMemo(() => {
    try {
      return computeProvinAlertBannersFromWorkspace(blocksDisplaySafe);
    } catch {
      return [];
    }
  }, [blocksDisplaySafe]);

  const provinInfoBanners = useMemo(() => {
    try {
      return computeProvinInfoBannersFromWorkspace(blocksDisplaySafe);
    } catch {
      return [];
    }
  }, [blocksDisplaySafe]);

  const pdfSummaryTiles = useMemo(() => {
    try {
      return buildPdfReportSummaryTiles({
        csddForm: blocksForPdf.csdd,
        autoRecordsBlock: blocksForPdf.auto_records,
        oneautoBlock: blocksForPdf.oneauto,
        ccVinBlock: blocksForPdf.cc_vin,
        asvBlock: blocksForPdf.asv,
        manualVendorBlocks: toPdfManualVendorBlocks(blocksForPdf),
        manualLtabBlock: toPdfLtabManualBlock(blocksForPdf.ltab, { csdd: blocksForPdf.csdd }),
        citiAvoti: blocksForPdf.citi_avoti,
        tirgusForm: blocksForPdf.tirgus,
        listingUrl: payload.listingUrl ?? null,
        odometerAnomalyOverrides,
      });
    } catch {
      return [];
    }
  }, [blocksForPdf, payload.listingUrl, odometerAnomalyOverrides]);

  const unifiedMileageDisplayRows = useMemo(() => {
    try {
      return prepareUnifiedMileageDisplayRows(
        collectUnifiedMileageRows({
          csddForm: blocksDisplaySafe.csdd,
          autoRecordsBlock: blocksDisplaySafe.auto_records,
          oneautoBlock: blocksDisplaySafe.oneauto,
          ccVinBlock: blocksDisplaySafe.cc_vin,
          asvBlock: blocksDisplaySafe.asv,
          manualVendorBlocks: toPdfManualVendorBlocks(blocksDisplaySafe),
          citiAvotiBlock: blocksDisplaySafe.citi_avoti,
          tirgusForm: blocksDisplaySafe.tirgus,
          listingUrl: payload.listingUrl ?? null,
        }),
      );
    } catch {
      return [];
    }
  }, [blocksDisplaySafe, payload.listingUrl]);

  /** 26.11: ārvalstu perioda valsts blokā «Īpašnieki un nobraukums» - tikai no datētiem ierakstiem ar valsti. */
  const ownerMileageCountryRecords = useMemo(() => {
    try {
      return lifecycleDatedCountryRecords({
        csddForm: blocksDisplaySafe.csdd,
        autoRecordsBlock: blocksDisplaySafe.auto_records,
        oneautoBlock: blocksDisplaySafe.oneauto,
        ccVinBlock: blocksDisplaySafe.cc_vin,
        asvBlock: blocksDisplaySafe.asv,
        manualVendorBlocks: toPdfManualVendorBlocks(blocksDisplaySafe),
        manualLtabBlock: toPdfLtabManualBlock(blocksDisplaySafe.ltab, { csdd: blocksDisplaySafe.csdd }),
        citiAvoti: blocksDisplaySafe.citi_avoti,
        tirgusForm: blocksDisplaySafe.tirgus,
        listingUrl: payload.listingUrl ?? null,
      });
    } catch {
      return [];
    }
  }, [blocksDisplaySafe, payload.listingUrl]);

  const hasIncidentDataForAi = useMemo(() => {
    try {
      return orderHasIncidentDataForAi(blocksDisplaySafe);
    } catch {
      return false;
    }
  }, [blocksDisplaySafe]);

  const hasMileageDataForAi = useMemo(() => {
    try {
      return orderHasMileageDataForAi(blocksDisplaySafe);
    } catch {
      return false;
    }
  }, [blocksDisplaySafe]);

  const hasSourceDataForAi = useMemo(() => {
    try {
      return orderHasSourceDataForAi(blocksDisplaySafe);
    } catch {
      return false;
    }
  }, [blocksDisplaySafe]);

  const traffic = useMemo(() => {
    const b = blocksDisplaySafe;
    const empty = {
      csdd: "empty" as const,
      autodna: "empty" as const,
      carvertical: "empty" as const,
      carfax: "empty" as const,
      auto_records: "empty" as const,
      oneauto: "empty" as const,
      cc_vin: "empty" as const,
      asv: "empty" as const,
      tjekbil: "empty" as const,
      finnik: "empty" as const,
      mnt_ee: "empty" as const,
      lkf_ee: "empty" as const,
      carinfo: "empty" as const,
      traficom_fi: "empty" as const,
      ltab: "empty" as const,
      citi_avoti: "empty" as const,
      listingSection: "empty" as const,
    };
    try {
      return {
        csdd: csddTrafficLevel(b.csdd),
        autodna: vendorAvotuTrafficLevel(b?.autodna),
        carvertical: vendorAvotuTrafficLevel(b?.carvertical),
        carfax: carfaxTrafficLevel(b?.carfax),
        auto_records: autoRecordsTrafficLevel(b.auto_records),
        oneauto: oneautoTrafficLevel(b.oneauto),
        cc_vin: ccVinTrafficLevel(b.cc_vin),
        asv: asvTrafficLevel(b.asv),
        tjekbil: vinRegistryTrafficLevel(b.tjekbil),
        finnik: vinRegistryTrafficLevel(b.finnik),
        mnt_ee: vinRegistryTrafficLevel(b.mnt_ee),
        lkf_ee: vinRegistryTrafficLevel(b.lkf_ee),
        carinfo: vinRegistryTrafficLevel(b.carinfo),
        traficom_fi: vinRegistryTrafficLevel(b.traficom_fi),
        ltab: ltabTrafficLevel(b.ltab),
        citi_avoti: citiAvotiTrafficLevel(b.citi_avoti),
        listingSection: listingSectionTrafficLevel(b.tirgus, b.listing_analysis),
      };
    } catch {
      return empty;
    }
  }, [blocksDisplaySafe]);

  const expertTraffic = (() => {
    try {
      return expertSummaryTrafficLevel({
        iriss: ws.iriss ?? "",
        apskatesPlāns: ws.apskatesPlāns ?? "",
        tehniskoRiskuAnalize: ws.tehniskoRiskuAnalize ?? "",
        previewConfirmed: ws.previewConfirmed,
      });
    } catch {
      return "empty" as const;
    }
  })();

  const wizardStepLevels = useMemo((): TrafficFillLevel[] => {
    const dash = dashboardWizardTrafficLevel(payload);
    return [
      dash,
      worstTrafficLevel(traffic.csdd, traffic.ltab),
      worstTrafficLevel(traffic.autodna, traffic.carvertical),
      traffic.auto_records,
      traffic.cc_vin,
      traffic.citi_avoti,
      traffic.tjekbil,
      traffic.carinfo,
      traffic.traficom_fi,
      worstTrafficLevel(traffic.mnt_ee, traffic.lkf_ee),
      traffic.finnik,
      traffic.asv,
      traffic.listingSection,
      expertTraffic,
      // 14: CARFAX - patstāvīgs avots ar savu cilni (Nila norādījums 25.11), ne «Datu serv.» daļa.
      traffic.carfax,
    ];
  }, [payload, traffic, expertTraffic]);

  const wizardStepsUi = useMemo(
    () =>
      [
        { label: "Pārskats", Icon: LayoutDashboard, row: 1 as const },
        { label: "CSDD / LTAB", Icon: ClipboardList, row: 1 as const },
        { label: "Datu serv.", Icon: Layers, row: 1 as const },
        { label: "Dīleris", Icon: CarFront, row: 1 as const },
        { label: "AUCTION", Icon: Globe, row: 1 as const },
        { label: "Citi avoti", Icon: Link2, row: 1 as const },
        { label: "DK", Icon: Landmark, row: 2 as const },
        { label: "SWE", Icon: Globe, row: 2 as const },
        { label: "FIN", Icon: Landmark, row: 2 as const },
        { label: "EST", Icon: Flag, row: 2 as const },
        { label: "NL reģ.", Icon: Landmark, row: 2 as const },
        { label: "ASV", Icon: Flag, row: 2 as const },
        { label: "Sludinājums", Icon: Newspaper, row: 2 as const },
        { label: "Kopsavilkums", Icon: ListChecks, row: 2 as const },
        { label: "CARFAX", Icon: FileText, row: 1 as const },
      ] as const,
    [],
  );

  /** Datorā jebkurā cilnē, izņemot PĀRSKATS: laika josla + VIN SCAN vienā kompaktā kartītē. */
  const compactHead = !phoneStack && payload.checkoutLine !== "provin_select" && wizardStep !== 0;

  const wizardProgressPct = useMemo(
    // CARFAX ir papildu (maksas) avots - tukša CARFAX cilne nesamazina aizpildījuma procentu.
    () =>
      workspaceWizardProgressPct(
        wizardStepLevels[WIZARD_CARFAX_STEP] === "empty" ? wizardStepLevels.slice(0, WIZARD_CARFAX_STEP) : wizardStepLevels,
      ),
    [wizardStepLevels],
  );

  const pdfFamilyBusy = (prefix: string) =>
    pdfJob && (pdfJob.key === prefix || pdfJob.key.startsWith(`${prefix}-`)) ? `${pdfJob.pct}%` : null;

  /** PDF būves laikā pati cilne saglabāja dīlera darbu tulkojumu - sūtīšanas svaigumu mēra no šī brīža. */
  const reportBasisAfterOwnSaveRef = useRef<ReportBasis | null>(null);
  /** Pasūtījuma dati pārbaudei pirms PDF un pirms sūtīšanas (viens ievads abām; teksta laukus pievieno izsaucējs). */
  const prePdfCheckBase = (
    cur: Pick<WorkspacePersist, "sourceBlocks" | "technicalRiskMap">,
    opts: { dealerOnly?: boolean; asvOnly?: boolean },
  ): Omit<PrePdfContradictionInput, "clientTextFields"> => ({
    summaryInput: {
      csddForm: cur.sourceBlocks.csdd,
      autoRecordsBlock: cur.sourceBlocks.auto_records,
      oneautoBlock: cur.sourceBlocks.oneauto,
      ccVinBlock: cur.sourceBlocks.cc_vin,
      asvBlock: cur.sourceBlocks.asv,
      manualVendorBlocks: toPdfManualVendorBlocks(cur.sourceBlocks),
      manualLtabBlock: toPdfLtabManualBlock(cur.sourceBlocks.ltab, { csdd: cur.sourceBlocks.csdd }),
      citiAvoti: cur.sourceBlocks.citi_avoti,
      tirgusForm: cur.sourceBlocks.tirgus,
      listingUrl: payload.listingUrl ?? null,
      odometerAnomalyOverrides,
    },
    overrides: odometerAnomalyOverrides,
    manualBanners: opts.dealerOnly ? [] : manualBannersRef.current,
    pdfBannerInclude: opts.dealerOnly ? {} : pdfBannerIncludeRef.current,
    // 17.12 (D): «ķēde» pret «siksna» ar sadales piedziņas tabulu - arī ar roku labotos laukos.
    timing: timingCheckContextFromOrder({
      sourceBlocks: cur.sourceBlocks,
      vin: payload.vin,
      storedTimingDrive: cur.technicalRiskMap?.timing_drive,
    }),
    // 26.12: dīlera / ASV PDF 1. lapas kartīšu nav - kartīšu un tekstu salīdzinājums tikai auditam.
    sections: !opts.dealerOnly && !opts.asvOnly,
    // 22.12: likumi, kam vajag pasūtījuma aprēķinus. Dīlera / ASV PDF drukā tikai savu sadaļu - tur tos nepārbauda.
    order:
      opts.dealerOnly || opts.asvOnly
        ? null
        : buildLawOrderContext({
            sourceBlocks: cur.sourceBlocks,
            vin: payload.vin,
            notes: payload.notes,
            b2b: isB2bInternationalClientReport({ notes: payload.notes, partnerId: payload.partnerId }),
            listingUrl: payload.listingUrl ?? null,
            vinScan: vinScanLive ?? payload.vinScan ?? null,
            pdfVisibility: pdfVisibilityRef.current,
          }),
  });

  const prePdfCheckBaseRef = useRef(prePdfCheckBase);
  prePdfCheckBaseRef.current = prePdfCheckBase;

  const openPrintReport = async (opts?: {
    printInk?: boolean;
    dealerOnly?: boolean;
    asvOnly?: boolean;
    businessBrand?: boolean;
    lang?: ClientReportLang;
    /** "Sūtīt atskaiti": tas pats HTML, PDF top serverī ar Chromium; rezultāts nonāk `onServerPdf`. */
    serverPdf?: boolean;
    onServerPdf?: (r: ServerReportPdfResult | null, err?: string) => void;
    /** Fona sūtīšana (02.12): tikai augšupielādē HTML; PDF veido fona darbs serverī. */
    serverHtmlOnly?: boolean;
    /** «Priekšskats»: tas pats payload kā PDF (bez foto, tulkojuma, faktu pārbaudes) - PDF netiek veidots. */
    preview?: (payload: ClientReportPayload) => void;
    /** Dīlera «Signāli»: piedāvājuma saite (tikai sūtīšanas brīdī). Bez tās - AUDITS ar VIN. */
    dealerSignalsAuditLink?: DealerSignalsAuditLink | null;
    /** Tas pats saturs jau pārbaudīts (PDF pārveido tikai ar piedāvājuma saiti sūtīšanas brīdī). */
    skipFactCheck?: boolean;
  }) => {
    if (pdfBusyRef.current) return;
    // Telefonā (iOS Safari) logs jāatver sinhroni pieskāriena brīdī, citādi pēc `await` to bloķē.
    let phonePre: SyncOpenedWindow | null = null;
    // Servera PDF (`serverPdf`) logu neizmanto - rezultātu atver izsaucējs (citādi telefonā lieks tukšs logs).
    if (phoneStack && !opts?.serverPdf && !opts?.preview) {
      phonePre = openWindowSyncThen();
      if (!phonePre.writeHtml(PDF_PREPARING_HTML)) phonePre = null;
    }
    let phonePreUsed = false;
    const closePhonePre = () => {
      if (!phonePreUsed) phonePre?.close();
    };
    if (opts?.preview || opts?.skipFactCheck) {
      /* Priekšskats nav sūtīšana - faktu pārbaude pie PDF; atkārtots sūtīšanas PDF jau pārbaudīts. */
    } else if (factCheckPdfSkipRef.current) {
      factCheckPdfSkipRef.current = false;
    } else {
      const cur = wsPersistRef.current;
      const edits = orderEditsRef.current;
      // 28.11 (Nils 2): arī gatavā PDF kartīšu teksti un dīlera PDF «Signāli» (tikai brīdinājumi).
      const pdfExtraFields = collectPdfExtraFactCheckFields({
        manualBanners: opts?.dealerOnly ? [] : manualBannersRef.current,
        dealerSignals: opts?.dealerOnly ? dealerSignalsNow() : null,
      });
      setPdfTextFieldLabels(Object.fromEntries(pdfExtraFields.map((f) => [f.field, f.label])));
      setFactCheckByField((prev) =>
        Object.fromEntries(
          Object.entries(prev).filter(
            ([k]) => !k.startsWith(PDF_TEXT_FACT_FIELD_PREFIX) || k.startsWith(`${PDF_TEXT_FACT_FIELD_PREFIX}translation.`),
          ),
        ),
      );
      const fields = [
        ...collectFilledFactCheckFields({
          tehniskoRiskuAnalize: cur.tehniskoRiskuAnalize,
          iriss: cur.iriss,
          apskatesPlāns: cur.apskatesPlāns,
          mileageComment: edits.mileage,
          incidentsComment: edits.internal,
          sourcesComparisonComment: edits.sourcesComparison,
          sourceBlocks: cur.sourceBlocks,
        }),
        ...pdfExtraFields,
      ];
      const errorItems: { label: string; sentence: string; message: string }[] = [];
      await Promise.all(
        fields.map(async (f) => {
          const result = await runFactCheck(f.field, f.text);
          for (const flag of openErrorFactCheckFlags(applyFeedbackToFactFlags(result.flags, feedbackOptsRef.current), factCheckDismissed)) {
            errorItems.push({ label: f.label, sentence: flag.sentence, message: flag.message });
          }
        }),
      );
      const prePdfFlags = checkPrePdfContradictions({
        ...prePdfCheckBase(cur, { dealerOnly: opts?.dealerOnly, asvOnly: opts?.asvOnly }),
        clientTextFields: [
          ...collectPrePdfClientTextFields({
            tehniskoRiskuAnalize: cur.tehniskoRiskuAnalize,
            iriss: cur.iriss,
            apskatesPlāns: cur.apskatesPlāns,
            mileageComment: edits.mileage,
            incidentsComment: edits.internal,
            sourcesComparisonComment: edits.sourcesComparison,
            sourceBlocks: cur.sourceBlocks,
          }),
          ...pdfExtraFields,
        ],
      });
      for (const flag of openErrorFactCheckFlags(applyFeedbackToFactFlags(prePdfFlags, feedbackOptsRef.current), factCheckDismissed)) {
        errorItems.push({
          label: "Pirms PDF",
          sentence: flag.sentence,
          message: flag.message,
        });
      }
      if (errorItems.length > 0) {
        pendingPrintOptsRef.current = opts;
        setFactCheckPublishItems(errorItems);
        closePhonePre();
        return;
      }
    }
    const pdfJobKey = [
      opts?.preview ? "preview" : "",
      opts?.dealerOnly
        ? "dealer"
        : opts?.asvOnly
          ? "asv"
          : opts?.businessBrand
            ? "business"
            : opts?.printInk
              ? "ink"
              : opts?.serverPdf
                ? "server"
                : "pdf",
      opts?.lang && opts.lang !== "lv" ? opts.lang : "",
    ]
      .filter(Boolean)
      .join("-");
    pdfBusyRef.current = true;
    pdfTargetRef.current = 8;
    setPdfJob({ key: pdfJobKey, pct: 1 });
    const bumpPdf = (pct: number) => {
      pdfTargetRef.current = Math.max(pdfTargetRef.current, pct);
    };
    try {
    syncWsPersistRefFromState();
    if (orderDraftPersistenceEnabled) {
      await flushWorkspaceServerPatch({ showFlash: false });
    }

    const dealerOnly = opts?.dealerOnly === true;
    const asvOnly = opts?.asvOnly === true;
    const businessBrand = opts?.businessBrand === true;
    const isolate = dealerOnly || asvOnly;
    const preview = Boolean(opts?.preview);
    // Dīlera PDF «+ Extra»: izvēle tikai lapas stāvoklī (nesaglabājas). Nils 29.11: drīkst izvēlēties visus
    // aizpildītos laukus (arī maksas avotus, sludinājumu, eksperta tekstus) - payload tikai izvēlētie.
    const dealerExtra = dealerOnly ? normalizeDealerExtra(dealerExtraRef.current) : [];
    const extraOn = (k: DealerExtraKey) => dealerExtra.includes(k);
    const extraVendorTitles = new Set(
      DEALER_EXTRA_VENDOR_KEYS.filter((k) => extraOn(k)).map((k) => SOURCE_BLOCK_LABELS[k]),
    );
    const extraCsdd = extraOn("csdd") || extraOn("csddBloki");
    const extraListing = extraOn("sludinajums");
    const extraNeedsSourcePhotos = extraVendorTitles.size > 0 || extraCsdd || extraListing || dealerExtra.some(
      (k) => k === "ltab" || k === "citi_avoti",
    );
    const reportLangEarly: ClientReportLang = opts?.lang ?? "lv";
    let lvServiceWorks: AutoRecordsServiceWorkRow[] | null = null;
    if (
      shouldTranslateDealerWorksBeforePdf({
        dealerOnly,
        asvOnly,
        lang: reportLangEarly,
      })
    ) {
      const arNow = mergeSourceBlocksWithDefaults(wsPersistRef.current.sourceBlocks).auto_records;
      if (countUntranslatedDealerWorkRows(arNow.serviceWorks ?? []) > 0) {
        const wsBefore = JSON.stringify(wsPersistRef.current);
        const mergesBefore = serverMergeCountRef.current;
        try {
          const res = await fetch("/api/admin/ai/oneauto-translate", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sessionId: payload.sessionId,
              scope: "serviceWorks",
              serviceWorks: arNow.serviceWorks,
              originalTimeline: arNow.oneautoIngest?.serviceTimelineOriginal ?? [],
            }),
          });
          const body = (await res.json().catch(() => ({}))) as {
            serviceWorks?: AutoRecordsServiceWorkRow[];
            warning?: string | null;
          };
          if (Array.isArray(body.serviceWorks)) {
            lvServiceWorks = body.serviceWorks;
            // Ja tulkošanas laikā kaut kas labots, PDF tā nesatur - tad svaigumu neatjauno.
            const untouched = JSON.stringify(wsPersistRef.current) === wsBefore;
            updateSourceBlock("auto_records", { ...arNow, serviceWorks: body.serviceWorks });
            if (orderDraftPersistenceEnabled) {
              const saved = await persistFullWorkspaceRef("dealer-works-lv", { showFlash: false });
              if (saved && untouched && opts?.serverPdf) {
                const server = await fetchServerReportState(payload.sessionId);
                if (serverMergeCountRef.current === mergesBefore && server.revision === workspaceRevisionRef.current) {
                  reportBasisAfterOwnSaveRef.current = reportBasisFromServer(server);
                }
              }
            }
          }
          if (body.warning) console.warn("[dealer-works-lv]", body.warning);
        } catch (e) {
          console.warn("[dealer-works-lv]", e instanceof Error ? e.message : e);
        }
      }
    }

    let listingMarket: ListingMarketSnapshot | null = null;
    const listingUrl = payload.listingUrl?.trim();
    if (!isolate && listingUrl && !preview) {
      try {
        const res = await fetch("/api/admin/scrape-listing", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: listingUrl }),
        });
        if (res.ok) {
          listingMarket = (await res.json()) as ListingMarketSnapshot;
        }
      } catch {
        listingMarket = null;
      }
    }

    const dateFmt = new Intl.DateTimeFormat(
      opts?.lang === "en" ? "en-GB" : opts?.lang === "de" ? "de-DE" : opts?.lang === "ru" ? "ru-RU" : "lv-LV",
      { timeZone: "Europe/Riga", dateStyle: "long", timeStyle: "short" },
    );
    const flatSources = blocksToLegacyFlatFields(blocksForPdf);
    const listingBlocks = mergeSourceBlocksWithDefaults(wsPersistRef.current.sourceBlocks);
    const coverPhotoId = listingBlocks.listing_analysis.coverPhoto?.id ?? "";
    const galleryPhotoIds = (listingBlocks.listing_analysis.photos ?? [])
      .map((p) => p.id)
      .filter((id) => id !== coverPhotoId);
    const photoIds = [...(coverPhotoId ? [coverPhotoId] : []), ...galleryPhotoIds];
    const listingAnalysisPhotoDataUrls = new Map<string, string>();
    let resolvedPhotoIds = galleryPhotoIds;
    if ((!isolate || extraListing) && !preview && photoIds.length > 0) {
      try {
        const res = await fetch("/api/admin/listing-analysis-photo/pdf-batch", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: payload.sessionId, photoIds }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          dataUrls?: Record<string, string>;
          missing?: string[];
        };
        if (res.ok && data.dataUrls) {
          for (const [id, url] of Object.entries(data.dataUrls)) {
            listingAnalysisPhotoDataUrls.set(id, url);
          }
          const fromBatch = Object.keys(data.dataUrls);
          resolvedPhotoIds = [
            ...galleryPhotoIds.filter((id) => data.dataUrls![id]),
            ...fromBatch.filter((id) => id !== coverPhotoId && !galleryPhotoIds.includes(id)),
          ];
        }
      } catch {
        /* PDF bez fotogrāfijām, ja batch neizdevās */
      }
    }
    const listingAnalysisForPdf = {
      ...listingBlocks.listing_analysis,
      photos: resolvedPhotoIds
        .filter((id) => id !== coverPhotoId && listingAnalysisPhotoDataUrls.has(id))
        .map((id) => ({ id })),
      ...(coverPhotoId && listingAnalysisPhotoDataUrls.has(coverPhotoId)
        ? { coverPhoto: { ...listingBlocks.listing_analysis.coverPhoto, id: coverPhotoId } }
        : {}),
    };

    const autoRecordsPhotoIds = (listingBlocks.auto_records.photos ?? []).map((p) => p.id);
    const autoRecordsPhotoDataUrls = new Map<string, string>();
    let resolvedAutoRecordsPhotoIds = autoRecordsPhotoIds;
    if (autoRecordsPhotoIds.length > 0 && !asvOnly && !preview) {
      try {
        const res = await fetch("/api/admin/auto-records-photo/pdf-batch", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: payload.sessionId, photoIds: autoRecordsPhotoIds }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          dataUrls?: Record<string, string>;
          missing?: string[];
        };
        if (res.ok && data.dataUrls) {
          for (const [id, url] of Object.entries(data.dataUrls)) {
            autoRecordsPhotoDataUrls.set(id, url);
          }
          const fromBatch = Object.keys(data.dataUrls);
          resolvedAutoRecordsPhotoIds = [
            ...autoRecordsPhotoIds.filter((id) => data.dataUrls![id]),
            ...fromBatch.filter((id) => !autoRecordsPhotoIds.includes(id)),
          ];
        }
      } catch {
        /* PDF bez dīlera fotogrāfijām, ja batch neizdevās */
      }
    }
    const autoRecordsForPdf = {
      ...blocksForPdf.auto_records,
      ...(lvServiceWorks
        ? { serviceWorks: filterPdfRows(pdfVisibilityRef.current.fields, PDF_FIELD_ROWS.arWorks, lvServiceWorks) ?? [] }
        : {}),
      photos: resolvedAutoRecordsPhotoIds
        .filter((id) => autoRecordsPhotoDataUrls.has(id))
        .map((id) => ({ id })),
      photoGroups: listingBlocks.auto_records.photoGroups ?? [],
    };

    const ccVinPhotoIds = (listingBlocks.cc_vin.photos ?? []).map((p) => p.id);
    const ccVinPhotoDataUrls = new Map<string, string>();
    let resolvedCcVinPhotoIds = ccVinPhotoIds;
    if ((!isolate || extraOn("cc_vin")) && !preview && ccVinPhotoIds.length > 0) {
      try {
        const res = await fetch("/api/admin/cc-vin-photo/pdf-batch", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: payload.sessionId, photoIds: ccVinPhotoIds }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          dataUrls?: Record<string, string>;
          missing?: string[];
        };
        if (res.ok && data.dataUrls) {
          for (const [id, url] of Object.entries(data.dataUrls)) {
            ccVinPhotoDataUrls.set(id, url);
          }
          const fromBatch = Object.keys(data.dataUrls);
          resolvedCcVinPhotoIds = [
            ...ccVinPhotoIds.filter((id) => data.dataUrls![id]),
            ...fromBatch.filter((id) => !ccVinPhotoIds.includes(id)),
          ];
        }
      } catch {
        /* PDF bez starptautiskās vēstures fotogrāfijām, ja batch neizdevās */
      }
    }
    const ccVinForPdf = {
      ...blocksForPdf.cc_vin,
      photos: resolvedCcVinPhotoIds.filter((id) => ccVinPhotoDataUrls.has(id)).map((id) => ({ id })),
      photoGroups: listingBlocks.cc_vin.photoGroups ?? [],
    };

    const asvPhotoIds = (listingBlocks.asv.photos ?? []).map((p) => p.id);
    const asvPhotoDataUrls = new Map<string, string>();
    let resolvedAsvPhotoIds = asvPhotoIds;
    if ((!dealerOnly || extraOn("asv")) && !preview && asvPhotoIds.length > 0) {
      try {
        const res = await fetch("/api/admin/asv-photo/pdf-batch", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: payload.sessionId, photoIds: asvPhotoIds }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          dataUrls?: Record<string, string>;
          missing?: string[];
        };
        if (res.ok && data.dataUrls) {
          for (const [id, url] of Object.entries(data.dataUrls)) {
            asvPhotoDataUrls.set(id, url);
          }
          const fromBatch = Object.keys(data.dataUrls);
          resolvedAsvPhotoIds = [
            ...asvPhotoIds.filter((id) => data.dataUrls![id]),
            ...fromBatch.filter((id) => !asvPhotoIds.includes(id)),
          ];
        }
      } catch {
        /* PDF bez ASV fotogrāfijām, ja batch neizdevās */
      }
    }
    const asvForPdf = {
      ...blocksForPdf.asv,
      photos: resolvedAsvPhotoIds.filter((id) => asvPhotoDataUrls.has(id)).map((id) => ({ id })),
      photoGroups: listingBlocks.asv.photoGroups ?? [],
    };

    const incidentPhotoIds = (wsPersistRef.current.incidentPhotos ?? []).map((p) => p.id);
    const incidentPhotoDataUrls = new Map<string, string>();
    if ((!isolate || extraOn("incidentPhotos")) && !preview && incidentPhotoIds.length > 0) {
      try {
        const res = await fetch("/api/admin/incident-photo/pdf-batch", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: payload.sessionId, photoIds: incidentPhotoIds }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          dataUrls?: Record<string, string>;
          missing?: string[];
        };
        if (res.ok && data.dataUrls) {
          for (const [id, url] of Object.entries(data.dataUrls)) {
            incidentPhotoDataUrls.set(id, url);
          }
        }
      } catch {
        /* PDF bez negadījumu fotogrāfijām, ja batch neizdevās */
      }
    }

    const sourceBlockPhotoIds = collectWorkspaceSourceBlockPhotoIds(listingBlocks);
    const sourceBlockPhotoDataUrls = new Map<string, string>();
    if ((!isolate || extraNeedsSourcePhotos) && !preview && sourceBlockPhotoIds.length > 0) {
      try {
        const res = await fetch("/api/admin/source-block-photo/pdf-batch", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: payload.sessionId, photoIds: sourceBlockPhotoIds }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          dataUrls?: Record<string, string>;
        };
        if (res.ok && data.dataUrls) {
          for (const [id, url] of Object.entries(data.dataUrls)) {
            sourceBlockPhotoDataUrls.set(id, url);
          }
        }
      } catch {
        /* PDF bez avotu fotogrāfijām, ja batch neizdevās */
      }
    }

    // Dīlera foto (Nils 27.11): titulbilde + «Sūtīt klientam» galerija, blur un saspiešana serverī.
    const dealerPhotoDataUrls = new Map<string, string>();
    let dealerPhotosForPdf: DealerPhotosPdfPayload | null = null;
    if (dealerOnly && !preview) {
      const plan = dealerPhotosPdfPlan(listingBlocks.auto_records.dealerPhotos);
      if (plan.load.length > 0) {
        await loadDealerPhotoDataUrls(payload.sessionId, plan.load, dealerPhotoDataUrls);
        dealerPhotosForPdf = dealerPhotosPdfPayload(plan, dealerPhotoDataUrls);
      }
    }

    let manualVendorBlocks = isolate
      ? toPdfManualVendorBlocks(blocksForPdf).filter((b) => extraVendorTitles.has(b.title))
      : toPdfManualVendorBlocks(blocksForPdf);
    const portfolioPdfs = isolate
      ? []
      : portfolio.filter((p) => p.mime === "application/pdf" || /\.pdf$/i.test(p.name));
    if (portfolioPdfs.length > 0) {
      try {
        const texts: { fileName: string; text: string }[] = [];
        for (const p of portfolioPdfs) {
          const buf = await fetch(p.blobUrl).then((r) => r.arrayBuffer());
          const text = await extractPdfTextLayer(buf);
          if (text.trim()) texts.push({ fileName: p.name, text });
        }
        manualVendorBlocks = attachPdfTextsToVendorBlocks(manualVendorBlocks, texts);
      } catch {
        /* PDF teksta slānis nav obligāts — paliek saglabātās damageDetails */
      }
    }

    const reportLang: ClientReportLang = opts?.lang ?? "lv";

    // «Signāli ārpus dīlera datiem»: tikai dīlera PDF, ja admins ieslēdzis. Audita saite (Nils 27.11):
    // ģenerējot / priekšskatot piedāvājums NETIEK veidots - saite uz AUDITS ar VIN; piedāvājuma saiti
    // padod tikai sūtīšana (`dealerSignalsAuditLink`, sk. `prepareSendReportPdf(..., { forSend })`).
    // Nils 29.11: efektīvais stāvoklis - bez admina labojuma ieslēgts ar atrastajiem signāliem.
    const dealerSignalsForPdf: DealerSignalsState | null = dealerOnly ? dealerSignalsNow() : null;
    let dealerSignalsAuditLink: DealerSignalsAuditLink | null = null;
    if (dealerSignalsForPdf && dealerSignalsSectionOn(dealerSignalsForPdf)) {
      dealerSignalsAuditLink = opts?.dealerSignalsAuditLink ?? {
        url: dealerSignalsFallbackAuditUrl(payload.vin, reportLang),
      };
    }
    dealerSignalsPdfLinkRef.current = dealerSignalsAuditLink;

    const reportPayload: ClientReportPayload = {
      ...payload,
      ...flatSources,
      ...(isolate
        ? { csdd: extraCsdd ? flatSources.csdd : "", ltab: "", tirgus: "", citi: "" }
        : {}),
      csddForm: isolate && !extraCsdd ? undefined : blocksForPdf.csdd,
      tirgusForm: isolate && !extraListing ? undefined : blocksForPdf.tirgus,
      manualVendorBlocks,
      carfaxBlock: isolate && !extraOn("carfax") ? null : toPdfCarfaxBlock(blocksForPdf.carfax),
      manualLtabBlock:
        isolate && !extraOn("ltab") ? null : toPdfLtabManualBlock(blocksForPdf.ltab, { csdd: blocksForPdf.csdd }),
      // Ar atlasītu dīlera galeriju augšupielāžu pielikums netiek drukāts otrreiz (tikai atlasītās bildes).
      autoRecordsBlock: asvOnly
        ? undefined
        : dealerPhotosForPdf?.galleryIds.length
          ? { ...autoRecordsForPdf, photos: [], photoGroups: [] }
          : autoRecordsForPdf,
      dealerPhotos: dealerPhotosForPdf,
      oneautoBlock: asvOnly ? undefined : blocksForPdf.oneauto,
      ccVinBlock: isolate && !extraOn("cc_vin") ? null : ccVinForPdf,
      asvBlock: dealerOnly && !extraOn("asv") ? null : asvForPdf,
      citiAvoti: isolate && !extraOn("citi_avoti") ? null : blocksForPdf.citi_avoti,
      listingAnalysis: isolate && !extraListing ? null : listingAnalysisForPdf,
      iriss: isolate && !extraOn("irissSummary") ? "" : ws.iriss,
      apskatesPlāns: isolate && !extraOn("irissInspection") ? "" : ws.apskatesPlāns,
      tehniskoRiskuAnalize: isolate && !extraOn("irissTechnicalRisks") ? "" : ws.tehniskoRiskuAnalize,
      cenasAtbilstiba: isolate ? "" : ws.cenasAtbilstiba,
      listingMarket: isolate ? null : listingMarket,
      pdfVisibility: dealerOnly
        ? DEALER_ONLY_PDF_VISIBILITY
        : asvOnly
          ? ASV_ONLY_PDF_VISIBILITY
          : pdfVisibility,
      pdfReportKind: dealerOnly ? "dealer" : asvOnly ? "asv" : businessBrand ? "business" : "full",
      dealerExtra: dealerOnly ? dealerExtra : null,
      dealerSignals: dealerSignalsForPdf,
      dealerSignalsAuditLink,
      pdfBannerInclude: dealerOnly ? {} : pdfBannerInclude,
      manualBanners: dealerOnly ? [] : manualBanners,
      internalComment: isolate && !extraOn("incidentsSummary") ? "" : internalCommentDraft,
      mileageComment: isolate && !extraOn("mileageComment") ? "" : mileageCommentDraft,
      incidentPhotoGroups: isolate && !extraOn("incidentPhotos") ? [] : wsPersistRef.current.incidentPhotoGroups,
      incidentPhotos: isolate && !extraOn("incidentPhotos") ? [] : wsPersistRef.current.incidentPhotos,
      odometerAnomalyOverrides,
      // 03.12: PDF krituma bloks lieto to pašu forenzikas filtru kā komentāra korekcija (faktu lapa).
      odometerConfirmedDrops: pdfConfirmedDropsOrNull(listingBlocks),
      dealerMajorWorkOverrides,
    };

    if (opts?.preview) {
      opts.preview(reportPayload);
      return;
    }

    let finalPayload = reportPayload;
    let translationComplete = true;
    bumpPdf(46);
    if (reportLang !== "lv") {
      try {
        finalPayload = await translateClientReportPayloadForPrint(
          reportPayload,
          payload.sessionId,
          reportLang,
          reportTranslationCacheRef.current,
        );
      } catch (e) {
        translationComplete = false;
        alert(
          `Tulkošana neizdevās (${adminErrorLv(e, "kļūda")}). Atskaite tiks atvērta latviski.`,
        );
      }
      // 28.11 (Nils 2): tulkojums nedrīkst mainīt km / datumus / skaitus - brīdinājumi panelī «PDF teksti», PDF netiek bloķēts.
      if (finalPayload !== reportPayload) {
        const trFlags = checkTranslatedPdfTexts({
          lv: collectClientReportTranslatableTexts(reportPayload),
          translated: collectClientReportTranslatableTexts(finalPayload),
          lang: reportLang,
        });
        setFactCheckByField((prev) => ({
          ...prev,
          [`${PDF_TEXT_FACT_FIELD_PREFIX}translation.${reportLang}`]: {
            flags: trFlags,
            appliedFactIds: [],
            checkedAt: new Date().toISOString(),
          },
        }));
      }
    }

    // 03.12 (Nils, Saab): valstu reģistru apskašu trūkumi oriģinālvalodā (da: "...") -> atskaites valodā, kešots.
    finalPayload = await translateRegistryForeignTextsForPdf(finalPayload, payload.sessionId, reportLang);

    // 01.12: izsoļu kartīšu apraksti (AUTO1 vācu teksts u.c.) atskaites valodā - tā pati tulkošana kā «Izsoļu arhīva» PDF.
    // 02.12: serveris atdod saglabāto tulkojumu (AI tikai jauniem tekstiem). Kļūda netraucē PDF: apraksts paliek oriģinālā.
    const auctionTexts = ccVinAuctionTextsToTranslate(finalPayload.ccVinBlock, reportLang);
    if (finalPayload.ccVinBlock && auctionTexts.length > 0) {
      try {
        const res = await fetch("/api/admin/auction-text-translate", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: payload.sessionId, lang: reportLang, texts: auctionTexts }),
        });
        const data = (await res.json().catch(() => null)) as { translations?: Record<string, string> } | null;
        if (res.ok && data?.translations && Object.keys(data.translations).length > 0) {
          finalPayload = { ...finalPayload, ccVinBlock: { ...finalPayload.ccVinBlock, auctionTextTranslations: data.translations } };
        }
      } catch (e) {
        console.warn("[pdf] izsoļu aprakstu tulkojums neizdevās", e instanceof Error ? e.message : e);
      }
    }

    // 22.12 (Nils, ~0,01 €/pasūtījums): dīlera aprīkojuma nosaukumi atskaites valodā; kešs pēc nosaukuma, kļūda = oriģināls.
    if (finalPayload.autoRecordsBlock && !asvOnly && (dealerOnly || (pdfVisibility.auto_records && pdfVisibility.autoRecordsEquipment !== false))) {
      const equipmentTranslations = await fetchEquipmentTranslations({
        sessionId: payload.sessionId,
        lang: reportLang,
        names: dealerEquipmentNames(finalPayload.autoRecordsBlock, wsPersistRef.current.sourceBlocks.csdd.makeModel, reportLang),
      });
      if (equipmentTranslations) {
        finalPayload = { ...finalPayload, autoRecordsBlock: { ...finalPayload.autoRecordsBlock, equipmentTranslations } };
      }
    }

    const html = buildClientReportDocumentHtml({
      payload: finalPayload,
      lang: reportLang,
      portfolio: isolate ? [] : portfolio.map((p) => ({ name: p.name, size: p.size })),
      pdfInsights,
      dateFmt,
      formatBytes,
      listingAnalysisPhotoDataUrls,
      autoRecordsPhotoDataUrls,
      ccVinPhotoDataUrls,
      asvPhotoDataUrls,
      incidentPhotoDataUrls,
      sourceBlockPhotoDataUrls,
      dealerPhotoDataUrls,
      printInk: Boolean(opts?.printInk),
    });

    let translatedHtml = html;
    bumpPdf(72);
    if (reportLang !== "lv") {
      try {
        translatedHtml = await translateClientReportHtmlResidue(
          html,
          payload.sessionId,
          reportLang,
          reportTranslationCacheRef.current,
          (done, total) => bumpPdf(72 + Math.round((done / Math.max(total, 1)) * 24)),
        );
        // 22.12: skaitļi / datumi arī tabulu un etiķešu tulkojumā (serveris jau vienreiz atkārtoja) - tikai brīdinājums.
        const residueFlags = checkTranslatedResidueTexts(reportTranslationCacheRef.current.html?.[reportLang]?.texts, reportLang);
        if (residueFlags.length > 0) {
          const key = `${PDF_TEXT_FACT_FIELD_PREFIX}translation.${reportLang}`;
          setFactCheckByField((prev) => ({
            ...prev,
            [key]: { flags: [...(prev[key]?.flags ?? []), ...residueFlags], appliedFactIds: [], checkedAt: new Date().toISOString() },
          }));
        }
      } catch (e) {
        translationComplete = false;
        alert(
          `Daļa atskaites palika latviski (${adminErrorLv(e, "kļūda")}).`,
        );
      }
      // 04.12: AI atlieku tulkojums var atdot etiķeti ar mazo burtu / garo defisi - tā pati tīrīšana kā LV.
      translatedHtml = applyPdfTextNormalization(translatedHtml);
      // 18.12: EN PDF - decimālpunkts pirms l / kW / kWh visā gatavajā HTML (vāks, izsoļu aprakstu tulkojumi, atlieku tulkojums).
      if (reportLang === "en") translatedHtml = normalizeEnglishLitreDecimals(translatedHtml);
    }

    if (opts?.serverPdf) {
      try {
        preparedReportCheckRef.current = checkPreparedReportHtml({ html: translatedHtml, lang: reportLang, translated: translationComplete });
      } catch (e) {
        // Pārbaude tikai brīdina - PDF no tās nav atkarīgs.
        console.warn("[pre-send] PDF satura pārbaude neizdevās", e instanceof Error ? e.message : e);
      }
    }

    // Viena funkcija visiem PDF nosaukumiem (Nils 25.11): valoda + «Izvilkums» + druka.
    const fileOpts = {
      extract: isIzvilkumsReport(reportPayload),
      print: opts?.printInk === true,
    };
    const printFileTitle = dealerOnly
      ? buildProvinDilerisPdfFilename(payload.vin, reportLang, fileOpts)
      : asvOnly
        ? buildProvinAsvPdfFilename(payload.vin, reportLang, fileOpts)
        : businessBrand
          ? buildProvinBusinessPdfFilename(payload.vin, reportLang, fileOpts)
          : buildProvinAuditPdfFilename(payload.vin, {
              checkoutLine: payload.checkoutLine,
              amountTotalCents: payload.amountTotal,
              lang: reportLang,
              ...fileOpts,
            });
    // Telefonā (Nils 25.11, iPhone): «Ģenerēt PDF» = servera PDF (tas pats, ko sūta klientam), nevis Safari druka
    // (tā pievieno URL/datuma galveni un savu lapas platumu). Ja serveris neizdodas - rezerves ceļš ir druka.
    if (phoneStack && !opts?.serverPdf && phonePre?.window && !phonePre.window.closed) {
      try {
        const r = await renderReportPdfOnServer({ sessionId: payload.sessionId, html: translatedHtml, filename: printFileTitle });
        bumpPdf(100);
        phonePre.navigate(r.downloadUrl);
        phonePreUsed = true;
        return;
      } catch (e) {
        console.warn("[pdf] telefona servera PDF neizdevās, atver drukas skatu", e);
      }
    }
    if (opts?.serverPdf && opts.serverHtmlOnly) {
      try {
        const htmlPathname = await uploadReportHtmlForServerPdf({ sessionId: payload.sessionId, html: translatedHtml });
        bumpPdf(100);
        opts.onServerPdf?.({ pdfPathname: "", htmlPathname, downloadUrl: "", filename: printFileTitle, bytes: 0, ms: 0, fontsReady: false });
      } catch (e) {
        opts.onServerPdf?.(null, `Atskaites HTML neizdevās augšupielādēt: ${adminErrorLv(e, "kļūda")}`);
      }
      return;
    }
    if (opts?.serverPdf) {
      try {
        const r = await renderReportPdfOnServer({ sessionId: payload.sessionId, html: translatedHtml, filename: printFileTitle });
        bumpPdf(100);
        opts.onServerPdf?.(r);
      } catch (e) {
        opts.onServerPdf?.(null, `Servera PDF neizdevās: ${adminErrorLv(e, "kļūda")}`);
      }
      return;
    }
    const opened = openGeneratedHtmlInPreopened(phonePre, translatedHtml, printFileTitle.replace(/\.pdf$/i, ".html"));
    if (opened.window && opened.window === phonePre?.window) phonePreUsed = true;
    if (!opened.opened) {
      alert("Atļauj uznirstošo logu, lai atvērtu druku, vai lejupielādē failu.");
      return;
    }
    const w = opened.window;
    if (w && !w.closed) {
      let printed = false;
      const schedulePrint = () => {
        if (printed || w.closed) return;
        printed = true;
        try {
          w.document.title = printFileTitle;
          w.focus();
          w.print();
        } catch {
          printed = false;
        }
      };
      w.addEventListener("load", () => window.setTimeout(schedulePrint, 450), { once: true });
      window.setTimeout(schedulePrint, 900);
    }
    bumpPdf(100);
    } finally {
      closePhonePre();
      pdfTargetRef.current = 100;
      setPdfJob({ key: pdfJobKey, pct: 100 });
      window.setTimeout(() => {
        pdfBusyRef.current = false;
        setPdfJob((cur) => (cur?.key === pdfJobKey ? null : cur));
      }, 700);
    }
  };

  /** «Signāli ārpus dīlera datiem»: atrastie tipi (aprēķina tikai atverot / pārģenerējot). */
  const detectDealerSignalKinds = useCallback(
    (): DealerSignalsDetection =>
      detectDealerSignalsFull({
        sourceBlocks: blocksDisplaySafe,
        sourceIssues,
        // Nils 01.12 (A5): kartītes jaunākais VIN SCAN (pārlūka importi, fona skenēšana), ne lapas ielādes brīža kopija.
        vinScan: vinScanLive ?? payload.vinScan ?? null,
        vin: payload.vin ?? null,
        autodnaPrecheck:
          autodnaPrecheckLive && normalizeVin(autodnaPrecheckLive.vin) === normalizeVin(payload.vin ?? "") ? autodnaPrecheckLive : null,
      }),
    [blocksDisplaySafe, sourceIssues, vinScanLive, payload.vinScan, payload.vin, autodnaPrecheckLive],
  );
  const detectDealerSignalKindsRef = useRef(detectDealerSignalKinds);
  detectDealerSignalKindsRef.current = detectDealerSignalKinds;
  /**
   * Nils 29.11: signāli PDF pēc noklusējuma ieslēgti un atpazīti automātiski (redaktors nav jāatver);
   * admina labojumi paliek, jauni atrastie tipi pievienojas. Viens avots PDF, priekšskatam, sūtīšanai, faktu pārbaudei.
   */
  const dealerSignalsNow = useCallback(
    (): DealerSignalsState => dealerSignalsEffective(wsPersistRef.current.dealerSignals, detectDealerSignalKindsRef.current()),
    [],
  );
  const dealerSignalsView = useMemo(
    () => dealerSignalsEffective(ws.dealerSignals, detectDealerSignalKinds()),
    [ws.dealerSignals, detectDealerSignalKinds],
  );
  // Saglabā admina labojumu + `known` (tipi, kas tobrīd datos) - lai noņemtie neatgriežas, jaunie nāk klāt.
  const setDealerSignals = useCallback(
    (next: DealerSignalsState) => updateWs({ dealerSignals: dealerSignalsWithKnown(next, detectDealerSignalKindsRef.current()) }),
    [updateWs],
  );

  /** «+ Extra» izvēlne: kurām sadaļām ir dati - visi aizpildītie admin lauki (aprēķina tikai atverot izvēlni). */
  const getDealerExtraItems = useCallback(
    (selected: readonly DealerExtraKey[]): DealerExtraAvailability[] => {
      try {
        return dealerExtraAvailability(
          {
            ...payload,
            ...blocksToLegacyFlatFields(blocksDisplaySafe),
            csddForm: blocksDisplaySafe.csdd,
            autoRecordsBlock: blocksDisplaySafe.auto_records,
            oneautoBlock: blocksDisplaySafe.oneauto,
            ccVinBlock: blocksDisplaySafe.cc_vin,
            asvBlock: blocksDisplaySafe.asv,
            citiAvoti: blocksDisplaySafe.citi_avoti,
            manualVendorBlocks: toPdfManualVendorBlocks(blocksDisplaySafe),
            manualLtabBlock: toPdfLtabManualBlock(blocksDisplaySafe.ltab, { csdd: blocksDisplaySafe.csdd }),
            carfaxBlock: toPdfCarfaxBlock(blocksDisplaySafe.carfax),
            tirgusForm: blocksDisplaySafe.tirgus,
            listingAnalysis: blocksDisplaySafe.listing_analysis,
            pdfVisibility: DEALER_ONLY_PDF_VISIBILITY,
            pdfReportKind: "dealer",
            odometerAnomalyOverrides,
            iriss: ws.iriss,
            apskatesPlāns: ws.apskatesPlāns,
            tehniskoRiskuAnalize: ws.tehniskoRiskuAnalize,
            cenasAtbilstiba: "",
            internalComment: internalCommentDraft,
            mileageComment: mileageCommentDraft,
            incidentPhotoGroups: wsPersistRef.current.incidentPhotoGroups,
            incidentPhotos: wsPersistRef.current.incidentPhotos,
          } as ClientReportPayload,
          selected,
        );
      } catch (e) {
        console.warn("[dealer-extra]", e);
        return [];
      }
    },
    [
      payload,
      blocksDisplaySafe,
      odometerAnomalyOverrides,
      ws.iriss,
      ws.apskatesPlāns,
      ws.tehniskoRiskuAnalize,
      internalCommentDraft,
      mileageCommentDraft,
    ],
  );

  const closeReportPreview = useCallback(() => setReportPreview(null), []);

  /**
   * «Priekšskats»: pilnās atskaites payload (arī dīlera datu pasūtījumam - dīlera payload bez «+ Extra» ir tukšs)
   * -> servera HTML (bez Chromium) iframe logā. Visi pasūtījuma dati: Viss / Nobraukums / Negadījumi.
   */
  const openReportPreview = () => {
    if (pdfBusyRef.current) return;
    setReportPreview({ busy: true, html: null, error: null });
    let called = false;
    void openPrintReport({
      preview: (reportPayload) => {
        called = true;
        void (async () => {
          try {
            const res = await fetch("/api/admin/report-preview", {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ payload: reportPayload }),
            });
            const data = (await res.json().catch(() => ({}))) as { html?: ReportPreviewHtml; error?: string };
            if (!res.ok || !data.html) throw new Error(data.error || `HTTP ${res.status}`);
            setReportPreview((cur) => (cur ? { busy: false, html: data.html!, error: null } : cur));
          } catch (e) {
            setReportPreview((cur) =>
              cur ? { busy: false, html: null, error: `Priekšskats neizdevās (${adminErrorLv(e, "kļūda")}).` } : cur,
            );
          }
        })();
      },
    })
      .catch(() => undefined)
      .then(() => {
        if (!called) setReportPreview((cur) => (cur ? { busy: false, html: null, error: "Priekšskats neizdevās." } : cur));
      });
  };

  const openOemDealerReport = async () => {
    syncWsPersistRefFromState();
    if (orderDraftPersistenceEnabled) {
      await flushWorkspaceServerPatch({ showFlash: false });
    }
    const blocks = mergeSourceBlocksWithDefaults(wsPersistRef.current.sourceBlocks);
    const html = buildOemDealerDocumentHtml({
      vin: payload.vin,
      makeModel: blocks.csdd.makeModel,
      autoRecords: blocks.auto_records,
      oneauto: blocks.oneauto,
      includeEquipment: pdfVisibility.autoRecordsEquipment !== false,
      pdfFields: pdfVisibilityRef.current.fields,
    });
    const printFileTitle = buildOemDealerPdfFilename(payload.vin);
    const opened = openGeneratedHtmlDocument(html, printFileTitle.replace(/\.pdf$/i, ".html"));
    if (!opened.opened) {
      alert("Atļauj uznirstošo logu, lai atvērtu OEM dīlera PDF, vai lejupielādē failu.");
      return;
    }
    const w = opened.window;
    if (!w || w.closed) return;
    let printed = false;
    const schedulePrint = () => {
      if (printed || w.closed) return;
      printed = true;
      try {
        w.document.title = printFileTitle;
        w.focus();
        w.print();
      } catch {
        printed = false;
      }
    };
    w.addEventListener("load", () => window.setTimeout(schedulePrint, 450), { once: true });
    window.setTimeout(schedulePrint, 900);
  };

  const previewBody = previewOpen ? (
    <div
      className={`admin-order-page fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 ${adminDark ? "dark" : ""}`}
      role="dialog"
      aria-modal="true"
      onClick={() => setPreviewOpen(false)}
    >
      <div
        className="max-h-[90vh] w-full max-w-[min(96rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-elevated)] p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-semibold text-[var(--color-apple-text)]">Priekšskats - apkopota informācija</h3>
        <p className="mt-1.5 text-sm leading-snug text-[var(--color-provin-muted)]">
          Secība: <strong className="text-[var(--color-apple-text)]">1)</strong> pielikumu faili,{" "}
          <strong className="text-[var(--color-apple-text)]">2)</strong> piezīmju bloki pēc avota (tabulas tiek saliktas
          automātiski no ielīmētā teksta). Sludinājumu „liekie” teikumi (piem., autorizācijas aicinājumi) tiek izfiltrēti.
          Tukši avotu bloki PDF netiek drukāti.
        </p>

        {(previewAnalysis.vinIssues.length > 0 || previewAnalysis.kmIssues.length > 0) && (
          <div className="mt-4 rounded-xl border border-amber-200/90 bg-amber-50/90 px-3 py-2.5 text-sm text-amber-950">
            <p className="font-semibold text-amber-900">Pārbaudi datus (VIN / nobraukums)</p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
              {[...previewAnalysis.vinIssues, ...previewAnalysis.kmIssues].map((msg, i) => (
                <li key={i}>{msg}</li>
              ))}
            </ul>
          </div>
        )}

        {(previewAnalysis.vins.length > 0 || previewAnalysis.kmByBlock.some((k) => k.kms.length > 0)) && (
          <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2.5 text-xs text-[var(--color-provin-muted)]">
            {previewAnalysis.vins.length > 0 ? (
              <div>
                <span className="font-semibold text-[var(--color-apple-text)]">VIN: </span>
                {previewAnalysis.vins.map((v, i) => (
                  <span key={i}>
                    {i > 0 ? " · " : null}
                    {v.label}: {v.values.join(", ")}
                  </span>
                ))}
              </div>
            ) : null}
            {previewAnalysis.kmByBlock.length > 0 ? (
              <div className={previewAnalysis.vins.length > 0 ? "mt-1.5" : ""}>
                <span className="font-semibold text-[var(--color-apple-text)]">Nobraukuma kandidāti (km): </span>
                {previewAnalysis.kmByBlock.map((k, i) => (
                  <span key={k.label}>
                    {i > 0 ? " · " : null}
                    {k.label}: {k.kms.map((n) => n.toLocaleString("lv-LV")).join(", ")}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        )}

        <ol className="mt-3 list-decimal space-y-3 pl-4 text-sm text-[var(--color-apple-text)]">
          <li>
            <span className="font-medium">Pievienotie PDF / faili</span>
            {portfolio.length === 0 ? (
              <p className="mt-1 text-[var(--color-provin-muted)]">Nav failu.</p>
            ) : (
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[var(--color-provin-muted)]">
                {portfolio.map((p) => (
                  <li key={p.id}>{p.name}</li>
                ))}
              </ul>
            )}
            {pdfScanning ? (
              <p className="mt-2 text-xs text-[var(--color-provin-muted)]">
                PDF analīze (teksta slānis; ja vajag - OCR pirmajām lapām, var aizņemt līdz minūtei)…
              </p>
            ) : null}
            {pdfScanError ? <p className="mt-2 text-xs text-amber-800">{pdfScanError}</p> : null}
            {!pdfScanning && pdfInsights.length > 0 ? (
              <div className="mt-3 space-y-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs">
                <p className="font-medium text-[var(--color-apple-text)]">
                  No PDF automātiski (teksta slānis; skenētiem - OCR uz pārlūku)
                </p>
                <p className="text-[var(--color-provin-muted)]">
                  Atslēgvārdi (negadījumi, atsaukumi, u.c.) un nobraukuma skaitļi. OCR pirmās līdz četrām lapām, ja teksts
                  PDF ir īss. Salīdziniet ar oriģināļiem - tabulas atšķiras.
                </p>
                {mergedKmPoints.length >= 2 ? <KmMergeChart points={mergedKmPoints} /> : null}
                {pdfInsights.map((ins, fi) => (
                  <div
                    key={`${ins.sourceOrdinal}-${fi}`}
                    className="rounded-lg border border-slate-100 bg-white px-2.5 py-2"
                  >
                    <p className="font-medium text-[var(--color-apple-text)]">
                      Pārskats {ins.sourceOrdinal}
                      <span className="block text-[11px] font-normal text-[var(--color-provin-muted)]">
                        {ins.fileName}
                      </span>
                    </p>
                    {ins.ocrPages ? (
                      <p className="mt-0.5 text-[11px] font-medium text-emerald-900">
                        OCR: {ins.ocrPages} lapas - teksts papildināts no attēla (pirmoreiz jāielādē valodu dati no
                        tīkla).
                      </p>
                    ) : null}
                    {ins.highlights.length > 0 ? (
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[var(--color-provin-muted)]">
                        {ins.highlights.map((h) => (
                          <li key={h}>{h}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-[var(--color-provin-muted)]">Nav atrastu brīdinājuma atslēgvārdu.</p>
                    )}
                    {ins.kmSamples.length > 0 ? (
                      <p className="mt-1 text-[var(--color-provin-muted)]">
                        Nobraukuma paraugi: {ins.kmSamples.map((s) => s.km.toLocaleString("lv-LV")).join(", ")}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </li>
          {SOURCE_BLOCK_KEYS.map((key) => (
            <li key={key}>
              <span className="font-medium">{SOURCE_BLOCK_LABELS[key]}</span>
              <PreviewWorkspaceBody
                text={orderSourceBlockPlainText(key, blocksDisplaySafe)}
                variant="default"
              />
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => setPreviewOpen(false)}
            className="rounded-full border border-slate-200 px-4 py-2 text-sm font-medium text-[var(--color-apple-text)] hover:bg-slate-50"
          >
            Aizvērt
          </button>
          <button
            type="button"
            onClick={() => {
              updateWs({ previewConfirmed: true });
              setPreviewOpen(false);
            }}
            className="rounded-full bg-[var(--color-provin-accent)] px-4 py-2 text-sm font-medium text-white hover:opacity-95"
          >
            Apstiprinu - turpināt uz kopsavilkumu
          </button>
        </div>
      </div>
    </div>
  ) : null;

  const portfolioShellClass = `${workspaceSectionShell} min-h-[150px] min-w-0 flex flex-col ${
    narrowPortfolioLayout ? "h-full max-h-[min(88vh,960px)] overflow-y-auto overflow-x-hidden" : ""
  }`;

  const portfolioInlineList =
    portfolio.length > PORTFOLIO_INLINE_VISIBLE_MAX
      ? portfolio.slice(0, PORTFOLIO_INLINE_VISIBLE_MAX)
      : portfolio;
  const portfolioHiddenCount =
    portfolio.length > PORTFOLIO_INLINE_VISIBLE_MAX
      ? portfolio.length - PORTFOLIO_INLINE_VISIBLE_MAX
      : 0;

  const notifyCustomerEmail = payload.customerEmail?.trim() ?? "";
  const canSendNotifyToClient = canNotifyClientOrder(payload, notifyCustomerEmail);
  const notifySendBlockedReason = notifyClientSendBlockedReason(payload, notifyCustomerEmail);

  const walletMarks = parseB2bWalletOrderMarks(payload.notes);
  const partnerReportLang = walletMarks?.reportLang ?? null;
  const b2bClientOrder = isB2bInternationalClientReport({
    notes: payload.notes,
    partnerId: payload.partnerId,
  });
  // 29.12 (Nils): PROVIN Business (arī nopirkts ar Business saiti) - FLASH MAX bez kopsavilkuma un klātienes pēc noklusējuma.
  const flashMaxB2bDefaults = b2bClientOrder || (payload.checkoutLine ?? "").trim().toLowerCase() === "business";
  const pdfLangLock = pdfLangUnlocked ? null : partnerReportLang;
  const clientLangControl = useMemo<AdminClientLangControl>(
    () => ({ decision: clientLangDecision, locked: Boolean(partnerReportLang), busy: clientLangBusy, setLang: setClientLang }),
    [clientLangDecision, partnerReportLang, clientLangBusy, setClientLang],
  );
  const unlockPdfLang = () => {
    if (!partnerReportLang) return;
    if (confirmUnlockB2bReportLang(partnerReportLang)) setPdfLangUnlocked(true);
  };

  const portfolioSection = (
    <section id="admin-order-section-pielikumi" className={portfolioShellClass}>
      <div
        className={`flex gap-1 ${narrowPortfolioLayout ? "flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between" : "flex-wrap items-center justify-between"}`}
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <h2 className={`${workspaceSectionTitle} flex shrink-0 flex-wrap items-baseline gap-x-2 gap-y-0`}>
            <span>1. Pielikumi</span>
            {portfolioPersistFlash ? (
              <span className="text-[10px] font-semibold normal-case tracking-normal text-emerald-700" role="status">
                Saglabāts
              </span>
            ) : null}
            {notifyPhase === "sent" ? (
              <span
                className="inline-flex max-w-[min(100%,18rem)] flex-col gap-0.5 text-[10px] font-semibold normal-case tracking-normal text-emerald-700"
                role="status"
              >
                <span className="inline-flex items-center gap-1">
                  <Check className="h-3 w-3 shrink-0" strokeWidth={2.5} aria-hidden />
                  E-pasts nosūtīts
                </span>
                {notifyLastSentTo ? (
                  <span className="break-all font-normal text-emerald-900/85" title="Faktiskais saņēmējs">
                    → {notifyLastSentTo}
                  </span>
                ) : null}
              </span>
            ) : null}
          </h2>
          {/* 22.11: telefonā pogas pārnesas jaunā rindā, nevis iziet ārpus ekrāna. */}
          {/* 27.11: pogas pārnesas jaunā rindā jebkurā platumā - nekas netiek nogriezts labajā malā. */}
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            {payload.aiAllowed ? (
              <button
                type="button"
                onClick={() => void runPrepareDraft()}
                disabled={prepareDraftBusy || portfolio.every((p) => p.mime !== "application/pdf" && !/\.pdf$/i.test(p.name))}
                className={adminProBtn("neutral")}
                title="Portfeļa PDF → avotu tabulas + komentāru melnraksts"
              >
                {prepareDraftBusy ? (
                  <Loader2 className="h-3 w-3 shrink-0 animate-spin" aria-hidden />
                ) : (
                  <Sparkles className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden />
                )}
                Sagatavot melnrakstu
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => openSendReport()}
              className={adminProBtn("client")}
              title="Atskaites PDF serverī, Skatīt PDF, sūtīšana ar versiju, kopija Dropbox /_PROv/"
            >
              <Send className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden />
              Sūtīt atskaiti
            </button>
            <button
              type="button"
              onClick={openNotifyClientDialog}
              disabled={notifyPhase === "loading"}
              className={adminProBtn("client")}
              title={
                notifySendBlockedReason
                  ? notifySendBlockedReason
                  : isManualNotifyClientOrder(payload)
                    ? "Nosūtīt klientam e-pastu ar portfeļa failiem (manuāls pasūtījums)"
                    : "Nosūtīt klientam e-pastu ar portfeļa failiem un rēķinu"
              }
            >
              <Send className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden />
              Nosūtīt klientam
            </button>
            {isPartnerHighlightAdminOrder({ partnerId: payload.partnerId, notes: payload.notes }) ? (
              <AdminPartnerArchivePdfButton sessionId={payload.sessionId} />
            ) : null}
            {partnerReportLang ? (
              <span
                className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-700"
                title="Partneris pirkumā izvēlējās šo PRO atskaites valodu. PDF ģenerē ar atbilstošo valodas pogu."
              >
                Partnera atskaites valoda: {partnerReportLang.toUpperCase()}
              </span>
            ) : (
              <AdminClientLangChip />
            )}
            <AdminPdfIncludeToggle
              checked={pdfVisibility.portfolio}
              onChange={(next) => onPdfVisibilityChange({ portfolio: next })}
            />
          </div>
        </div>
      </div>
      {/* Klienta saite (22.11): atskaite tīmeklī; e-pastiem vēl nepievieno. */}
      <div className="mt-1.5">
        <AdminClientReportLinkControl sessionId={payload.sessionId} />
      </div>
      {prepareDraftPhase ? (
        <p className="mt-1 text-[10px] leading-snug text-[var(--color-provin-accent)]" role="status">
          {prepareDraftPhase}
        </p>
      ) : null}
      {prepareDraftNotice ? (
        <p className="mt-1 text-[10px] leading-snug text-emerald-800/90" role="status">
          {prepareDraftNotice}
        </p>
      ) : null}
      {prepareDraftErr ? (
        <p className="mt-1 text-[10px] leading-snug text-amber-800/90" role="alert">
          {prepareDraftErr}
        </p>
      ) : null}
      <div
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          portfolioDragDepth.current += 1;
          setPortfolioDropActive(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          portfolioDragDepth.current = Math.max(0, portfolioDragDepth.current - 1);
          if (portfolioDragDepth.current === 0) setPortfolioDropActive(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          portfolioDragDepth.current = 0;
          setPortfolioDropActive(false);
          void onPickFiles(e.dataTransfer.files);
        }}
        onPaste={(e) => {
          const items = e.clipboardData?.items;
          if (!items?.length) return;
          for (let i = 0; i < items.length; i++) {
            const it = items[i];
            if (it?.kind === "file" && it.type.startsWith("image/")) {
              e.preventDefault();
              const f = it.getAsFile();
              if (f) {
                const dt = new DataTransfer();
                dt.items.add(f);
                void onPickFiles(dt.files);
              }
              return;
            }
          }
        }}
        tabIndex={0}
        role="region"
        aria-label="Pielikumu zona"
        className={`mt-1 min-w-0 rounded-lg border border-dashed px-1.5 py-1.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--color-provin-accent)]/35 ${
          portfolioDropActive
            ? "border-[var(--color-provin-accent)] bg-[var(--color-provin-accent-soft)]/35"
            : "border-transparent"
        } ${narrowPortfolioLayout ? "flex flex-col gap-1" : "flex flex-wrap items-center gap-x-3 gap-y-0.5"}`}
      >
        <div className={`flex min-w-0 flex-wrap items-center gap-1 ${narrowPortfolioLayout ? "flex-col items-stretch" : ""}`}>
          <input
            id={fileInputId}
            type="file"
            accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.heic,.heif"
            multiple
            className="sr-only"
            onChange={(e) => {
              /** Kopija masīvā pirms `value` notīrīšanas — citādi to pašu failu nevar izvēlēties atkārtoti. */
              const picked = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (picked.length > 0) void onPickFiles(picked);
            }}
          />
          {/* 02.12 (5): palīgteksti (velc/ielīmē, limiti) tikai pogas title - zona joprojām pieņem vilkšanu un ielīmēšanu. */}
          <label
            htmlFor={fileInputId}
            title={`Arī velc vai ielīmē attēlu. Līdz ${formatBytes(MAX_FILE_BYTES)} / fails · kopā ~${formatBytes(MAX_TOTAL_BYTES)} (${formatBytes(Math.round(portfolioBytes))})`}
            className={`${workspaceToolbarBtn} inline-flex min-w-0 cursor-pointer justify-center ${narrowPortfolioLayout ? "w-full sm:w-auto" : "shrink-0"}`}
          >
            Pievienot failus…
          </label>
        </div>
      </div>
      {fileError ? <p className="mt-1 text-[11px] text-amber-800">{fileError}</p> : null}
      {portfolioUploadNotice ? (
        <p
          className="mt-1 rounded-md border border-emerald-200/90 bg-emerald-50/95 px-2 py-1.5 text-[11px] font-medium leading-snug text-emerald-950"
          role="status"
        >
          {portfolioUploadNotice}
        </p>
      ) : null}
      {portfolio.length > 0 ? (
        <div className="mt-1 min-w-0 flex-1">
          <ul className={`${narrowPortfolioLayout ? "space-y-0" : "space-y-0.5"}`}>
            {portfolioInlineList.map((p) => (
              <AdminSavablePortfolioFileRow
                key={p.id}
                index={portfolio.indexOf(p)}
                file={p}
                formatBytes={formatBytes}
                onRemove={() => removePortfolio(p.id)}
                compact={narrowPortfolioLayout}
              />
            ))}
          </ul>
          {portfolioHiddenCount > 0 ? (
            <button
              type="button"
              className="mt-1 w-full rounded-md border border-dashed border-[var(--color-provin-accent)]/40 bg-white/90 py-1.5 text-center text-[10px] font-semibold text-[var(--color-provin-accent)] shadow-sm transition hover:border-[var(--color-provin-accent)]/60 hover:bg-[var(--color-provin-accent-soft)]/40"
              onClick={() => setPortfolioAllFilesModalOpen(true)}
            >
              + vēl {portfolioHiddenCount}{" "}
              {portfolioHiddenCount === 1 ? "fails" : "faili"}…
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );

  const portfolioAllFilesModalBackdropClose = useModalBackdropClose(() => setPortfolioAllFilesModalOpen(false));
  const portfolioAllFilesModal =
    portfolioAllFilesModalOpen && portfolio.length > 0 ? (
      <div
        className={`admin-order-page fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-3 ${adminDark ? "dark" : ""}`}
        role="presentation"
        {...portfolioAllFilesModalBackdropClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="portfolio-all-files-title"
          className="flex max-h-[min(85dvh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-elevated)] shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--admin-border-subtle)] px-3 py-2">
            <h3
              id="portfolio-all-files-title"
              className="text-sm font-semibold text-[var(--color-apple-text)]"
            >
              Visi faili ({portfolio.length})
            </h3>
            <button
              type="button"
              className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-[var(--color-apple-text)] hover:bg-slate-50"
              onClick={() => setPortfolioAllFilesModalOpen(false)}
            >
              Aizvērt
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
            <ul className="space-y-0.5">
              {portfolio.map((p, i) => (
                <AdminSavablePortfolioFileRow
                  key={p.id}
                  index={i}
                  file={p}
                  formatBytes={formatBytes}
                  onRemove={() => removePortfolio(p.id)}
                  compact
                />
              ))}
            </ul>
          </div>
        </div>
      </div>
    ) : null;

  // Ja portāla mērķa lapā nav (piem. telefonā sakļauta karte "Klients"), sadaļu rāda iekļauti lapā - kā līdz šim.
  const showPortfolioInline = !portfolioPortalDomId || !portfolioPortalEl;
  const showPortfolioPortal = Boolean(portfolioPortalDomId && portfolioPortalEl);

  /** Telefonā bez brīdinājumiem sekcija paliek tukša balta kartīte, tāpēc to tur nerāda. */
  const alertsEmpty =
    provinAlertBanners.length === 0 && provinInfoBanners.length === 0 && manualBanners.length === 0;
  const alertsTools = (
    <>
          <button
            type="button"
            className="inline-flex h-6 items-center rounded-md border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-elevated)] px-2 text-[10px] font-medium text-[var(--color-apple-text)] hover:bg-black/[0.04]"
            aria-pressed={bannerCards.hidden}
            onClick={bannerCards.toggle}
          >
            {bannerCards.hidden ? "Rādīt kartītes" : "Paslēpt kartītes"}
          </button>
          <AdminPdfIncludeToggle
            checked={pdfVisibility.alerts}
            onChange={(next) => onPdfVisibilityChange({ alerts: next })}
          />
    </>
  );
  const alertsToolsOut = Boolean(alertsToolsEl);
  const alertsSection = (
      <section
        id="admin-order-section-bridinajumi"
        className={`admin-alerts-section ${workspaceSectionShell} mb-1.5 ${alertsEmpty ? "max-md:hidden" : ""}`}
        data-tools-out={alertsToolsOut ? "" : undefined}
      >
        {alertsToolsOut ? null : (
          <div className={`flex flex-wrap items-center justify-between gap-2 max-md:hidden ${bannerCards.hidden ? "" : "mb-1.5"}`}>
            {alertsTools}
          </div>
        )}
        <div className={`admin-alerts-body ${bannerCards.hidden ? "" : "space-y-2"}`}>
          <AdminProvinAlertBanners
            banners={provinAlertBanners}
            infoBanners={provinInfoBanners}
            summaryTiles={pdfSummaryTiles}
            pdfInclude={pdfBannerInclude}
            onPdfIncludeChange={patchBannerPdfInclude}
            manualBanners={manualBanners}
            onManualBannersChange={setManualBanners}
            cardsHidden={bannerCards.hidden}
          />
          {bannerCards.hidden ? null : (
            <AdminManualBannersEditor banners={manualBanners} onChange={setManualBanners} />
          )}
        </div>
      </section>
    );

  const showAlertsPortal = Boolean(alertsPortalDomId && alertsPortalEl);

  const vinBar = (payload.vin ?? "").trim();
  const plateBar = (blocksDisplaySafe.csdd.registrationNumber ?? "").trim();
  const listingBarHref =
    payload.listingUrl?.trim() && isValidHttpUrl(payload.listingUrl.trim())
      ? payload.listingUrl.trim()
      : null;
  const whatsappPhoneDigits = normalizeWhatsAppPhoneDigits(payload.customerPhone);

  const whatsappPrefill = whatsappPrefillForOrder({
    checkoutLine: payload.checkoutLine,
    amountTotalCents: payload.amountTotal,
    vin: payload.vin,
  });

  const handleWhatsAppOpen = useCallback(() => {
    if (!whatsappPhoneDigits) {
      showMobileNotice({ text: "Klienta tālrunis nav norādīts - WhatsApp nevar atvērt.", tone: "error" }, 5000);
      return;
    }
    openWhatsAppChat(whatsappPhoneDigits, whatsappPrefill);
  }, [showMobileNotice, whatsappPhoneDigits, whatsappPrefill]);

  /** Telefona izvēlne: maksas avota īstā poga ir sakļautā blokā - atveram to un spiežam to pašu pogu. */
  const runMobilePaidLoad = useCallback(
    async (key: keyof typeof ADMIN_MOBILE_PAID_SOURCE_BLOCK, label: string) => {
      const find = () =>
        document.querySelector<HTMLButtonElement>(`.admin-paid-load[data-admin-paid="${key}"]`);
      const blockId = ADMIN_MOBILE_PAID_SOURCE_BLOCK[key];
      requestOpenAdminBlock(blockId);
      let btn = find();
      for (let i = 0; !btn && i < 40; i += 1) {
        await new Promise((r) => window.setTimeout(r, 100));
        btn = find();
      }
      document.querySelector(`[data-admin-block="${blockId}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      if (!btn) {
        showMobileNotice({ text: `${label}: šim pasūtījumam ielāde nav pieejama.`, tone: "error" }, 6000);
        return;
      }
      if (btn.disabled) {
        showMobileNotice({ text: `${label}: ielāde šobrīd nav iespējama (nav VIN, jau ielādē vai nav tiesību).`, tone: "error" }, 6000);
        return;
      }
      btn.click();
      showMobileNotice({ text: `${label}: ielāde sākta. Rezultāts parādīsies blokā.`, tone: "info" }, 6000);
    },
    [showMobileNotice],
  );

  /* ---- "Sūtīt atskaiti" (2. posms, Nils 17.11): PDF serverī, versijas, Dropbox, «Izpildīts» ---- */
  const [sendReportOpen, setSendReportOpen] = useState(false);
  const sendReportDefaultKind: SendReportKind = isDealerHighlightAdminOrder({
    checkoutLine: payload.checkoutLine,
    amountTotalCents: payload.amountTotal,
  })
    ? "dealer"
    : auditSendOrderKind({ partner: b2bClientOrder, checkoutLine: payload.checkoutLine });
  /**
   * Jaunā AUDITS sūtīšanas forma (Nils 27.11, makets «A A A»): AUDITS un BUSINESS pasūtījumos.
   * Dīlera dati, MINI un ASV vēsture - vecais logs; «Vecā forma» saite jaunajā formā 2 nedēļas.
   */
  const [auditSendOpen, setAuditSendOpen] = useState(false);
  const auditSendFormEligible =
    sendReportDefaultKind !== "dealer" &&
    !isMiniHighlightAdminOrder({ checkoutLine: payload.checkoutLine, amountTotalCents: payload.amountTotal });
  const auditSendRecipientRole: SendReportRecipientRole = isPartnerHighlightAdminOrder({
    partnerId: payload.partnerId,
    notes: payload.notes,
  })
    ? "partner"
    : "client";
  const auditSendB2b = isAuditSendB2b({
    notes: payload.notes,
    partnerId: payload.partnerId,
    isDemo: payload.isDemo,
    recipientRole: auditSendRecipientRole,
  });
  const openSendReport = () => {
    if (auditSendFormEligible) setAuditSendOpen(true);
    else setSendReportOpen(true);
  };

  /**
   * Dīlera «Signāli» (Nils 27.11): dīlera -> AUDITS piedāvājumu izveido (vai atkārtoti izmanto) TIKAI sūtot klientam.
   * Neizdodas / jau apmaksāts -> `null` (PDF paliek ar AUDITS saiti pēc VIN).
   */
  const openDealerSignalsOfferLink = async (lang: ClientReportLang): Promise<DealerSignalsAuditLink | null> => {
    try {
      const res = await fetch("/api/admin/order-upsell", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: payload.sessionId, kind: "dealer_to_audit" }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; chargeCents?: number };
      const link = dealerSignalsAuditLinkFromOffer(res.ok ? data : null, {
        vin: payload.vin,
        lang,
        nowMs: Date.now(),
        bfWindow: isWithinBlackFridayWindow,
        bfChargeCents: BF_DEALER_TO_AUDIT_CHARGE_CENTS,
      });
      return link.offer ? link : null;
    } catch {
      return null;
    }
  };

  /** Servera stāvoklis, kas redzēts pēc PDF sagatavošanas (atgriežoties cilnē, piem. pēc «Skatīt PDF»). */
  const [serverReportSeen, setServerReportSeen] = useState<ServerReportState | null>(null);
  const sendDialogOpen = sendReportOpen || auditSendOpen;
  useEffect(() => {
    if (!sendDialogOpen || !orderDraftPersistenceEnabled) return;
    const onFocus = () => {
      void fetchServerReportState(payload.sessionId)
        .then(setServerReportSeen)
        .catch(() => undefined);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [sendDialogOpen, orderDraftPersistenceEnabled, payload.sessionId]);

  /**
   * Pārbaude pirms sūtīšanas (22.12): «gatavs / nav gatavs» ar iemesliem abos sūtīšanas logos. Tikai brīdina -
   * neko nebloķē un nemaina; ja pati pārbaude neizdodas, logs rāda kritiskās pretrunas kā līdz šim.
   */
  const checkPreSend = useCallback<PreSendChecker>(
    ({ kind, lang, prepared }) => {
      try {
        const isolatedKind = kind === "dealer" || kind === "asv";
        const cur = { ...ws, sourceBlocks: mergeSourceBlocksWithDefaults(ws.sourceBlocks) };
        const manualWithoutProduct = isManualNotifyClientOrder(payload) && !(payload.checkoutLine ?? "").trim() && !b2bClientOrder;
        const basis = prepared?.basis ?? null;
        return preSendCheck({
          kind,
          lang,
          orderKind: manualWithoutProduct ? null : sendReportDefaultKind,
          b2b: b2bClientOrder,
          mini: isMiniPdfVisibilityOrder({ checkoutLine: payload.checkoutLine, amountTotalCents: payload.amountTotal }),
          // B2B diskrētajā režīmā noklusējums ir LV (Nils 30.11) - salīdzina tikai ar partnera fiksēto valodu.
          // Bez vietnes valodas (manuāls pasūtījums) LV ir tikai noklusējums, ne zināma klienta valoda.
          clientLang:
            partnerReportLang ??
            (auditSendB2b || (clientLangDecision.source === "site" && !payload.locale) ? null : clientLangDecision.lang),
          visibility: pdfVisibility,
          texts: {
            tehniskoRiskuAnalize: cur.tehniskoRiskuAnalize,
            iriss: cur.iriss,
            apskatesPlāns: cur.apskatesPlāns,
            mileageComment: mileageCommentDraft,
            incidentsComment: internalCommentDraft,
            sourceBlocks: cur.sourceBlocks,
          },
          prePdf: prePdfCheckBaseRef.current(cur, { dealerOnly: kind === "dealer", asvOnly: kind === "asv" }),
          extraFields: collectPdfExtraFactCheckFields({
            manualBanners: isolatedKind ? [] : manualBanners,
            dealerSignals: kind === "dealer" ? dealerSignalsView : null,
          }),
          sourceIssues,
          // Tulkojuma karodziņi - tikai sūtāmajai valodai; pārējie lauki dīlera / ASV PDF nav.
          factFlags: Object.entries(factCheckByField).flatMap(([field, r]) => {
            const translation = field.startsWith(`${PDF_TEXT_FACT_FIELD_PREFIX}translation.`);
            if (translation) return field.endsWith(`.${lang}`) ? r.flags : [];
            return isolatedKind || field === "sources_comparison" ? [] : r.flags;
          }),
          applyFeedback: (flags) => applyFeedbackToFactFlags(flags, feedbackOpts),
          dismissed: factCheckDismissed,
          pdf: prepared
            ? {
                basis,
                current: basis && serverReportSeen && serverReportSeen.revision >= basis.revision ? serverReportSeen : null,
                check: prepared.check ?? null,
              }
            : null,
        });
      } catch (e) {
        console.warn("[pre-send] pārbaude neizdevās", e instanceof Error ? e.message : e);
        return null;
      }
    },
    [
      ws,
      payload,
      b2bClientOrder,
      auditSendB2b,
      sendReportDefaultKind,
      partnerReportLang,
      clientLangDecision,
      pdfVisibility,
      mileageCommentDraft,
      internalCommentDraft,
      manualBanners,
      dealerSignalsView,
      sourceIssues,
      factCheckByField,
      feedbackOpts,
      factCheckDismissed,
      serverReportSeen,
    ],
  );

  /**
   * Sūtāmo PDF veido šī cilne - tāpēc vispirms saglabā tās izmaiņas un salīdzina ar serveri. Ja serverī ir jaunāki
   * dati (cits pārlūks, API / aģents), PDF neveido: logs rāda paziņojumu ar «Atsvaidzini».
   */
  const requireFreshTabForReport = async (): Promise<ReportBasis | null> => {
    if (!orderDraftPersistenceEnabled) return null;
    const merges = serverMergeCountRef.current;
    await flushOrderEdits?.();
    await flushWorkspaceServerPatch({ showFlash: false });
    const server = await fetchServerReportState(payload.sessionId);
    assertTabFreshForReport(server, {
      revision: workspaceRevisionRef.current,
      mergedDuringFlush: serverMergeCountRef.current !== merges,
      orderEditsNewer: (edits) => serverOrderEditsNewer?.(edits) ?? false,
    });
    return reportBasisFromServer(server);
  };

  /** Jau sagatavots PDF: vai kopš tā pasūtījums nav mainījies (šajā cilnē vai citur). */
  const requireFreshPreparedReport = async (prepared: SendReportPrepared): Promise<void> => {
    if (!orderDraftPersistenceEnabled || !prepared.basis) return;
    await flushOrderEdits?.();
    await flushWorkspaceServerPatch({ showFlash: false });
    assertPreparedReportFresh(prepared.basis, await fetchServerReportState(payload.sessionId));
  };

  /** «Atsvaidzini»: servera versija + šīs cilnes nesaglabātie labojumi (nekas netiek izmests). */
  const refreshOrderFromServer = async (): Promise<boolean> => {
    workspaceRevisionConflictRef.current = false;
    const [edits, merged] = await Promise.all([
      pullServerOrderEdits?.() ?? Promise.resolve(true),
      autoMergeAfterConflictRef.current("send_refresh"),
    ]);
    if (!merged) workspaceRevisionConflictRef.current = workspaceRevisionConflict !== null;
    return edits && merged;
  };

  const prepareSendReportPdf = async (
    kind: SendReportKind,
    lang: ClientReportLang,
    prepOpts?: {
      /** Sūtīšanas brīdis: ja dīlera PDF ir «Signāli» - vispirms piedāvājums, PDF ar tā saiti. */
      forSend?: boolean;
      skipFactCheck?: boolean;
      /** Fona sūtīšana: tikai HTML (PDF veido serveris fona darbā). */
      htmlOnly?: boolean;
    },
  ): Promise<SendReportPrepared> => {
    if (pdfBusyRef.current) throw new Error("PDF jau tiek veidots - pagaidi.");
    const startBasis = await requireFreshTabForReport();
    reportBasisAfterOwnSaveRef.current = null;
    const mergesAtStart = serverMergeCountRef.current;
    let offerLink: DealerSignalsAuditLink | null = null;
    if (prepOpts?.forSend && kind === "dealer" && dealerSignalsSectionOn(dealerSignalsNow())) {
      // Neizdevās / jau apmaksāts: AUDITS ar VIN, `offer: false` - sūtīšana atkārtoti nemēģina.
      offerLink = (await openDealerSignalsOfferLink(lang)) ?? {
        url: dealerSignalsFallbackAuditUrl(payload.vin, lang),
        offer: false,
      };
    }
    return new Promise((resolve, reject) => {
      if (pdfBusyRef.current) {
        reject(new Error("PDF jau tiek veidots - pagaidi."));
        return;
      }
      let settled = false;
      dealerSignalsPdfLinkRef.current = null;
      preparedReportCheckRef.current = null;
      setServerReportSeen(null);
      const opts = {
        dealerOnly: kind === "dealer",
        asvOnly: kind === "asv",
        businessBrand: kind === "business",
        lang,
        serverPdf: true,
        ...(prepOpts?.htmlOnly ? { serverHtmlOnly: true } : {}),
        ...(offerLink ? { dealerSignalsAuditLink: offerLink } : {}),
        ...(prepOpts?.skipFactCheck ? { skipFactCheck: true } : {}),
        onServerPdf: (r: ServerReportPdfResult | null, err?: string) => {
          settled = true;
          if (serverMergeCountRef.current !== mergesAtStart) reject(new StaleReportError());
          else if (r) {
            const ownSave = reportBasisAfterOwnSaveRef.current;
            // Tikai paša tulkojuma saglabāšana: pasūtījuma lauki tiem jābūt tādiem kā sākumā.
            const basis = startBasis && ownSave && ownSave.edits === startBasis.edits ? ownSave : startBasis;
            resolve({
              ...(basis ? { basis } : {}),
              ...(preparedReportCheckRef.current ? { check: preparedReportCheckRef.current } : {}),
              pdfPathname: r.pdfPathname,
              downloadUrl: r.downloadUrl,
              filename: r.filename,
              bytes: r.bytes,
              ...(r.htmlPathname ? { htmlPathname: r.htmlPathname } : {}),
              ...(kind === "dealer" && dealerSignalsPdfLinkRef.current
                ? { dealerSignalsAuditLink: dealerSignalsPdfLinkRef.current }
                : {}),
            });
          } else reject(new Error(err || "PDF netika izveidots."));
        },
      };
      void openPrintReport(opts)
        .then(() => {
          // Faktu pārbaudes logs: rezultāts nāks pēc «Turpināt tik un tā» vai «Atpakaļ».
          if (!settled && pendingPrintOptsRef.current !== opts) reject(new Error("PDF netika izveidots."));
        })
        .catch((e: unknown) => {
          if (!settled) reject(e instanceof Error ? e : new Error("PDF netika izveidots."));
        });
    });
  };

  /**
   * Sūtīšanas brīdis: dīlera PDF ar «Signāli», kas veidots bez piedāvājuma saites («Sūtīt atskaiti» logs
   * PDF sagatavo pirms sūtīšanas) -> izveido piedāvājumu un pārveido to pašu PDF ar tā saiti.
   */
  const ensureDealerSignalsOfferPdf = async (
    prepared: SendReportPrepared,
    lang: ClientReportLang,
  ): Promise<SendReportPrepared> => {
    if (!dealerSignalsPdfNeedsOffer(prepared.dealerSignalsAuditLink)) return prepared;
    return prepareSendReportPdf("dealer", lang, { forSend: true, skipFactCheck: true });
  };

  /** Pielikumi e-pastam: portfeļa faili + loga papildu faili (tikai atļautie veidi). */
  const collectSendReportUploads = async (attachmentIds: string[], extraFiles?: File[]): Promise<NotifyPortfolioUploadItem[]> => {
    const uploads: NotifyPortfolioUploadItem[] = [];
    for (const p of portfolio.filter((x) => attachmentIds.includes(x.id))) {
      const blob = await fetch(p.blobUrl).then((r) => r.blob());
      const mime = fileMimeForPortfolio(p, blob);
      if (!NOTIFY_ALLOWED_MIME.has(mime)) throw new Error(`Neatbalstīts faila veids: «${p.name}». Atļauti PDF un JPEG/PNG/WEBP/GIF.`);
      uploads.push({ buffer: await blob.arrayBuffer(), name: p.name, mime, lastModified: Date.now() });
    }
    for (const f of extraFiles ?? []) {
      const mime = dealerExtraFileMime(f.name, f.type);
      if (!mime) throw new Error(`Neatbalstīts faila veids: «${f.name}».`);
      uploads.push({ buffer: await f.arrayBuffer(), name: f.name, mime, lastModified: f.lastModified });
    }
    return uploads;
  };

  /**
   * «Sūtīt» fonā (Nils 02.12): PDF + e-pastu dara serveris, pasūtījumu var aizvērt; statuss - stūrī jebkurā admin lapā.
   * Pārlūkā paliek tikai HTML izveide un failu augšupielāde (sekundes). `null` - fona darbi nav pieejami,
   * izsaucējs izmanto veco (sinhrono) ceļu; līdz tam nekas nav augšupielādēts un nekas nav sūtīts.
   */
  const sendReportInBackground = async (input: {
    kind: SendReportKind;
    lang: ClientReportLang;
    /** Jau izveidots servera PDF (admins to atvēra); citādi PDF veido fona darbs. */
    prepared: SendReportPrepared | null;
    attachmentIds: string[];
    extraFiles?: File[];
    markComplete: boolean;
    saveDropbox: boolean;
    customSubject: string;
    customText: string;
    dealerSend?: { situation: string; offer: boolean; review: boolean; signals?: readonly EmailSignalRow[] };
    auditSend?: AuditSendInput["auditSend"];
    confirmRecipientOverride?: boolean;
    /** Tas pats saturs nesen jau nosūtīts - admins apstiprināja vēlreiz. */
    allowRepeat?: boolean;
  }): Promise<{ job: BgJobView; existing: boolean } | null> => {
    if (!canNotifyClientOrder(payload, payload.customerEmail)) throw new Error(notifyClientBlockedMessage(payload));
    const email = (payload.customerEmail ?? "").trim();
    if (!email || !isValidOrderEmail(email)) throw new Error("Nepieciešams derīgs klienta e-pasts (sadaļā «Klienta dati»).");
    const attachmentNames = [
      ...portfolio.filter((x) => input.attachmentIds.includes(x.id)).map((x) => x.name),
      ...(input.extraFiles ?? []).map((f) => f.name),
    ];
    const content = {
      customerEmail: email,
      customSubject: input.customSubject,
      customText: input.customText,
      lang: input.lang,
      ...(input.dealerSend ? { dealerSend: input.dealerSend } : {}),
      ...(input.auditSend ? { auditSend: input.auditSend } : {}),
      attachmentNames,
      ...(input.confirmRecipientOverride ? { confirmRecipientOverride: true } : {}),
    };
    let pre: Awaited<ReturnType<typeof preflightReportSendJob>>;
    try {
      pre = await preflightReportSendJob({ sessionId: payload.sessionId, content, allowRepeat: input.allowRepeat === true });
    } catch (e) {
      if (e instanceof BgJobsUnavailableError) return null;
      throw e;
    }
    if (pre.existing) {
      trackBgJob({ sessionId: pre.existing.sessionId, id: pre.existing.id });
      return { job: pre.existing, existing: true };
    }
    let prepared = input.prepared;
    if (prepared) await requireFreshPreparedReport(prepared);
    // Dīlera «Signāli»: piedāvājuma saite top tikai sūtot - PDF bez tās neder.
    if (prepared && dealerSignalsPdfNeedsOffer(prepared.dealerSignalsAuditLink)) prepared = null;
    if (!prepared) {
      prepared = await prepareSendReportPdf(input.kind, input.lang, {
        htmlOnly: true,
        ...(input.kind === "dealer" ? { forSend: true, ...(input.prepared ? { skipFactCheck: true } : {}) } : {}),
      });
    }
    const uploads = await collectSendReportUploads(input.attachmentIds, input.extraFiles);
    const notify = await buildNotifyReportReadyBody({
      sessionId: payload.sessionId,
      customerEmail: email,
      uploads,
      includeGoogleReview: false,
      lang: input.lang,
      markComplete: input.markComplete,
      saveDropbox: input.saveDropbox,
      ...(input.confirmRecipientOverride ? { confirmRecipientOverride: true } : {}),
      customSubject: input.customSubject,
      customText: input.customText,
      ...(input.dealerSend ? { dealerSend: input.dealerSend } : {}),
      ...(input.auditSend ? { auditSend: input.auditSend } : {}),
    });
    const car = (blocksDisplaySafe.csdd.makeModel ?? "").trim();
    return createReportSendJob({
      sessionId: payload.sessionId,
      label: [car, (payload.vin ?? "").trim()].filter(Boolean).join(" · ") || payload.sessionId,
      input: {
        ...(prepared.htmlPathname ? { htmlPathname: prepared.htmlPathname } : { pdfPathname: prepared.pdfPathname }),
        filename: prepared.filename,
        notify,
      },
      allowRepeat: input.allowRepeat === true,
    });
  };

  const sendPreparedReport = async (input: {
    prepared: SendReportPrepared;
    lang: ClientReportLang;
    attachmentIds: string[];
    includeGoogleReview: boolean;
    markComplete: boolean;
    saveDropbox: boolean;
    confirmRecipientOverride?: boolean;
    /** Dīlera «Sūtīt klientam» logs: admina rediģēts temats + teksts. */
    customSubject?: string;
    customText?: string;
    dealerSend?: { situation: string; offer: boolean; review: boolean; signals?: readonly EmailSignalRow[] };
    /** Dīlera «Sūtīt klientam»: papildu faili/bildes no loga (jau pārbaudīti logā). */
    extraFiles?: File[];
    /** AUDITS «Sūtīt atskaiti» (jaunā forma): situācija, B2B diskrēts, konsultācijas bloks + žurnāls. */
    auditSend?: AuditSendInput["auditSend"];
  }): Promise<SendReportResult> => {
    if (!canNotifyClientOrder(payload, payload.customerEmail)) throw new Error(notifyClientBlockedMessage(payload));
    const email = (payload.customerEmail ?? "").trim();
    if (!email || !isValidOrderEmail(email)) throw new Error("Nepieciešams derīgs klienta e-pasts (sadaļā «Klienta dati»).");
    await requireFreshPreparedReport(input.prepared);
    // Dīlera «Signāli»: sūtītajā PDF jābūt piedāvājuma saitei (piedāvājums top tikai tagad).
    const prepared = await ensureDealerSignalsOfferPdf(input.prepared, input.lang);
    const uploads = await collectSendReportUploads(input.attachmentIds, input.extraFiles);
    const { res, data } = await postNotifyReportReadyViaBlob({
      sessionId: payload.sessionId,
      customerEmail: email,
      uploads,
      includeGoogleReview: input.includeGoogleReview,
      lang: input.lang,
      serverPdfPathname: prepared.pdfPathname,
      markComplete: input.markComplete,
      saveDropbox: input.saveDropbox,
      ...(input.confirmRecipientOverride ? { confirmRecipientOverride: true } : {}),
      ...(input.customSubject && input.customText
        ? { customSubject: input.customSubject, customText: input.customText }
        : {}),
      ...(input.dealerSend ? { dealerSend: input.dealerSend } : {}),
      ...(input.auditSend ? { auditSend: input.auditSend } : {}),
    });
    if (!res.ok) {
      if (res.status === 409 && data.error === "recipient_mismatch") {
        throw new ReportRecipientMismatchError(
          typeof data.message === "string" ? data.message : "Saņēmējs atšķiras no pasūtījumā saglabātā.",
          typeof data.stored === "string" ? data.stored : "",
          typeof data.requested === "string" ? data.requested : "",
        );
      }
      const msg = [data.message, data.detail].filter((x) => typeof x === "string" && x).join(" - ");
      throw new Error(msg || (typeof data.error === "string" ? data.error : "Neizdevās nosūtīt"));
    }
    const ss = (data.serverSend ?? {}) as Partial<SendReportResult>;
    return {
      sentTo: typeof data.sentTo === "string" ? data.sentTo : email,
      version: typeof ss.version === "number" ? ss.version : 1,
      ...(typeof ss.dropboxPath === "string" ? { dropboxPath: ss.dropboxPath } : {}),
      ...(typeof ss.dropboxError === "string" ? { dropboxError: ss.dropboxError } : {}),
      completedAt: typeof ss.completedAt === "string" ? ss.completedAt : null,
      ...(data.dealerMarks && typeof data.dealerMarks === "object"
        ? { dealerMarks: parseOrderClientMarks(data.dealerMarks) }
        : {}),
    };
  };

  /**
   * VIN SCAN avotu josla. 27.11 (Nils): «jābūt visur» - datorā virs jebkuras cilnes satura (nav sticky),
   * telefonā (visas sadaļas vienā lapā) vienreiz Pārskata vietā. Viena kartīte skatā - bez dublikātiem.
   */
  const vinScanCard = (
    <AdminOrderVinScanCard
      sessionId={payload.sessionId}
      vin={payload.vin ?? ""}
      listingUrl={payload.listingUrl ?? ""}
      // Pārslēdzot cilni kartīte uzstādās no jauna - jaunākais ieraksts, ne lapas ielādes kopija.
      initial={vinScanLive ?? payload.vinScan ?? null}
      kfz={vinScanKfz}
      onRecordChange={setVinScanLive}
      // Nils 29.11: pārslēdzot avota cilni (datorā) vai sadaļu (telefonā), izvērstais VIN SCAN saraksts aizveras.
      activeSourceKey={phoneStack ? `m:${mobileSection}` : `w:${wizardStep}`}
      onImportAuction={async (scan) => {
        const applied = applyVinScanAuctionsToCcVin(wsPersistRef.current.sourceBlocks.cc_vin, scan.indicators);
        updateSourceBlock("cc_vin", applied.block);
        const plans = collectVinScanAuctionPhotoGroups(scan.indicators);
        if (!plans.some((plan) => plan.urls.length > 0)) {
          return { failed: 0 };
        }
        // 02.12 (Nils): bildes ielādē fonā serverī un ieraksta galerijā - drīkst pārslēgt lapu.
        try {
          const bg = await runOrderTaskJob(
            {
              type: VIN_SCAN_PHOTOS_JOB_TYPE,
              sessionId: payload.sessionId,
              input: { groups: plans.map((plan) => ({ title: plan.title, urls: plan.urls })) },
            },
            { isAlive: () => workspaceMountedRef.current },
          );
          if (bg !== "unavailable") {
            const failed = bg.job?.status === "done" && typeof bg.job.result?.failed === "number" ? bg.job.result.failed : 0;
            if (bg.job?.status === "error") return { failed: plans.reduce((n, plan) => n + plan.urls.length, 0) };
            return { failed };
          }
        } catch {
          /* vecais ceļš */
        }
        try {
          const res = await fetch("/api/admin/order-vin-scan-photos", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sessionId: payload.sessionId,
              groups: plans.map((plan) => ({ title: plan.title, urls: plan.urls })),
            }),
          });
          if (!res.ok) return { failed: plans.reduce((n, plan) => n + plan.urls.length, 0) };
          const json = (await res.json()) as {
            groups?: Array<{
              title?: string;
              photos?: Array<{ id?: string; sourceUrl?: string; contentHash?: string }>;
              failedUrls?: string[];
            }>;
            failed?: number;
            failedUrls?: string[];
          };
          const incoming = (json.groups ?? [])
            .map((group) => ({
              title: group.title?.trim() || "VIN SCAN",
              photos: (group.photos ?? [])
                .filter((p): p is { id: string; sourceUrl?: string; contentHash?: string } =>
                  Boolean(p.id),
                )
                .map((p) => ({
                  id: p.id,
                  ...(p.sourceUrl ? { sourceUrl: p.sourceUrl } : {}),
                  ...(p.contentHash ? { contentHash: p.contentHash } : {}),
                })),
            }))
            .filter((group) => group.photos.length > 0);
          if (incoming.length > 0) {
            const current = wsPersistRef.current.sourceBlocks.cc_vin;
            await commitCcVinPhotoGroupsStructural(
              mergeImportedPhotoGroups(current.photoGroups ?? [], incoming, makeCcVinPhotoGroupId),
            );
          }
          return { failed: json.failed ?? json.failedUrls?.length ?? 0 };
        } catch {
          return { failed: plans.reduce((n, plan) => n + plan.urls.length, 0) };
        }
      }}
      onImportCsdd={(scan) => {
        const row = scan.indicators.find((item) => item.id === "csdd");
        if (!row) return;
        updateSourceBlock("csdd", applyVinScanCsddToBlock(wsPersistRef.current.sourceBlocks.csdd, row));
      }}
      onImportListing={(scan) => {
        const row = scan.indicators.find((item) => item.id === "listing_history");
        if (!row) return;
        updateSourceBlock(
          "listing_analysis",
          applyVinScanListingToBlock(wsPersistRef.current.sourceBlocks.listing_analysis, row),
        );
      }}
    />
  );

  /** Dīlera atmaksa: Stripe cs_* vai B2B manuālais VIN (kredīts / maks). */
  const dealerCanRefund =
    payload.sessionId.startsWith("cs_") ||
    (payload.sessionId.startsWith("manual_order_") && (payload.notes ?? "").includes("partner_id="));
  const dealerWalletRefund = (payload.notes ?? "").includes("wallet_txn=");
  const isDealerOrderForMobilePanel =
    isDealerHighlightAdminOrder({ checkoutLine: payload.checkoutLine, amountTotalCents: payload.amountTotal }) ||
    isDealerDataAutoFetchOrder({ checkoutLine: payload.checkoutLine, amountTotalCents: payload.amountTotal });

  /**
   * Pēc «Sūtīt klientam» (dīlera dati ar PDF) - vispirms saglabā melnrakstu (#1216: nekas nepazūd),
   * tad atgriežas uz pasūtījumu sarakstu ar īsu apstiprinājumu. Ja saglabāšana neizdodas - paliek šeit.
   */
  const returnToOrdersAfterDealerSend = async (opts: { background?: boolean } = {}): Promise<string | null> => {
    syncWsPersistRefFromState();
    if (orderDraftPersistenceEnabled) {
      const saved = await flushWorkspaceServerPatch({ showFlash: false });
      if (!saved) {
        return opts.background
          ? "Sūta fonā, bet melnraksts nav saglabāts - paliec pasūtījumā un nospied «Saglabāt»."
          : "Nosūtīts, bet melnraksts nav saglabāts - paliec pasūtījumā un nospied «Saglabāt».";
      }
    }
    writeOrdersListFlash(dealerSentFlashText(payload.vin, opts));
    router.push(ADMIN_ORDERS_LIST_HREF);
    return null;
  };

  /** AUDITS forma pēc nosūtīšanas «Aizvērt»: tāpat kā dīlera logs - saglabā melnrakstu un atgriežas sarakstā. */
  const returnToOrdersAfterAuditSend = async (opts: { background?: boolean } = {}) => {
    setAuditSendOpen(false);
    syncWsPersistRefFromState();
    if (orderDraftPersistenceEnabled) {
      const saved = await flushWorkspaceServerPatch({ showFlash: false });
      if (!saved) {
        window.alert(
          `${opts.background ? "Sūta fonā" : "Nosūtīts"}, bet melnraksts nav saglabāts - paliec pasūtījumā un nospied «Saglabāt».`,
        );
        return;
      }
    }
    writeOrdersListFlash(dealerSentFlashText(payload.vin, opts));
    router.push(ADMIN_ORDERS_LIST_HREF);
  };

  /** Dīlera bloks «Sūtīt klientam»: tas pats servera PDF un sūtīšanas ceļš kā «Sūtīt atskaiti». */
  const dealerSendBridge: DealerSendBridge = {
    onDealerDataSent: (info) => returnToOrdersAfterDealerSend({ background: info.background === true }),
    customerPhoneDigits: whatsappPhoneDigits ?? null,
    paidCents: typeof payload.amountTotal === "number" ? payload.amountTotal : null,
    orderCreatedUnix: payload.created,
    dealerSignalsOn: dealerSignalsSectionOn(dealerSignalsView),
    dealerSignals: dealerSignalsView,
    prepareDealerPdf: (lang, o) => prepareSendReportPdf("dealer", lang, o?.forSend ? { forSend: true } : undefined),
    refreshOrder: refreshOrderFromServer,
    sendDealerReportBackground: ({ lang, subject, text, dealerSend, extraFiles, confirmRecipientOverride, allowRepeat }) =>
      sendReportInBackground({
        kind: "dealer",
        lang,
        prepared: null,
        attachmentIds: [],
        ...(extraFiles && extraFiles.length > 0 ? { extraFiles } : {}),
        markComplete: true,
        saveDropbox: true,
        customSubject: subject,
        customText: text,
        ...(dealerSend ? { dealerSend } : {}),
        ...(confirmRecipientOverride ? { confirmRecipientOverride: true } : {}),
        ...(allowRepeat ? { allowRepeat: true } : {}),
      }),
    sendDealerReport: async ({ prepared, lang, subject, text, dealerSend, extraFiles }) => {
      const run = (confirmRecipientOverride: boolean) =>
        sendPreparedReport({
          prepared,
          lang,
          attachmentIds: [],
          ...(extraFiles && extraFiles.length > 0 ? { extraFiles } : {}),
          includeGoogleReview: false,
          markComplete: true,
          saveDropbox: true,
          customSubject: subject,
          customText: text,
          dealerSend,
          ...(confirmRecipientOverride ? { confirmRecipientOverride: true } : {}),
        });
      try {
        return await run(false);
      } catch (e) {
        if (e instanceof ReportRecipientMismatchError && window.confirm(`${e.message}\n\nSūtīt uz ${e.requested}?`)) {
          return await run(true);
        }
        throw e;
      }
    },
  };

  const sendReportWhatsappHref = whatsappPhoneDigits
    ? `https://wa.me/${whatsappPhoneDigits}?text=${encodeURIComponent(
        `Labdien! PROVIN atskaite${payload.vin ? ` (${payload.vin})` : ""} ir nosūtīta uz Jūsu e-pastu.`,
      )}`
    : null;

  /* ---- Telefons (22.11 makets v2): galvenes virsraksts, «Saglabāt», «Sūtīt» un «Vairāk» lapa ---- */
  const mobileOrderTitle =
    (blocksDisplaySafe.csdd.makeModel ?? "").trim() || payload.customerName?.trim() || "Pasūtījums";
  const saveWorkspaceNow = () => {
    setWorkspaceSaveBusy(true);
    void persistWorkspaceSnapshot().finally(() => setWorkspaceSaveBusy(false));
  };
  const copyPlateMobile = () => {
    const plate = plateBar.trim();
    if (!plate) {
      showMobileNotice({ text: "Reģ. numurs nav zināms.", tone: "error" }, 4000);
      return;
    }
    void copyTextToClipboard(plate).then((ok) =>
      showMobileNotice(
        ok ? { text: `Reģ. numurs nokopēts: ${plate}`, tone: "ok" } : { text: "Neizdevās nokopēt.", tone: "error" },
        3000,
      ),
    );
  };
  /** Dīlera pasūtījumam «Sūtīt» ved uz B1 bloku (tur ir «Sūtīt klientam»), citiem - «Sūtīt atskaiti» logs. */
  const mobileSend = () => {
    if (phoneStack && isDealerOrderForMobilePanel) {
      // 03.12: doka «Sūtīt» atver dīlera «Sūtīt klientam» logu uzreiz (ja bloks vēl ielādējas - ritina līdz tam).
      const panel = document.querySelector("[data-mobile-dealer-panel]");
      if (panel) window.dispatchEvent(new CustomEvent(MOBILE_DEALER_SEND_EVENT));
      else document.querySelector("#admin-order-block-auto-records")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    openSendReport();
  };
  /** «Izsoļu arhīvs» kā atsevišķs PDF (Nils 23.11): apakšējā josla + «Vairāk» + izsoļu bloks. Tikai LV. */
  const [archivePdfBusy, setArchivePdfBusy] = useState(false);
  const [archiveRefreshKey, setArchiveRefreshKey] = useState(0);
  const openAuctionArchivePdf = async (showPrices: boolean) => {
    if (archivePdfBusy) return;
    setArchivePdfBusy(true);
    const r = await generateAuctionArchiveReportPdf(payload.sessionId, showPrices);
    setArchivePdfBusy(false);
    if (r.error) window.alert(r.error);
    else setArchiveRefreshKey((n) => n + 1);
  };

  const mobilePortfolioHasPdf = portfolio.some((p) => p.mime === "application/pdf" || /\.pdf$/i.test(p.name));
  const mobileMoreGroups: MobileOrderMoreGroup[] = [
    {
      id: "report",
      label: "Atskaite",
      items: [
        // 03.12 (2. kārta): AI melnraksts no portfeļa PDF - agrāk tikai «Pielikumi» blokā.
        ...(payload.aiAllowed
          ? [
              {
                id: "prepare-draft",
                label: "Sagatavot melnrakstu",
                sub: mobilePortfolioHasPdf ? "AI no pielikumu PDF" : "Vispirms pievieno PDF pielikumos",
                disabled: prepareDraftBusy || !mobilePortfolioHasPdf,
                onClick: () => {
                  void runPrepareDraft();
                  // Statuss («Lasa PDF…», kļūda) ir Pielikumu blokā - parādām to.
                  window.setTimeout(() => {
                    const sec = document.getElementById("admin-order-section-pielikumi");
                    const det = sec?.closest("details");
                    if (det && !det.open) det.open = true;
                    sec?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }, 60);
                },
              },
            ]
          : []),
        { id: "pdf", label: "Ģenerēt PDF", sub: "LV · EN · RU · DE", onClick: () => setMobilePdfRequest((n) => n + 1) },
        { id: "send-report", label: "Sūtīt atskaiti", onClick: () => openSendReport() },
        {
          id: "notify",
          label: "Nosūtīt klientam",
          sub: "E-pasts ar portfeļa failiem",
          onClick: openNotifyClientDialog,
          disabled: notifyPhase === "loading",
        },
        { id: "print-ink", label: "Drukājamā versija", onClick: () => void openPrintReport({ printInk: true }) },
        {
          id: "auction-archive-pdf",
          label: "Izsoļu arhīva PDF",
          sub: "Bez cenām · sūtīšana - «Izsoļu portālu arhīvs» blokā",
          onClick: () => void openAuctionArchivePdf(false),
          disabled: archivePdfBusy,
        },
      ],
    },
    {
      id: "tools",
      label: "Rīki",
      items: [
        { id: "flash", label: "FLASH MAX", onClick: () => setMobileFlashRequest((n) => n + 1), disabled: !payload.aiAllowed },
        {
          id: "restore-backup",
          label: "Atjaunot no rezerves",
          sub: "Servera versijas un šī pārlūka kopijas",
          onClick: () => {
            setMobileMore(false);
            setRestoreMenuOpenKey((n) => n + 1);
          },
        },
        {
          id: "copilot",
          label: "Copilot",
          onClick: () => {
            setPhrasesOpen(false);
            setCopilotOpen(true);
          },
        },
        {
          id: "phrases",
          label: "Biežās frāzes",
          onClick: () => {
            setCopilotOpen(false);
            setPhrasesOpen(true);
          },
        },
        { id: "whatsapp", label: "WhatsApp klientam", onClick: handleWhatsAppOpen },
        { id: "listing", label: "Sludinājums", href: listingBarHref ?? undefined, disabled: !listingBarHref },
        { id: "plate", label: "Kopēt reģ. numuru", onClick: copyPlateMobile },
        { id: "summary", label: "Pāriet uz kopsavilkumu", onClick: () => goWizardStep(WIZARD_SUMMARY_STEP) },
        { id: "save", label: "Saglabāt tagad", onClick: saveWorkspaceNow, disabled: !workspaceHydrated || workspaceSaveBusy },
      ],
    },
    {
      id: "paid",
      label: "Maksas avoti",
      items: [
        { key: "oneauto", label: "OneAuto / dīlera dati" },
        { key: "asv", label: "ASV vēsture" },
        { key: "joj", label: "JoJ" },
        { key: "speckr", label: "Speckr" },
      ].map((src) => ({
        id: `paid-${src.key}`,
        label: src.label,
        sub: "Maksas - prasa apstiprinājumu",
        onClick: () => {
          if (!window.confirm(`Ielādēt ${src.label}? Tas ir maksas avots.`)) return;
          void runMobilePaidLoad(src.key as keyof typeof ADMIN_MOBILE_PAID_SOURCE_BLOCK, src.label);
        },
      })),
    },
  ];

  const autoIngestChips = useMemo(
    () =>
      autoIngestChipsWithCsddCountry(payload.autoIngest, blocksDisplaySafe.csdd, (key) =>
        key === "tjekbil" || key === "mnt_ee" || key === "carinfo"
          ? vinRegistryBlockHasContent(blocksDisplaySafe[key])
          : false,
      ),
    [payload.autoIngest, blocksDisplaySafe],
  );

  /** Telefona «Komentāri»: avotu komentāru lauki no esošā avotu bloku saraksta (tas pats `updateSourceBlock`). */
  const mobileSourceRows: MobileCommentRow[] =
    commentView !== "komentari"
      ? []
      : buildMobileSourceCommentFields(blocksDisplaySafe, updateSourceBlock).map((f: MobileCommentField) => ({
          id: f.id,
          title: f.title,
          filled: mobileCommentFilled(f.value),
          pdf:
            f.pdf == null
              ? null
              : f.pdf.kind === "block"
                ? {
                    checked: Boolean(pdfVisibility[f.pdf.key]),
                    onChange: (next: boolean) =>
                      onPdfVisibilityChange({ [f.pdf!.key]: next } as Partial<PdfVisibilitySettings>),
                  }
                : {
                    checked: pdfFieldOn(pdfVisibility.fields, f.pdf.key),
                    onChange: (next: boolean) => setPdfFieldToggleCb((f.pdf as { key: string }).key, next),
                  },
          editor: (
            <AdminSourceCommentField
              label=""
              value={f.value}
              onChange={f.setValue}
              compact
              ai={f.ai ? aiCommentSlot(f.ai.key, f.ai.citiIndex, f.ai.targetField) : undefined}
              aria-label={`${f.title} - komentāri`}
            />
          ),
        }));

  /** Telefona «Kopsavilkumi»: tie paši kopsavilkuma lauki un ģenerēšana kā cilnē «Kopsavilkums». */
  const mobileSummaryRows: MobileCommentRow[] =
    commentView !== "kopsavilkumi"
      ? []
      : (
          [
            {
              id: "incidents",
              title: ADMIN_INCIDENTS_SUMMARY_LABEL,
              value: internalCommentDraft,
              onChange: onInternalCommentChange,
              pdfKey: "incidentsSummary",
              err: aiIncidentsSummaryErr,
              busy: aiIncidentsSummaryBusy,
              disabled: !payload.aiAllowed,
              genLabel: "Sagatavot atbildi",
              tier: AI_ADMIN_FIELD_DEFAULT_TIER.incidents,
              run: (n: string, t: AiAdminModelTier) => void runAiIncidentsSummary(n, t),
            },
            {
              id: "mileage",
              title: ADMIN_MILEAGE_HISTORY_COMMENT_LABEL,
              value: mileageCommentDraft,
              onChange: onMileageCommentChange,
              pdfKey: "mileageComment",
              err: aiMileageCommentErr,
              busy: aiMileageCommentBusy,
              disabled: !payload.aiAllowed || !hasMileageDataForAi,
              genLabel: "Sagatavot atbildi",
              tier: AI_ADMIN_FIELD_DEFAULT_TIER.mileage,
              run: (n: string, t: AiAdminModelTier) => void runAiMileageComment(n, t),
            },
            {
              id: "technical_risks",
              title: ADMIN_SUMMARY_SECTION_RISK_HEADING,
              value: ws.tehniskoRiskuAnalize ?? "",
              onChange: (next: string) => updateWs({ tehniskoRiskuAnalize: next }),
              pdfKey: "irissTechnicalRisks",
              err: aiTechnicalRisksErr,
              busy: aiTechnicalRisksBusy,
              disabled: !payload.aiAllowed,
              genLabel: "Ģenerēt analīzi",
              tier: AI_ADMIN_FIELD_DEFAULT_TIER.technical_risks,
              run: (n: string, t: AiAdminModelTier) => void runAiTechnicalRiskAnalysis(n, t),
            },
            {
              id: "inspection",
              title: ADMIN_SUMMARY_SECTION_INSPECTION_HEADING,
              value: ws.apskatesPlāns ?? "",
              onChange: (next: string) => updateWs({ apskatesPlāns: next }),
              pdfKey: "irissInspection",
              err: aiInspectionErr,
              busy: aiInspectionBusy,
              disabled: !payload.aiAllowed,
              genLabel: "Ģenerēt ieteikumus",
              tier: AI_ADMIN_FIELD_DEFAULT_TIER.inspection,
              run: (n: string, t: AiAdminModelTier) => void runAiInspectionRecommendations(n, t),
            },
            {
              id: "summary",
              title: ADMIN_SUMMARY_SECTION_SUMMARY_HEADING,
              value: ws.iriss ?? "",
              onChange: setIrissSummary,
              pdfKey: "irissSummary",
              err: aiSummaryErr,
              busy: aiSummaryBusy,
              disabled: !payload.aiAllowed,
              genLabel: "Sagatavot atbildi",
              tier: AI_ADMIN_FIELD_DEFAULT_TIER.summary,
              run: (n: string, t: AiAdminModelTier) => void runAiSummaryAnalysis(n, t),
            },
            {
              id: "sources_comparison",
              title: ADMIN_SOURCES_COMPARISON_LABEL,
              value: sourcesComparisonCommentDraft,
              onChange: onSourcesComparisonCommentChange,
              pdfKey: null,
              err: aiSourcesComparisonErr,
              busy: aiSourcesComparisonBusy,
              disabled: !payload.aiAllowed || !hasSourceDataForAi,
              genLabel: "Salīdzināt avotus",
              tier: AI_ADMIN_FIELD_DEFAULT_TIER.sources_comparison,
              run: (n: string, t: AiAdminModelTier) => void runAiSourcesComparison(n, t),
            },
          ] as const
        ).map((f) => ({
          id: f.id,
          title: f.title,
          filled: mobileCommentFilled(f.value),
          pdf:
            f.pdfKey == null
              ? null
              : {
                  checked: Boolean(pdfVisibility[f.pdfKey]),
                  onChange: (next: boolean) =>
                    onPdfVisibilityChange({ [f.pdfKey]: next } as Partial<PdfVisibilitySettings>),
                },
          editor: (
            <div className="w-full min-w-0">
              <AdminAiFieldError message={f.err} />
              <AdminAiPolishRichCommentShell
                compact
                value={f.value}
                onChange={f.onChange}
                aria-label={`${f.title} - komentāri`}
                actions={
                  <AdminAiGenerateWithPrefill
                    shortLabel="AI"
                    label={f.genLabel}
                    busy={f.busy}
                    disabled={f.disabled}
                    demoOnly={!payload.aiAllowed}
                    recommendedTier={f.tier}
                    onGenerate={f.run}
                  />
                }
              />
            </div>
          ),
        }));

  return (
    <PdfFieldTogglesProvider
      toggles={pdfVisibility.fields}
      setToggle={setPdfFieldToggleCb}
      values={pdfVisibility.values}
      setValue={setPdfFieldValueCb}
    >
    <ListingCoverPickContext.Provider value={coverPickCtx}>
    <ContradictionFeedbackContext.Provider value={contradictionFeedbackCtx}>
    <AdminClientLangControlContext.Provider value={clientLangControl}>
    <AdminPdfClientLangContext.Provider value={orderClientLang}>
    <AdminAutoIngestChipProvider chips={autoIngestChips}>
    <div className="relative min-w-0 pb-24 max-md:pb-0">
      {previewBody}

      {portfolioAllFilesModal != null && typeof document !== "undefined"
        ? createPortal(portfolioAllFilesModal, document.body)
        : null}

      <AdminBgJobsOrderLog sessionId={payload.sessionId} />

      <AdminSendReportDialog
        open={sendReportOpen}
        onClose={() => setSendReportOpen(false)}
        dark={adminDark}
        email={(payload.customerEmail ?? "").trim()}
        recipientRole={
          isPartnerHighlightAdminOrder({
            partnerId: payload.partnerId,
            notes: payload.notes,
          })
            ? "partner"
            : "client"
        }
        defaultKind={sendReportDefaultKind}
        b2b={b2bClientOrder}
        attachments={portfolio.map((p) => ({ id: p.id, name: p.name, size: p.size, mime: p.mime }))}
        whatsappHref={sendReportWhatsappHref}
        prepare={prepareSendReportPdf}
        onRefreshOrder={refreshOrderFromServer}
        send={sendPreparedReport}
        criticalIssues={criticalIssues}
        checkPreSend={checkPreSend}
        undoComplete={async () => {
          if (!(await postAdminAuditComplete(payload.sessionId, false))) throw new Error("undo_failed");
        }}
      />

      {auditSendFormEligible ? (
        <AdminAuditSendDialog
          open={auditSendOpen}
          onClose={() => setAuditSendOpen(false)}
          sessionId={payload.sessionId}
          vin={(payload.vin ?? "").trim()}
          car={(blocksDisplaySafe.csdd.makeModel ?? "").trim() || null}
          basicsLine={[(payload.vin ?? "").trim(), (blocksDisplaySafe.csdd.makeModel ?? "").trim(), plateBar]
            .filter(Boolean)
            .join(" · ")}
          b2b={auditSendB2b}
          defaultKind={sendReportDefaultKind}
          recipientRole={auditSendRecipientRole}
          customerEmail={(payload.customerEmail ?? "").trim()}
          customerPhoneDigits={whatsappPhoneDigits ?? null}
          initialLang={auditSendInitialLang({ b2b: auditSendB2b, orderLang: orderClientLang, lockedLang: pdfLangLock })}
          autoLang={clientLangDecision.source === "auto_lv" || clientLangDecision.source === "site" ? clientLangDecision.lang : null}
          lockedLang={pdfLangLock}
          onUnlockLang={() => {
            if (!partnerReportLang) return true;
            if (!confirmUnlockB2bReportLang(partnerReportLang)) return false;
            setPdfLangUnlocked(true);
            return true;
          }}
          onLangPersist={partnerReportLang ? undefined : (l) => setClientLang(l)}
          attachments={portfolio.map((p) => ({ id: p.id, name: p.name, size: p.size, mime: p.mime }))}
          criticalIssues={criticalIssues}
          checkPreSend={checkPreSend}
          prepare={(kind, lang) => prepareSendReportPdf(kind, lang)}
          ensureFresh={requireFreshPreparedReport}
          onRefreshOrder={refreshOrderFromServer}
          send={async (input) =>
            sendPreparedReport({
              prepared: input.prepared,
              lang: input.lang,
              attachmentIds: input.attachmentIds,
              ...(input.extraFiles.length > 0 ? { extraFiles: input.extraFiles } : {}),
              includeGoogleReview: false,
              markComplete: input.markComplete,
              saveDropbox: input.saveDropbox,
              customSubject: input.subject,
              customText: input.text,
              auditSend: input.auditSend,
              ...(input.confirmRecipientOverride ? { confirmRecipientOverride: true } : {}),
            })
          }
          sendBackground={async (input) =>
            sendReportInBackground({
              kind: input.kind,
              lang: input.lang,
              prepared: input.prepared,
              attachmentIds: input.attachmentIds,
              extraFiles: input.extraFiles,
              markComplete: input.markComplete,
              saveDropbox: input.saveDropbox,
              customSubject: input.subject,
              customText: input.text,
              auditSend: input.auditSend,
              ...(input.confirmRecipientOverride ? { confirmRecipientOverride: true } : {}),
              ...(input.allowRepeat ? { allowRepeat: true } : {}),
            })
          }
          setComplete={async (complete) => {
            if (!(await postAdminAuditComplete(payload.sessionId, complete))) throw new Error("complete_failed");
          }}
          recordWhatsapp={async ({ situation, lang, b2b, review, kind, pdf }) => {
            await fetch("/api/admin/order-client-marks", {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "audit_send", sessionId: payload.sessionId, channel: "whatsapp", situation, lang, b2b, review, kind, pdf }),
            }).catch(() => null);
          }}
          onOpenOldForm={() => {
            setAuditSendOpen(false);
            setSendReportOpen(true);
          }}
          onDone={(info) => void returnToOrdersAfterAuditSend(info)}
          whatsappPingHref={sendReportWhatsappHref}
        />
      ) : null}

      {notifyDialogOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              className={`admin-order-page fixed inset-0 z-[95] flex items-center justify-center bg-black/45 p-3 ${adminDark ? "dark" : ""}`}
              role="dialog"
              aria-modal="true"
              aria-labelledby="workspace-notify-email-title"
              onClick={() => {
                if (notifyPhase !== "loading") setNotifyDialogOpen(false);
              }}
            >
              <div
                className="flex max-h-[min(92vh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-elevated)] shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="shrink-0 border-b border-[var(--admin-border-subtle)] px-4 pb-3 pt-4">
                  <h3 id="workspace-notify-email-title" className="text-sm font-semibold text-[var(--color-apple-text)]">
                    Nosūtīt klientam e-pastu
                  </h3>
                  <p className="mt-2 text-[11px] leading-snug text-[var(--color-provin-muted)]">
                    Tiks pievienoti <strong>visi portfeļa faili</strong>
                    {notifyExtraPdfMeta ? " un papildu audita PDF" : ""}.{" "}
                    {isManualNotifyClientOrder(payload)
                      ? "Manuālam pasūtījumam rēķins netiek pievienots."
                      : "Rēķins netiek sūtīts atkārtoti - klients to jau saņēma pēc apmaksas."}{" "}
                    Kopējais pielikumu apjoms - līdz ~{formatBytes(NOTIFY_REPORT_MAX_ATTACHMENTS_BYTES)}.
                  </p>
                  <p className="mt-2 text-[10px] font-medium uppercase tracking-wide text-[var(--color-provin-muted)]">
                    Saņēmējs
                  </p>
                  <p className="mt-0.5 break-all font-mono text-[11px] text-[var(--color-apple-text)]">
                    {payload.customerEmail?.trim()}
                  </p>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
                  {criticalIssues.length ? (
                    <div className="mb-3">
                      <CriticalSourceIssuesAlert issues={criticalIssues} />
                    </div>
                  ) : null}
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[10px] font-medium uppercase tracking-wide text-[var(--color-provin-muted)]">
                      Pielikumu priekšskats
                    </p>
                    <p className="text-[10px] text-[var(--color-provin-muted)]">
                      {portfolio.length + (notifyExtraPdfMeta ? 1 : 0)}{" "}
                      {portfolio.length + (notifyExtraPdfMeta ? 1 : 0) === 1 ? "fails" : "faili"}
                      {portfolio.length > 0 || notifyExtraPdfMeta
                        ? ` · ${formatBytes(
                            Math.round(portfolioBytes + (notifyExtraPdfMeta?.size ?? 0)),
                          )}`
                        : null}
                    </p>
                  </div>

                  {portfolio.length === 0 && !notifyExtraPdfMeta ? (
                    <p className="mt-2 rounded-lg border border-amber-200/80 bg-amber-50/90 px-2.5 py-2 text-[11px] leading-snug text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
                      Portfelī nav failu. Pievieno failus sadaļā „1. Pielikumi” vai zemāk - papildu audita PDF,
                      pirms sūti e-pastu.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-1.5" aria-label="E-pasta pielikumi">
                      {portfolio.map((p, i) => {
                        const isImage =
                          p.mime.startsWith("image/") ||
                          /\.(jpe?g|png|webp|gif)$/i.test(p.name);
                        return (
                          <li
                            key={p.id}
                            className="flex items-start gap-2.5 rounded-lg border border-[var(--admin-border-subtle)] bg-[var(--admin-surface)] px-2 py-1.5"
                          >
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--admin-border-subtle)] bg-white dark:bg-zinc-900">
                              {isImage ? (
                                <img
                                  src={p.blobUrl}
                                  alt=""
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <FileText
                                  className="h-5 w-5 text-[var(--color-provin-muted)]"
                                  aria-hidden
                                />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <a
                                href={p.blobUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="break-all text-[11px] font-medium leading-snug text-[var(--color-apple-text)] underline-offset-2 hover:underline"
                                title="Atvērt priekšskatā"
                              >
                                {p.name}
                              </a>
                              <p className="mt-0.5 text-[10px] text-[var(--color-provin-muted)]">
                                {i + 1}. · {formatBytes(p.size)}
                                {p.mime ? ` · ${p.mime}` : null}
                              </p>
                            </div>
                          </li>
                        );
                      })}
                      {notifyExtraPdfMeta ? (
                        <li className="flex items-start gap-2.5 rounded-lg border border-dashed border-[var(--color-provin-accent)]/40 bg-[var(--color-provin-accent)]/[0.06] px-2 py-1.5">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-[var(--admin-border-subtle)] bg-white dark:bg-zinc-900">
                            <FileText
                              className="h-5 w-5 text-[var(--color-provin-accent)]"
                              aria-hidden
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="break-all font-mono text-[11px] font-medium leading-snug text-[var(--color-apple-text)]">
                              {notifyExtraPdfMeta.name}
                            </p>
                            <p className="mt-0.5 text-[10px] text-[var(--color-provin-muted)]">
                              Papildu audita PDF · {formatBytes(notifyExtraPdfMeta.size)}
                            </p>
                          </div>
                        </li>
                      ) : null}
                    </ul>
                  )}

                  <div className="mt-3 border-t border-[var(--admin-border-subtle)] pt-3">
                    <label className="mb-1 block text-[10px] font-medium text-[var(--color-provin-muted)]">
                      E-pasta valoda
                    </label>
                    <select
                      className="mb-3 w-full rounded-md border border-[var(--admin-border-subtle)] bg-[var(--admin-surface)] px-2 py-1.5 text-[12px] text-[var(--color-apple-text)]"
                      value={notifyLang}
                      disabled={notifyPhase === "loading"}
                      onChange={(e) => setNotifyLang(e.target.value as ClientReportLang)}
                    >
                      <option value="lv">Latviešu (LV)</option>
                      <option value="en">English (EN)</option>
                      <option value="ru">Русский (RU)</option>
                      <option value="de">Deutsch (DE)</option>
                    </select>
                    <label className="mb-1 block text-[10px] font-medium text-[var(--color-provin-muted)]">
                      Papildu audita PDF (ja nav portfelī) - nosūtīts kā{" "}
                      <span className="font-mono">
                        {buildProvinAuditPdfFilename(payload.vin, {
                          checkoutLine: payload.checkoutLine,
                          amountTotalCents: payload.amountTotal,
                          lang: notifyLang,
                        })}
                      </span>
                    </label>
                    <input
                      ref={notifyReportPdfExtraRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      disabled={notifyPhase === "loading" || notifyExtraPdfSaveBusy}
                      className="block w-full text-[11px] text-[var(--color-apple-text)] file:mr-2 file:rounded-md file:border file:border-slate-200 file:bg-slate-50 file:px-2 file:py-1 file:text-[11px] dark:file:border-zinc-600 dark:file:bg-zinc-800"
                      onChange={() => {
                        const raw = notifyReportPdfExtraRef.current?.files?.[0] ?? null;
                        if (!raw || raw.size <= 0) {
                          setNotifyExtraPdfMeta(null);
                          setNotifyExtraPdfSaveMsg(null);
                          setNotifyExtraPdfSaveOk(false);
                          return;
                        }
                        const name = buildProvinAuditPdfFilename(payload.vin, {
                          checkoutLine: payload.checkoutLine,
                          amountTotalCents: payload.amountTotal,
                          lang: notifyLang,
                        });
                        setNotifyExtraPdfMeta({
                          name,
                          size: raw.size,
                        });
                        void persistNotifyExtraAuditPdf(raw, name);
                      }}
                    />
                    {notifyExtraPdfSaveBusy ? (
                      <p className="mt-1 text-[11px] leading-snug text-[var(--color-provin-muted)]" role="status">
                        Saglabā PDF pasūtījumā...
                      </p>
                    ) : notifyExtraPdfSaveMsg ? (
                      <p
                        className={`mt-1 text-[11px] leading-snug ${notifyExtraPdfSaveOk ? "text-emerald-800" : "text-red-600"}`}
                        role={notifyExtraPdfSaveOk ? "status" : "alert"}
                      >
                        {notifyExtraPdfSaveMsg}
                      </p>
                    ) : null}
                  </div>
                  {notifyErr ? (
                    <p className="mt-2 text-[11px] leading-snug text-red-600">{notifyErr}</p>
                  ) : null}
                </div>

                <div className="shrink-0 border-t border-[var(--admin-border-subtle)] px-4 py-3">
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {notifySendBlockedReason ? (
                      <span className="mr-auto text-[11px] leading-snug text-[var(--color-provin-muted)]">
                        {notifySendBlockedReason}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      disabled={notifyPhase === "loading"}
                      className="rounded-lg border border-[var(--admin-border-subtle)] px-3 py-1.5 text-[11px] font-medium text-[var(--color-apple-text)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-50"
                      onClick={() => setNotifyDialogOpen(false)}
                    >
                      Atcelt
                    </button>
                    <button
                      type="button"
                      disabled={notifyPhase === "loading" || !canSendNotifyToClient}
                      title={notifySendBlockedReason || undefined}
                      onClick={() => void sendNotifyWithWorkspaceAttachments()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-provin-accent)] px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
                    >
                      {notifyPhase === "loading" ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />
                      ) : (
                        <Send className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      )}
                      Sūtīt
                    </button>
                  </div>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {alertsPortalDomId && showAlertsPortal && alertsSection
        ? createPortal(alertsSection, alertsPortalEl!)
        : null}
      {alertsToolsEl ? createPortal(alertsTools, alertsToolsEl) : null}
      {!alertsPortalDomId && alertsSection}

      {showPortfolioPortal ? createPortal(portfolioSection, portfolioPortalEl!) : null}

      <AdminCommonPhrasesDrawer open={phrasesOpen} onClose={() => setPhrasesOpen(false)} />
      <AdminOrderCopilotPanel
        open={copilotOpen}
        onClose={() => setCopilotOpen(false)}
        sessionId={payload.sessionId}
        aiAllowed={payload.aiAllowed}
        getSourceBlocks={() => wsPersistRef.current.sourceBlocks}
        applyPatchedBlocks={applyCopilotPatchedBlocks}
        restoreBlocksSnapshot={restoreCopilotBlocksSnapshot}
        buildAuditContext={buildAiOrderPayload}
        applyAuditFields={applyCopilotAuditFields}
        onBusyChange={setCopilotBusy}
      />

      {!workspaceHydrated ? (
        <p className="mx-auto mb-3 max-w-lg px-2 text-center text-sm text-[var(--color-provin-muted)]" role="status">
          Ielādē saglabātos avotu datus…
        </p>
      ) : null}

      <AdminPersistenceHealthBanner durableConfigured={orderDraftPersistenceEnabled} />
      {workspaceHydrated ? (
        <div className={`mx-auto mb-2 w-full min-w-0 px-1 ${ADMIN_CONTENT_MAX}`}>
          <AdminWorkspaceSafetyBanners
            unsaved={unsavedWarn}
            onSaveNow={() => void saveNowFromUnsavedWarn()}
            saveBusy={saveNowBusy}
            presenceOthers={presenceOthers}
            localRestore={localRestoreOffer}
            onLocalRestore={applyLocalRestore}
            onLocalRestoreDismiss={() => {
              if (localRestoreOffer) rememberLocalRestoreDismissed(payload.sessionId, localRestoreOffer.savedAtMs);
              localRestoreBodyRef.current = null;
              setLocalRestoreOffer(null);
            }}
            conflictNotice={conflictNotice}
            onConflictNoticeDismiss={() => setConflictNotice(null)}
          />
          <div className="md:hidden">
            <AdminWorkspaceRestoreMenu
              sessionId={payload.sessionId}
              backupStorageKey={storageKeyWorkspaceBackup(payload.sessionId)}
              orderDraftPersistenceEnabled={orderDraftPersistenceEnabled}
              onRestoreLocalSnapshot={restoreLocalSnapshotFromMenu}
              onServerRestored={() => void reloadCanonicalWorkspaceFromServer()}
              hideTrigger
              openKey={restoreMenuOpenKey}
            />
          </div>
        </div>
      ) : null}
      {workspaceAutosaveStatus === "error" ? (
        <p
          className="mx-auto mb-3 max-w-2xl rounded-lg border border-red-500/50 bg-red-50 px-3 py-2 text-center text-sm font-bold leading-snug text-red-950 dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-100"
          role="alert"
        >
          {WORKSPACE_SAVE_FAILED_LABEL} Teksts paliek pārlūkā. Mēģini saglabāt vēlreiz.
        </p>
      ) : null}
      {/* 22.11 makets v2: galvene - atpakaļ, auto, VIN, rezultāts + produkts·cena, «Saglabāts» (nav sticky). */}
      <div className="amx amx-ws md:hidden" data-amx-order-head>
        <AdminMobileTopBar
          title={mobileOrderTitle}
          subtitle={vinBar || undefined}
          backHref="/admin/dashboard"
          wrapTitle
          monoSubtitle
          hideWorkspaceSwitch
          // 03.12 (2. kārta): «Saglabāts» virsraksta rindā labajā pusē (agrāk - atsevišķa gandrīz tukša rinda).
          trailing={
            <AdminMobileGlassSaveStatus
              saved={
                (workspaceAutosaveStatus === "idle" || workspaceAutosaveStatus === "saved" || workspaceSaveFlash) &&
                workspaceAutosaveStatus !== "error" &&
                !workspaceSaveBusy
              }
              failed={workspaceAutosaveStatus === "error"}
              busy={workspaceSaveBusy || workspaceAutosaveStatus === "saving"}
              onSave={saveWorkspaceNow}
              iconOnlyWhenSaved
            />
          }
          headerExtra={mobileHeaderExtra}
        >
          <AdminMobileSectionNav
            items={ADMIN_MOBILE_ORDER_SECTIONS.map((s) => ({ id: s.id, label: s.label }))}
            activeId={mobileSection}
            onPick={(id) => {
              const sec = ADMIN_MOBILE_ORDER_SECTIONS.find((s) => s.id === id);
              if (!sec) return;
              setMobileSection(sec.id);
              goWizardStep(sec.wizard);
              window.setTimeout(() => {
                const el = document.getElementById(sec.id);
                // `display: contents` (Nobraukums) nav kastes - ritinām uz pirmo bērnu.
                const target = el && getComputedStyle(el).display === "contents" ? el.firstElementChild : el;
                target?.scrollIntoView({ behavior: "smooth", block: "start" });
              }, 40);
            }}
          />
        </AdminMobileTopBar>
        {alertsPortalDomId ? <div id={`${alertsPortalDomId}-m`} className="min-w-0 px-4 pt-1" /> : null}
        <MobileOrderMoreSheet open={mobileMore} onClose={() => setMobileMore(false)} groups={mobileMoreGroups} />
      </div>
      <nav
        className="sticky top-0 z-30 -mx-1 border-b border-[var(--admin-border-subtle)] bg-[var(--admin-nav-bg)] px-1 py-1.5 backdrop-blur-sm max-md:hidden"
        aria-label="Soli pa solim"
      >
        {flashMaxStatusOpen && flashMaxStatus ? (
          <div className="max-md:hidden">
            <AdminFlashMaxStatusDetails
              id={FLASH_MAX_STATUS_DETAILS_ID}
              status={flashMaxStatus}
              onClose={closeFlashMaxStatus}
              onOpenReview={() => setFlashReviewOpen(true)}
            />
          </div>
        ) : null}
        {/* Telefonā soļi ir pirmie (order-1); Saglabāt iet uz apakšējo doku. */}
        <div className={`mx-auto flex w-full min-w-0 flex-col gap-1.5 md:flex-row md:flex-wrap md:items-center md:gap-2 ${ADMIN_CONTENT_MAX}`}>
          {workspaceRevisionConflict ? (
            <div className="order-0 w-full min-w-0 md:order-none md:basis-full">
              <AdminWorkspaceRevisionConflictBanner
                inline
                kind={workspaceRevisionConflict}
                busy={workspaceConflictBusy}
                onReload={() => void reloadCanonicalWorkspaceFromServer()}
                onSafeMerge={() => void mergeWorkspaceRevisionConflict()}
              />
            </div>
          ) : null}
          <div className="order-2 flex min-w-0 flex-wrap items-center gap-1.5 md:order-1 md:contents">
          <button
            type="button"
            className="inline-flex h-7 shrink-0 items-center justify-center rounded-lg border border-[var(--admin-border-subtle)] bg-[var(--admin-surface-elevated)] px-1.5 text-[var(--color-apple-text)] shadow-sm transition hover:bg-black/[0.04] max-md:hidden dark:hover:bg-white/[0.06]"
            title={`${ADMIN_INCIDENTS_SUMMARY_LABEL}: solis „Kopsavilkums”`}
            aria-label={`Pāriet uz ${ADMIN_INCIDENTS_SUMMARY_LABEL} (kopsavilkuma solis)`}
            onClick={() => goWizardStep(WIZARD_SUMMARY_STEP)}
          >
            <MessageSquare className="h-3.5 w-3.5" aria-hidden />
          </button>
          <AdminSaveButton
            size="sm"
            shortcut
            className="max-md:hidden"
            disabled={!workspaceHydrated}
            state={
              workspaceSaveBusy
                ? "saving"
                : workspaceAutosaveStatus === "error" ||
                    (workspaceSaveFlash && orderDraftPersistenceEnabled && !workspaceSaveServerOk)
                  ? "error"
                  : workspaceSaveFlash
                    ? "saved"
                    : "idle"
            }
            onSave={() => {
              setWorkspaceSaveBusy(true);
              void persistWorkspaceSnapshot().finally(() => setWorkspaceSaveBusy(false));
            }}
          />
          <div className="max-md:hidden">
            <AdminWorkspaceRestoreMenu
              sessionId={payload.sessionId}
              backupStorageKey={storageKeyWorkspaceBackup(payload.sessionId)}
              orderDraftPersistenceEnabled={orderDraftPersistenceEnabled}
              disabled={!workspaceHydrated}
              onRestoreLocalSnapshot={restoreLocalSnapshotFromMenu}
              onServerRestored={() => void reloadCanonicalWorkspaceFromServer()}
            />
          </div>
          {workspaceAutosaveStatus === "error" ? (
            <span className="max-w-[14rem] text-[11px] font-bold leading-tight text-red-800 dark:text-red-200" role="alert">
              {WORKSPACE_SAVE_FAILED_LABEL}
            </span>
          ) : null}
          {payload.isDemo ? (
            <button
              type="button"
              className="inline-flex h-7 shrink-0 items-center justify-center rounded-lg border border-amber-300/80 bg-amber-50 px-1.5 text-amber-900 shadow-sm transition hover:bg-amber-100 max-md:hidden dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100 dark:hover:bg-amber-950/60"
              title="Dzēst visus demo datus un sākt no jauna"
              aria-label="Dzēst visus demo datus"
              onClick={() => resetDemoWorkspace()}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
          {/* Telefonā šīs darbības dublē apakšējais doks, tāpēc joslā tās neaizņem vietu. */}
          {payload.aiAllowed ? (
            <span className="max-md:hidden">
              <AdminFlashMaxButton
                disabled={!workspaceHydrated || prepareDraftBusy}
                busy={flashMaxBusy}
                onRun={(selection) => void runFlashMax(selection)}
                sourceBlocks={ws.sourceBlocks}
                b2b={flashMaxB2bDefaults}
                sessionId={payload.sessionId}
              />
            </span>
          ) : null}
          {payload.aiAllowed && flashMaxStatus ? (
            <span className="flex min-w-0 max-md:hidden">
              <AdminFlashMaxStatusChip
                status={flashMaxStatus}
                open={flashMaxStatusOpen}
                onToggle={() => setFlashMaxStatusOpen((v) => !v)}
                controlsId={FLASH_MAX_STATUS_DETAILS_ID}
              />
            </span>
          ) : null}
          {flashReview.status === "done" || flashReview.status === "error" ? (
            <span className="max-md:hidden">
              <button
                type="button"
                onClick={() => setFlashReviewOpen(true)}
                className={`inline-flex h-7 items-center rounded-lg border px-2 text-[10px] font-semibold ${
                  flashReviewPending > 0
                    ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
                title="FLASH MAX noslēguma pārbaudes ieteikumi"
              >
                Pārbaude{flashReviewPending > 0 ? ` (${flashReviewPending})` : ""}
              </button>
            </span>
          ) : null}
          <span className="max-md:hidden">
            <AdminCommonPhrasesDrawerTrigger open={phrasesOpen} onOpen={() => setPhrasesOpen(true)} />
          </span>
          <span className="max-md:hidden">
            <AdminOrderCopilotTrigger
              open={copilotOpen}
              busy={copilotBusy}
              disabled={!payload.aiAllowed}
              onOpen={() => {
                setPhrasesOpen(false);
                setCopilotOpen(true);
              }}
            />
          </span>
          {/* 27.11: AI izmaksu teksts ir mazāk svarīgs - šaurākā ekrānā (<1280 px) to slēpjam, lai paliek vieta soļiem. */}
          <span className="max-xl:hidden">
            <AdminAiSessionCostBar />
          </span>
          {/* 03.12 (makets A): «Rādīt kartītes» + «Rādīt laukus» rīkjoslas rindas labajā galā (portāls no brīdinājumu sadaļas). */}
          {alertsPortalDomId ? (
            <span
              id={`${alertsPortalDomId}-tools`}
              className="inline-flex items-center gap-2 empty:hidden max-md:hidden md:ml-auto"
              data-order-tools-slot
            />
          ) : null}
          </div>
          {reviewRow ? (
            <div className="min-w-0 max-md:hidden md:order-1 md:basis-full" data-order-review-row>
              {reviewRow}
            </div>
          ) : null}
          {/* Telefonā abas rindas saplūst vienā velkamā sliedē: `contents` izņem rindu
              iepakojumu, tāpēc soļi paliek pareizā secībā un desktop režģis nemainās. */}
          {/* 27.11 (Nils): soļu pārslēdzējam garantēts platums - ja rindā nepietiek vietas, tas pāriet
              nākamajā rindā, nevis saspiežas līdz punktiem bez nosaukumiem. */}
          {/* QA 03.12: kopš labās ikonu joslas atstarpes (02.12) 1440 px ekrānā soļi palika rindā ar pogām un
              nosaukumi tika nogriezti («DATU…», «KOPSA»). xl+ garantējam platumu, kurā visi nosaukumi ietilpst. */}
          <div className="order-1 flex min-w-0 flex-1 flex-col gap-1 md:min-w-[min(34rem,100%)] xl:min-w-[56rem] max-md:snap-x max-md:flex-row max-md:gap-1.5 max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden md:order-2">
            {([1, 2] as const).map((row) => {
              const cols = row === 1 ? "grid-cols-7" : "grid-cols-8";
              return (
                <div key={row} className={`provin-tabs grid min-w-0 ${cols} gap-1 max-md:contents`}>
                  {wizardStepsUi.map(({ label, row: stepRow }, idx) => {
                    if (stepRow !== row) return null;
                    const lvl = wizardStepLevels[idx] ?? "empty";
                    const active = wizardStep === idx;
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => goWizardStep(idx)}
                        aria-current={active ? "step" : undefined}
                        className={`provin-tab flex min-w-0 flex-col items-center gap-0.5 rounded-lg border px-1 py-1.5 text-center transition max-md:shrink-0 max-md:snap-start max-md:flex-row max-md:gap-1.5 max-md:rounded-full max-md:px-3 max-md:py-2 sm:flex-row sm:justify-start sm:gap-1.5 sm:px-2 sm:py-1.5 ${
                          active
                            ? "border-[var(--color-provin-accent)]/40 bg-[var(--color-provin-accent-soft)]/35"
                            : "border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ring-2 ring-[var(--admin-nav-bg)] ${WIZARD_STEP_DOT[lvl]}`}
                          title={`Aizpildījums: ${lvl}`}
                          aria-hidden
                        />
                        <span
                          className={`line-clamp-2 w-full text-[9px] font-semibold uppercase leading-tight tracking-tight max-md:line-clamp-1 max-md:w-auto max-md:whitespace-nowrap max-md:text-[11px] max-md:normal-case max-md:tracking-normal sm:line-clamp-1 sm:text-left sm:text-[10px] ${
                            active ? "text-[var(--color-apple-text)]" : "text-[var(--color-provin-muted)]"
                          }`}
                        >
                          {label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
          {/* 29.11 makets A: VIN / Reģ. nr. / progress pārcelti laika joslas galvenē (AdminOrderCountryTimelineStrip). */}
        </div>
      </nav>

      <AdminResponsiveModal
        open={flashReviewOpen && flashReview.status !== "idle"}
        title="FLASH MAX noslēguma pārbaude"
        onClose={() => setFlashReviewOpen(false)}
        maxWidthClass="sm:max-w-2xl"
        zClass="z-[75]"
        footer={
          <button
            type="button"
            className="min-h-11 flex-1 rounded-full bg-slate-100 px-4 text-[15px] font-semibold text-slate-700 md:min-h-0 md:flex-none md:rounded-lg md:py-1.5 md:text-[12px]"
            onClick={() => setFlashReviewOpen(false)}
          >
            Aizvērt
          </button>
        }
      >
        <AdminFlashMaxReviewPanel
          state={flashReview}
          handled={flashReviewHandled}
          unappliable={flashReviewStale}
          onAccept={acceptFlashReviewFinding}
          onReject={rejectFlashReviewFinding}
        />
      </AdminResponsiveModal>

      <AdminOrderMobileDock
        aiAllowed={payload.aiAllowed}
        workspaceHydrated={workspaceHydrated}
        prepareDraftBusy={prepareDraftBusy}
        flashMaxBusy={flashMaxBusy}
        onFlashMax={(selection) => void runFlashMax(selection)}
        sourceBlocks={ws.sourceBlocks}
        flashMaxB2b={flashMaxB2bDefaults}
        flashMaxSessionId={payload.sessionId}
        copilotOpen={copilotOpen}
        copilotBusy={copilotBusy}
        onOpenCopilot={() => {
          setPhrasesOpen(false);
          setCopilotOpen(true);
        }}
        onSave={() => {
          setWorkspaceSaveBusy(true);
          void persistWorkspaceSnapshot().finally(() => setWorkspaceSaveBusy(false));
        }}
        saveBusy={workspaceSaveBusy}
        saveFailed={workspaceAutosaveStatus === "error"}
        onOpenPhrases={() => {
          setCopilotOpen(false);
          setPhrasesOpen(true);
        }}
        onGoSummary={() => goWizardStep(WIZARD_SUMMARY_STEP)}
        izvilkums={pdfVisibility.izvilkums === true}
        onIzvilkumsChange={(next) => onPdfVisibilityChange({ izvilkums: next })}
        onGeneratePdf={() => void openPrintReport()}
        onGeneratePdfEn={() => void openPrintReport({ lang: "en" })}
        onGeneratePdfRu={() => void openPrintReport({ lang: "ru" })}
        onGeneratePdfDe={() => void openPrintReport({ lang: "de" })}
        onGenerateBusinessPdf={() => void openPrintReport({ businessBrand: true })}
        onGenerateBusinessPdfEn={() => void openPrintReport({ businessBrand: true, lang: "en" })}
        onGenerateBusinessPdfRu={() => void openPrintReport({ businessBrand: true, lang: "ru" })}
        onGenerateBusinessPdfDe={() => void openPrintReport({ businessBrand: true, lang: "de" })}
        onGenerateDealerPdf={() => void openPrintReport({ dealerOnly: true })}
        onGenerateDealerPdfEn={() => void openPrintReport({ dealerOnly: true, lang: "en" })}
        onGenerateDealerPdfRu={() => void openPrintReport({ dealerOnly: true, lang: "ru" })}
        onGenerateDealerPdfDe={() => void openPrintReport({ dealerOnly: true, lang: "de" })}
        dealerExtra={dealerExtra}
        /* «+ Extra» un «Signāli» tikai dīlera datu pasūtījumos (Nils 01.12). */
        onDealerExtraChange={isDealerOrderForMobilePanel ? setDealerExtra : undefined}
        getDealerExtraItems={isDealerOrderForMobilePanel ? getDealerExtraItems : undefined}
        dealerSignals={ws.dealerSignals ?? null}
        onDealerSignalsChange={isDealerOrderForMobilePanel ? setDealerSignals : undefined}
        detectDealerSignals={isDealerOrderForMobilePanel ? detectDealerSignalKinds : undefined}
        dealerSignalsPreviewLang={orderClientLang}
        dealerSignalsSessionId={payload.sessionId}
        onPreview={() => openReportPreview()}
        pdfProgressKey={pdfJob?.key ?? null}
        pdfProgressPct={pdfJob?.pct ?? null}
        onGenerateAsvPdf={() => void openPrintReport({ asvOnly: true })}
        onGenerateAsvPdfEn={() => void openPrintReport({ asvOnly: true, lang: "en" })}
        onGenerateAsvPdfRu={() => void openPrintReport({ asvOnly: true, lang: "ru" })}
        onGenerateAsvPdfDe={() => void openPrintReport({ asvOnly: true, lang: "de" })}
        pdfLangLock={pdfLangLock}
        onUnlockPdfLang={unlockPdfLang}
        onGenerateOemPdf={() => void openOemDealerReport()}
        onGeneratePrintInkPdf={() => void openPrintReport({ printInk: true })}
        vin={vinBar}
        plate={plateBar}
        listingUrl={payload.listingUrl}
        customerPhone={payload.customerPhone}
        whatsappPrefill={whatsappPrefill}
        onVinCopied={() => {
          setVinBarCopyFlash(true);
          window.setTimeout(() => setVinBarCopyFlash(false), 600);
        }}
        onMore={() => setMobileMore(true)}
        onSend={mobileSend}
        pdfRequest={mobilePdfRequest}
        flashRequest={mobileFlashRequest}
        flashMaxPhase={flashMaxPhase}
        flashMaxNotice={flashMaxStatus && flashMaxStatus.tone !== "error" ? flashMaxStatus.chip : flashMaxNotice}
        flashMaxErr={
          flashMaxStatus?.tone === "error"
            ? `${flashMaxStatus.chip}\n${flashMaxStatus.failed.map((f) => f.label).join(", ")} - spied ✨ šim laukam`
            : flashMaxStatus
              ? null
              : flashMaxErr
        }
        finalReviewPending={flashReviewPending}
        onOpenFinalReview={() => setFlashReviewOpen(true)}
        notice={mobileNotice}
        onDismissNotice={() => showMobileNotice(null)}
      />

      <AdminOrderStickyActionRail
        vin={vinBar}
        plate={plateBar}
        listingUrl={payload.listingUrl}
        customerPhone={payload.customerPhone}
        whatsappPrefill={whatsappPrefill}
        aiAllowed={payload.aiAllowed}
        workspaceHydrated={workspaceHydrated}
        prepareDraftBusy={prepareDraftBusy}
        flashMaxBusy={flashMaxBusy}
        onFlashMax={(selection) => void runFlashMax(selection)}
        copilotOpen={copilotOpen}
        copilotBusy={copilotBusy}
        onOpenCopilot={() => {
          setPhrasesOpen(false);
          setCopilotOpen(true);
        }}
        onVinCopied={() => {
          setVinBarCopyFlash(true);
          window.setTimeout(() => setVinBarCopyFlash(false), 600);
        }}
        sourceBlocks={ws.sourceBlocks}
        flashMaxB2b={flashMaxB2bDefaults}
        flashMaxSessionId={payload.sessionId}
      />

      {/* 03.12 (audits nr. 11): telefona apakšējā rezerve (fiksētajam dokam) ir lapas beigās (AdminOrderDetailView), nevis tukšums pirms «Atsauksme» rindas. */}
      <div
        className={`provin-pro-content mx-auto w-full min-w-0 space-y-6 px-1 pt-4 ${ADMIN_CONTENT_MAX}`}
        data-m-view={phoneStack ? commentView : undefined}
      >
        {phoneStack ? <MobileOrderViewTabs view={commentView} onChange={setMobileCommentView} /> : null}
        {phoneStack && commentView === "komentari" ? <MobileCommentsView rows={mobileSourceRows} /> : null}
        {phoneStack && commentView === "kopsavilkumi" ? <MobileCommentsView rows={mobileSummaryRows} /> : null}
        {/* Telefons, dīlera pasūtījums: B1 «Darbību režģis» lapas augšā (22.11). Datorā nerāda. */}
        {phoneStack && isDealerOrderForMobilePanel ? (
          <MobileDealerOrderPanel
            sessionId={payload.sessionId}
            orderVin={vinBar}
            customerEmail={payload.customerEmail}
            canRefund={dealerCanRefund}
            walletRefund={dealerWalletRefund}
            b2bClient={b2bClientOrder}
            reportLang={orderClientLang}
            dealerSend={dealerSendBridge}
            serviceWorks={blocksDisplaySafe.auto_records.serviceWorks}
            serviceHistoryNotes={blocksDisplaySafe.auto_records.serviceHistoryNotes ?? ""}
            comments={blocksDisplaySafe.auto_records.comments ?? ""}
            autoRecords={blocksDisplaySafe.auto_records}
            sourceBlocks={ws.sourceBlocks}
            signals={{
              state: ws.dealerSignals ?? null,
              onChange: setDealerSignals,
              detect: detectDealerSignalKinds,
              previewLang: orderClientLang,
              extra: dealerExtra,
              onExtraChange: setDealerExtra,
              getExtraItems: getDealerExtraItems,
            }}
          />
        ) : null}
        <AdminOrderCountryTimelineStrip
          sourceBlocks={ws.sourceBlocks}
          vin={vinBar}
          plate={plateBar}
          listingHref={listingBarHref}
          progressPct={wizardProgressPct}
          // 03.12 (audita 1. punkts A): datorā citās cilnēs viena kompakta kartīte (josla + VIN SCAN), pilnā tikai PĀRSKATS.
          compact={compactHead}
          footer={compactHead ? vinScanCard : undefined}
          onVinCopied={() => {
            setVinBarCopyFlash(true);
            window.setTimeout(() => setVinBarCopyFlash(false), 600);
          }}
          idExtra={
            <>
              {/* No lg platuma WhatsApp ir labajā sānu joslā; telefonā - dokā. Šeit tikai md-lg (17.11). */}
              <span className="hidden md:inline-flex lg:hidden">
                {whatsappPhoneDigits ? (
                  <AdminWhatsAppIconButton
                    title={`WhatsApp: ${payload.customerPhone ?? ""}`}
                    onClick={handleWhatsAppOpen}
                  />
                ) : (
                  <AdminWhatsAppIconButton disabled title="Nav klienta tālruņa WhatsApp atvēršanai" />
                )}
              </span>
              {vinBarCopyFlash ? (
                <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400" role="status">
                  OK
                </span>
              ) : null}
            </>
          }
        />
        {portfolioPortalDomId && !portfolioPortalTargetInParent ? (
          <div id={portfolioPortalDomId} className="min-h-0 min-w-0" />
        ) : null}
        {showPortfolioInline ? (
          phoneStack && isDealerOrderForMobilePanel ? (
            // 03.12 (2. kārta): dīlera pasūtījumā telefonā AUDITS «Pielikumi» ar savām sūtīšanas pogām jauca
            // (sūtīšana ir dīlera blokā). Funkcijas paliek - sakļautā rindā zem dīlera bloka.
            <details className="amx-dealer-pielikumi" data-mobile-dealer-pielikumi>
              <summary>
                <span className="min-w-0 flex-1">Pielikumi (AUDITS)</span>
                <span className="amx-dealer-pielikumi-sub">{portfolio.length ? `${portfolio.length} ${portfolio.length === 1 ? "fails" : "faili"}` : "faili, AUDITS sūtīšana"}</span>
              </summary>
              {portfolioSection}
            </details>
          ) : (
            portfolioSection
          )
        ) : null}

        {/* Datorā VIN SCAN josla redzama jebkurā cilnē (Nils 27.11: «jābūt visur»), nav sticky. */}
        {!phoneStack && !compactHead && payload.checkoutLine !== "provin_select" ? (
          <div className="amx amx-src">{vinScanCard}</div>
        ) : null}

        {(phoneStack || wizardStep === 0) ? (
          <div id="admin-m-sec-kopsavilkums" className="space-y-6">
            {!phoneStack || payload.checkoutLine === "provin_select" ? null : (
              <div className="amx amx-src">
              {vinScanCard}
              </div>
            )}
            {/* Telefonā Pielikumi / Klients / Maksājums / Auto - kompaktas rindas vienā stikla sarakstā. */}
            {dashboardSlot ? <div className="amx amx-meta">{dashboardSlot}</div> : null}
          </div>
        ) : dashboardSlot ? (
          <div className="hidden" aria-hidden>
            {dashboardSlot}
          </div>
        ) : null}

        {(phoneStack || wizardStep === 1) ? (
          <div id="admin-m-sec-avoti" className="grid min-h-0 min-w-0 grid-cols-1 gap-5 lg:grid-cols-2 amx amx-src">
            {phoneStack ? <MobileEmptySourcesToggle containerId="admin-m-sec-avoti" /> : null}
            <div id="admin-order-block-csdd" className="flex min-h-0 min-w-0 flex-col">
              <div id="admin-m-sec-nobraukums" className="contents">
              <AdminCsddSourceBlock
                value={blocksDisplaySafe.csdd}
                readOnly={false}
                onChange={(next) => updateSourceBlock("csdd", next)}
                otherRecordDates={collectWorkspaceRecordDates(blocksDisplaySafe)}
                ownerMileageRows={unifiedMileageDisplayRows}
                ownerMileageCountryRecords={ownerMileageCountryRecords}
                trafficFillLevel={traffic.csdd}
                pdfIncludeBlock={pdfVisibility.csdd}
                onPdfIncludeBlockChange={(next) => onPdfVisibilityChange({ csdd: next })}
                pdfIncludeMileageTable={pdfVisibility.csddMileageTable}
                onPdfIncludeMileageTableChange={(next) => onPdfVisibilityChange({ csddMileageTable: next })}
                pdfBloki={{
                  csddPdfWarnings: pdfVisibility.csddPdfWarnings,
                  csddPdfRestrictions: pdfVisibility.csddPdfRestrictions,
                  csddPdfMeasurements: pdfVisibility.csddPdfMeasurements,
                  csddPdfTaAnalysis: pdfVisibility.csddPdfTaAnalysis,
                }}
                onPdfBlokiChange={(key, next) => onPdfVisibilityChange({ [key]: next } as Partial<PdfVisibilitySettings>)}
                sessionId={payload.sessionId}
                orderVin={payload.vin ?? ""}
                ecsddAuto
                aiComment={aiCommentSlot("csdd")}
                photosPersistenceEnabled={orderDraftPersistenceEnabled}
                onPhotoGroupsStructuralCommit={(next) =>
                  void commitGenericSourcePhotoGroups("csdd", next)
                }
              />
              </div>
            </div>
            <div id="admin-order-block-ltab" className="flex min-h-0 min-w-0 flex-col">
              <AdminLtabSourceBlock
                value={blocksDisplaySafe.ltab}
                readOnly={false}
                onChange={(next) => updateSourceBlock("ltab", next)}
                trafficFillLevel={traffic.ltab}
                sessionId={payload.sessionId}
                ltabAuto
                orderVin={payload.vin ?? ""}
                pdfInclude={pdfVisibility.ltab}
                onPdfIncludeChange={(next) => onPdfVisibilityChange({ ltab: next })}
                aiComment={aiCommentSlot("ltab")}
                getSourceBlocks={() => wsPersistRef.current.sourceBlocks}
                applyPatchedBlocks={applyCopilotPatchedBlocks}
                photosPersistenceEnabled={orderDraftPersistenceEnabled}
                onPhotoGroupsStructuralCommit={(next) =>
                  void commitGenericSourcePhotoGroups("ltab", next)
                }
              />
            </div>
          </div>
        ) : null}

        {(phoneStack || wizardStep === 2) ? (
          <div id="admin-m-sec-negadijumi" className="grid min-h-0 min-w-0 grid-cols-1 gap-5 lg:grid-cols-2 amx amx-src">
            {phoneStack ? <MobileEmptySourcesToggle containerId="admin-m-sec-negadijumi" /> : null}
            <div id="admin-order-block-autodna" className="flex min-h-0 min-w-0 flex-col">
              <AdminVendorAvotuSourceBlock
                blockKey="autodna"
                autoPdfTimelineKeys={autoPdfTimelineKeysByBlock.get(SOURCE_BLOCK_LABELS.autodna)}
                onAutodnaPrecheck={onAutodnaPrecheck}
                value={blocksDisplaySafe.autodna}
                readOnly={false}
                onChange={(next) => updateSourceBlock("autodna", next)}
                trafficFillLevel={traffic.autodna}
                sessionId={payload.sessionId}
                pdfInclude={pdfVisibility.autodna}
                onPdfIncludeChange={(next) => onPdfVisibilityChange({ autodna: next })}
                aiComment={aiCommentSlot("autodna")}
                getSourceBlocks={() => wsPersistRef.current.sourceBlocks}
                applyPatchedBlocks={applyCopilotPatchedBlocks}
                photosPersistenceEnabled={orderDraftPersistenceEnabled}
                onPhotoGroupsStructuralCommit={(next) =>
                  void commitGenericSourcePhotoGroups("autodna", next)
                }
              />
            </div>
            <div id="admin-order-block-carvertical" className="flex min-h-0 min-w-0 flex-col">
              <AdminVendorAvotuSourceBlock
                blockKey="carvertical"
                autoPdfTimelineKeys={autoPdfTimelineKeysByBlock.get(SOURCE_BLOCK_LABELS.carvertical)}
                value={blocksDisplaySafe.carvertical}
                readOnly={false}
                onChange={(next) => updateSourceBlock("carvertical", next)}
                trafficFillLevel={traffic.carvertical}
                sessionId={payload.sessionId}
                pdfInclude={pdfVisibility.carvertical}
                onPdfIncludeChange={(next) => onPdfVisibilityChange({ carvertical: next })}
                aiComment={aiCommentSlot("carvertical")}
                getSourceBlocks={() => wsPersistRef.current.sourceBlocks}
                applyPatchedBlocks={applyCopilotPatchedBlocks}
                photosPersistenceEnabled={orderDraftPersistenceEnabled}
                onPhotoGroupsStructuralCommit={(next) =>
                  void commitGenericSourcePhotoGroups("carvertical", next)
                }
              />
            </div>
          </div>
        ) : null}

        {(phoneStack || wizardStep === WIZARD_CARFAX_STEP) ? (
          <div id="admin-order-block-carfax" className="min-w-0 amx amx-src">
            <AdminCarfaxSourceBlock
              value={blocksDisplaySafe.carfax}
              autoPdfTimelineKeys={autoPdfTimelineKeysByBlock.get(SOURCE_BLOCK_LABELS.carfax)}
              onChange={(next) => updateSourceBlock("carfax", next)}
              trafficFillLevel={traffic.carfax}
              sessionId={payload.sessionId}
              pdfInclude={pdfVisibility.carfax}
              onPdfIncludeChange={(next) => onPdfVisibilityChange({ carfax: next })}
              aiComment={aiCommentSlot("carfax")}
              getSourceBlocks={() => wsPersistRef.current.sourceBlocks}
              applyPatchedBlocks={applyCopilotPatchedBlocks}
              photosPersistenceEnabled={orderDraftPersistenceEnabled}
              onPhotoGroupsStructuralCommit={(next) =>
                void commitGenericSourcePhotoGroups("carfax", next)
              }
            />
          </div>
        ) : null}

        {(phoneStack || wizardStep === 3) ? (
          <div id="admin-order-block-auto-records" className="min-w-0 amx amx-src">
            <AdminAutoRecordsSourceBlock
              value={blocksDisplaySafe.auto_records}
              countryEvidence={workspaceCountryEvidence}
              readOnly={false}
              onChange={(next) => updateSourceBlock("auto_records", next)}
              trafficFillLevel={traffic.auto_records}
              sessionId={payload.sessionId}
              oneautoRegionBlocked={payload.oneautoRegionBlocked ?? null}
              pdfInclude={pdfVisibility.auto_records}
              onPdfIncludeChange={(next) => onPdfVisibilityChange({ auto_records: next })}
              pdfIncludeOil={pdfVisibility.autoRecordsOilInterval !== false}
              onPdfIncludeOilChange={(next) => onPdfVisibilityChange({ autoRecordsOilInterval: next })}
              pdfIncludeEquipment={pdfVisibility.autoRecordsEquipment !== false}
              onPdfIncludeEquipmentChange={(next) => onPdfVisibilityChange({ autoRecordsEquipment: next })}
              pdfIncludeOneauto={pdfVisibility.oneauto}
              onPdfIncludeOneautoChange={(next) => onPdfVisibilityChange({ oneauto: next })}
              aiComment={aiCommentSlot("auto_records")}
              aiServiceHistory={aiCommentSlot("auto_records", undefined, "serviceHistoryNotes")}
              aiOilChangeInterval={aiCommentSlot("auto_records", undefined, "oilChangeIntervalNotes")}
              photosPersistenceEnabled={orderDraftPersistenceEnabled}
              onAutoRecordsPhotoGroupsStructuralCommit={commitAutoRecordsPhotoGroupsStructural}
              getSourceBlocks={() => wsPersistRef.current.sourceBlocks}
              applyPatchedBlocks={applyCopilotPatchedBlocks}
              orderVin={vinBar}
              customerEmail={payload.customerEmail}
              canDealerRefund={dealerCanRefund}
              walletRefund={dealerWalletRefund}
              onGenerateDealerPdf={() => void openPrintReport({ dealerOnly: true })}
              onGenerateDealerPdfEn={() => void openPrintReport({ dealerOnly: true, lang: "en" })}
              onGenerateDealerPdfRu={() => void openPrintReport({ dealerOnly: true, lang: "ru" })}
              onGenerateDealerPdfDe={() => void openPrintReport({ dealerOnly: true, lang: "de" })}
              pdfLangLock={pdfLangLock}
              onUnlockPdfLang={unlockPdfLang}
              b2bClient={b2bClientOrder}
              reportLang={orderClientLang}
              walletProduct={walletMarks?.product ?? null}
              dealerPdfProgressKey={pdfJob?.key ?? null}
              dealerPdfProgressPct={pdfJob?.pct ?? null}
              dealerSend={dealerSendBridge}
              techRiskText={ws.tehniskoRiskuAnalize ?? ""}
              techRiskMap={ws.technicalRiskMap ?? null}
              dealerMajorWorkOverrides={dealerMajorWorkOverrides}
              onDealerMajorWorkOverridesChange={(next) => updateWs({ dealerMajorWorkOverrides: next })}
              {...(isDealerOrderForMobilePanel
                ? { getDealerPhotoGalleries, onDealerPhotosCommit: commitDealerPhotos }
                : {})}
            />
          </div>
        ) : null}

        {(phoneStack || wizardStep === 5) ? (
          <div id="admin-order-block-citi-avoti" className="min-w-0 amx amx-src">
            <AdminCitiAvotiSourceBlock
              value={blocksDisplaySafe.citi_avoti}
              autoPdfTimelineKeysByTitle={autoPdfTimelineKeysByBlock}
              readOnly={false}
              onChange={(next) => updateSourceBlock("citi_avoti", next)}
              trafficFillLevel={traffic.citi_avoti}
              sessionId={payload.sessionId}
              pdfInclude={pdfVisibility.citi_avoti}
              onPdfIncludeChange={(next) => onPdfVisibilityChange({ citi_avoti: next })}
              aiComment={(i) => aiCommentSlot("citi_avoti", i)}
              photosPersistenceEnabled={orderDraftPersistenceEnabled}
              onPhotoGroupsStructuralCommit={(sectionIndex, next) =>
                void commitGenericSourcePhotoGroups("citi_avoti", next, sectionIndex)
              }
              getSourceBlocks={() => wsPersistRef.current.sourceBlocks}
              applyPatchedBlocks={applyCopilotPatchedBlocks}
              orderVin={vinBar}
            />
          </div>
        ) : null}

        {(phoneStack || wizardStep === 4) ? (
          <div id="admin-order-block-cc-vin" className="min-w-0 amx amx-src">
            <AdminCcVinSourceBlock
              value={blocksDisplaySafe.cc_vin}
              readOnly={false}
              onChange={(next) => updateSourceBlock("cc_vin", next)}
              trafficFillLevel={traffic.cc_vin}
              sessionId={payload.sessionId}
              pdfInclude={pdfVisibility.cc_vin}
              onPdfIncludeChange={(next) => onPdfVisibilityChange({ cc_vin: next })}
              aiComment={aiCommentSlot("cc_vin")}
              photosPersistenceEnabled={orderDraftPersistenceEnabled}
              onPhotoGroupsStructuralCommit={commitCcVinPhotoGroupsStructural}
              getSourceBlocks={() => wsPersistRef.current.sourceBlocks}
              applyPatchedBlocks={applyCopilotPatchedBlocks}
              customerEmail={payload.customerEmail}
              b2bClient={b2bClientOrder}
              archiveBridge={dealerSendBridge}
              archiveRefreshKey={archiveRefreshKey}
              onMoveArchiveGroup={(groupId) => moveArchivePhotoGroup(groupId, "tirgus")}
            />
          </div>
        ) : null}

        {(phoneStack || wizardStep === 11) ? (
          <div id="admin-order-block-asv" className="min-w-0 amx amx-src">
            <AdminAsvSourceBlock
              value={blocksDisplaySafe.asv}
              readOnly={false}
              onChange={(next) => updateSourceBlock("asv", next)}
              trafficFillLevel={traffic.asv}
              sessionId={payload.sessionId}
              pdfInclude={pdfVisibility.asv}
              onPdfIncludeChange={(next) => onPdfVisibilityChange({ asv: next })}
              aiComment={aiCommentSlot("asv")}
              photosPersistenceEnabled={orderDraftPersistenceEnabled}
              onPhotoGroupsStructuralCommit={commitAsvPhotoGroupsStructural}
              onGenerateAsvPdf={() => void openPrintReport({ asvOnly: true })}
              orderVin={payload.vin ?? ""}
              listingUrl={payload.listingUrl ?? ""}
              getSourceBlocks={() => wsPersistRef.current.sourceBlocks}
              applyPatchedBlocks={applyCopilotPatchedBlocks}
            />
          </div>
        ) : null}

        {(phoneStack || wizardStep === 6) ? (
          <div id="admin-order-block-tjekbil" className="min-w-0 amx amx-src">
            <AdminVinRegistrySourceBlock
              blockKey="tjekbil"
              value={blocksDisplaySafe.tjekbil}
              readOnly={false}
              onChange={(next) => updateSourceBlock("tjekbil", next)}
              trafficFillLevel={traffic.tjekbil}
              sessionId={payload.sessionId}
              vin={vinBar}
              aiComment={aiCommentSlot("tjekbil")}
              pdfInclude={pdfVisibility.tjekbil}
              onPdfIncludeChange={(next) => onPdfVisibilityChange({ tjekbil: next })}
              photosPersistenceEnabled={orderDraftPersistenceEnabled}
              onPhotoGroupsStructuralCommit={(next) =>
                void commitGenericSourcePhotoGroups("tjekbil", next)
              }
            />
          </div>
        ) : null}

        {(phoneStack || wizardStep === 10) ? (
          <div id="admin-order-block-finnik" className="min-w-0 amx amx-src">
            <AdminVinRegistrySourceBlock
              blockKey="finnik"
              value={blocksDisplaySafe.finnik}
              readOnly={false}
              onChange={(next) => updateSourceBlock("finnik", next)}
              trafficFillLevel={traffic.finnik}
              sessionId={payload.sessionId}
              vin={vinBar}
              aiComment={aiCommentSlot("finnik")}
              pdfInclude={pdfVisibility.finnik}
              onPdfIncludeChange={(next) => onPdfVisibilityChange({ finnik: next })}
              photosPersistenceEnabled={orderDraftPersistenceEnabled}
              onPhotoGroupsStructuralCommit={(next) =>
                void commitGenericSourcePhotoGroups("finnik", next)
              }
              getSourceBlocks={() => wsPersistRef.current.sourceBlocks}
              applyPatchedBlocks={applyCopilotPatchedBlocks}
            />
          </div>
        ) : null}

        {(phoneStack || wizardStep === 9) ? (
          <div id="admin-order-block-estonia" className="min-w-0 amx amx-src">
            <AdminEstoniaVinRegistryPair
              mnt={blocksDisplaySafe.mnt_ee}
              lkf={blocksDisplaySafe.lkf_ee}
              onChangeMnt={(next) => updateSourceBlock("mnt_ee", next)}
              onChangeLkf={(next) => updateSourceBlock("lkf_ee", next)}
              trafficMnt={traffic.mnt_ee}
              trafficLkf={traffic.lkf_ee}
              pdfIncludeMnt={pdfVisibility.mnt_ee}
              pdfIncludeLkf={pdfVisibility.lkf_ee}
              onPdfIncludeMnt={(next) => onPdfVisibilityChange({ mnt_ee: next })}
              onPdfIncludeLkf={(next) => onPdfVisibilityChange({ lkf_ee: next })}
              aiMnt={aiCommentSlot("mnt_ee")}
              aiLkf={aiCommentSlot("lkf_ee")}
              sessionId={payload.sessionId}
              vin={vinBar}
              readOnly={false}
              photosPersistenceEnabled={orderDraftPersistenceEnabled}
              onPhotoGroupsStructuralCommitMnt={(next) =>
                void commitGenericSourcePhotoGroups("mnt_ee", next)
              }
              onPhotoGroupsStructuralCommitLkf={(next) =>
                void commitGenericSourcePhotoGroups("lkf_ee", next)
              }
            />
          </div>
        ) : null}

        {(phoneStack || wizardStep === 7) ? (
          <div id="admin-order-block-carinfo" className="min-w-0 amx amx-src">
            <AdminVinRegistrySourceBlock
              blockKey="carinfo"
              value={blocksDisplaySafe.carinfo}
              readOnly={false}
              onChange={(next) => updateSourceBlock("carinfo", next)}
              trafficFillLevel={traffic.carinfo}
              sessionId={payload.sessionId}
              vin={vinBar}
              aiComment={aiCommentSlot("carinfo")}
              pdfInclude={pdfVisibility.carinfo}
              onPdfIncludeChange={(next) => onPdfVisibilityChange({ carinfo: next })}
              photosPersistenceEnabled={orderDraftPersistenceEnabled}
              onPhotoGroupsStructuralCommit={(next) =>
                void commitGenericSourcePhotoGroups("carinfo", next)
              }
            />
          </div>
        ) : null}

        {(phoneStack || wizardStep === 8) ? (
          <div id="admin-order-block-traficom-fi" className="min-w-0 amx amx-src">
            <AdminVinRegistrySourceBlock
              blockKey="traficom_fi"
              value={blocksDisplaySafe.traficom_fi}
              readOnly={false}
              onChange={(next) => updateSourceBlock("traficom_fi", next)}
              trafficFillLevel={traffic.traficom_fi}
              sessionId={payload.sessionId}
              vin={vinBar}
              aiComment={aiCommentSlot("traficom_fi")}
              pdfInclude={pdfVisibility.traficom_fi}
              onPdfIncludeChange={(next) => onPdfVisibilityChange({ traficom_fi: next })}
              photosPersistenceEnabled={orderDraftPersistenceEnabled}
              onPhotoGroupsStructuralCommit={(next) =>
                void commitGenericSourcePhotoGroups("traficom_fi", next)
              }
              getSourceBlocks={() => wsPersistRef.current.sourceBlocks}
              applyPatchedBlocks={applyCopilotPatchedBlocks}
            />
          </div>
        ) : null}

        {(phoneStack || wizardStep === 12) ? (
          <section id="admin-m-sec-foto" className="min-w-0">
            <AdminPhoneSectionCollapse
              sessionId={payload.sessionId}
              sectionId="sludinajums"
              header={
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className={workspaceSectionTitle}>Sludinājuma analīze</h2>
                  <AdminPdfIncludeToggle
                    checked={pdfVisibility.sludinajums}
                    onChange={(next) => onPdfVisibilityChange({ sludinajums: next })}
                  />
                </div>
              }
            >
            <div className="mt-1.5 overflow-hidden rounded-xl border-0 bg-transparent shadow-[0_2px_22px_rgba(15,23,42,0.055)] dark:shadow-[0_2px_22px_rgba(0,0,0,0.4)]">
              <ListingAnalysisMainBlockTitleRow
                icon={LISTING_ANALYSIS_CHROME_LUCIDE.mainSection}
                title="SLUDINĀJUMA ANALĪZE"
                trafficStripClass={TRAFFIC_HEADER_STRIP_CLASS[traffic.listingSection]}
              />
              <div className="space-y-3 bg-transparent px-2 pb-2 pt-2">
                <AdminListingCoverPhoto
                  sessionId={payload.sessionId}
                  photo={blocksDisplaySafe.listing_analysis.coverPhoto}
                  disabled={!orderDraftPersistenceEnabled}
                  onCommit={commitListingCoverPhoto}
                />
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-stretch">
                <ListingAnalysisSubsectionHeading
                  className="h-full"
                  icon={LISTING_ANALYSIS_CHROME_LUCIDE.listingHistory}
                  title={LISTING_HISTORY_SUBSECTION_TITLE}
                >
                  <div className="h-full rounded-lg border border-[#E2E8F0] bg-transparent px-2 py-2">
                    <AdminTirgusSourceBlock
                      value={blocksDisplaySafe.tirgus}
                      readOnly={false}
                      onChange={(next) => updateSourceBlock("tirgus", next)}
                      variant="embedded"
                      aiComment={aiCommentSlot("tirgus")}
                      marketAiAllowed={payload.aiAllowed}
                      marketAiBusy={aiTirgusMarketBusy}
                      marketAiError={aiTirgusMarketErr}
                      onMarketAiAnalyze={(notes, tier) => void runAiTirgusMarket(notes, tier)}
                      listingUrl={payload.listingUrl}
                      sessionId={payload.sessionId}
                      photosPersistenceEnabled={orderDraftPersistenceEnabled}
                      onPhotoGroupsStructuralCommit={(next) =>
                        void commitGenericSourcePhotoGroups("tirgus", next)
                      }
                      onMoveArchiveGroup={(groupId) => moveArchivePhotoGroup(groupId, "cc_vin")}
                    />
                  </div>
                </ListingAnalysisSubsectionHeading>
                <div className="min-h-0 min-w-0">
                  <AdminListingAnalysisSourceBlock
                    value={blocksDisplaySafe.listing_analysis}
                    readOnly={false}
                    onChange={(next) => updateSourceBlock("listing_analysis", next)}
                    variant="priority"
                    autoGrow
                    panels="seller"
                    aiAllowed={payload.aiAllowed}
                    buildAiPayload={buildAiListingPayload}
                    runAiInBackground={runListingAiInBackground}
                    sessionId={payload.sessionId}
                    photosPersistenceEnabled={orderDraftPersistenceEnabled}
                    onListingPhotoGroupsStructuralCommit={commitListingPhotoGroupsStructural}
                    listingUrl={payload.listingUrl}
                  />
                </div>
                </div>
                <div className="min-w-0 border-t border-slate-200/75 pt-2">
                  <AdminListingAnalysisSourceBlock
                    value={blocksDisplaySafe.listing_analysis}
                    readOnly={false}
                    onChange={(next) => updateSourceBlock("listing_analysis", next)}
                    variant="priority"
                    autoGrow
                    panels="media"
                    aiAllowed={payload.aiAllowed}
                    buildAiPayload={buildAiListingPayload}
                    runAiInBackground={runListingAiInBackground}
                    sessionId={payload.sessionId}
                    photosPersistenceEnabled={orderDraftPersistenceEnabled}
                    onListingPhotoGroupsStructuralCommit={commitListingPhotoGroupsStructural}
                    listingUrl={payload.listingUrl}
                  />
                </div>
              </div>
            </div>
            </AdminPhoneSectionCollapse>
          </section>
        ) : null}

        {(phoneStack || wizardStep === 13) ? (
          <section id="admin-m-sec-komentari" className="min-w-0">
            <AdminPhoneSectionCollapse
              sessionId={payload.sessionId}
              sectionId="kopsavilkums"
              header={
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className={`${workspaceSectionTitle} flex flex-wrap items-baseline gap-x-2 gap-y-0`}>
                      <span>Kopsavilkums</span>
                    </h2>
                  </div>
                </div>
              }
            >
            <div className="amx amx-ai mt-1.5 overflow-hidden rounded-xl border-0 bg-transparent shadow-[0_2px_22px_rgba(15,23,42,0.055)] dark:shadow-[0_2px_22px_rgba(0,0,0,0.4)]">
              <ListingAnalysisMainBlockTitleRow
                icon={IRISS_CHROME_LUCIDE.mainSection}
                title="APPROVED BY IRISS"
                trafficStripClass=""
              />
              <div className="space-y-2 bg-transparent px-2 pb-2 pt-1.5">
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-stretch">
                <div className="min-h-0 min-w-0">
                  <AdminAiFieldError message={aiIncidentsSummaryErr} />
                  <AdminAiPolishRichCommentShell
                    compact
                    value={internalCommentDraft}
                    onChange={onInternalCommentChange}
                    aria-label={ADMIN_INCIDENTS_SUMMARY_LABEL}
                    label={adminCommentFieldLabel(
                      IRISS_CHROME_LUCIDE.internalNote,
                      ADMIN_INCIDENTS_SUMMARY_LABEL,
                      <AdminPdfIncludeToggle
                        checked={pdfVisibility.incidentsSummary}
                        onChange={(next) => onPdfVisibilityChange({ incidentsSummary: next })}
                      />,
                    )}
                    actions={
                      <span className="inline-flex flex-wrap items-center gap-1">
                        <AdminAiGenerateWithPrefill
                          shortLabel="AI"
                          label="Sagatavot atbildi"
                          busy={aiIncidentsSummaryBusy}
                          disabled={!payload.aiAllowed}
                          demoOnly={!payload.aiAllowed}
                          recommendedTier={AI_ADMIN_FIELD_DEFAULT_TIER.incidents}
                          onGenerate={(operatorNotes, modelTier) =>
                            void runAiIncidentsSummary(operatorNotes, modelTier)}
                        />
                        <AdminFactCheckButton
                          busy={Boolean(factCheckBusy.incidents)}
                          onClick={() => void runFactCheck("incidents", internalCommentDraft)}
                          onAiClick={payload.aiAllowed ? () => void runFactCheck("incidents", internalCommentDraft, { useAi: true }) : undefined}
                        />
                      </span>
                    }
                  />
                  <AdminFactCheckPanel
                    flags={factCheckByField.incidents?.flags}
                    dismissed={factCheckDismissed}
                    onDismiss={dismissFactCheckFlag}
                    onApplyFix={(flag) => {
                      onInternalCommentChange(applyFactCheckFixToField(internalCommentDraft, flag));
                      dismissFactCheckFlag(flag);
                    }}
                    aiFix={factCheckAiFixFor(ADMIN_INCIDENTS_SUMMARY_LABEL, internalCommentDraft, onInternalCommentChange)}
                  />
                </div>
                <div className="min-h-0 min-w-0">
                  <AdminAiFieldError message={aiMileageCommentErr} />
                  <AdminAiPolishRichCommentShell
                    compact
                    value={mileageCommentDraft}
                    onChange={onMileageCommentChange}
                    aria-label={ADMIN_MILEAGE_HISTORY_COMMENT_LABEL}
                    label={adminCommentFieldLabel(
                      IRISS_CHROME_LUCIDE.internalNote,
                      ADMIN_MILEAGE_HISTORY_COMMENT_LABEL,
                      <AdminPdfIncludeToggle
                        checked={pdfVisibility.mileageComment}
                        onChange={(next) => onPdfVisibilityChange({ mileageComment: next })}
                      />,
                    )}
                    actions={
                      <span className="inline-flex flex-wrap items-center gap-1">
                        <AdminAiGenerateWithPrefill
                          shortLabel="AI"
                          label="Sagatavot atbildi"
                          busy={aiMileageCommentBusy}
                          disabled={!payload.aiAllowed || !hasMileageDataForAi}
                          demoOnly={!payload.aiAllowed}
                          title={
                            !payload.aiAllowed
                              ? undefined
                              : !hasMileageDataForAi
                                ? "Vispirms aizpildi nobraukuma tabulas avotos"
                                : undefined
                          }
                          recommendedTier={AI_ADMIN_FIELD_DEFAULT_TIER.mileage}
                          onGenerate={(operatorNotes, modelTier) => void runAiMileageComment(operatorNotes, modelTier)}
                        />
                        <AdminFactCheckButton
                          busy={Boolean(factCheckBusy.mileage)}
                          onClick={() => void runFactCheck("mileage", mileageCommentDraft)}
                          onAiClick={payload.aiAllowed ? () => void runFactCheck("mileage", mileageCommentDraft, { useAi: true }) : undefined}
                        />
                      </span>
                    }
                  />
                  <AdminFactCheckPanel
                    flags={factCheckByField.mileage?.flags}
                    dismissed={factCheckDismissed}
                    onDismiss={dismissFactCheckFlag}
                    onApplyFix={(flag) => {
                      onMileageCommentChange(applyFactCheckFixToField(mileageCommentDraft, flag));
                      dismissFactCheckFlag(flag);
                    }}
                    aiFix={factCheckAiFixFor(ADMIN_MILEAGE_HISTORY_COMMENT_LABEL, mileageCommentDraft, onMileageCommentChange)}
                  />
                  <AdminOdometerAnomalyPanel
                    rows={unifiedMileageDisplayRows}
                    overrides={odometerAnomalyOverrides}
                    onOverride={(next, anomaly) => {
                      const prevOv = odometerAnomalyOverrides.find((o) => o.key === next.key);
                      // Atkārtots klikšķis uz to pašu - atsauc lēmumu.
                      const undo = prevOv?.action === next.action;
                      updateWs({
                        odometerAnomalyOverrides: [
                          ...odometerAnomalyOverrides.filter((o) => o.key !== next.key && o.key !== anomaly.legacyKey),
                          ...(undo ? [] : [next]),
                        ],
                      });
                      const { fp, rule, pair } = odometerFingerprint(anomaly, payload.vin);
                      recordContradictionVerdict(
                        { origin: "odometer", fp, rule, pair, severity: anomaly.class === "rollback" ? "E" : "W" },
                        next.action === "dismiss" ? "dismiss" : "confirm",
                      );
                    }}
                  />
                </div>
                </div>
                <AdminListingAnalysisPhotos
                  sessionId={payload.sessionId}
                  photoGroups={ws.incidentPhotoGroups ?? []}
                  disabled={!orderDraftPersistenceEnabled}
                  onPhotoGroupsStructuralCommit={(next) =>
                    void commitIncidentPhotoGroupsStructural(next as IncidentPhotoGroup[])
                  }
                  apiBasePath="/api/admin/incident-photo"
                  maxPhotos={INCIDENT_MAX_PHOTOS}
                  emptyGroup={emptyIncidentPhotoGroup}
                  sectionTitle="Bojājumu fotogrāfijas"
                  headerActions={
                    <AdminPdfIncludeToggle
                      checked={pdfVisibility.incidentPhotos}
                      onChange={(next) => onPdfVisibilityChange({ incidentPhotos: next })}
                    />
                  }
                />
                <div className="min-w-0">
                  <AdminAiFieldError message={aiTechnicalRisksErr} />
                  {powertrainCommentStale ? (
                    <p className="mb-1 text-[11px] text-amber-800">{POWERTRAIN_REGENERATE_PROMPT_LV}</p>
                  ) : null}
                  <AdminAiPolishRichCommentShell
                    value={ws.tehniskoRiskuAnalize ?? ""}
                    onChange={(next) => updateWs({ tehniskoRiskuAnalize: next })}
                    aria-label={ADMIN_TECHNICAL_RISKS_LABEL}
                    label={adminCommentFieldLabel(
                      IRISS_CHROME_LUCIDE.technicalRisks,
                      ADMIN_SUMMARY_SECTION_RISK_HEADING,
                      <AdminPdfIncludeToggle
                        checked={pdfVisibility.irissTechnicalRisks}
                        onChange={(next) => onPdfVisibilityChange({ irissTechnicalRisks: next })}
                      />,
                    )}
                    actions={
                      <span className="inline-flex flex-wrap items-center gap-1">
                        <AdminAiGenerateWithPrefill
                          shortLabel="AI"
                          label="Ģenerēt analīzi"
                          busy={aiTechnicalRisksBusy}
                          disabled={!payload.aiAllowed}
                          demoOnly={!payload.aiAllowed}
                          recommendedTier={AI_ADMIN_FIELD_DEFAULT_TIER.technical_risks}
                          onGenerate={(operatorNotes, modelTier) =>
                            void runAiTechnicalRiskAnalysis(operatorNotes, modelTier)}
                        />
                        <AdminFactCheckButton
                          busy={Boolean(factCheckBusy.technical_risks)}
                          onClick={() => void runFactCheck("technical_risks", ws.tehniskoRiskuAnalize ?? "")}
                          onAiClick={payload.aiAllowed ? () => void runFactCheck("technical_risks", ws.tehniskoRiskuAnalize ?? "", { useAi: true }) : undefined}
                        />
                      </span>
                    }
                  />
                  <AdminFactCheckPanel
                    flags={factCheckByField.technical_risks?.flags}
                    dismissed={factCheckDismissed}
                    onDismiss={dismissFactCheckFlag}
                    onApplyFix={(flag) => {
                      updateWs({
                        tehniskoRiskuAnalize: applyFactCheckFixToField(ws.tehniskoRiskuAnalize ?? "", flag),
                      });
                      dismissFactCheckFlag(flag);
                    }}
                    aiFix={factCheckAiFixFor(ADMIN_SUMMARY_SECTION_RISK_HEADING, ws.tehniskoRiskuAnalize ?? "", (html) =>
                      updateWs({ tehniskoRiskuAnalize: html }),
                    )}
                  />
                  <AdminTechnicalRiskMapPanel
                    sessionId={payload.sessionId}
                    map={ws.technicalRiskMap}
                    lintWarning={aiTechnicalRisksLintWarning}
                    operatorFlags={aiTechnicalRisksOperatorFlags}
                    onHideCostBandsChange={(hide) => {
                      const current = wsPersistRef.current.technicalRiskMap;
                      if (!current) return;
                      updateWs({
                        technicalRiskMap: hide
                          ? { ...current, hide_cost_bands: true }
                          : { ...current, hide_cost_bands: undefined },
                      });
                    }}
                  />
                </div>
                <div className="min-w-0">
                  <AdminAiFieldError message={aiInspectionErr} />
                  <AdminAiPolishRichCommentShell
                    value={ws.apskatesPlāns ?? ""}
                    onChange={(next) => updateWs({ apskatesPlāns: next })}
                    aria-label={ADMIN_SUMMARY_SECTION_INSPECTION_HEADING}
                    label={adminCommentFieldLabel(
                      IRISS_CHROME_LUCIDE.inspection,
                      ADMIN_SUMMARY_SECTION_INSPECTION_HEADING,
                      <AdminPdfIncludeToggle
                        checked={pdfVisibility.irissInspection}
                        onChange={(next) => onPdfVisibilityChange({ irissInspection: next })}
                      />,
                    )}
                    actions={
                      <span className="inline-flex flex-wrap items-center gap-1">
                        <AdminAiGenerateWithPrefill
                          shortLabel="AI"
                          label="Ģenerēt ieteikumus"
                          busy={aiInspectionBusy}
                          disabled={!payload.aiAllowed}
                          demoOnly={!payload.aiAllowed}
                          recommendedTier={AI_ADMIN_FIELD_DEFAULT_TIER.inspection}
                          onGenerate={(operatorNotes, modelTier) =>
                            void runAiInspectionRecommendations(operatorNotes, modelTier)}
                        />
                        <AdminFactCheckButton
                          busy={Boolean(factCheckBusy.inspection)}
                          onClick={() => void runFactCheck("inspection", ws.apskatesPlāns ?? "")}
                          onAiClick={payload.aiAllowed ? () => void runFactCheck("inspection", ws.apskatesPlāns ?? "", { useAi: true }) : undefined}
                        />
                      </span>
                    }
                  />
                  <AdminFactCheckPanel
                    flags={factCheckByField.inspection?.flags}
                    dismissed={factCheckDismissed}
                    onDismiss={dismissFactCheckFlag}
                    onApplyFix={(flag) => {
                      updateWs({
                        apskatesPlāns: applyFactCheckFixToField(ws.apskatesPlāns ?? "", flag),
                      });
                      dismissFactCheckFlag(flag);
                    }}
                    aiFix={factCheckAiFixFor(ADMIN_SUMMARY_SECTION_INSPECTION_HEADING, ws.apskatesPlāns ?? "", (html) =>
                      updateWs({ apskatesPlāns: html }),
                    )}
                  />
                </div>
                <div className="min-w-0">
                  <AdminAiFieldError message={aiSummaryErr} />
                  <AdminAiPolishRichCommentShell
                    value={ws.iriss ?? ""}
                    onChange={setIrissSummary}
                    aria-label="Galvenais kopsavilkums klientam"
                    label={adminCommentFieldLabel(
                      IRISS_CHROME_LUCIDE.summary,
                      ADMIN_SUMMARY_SECTION_SUMMARY_HEADING,
                      <AdminPdfIncludeToggle
                        checked={pdfVisibility.irissSummary}
                        onChange={(next) => onPdfVisibilityChange({ irissSummary: next })}
                      />,
                    )}
                    actions={
                      <span className="inline-flex flex-wrap items-center gap-1">
                        <AdminAiGenerateWithPrefill
                          shortLabel="AI"
                          label="Sagatavot atbildi"
                          busy={aiSummaryBusy}
                          disabled={!payload.aiAllowed}
                          demoOnly={!payload.aiAllowed}
                          recommendedTier={AI_ADMIN_FIELD_DEFAULT_TIER.summary}
                          onGenerate={(operatorNotes, modelTier) => void runAiSummaryAnalysis(operatorNotes, modelTier)}
                        />
                        <AdminFactCheckButton
                          busy={Boolean(factCheckBusy.summary)}
                          onClick={() => void runFactCheck("summary", ws.iriss ?? "")}
                          onAiClick={payload.aiAllowed ? () => void runFactCheck("summary", ws.iriss ?? "", { useAi: true }) : undefined}
                        />
                      </span>
                    }
                  />
                  <AdminFactCheckPanel
                    flags={factCheckByField.summary?.flags}
                    dismissed={factCheckDismissed}
                    onDismiss={dismissFactCheckFlag}
                    onApplyFix={(flag) => {
                      setIrissSummary(applyFactCheckFixToField(ws.iriss ?? "", flag));
                      dismissFactCheckFlag(flag);
                    }}
                    aiFix={factCheckAiFixFor(ADMIN_SUMMARY_SECTION_SUMMARY_HEADING, ws.iriss ?? "", setIrissSummary)}
                  />
                </div>
                <AdminOrderAiKnowledgeUsed sessionId={payload.sessionId} />
                <div className="min-w-0">
                  <AdminAiFieldError message={aiSourcesComparisonErr} />
                  <AdminAiPolishRichCommentShell
                    compact
                    value={sourcesComparisonCommentDraft}
                    onChange={onSourcesComparisonCommentChange}
                    aria-label={ADMIN_SOURCES_COMPARISON_LABEL}
                    label={adminCommentFieldLabel(IRISS_CHROME_LUCIDE.sourcesComparison, ADMIN_SOURCES_COMPARISON_LABEL)}
                    actions={
                      <span className="inline-flex flex-wrap items-center gap-1">
                        <AdminAiGenerateWithPrefill
                          shortLabel="AI"
                          label="Salīdzināt avotus"
                          busy={aiSourcesComparisonBusy}
                          disabled={!payload.aiAllowed || !hasSourceDataForAi}
                          demoOnly={!payload.aiAllowed}
                          title={
                            !payload.aiAllowed
                              ? undefined
                              : !hasSourceDataForAi
                                ? "Vispirms aizpildi avotu sadaļas"
                                : undefined
                          }
                          recommendedTier={AI_ADMIN_FIELD_DEFAULT_TIER.sources_comparison}
                          onGenerate={(operatorNotes, modelTier) =>
                            void runAiSourcesComparison(operatorNotes, modelTier)}
                        />
                        <AdminFactCheckButton
                          busy={Boolean(factCheckBusy.sources_comparison)}
                          onClick={() => void runFactCheck("sources_comparison", sourcesComparisonCommentDraft)}
                          onAiClick={payload.aiAllowed ? () => void runFactCheck("sources_comparison", sourcesComparisonCommentDraft, { useAi: true }) : undefined}
                        />
                      </span>
                    }
                  />
                  <AdminFactCheckPanel
                    flags={factCheckByField.sources_comparison?.flags}
                    dismissed={factCheckDismissed}
                    onDismiss={dismissFactCheckFlag}
                    onApplyFix={(flag) => {
                      onSourcesComparisonCommentChange(
                        applyFactCheckFixToField(sourcesComparisonCommentDraft, flag),
                      );
                      dismissFactCheckFlag(flag);
                    }}
                    aiFix={factCheckAiFixFor(
                      ADMIN_SOURCES_COMPARISON_LABEL,
                      sourcesComparisonCommentDraft,
                      onSourcesComparisonCommentChange,
                    )}
                  />
                </div>
              </div>
            </div>
            </AdminPhoneSectionCollapse>
          </section>
        ) : null}
      </div>

      {/* 28.11 (Nils 2): gatavā PDF teksti (kartītes, signāli, tulkojumi) - tikai brīdinājumi, PDF nebloķē. */}
      <div className={`mx-auto w-full min-w-0 ${ADMIN_CONTENT_MAX}`}>
        <AdminFactCheckPanel
          title="PDF teksti"
          flags={pdfTextFactFlags(factCheckByField, pdfTextFieldLabels)}
          dismissed={factCheckDismissed}
          onDismiss={dismissFactCheckFlag}
        />
      </div>

      {/* Telefonā PDF ir apakšējā doka sheet; fiksētā kājene paliek tikai md+. */}
      <div
        data-order-pdf-bar
        className={`fixed bottom-0 left-0 right-0 z-40 hidden border-t border-[var(--admin-border-subtle)] bg-[var(--admin-footer-bg)] px-3 py-2.5 shadow-[0_-4px_24px_rgba(15,23,42,0.06)] backdrop-blur-sm dark:shadow-[0_-4px_24px_rgba(0,0,0,0.35)] ${
          adminOverlayCovered ? "" : "md:block"
        }`}
      >
        <div className={`mx-auto flex w-full min-w-0 flex-nowrap items-center justify-end gap-2 ${ADMIN_CONTENT_MAX}`}>
          <AdminSourceConsistencyBar
            issues={sourceIssues}
            onVerdict={(issue, verdict) =>
              recordContradictionVerdict(
                { origin: "source", fp: issue.fp, rule: issue.rule, pair: issue.pair, severity: issue.originalSeverity },
                verdict,
              )
            }
          />
          <AdminPdfIncludeToggle
            label="Izvilkums"
            checked={pdfVisibility.izvilkums === true}
            onChange={(next) => onPdfVisibilityChange({ izvilkums: next })}
          />
          <AdminPdfLangSplitButton
            label="Ģenerēt PDF"
            busyLabel={pdfFamilyBusy("pdf")}
            disabled={pdfJob !== null}
            lockLang={pdfLangLock}
            onUnlockLang={unlockPdfLang}
            toneClass="provin-tone provin-tone-primary border border-[#1d1d1f] bg-[#1d1d1f] text-white shadow-sm hover:bg-black"
            onPrimary={() => void openPrintReport()}
            onLang={(lang) => void openPrintReport({ lang })}
          />
          <AdminOtherPdfMenu
            toneClass={PDF_FOOTER_NEUTRAL_TONE}
            lockLang={pdfLangLock}
            onUnlockLang={unlockPdfLang}
            entries={orderOtherPdfEntries({
              pdfBusy: pdfJob !== null,
              familyBusy: pdfFamilyBusy,
              inkBusy: pdfJob?.key === "ink" ? `${pdfJob.pct}%` : null,
              archiveBusy: archivePdfBusy,
              openPrintReport: (opts) => void openPrintReport(opts),
              openAuctionArchivePdf: (showPrices) => void openAuctionArchivePdf(showPrices),
              openOemDealerReport: () => void openOemDealerReport(),
            })}
          />
          {/* «+ Extra» un «Signāli» tikai dīlera datu pasūtījumos (Nils 01.12: AUDITS / Business / MINI tos nevajag). */}
          {isDealerOrderForMobilePanel ? (
            <>
              <AdminDealerExtraMenu
                toneClass={PDF_FOOTER_NEUTRAL_TONE}
                getItems={getDealerExtraItems}
                selected={dealerExtra}
                onChange={setDealerExtra}
              />
              <AdminDealerSignalsMenu
                toneClass={PDF_FOOTER_NEUTRAL_TONE}
                previewLang={orderClientLang}
                sessionId={payload.sessionId}
                state={ws.dealerSignals}
                detect={detectDealerSignalKinds}
                onChange={setDealerSignals}
              />
            </>
          ) : null}
          <button
            type="button"
            data-report-preview-button
            disabled={pdfJob !== null}
            onClick={() => openReportPreview()}
            className={`inline-flex h-9 shrink-0 items-center rounded-lg px-3 text-[11px] font-semibold tracking-tight disabled:opacity-40 ${PDF_FOOTER_NEUTRAL_TONE}`}
          >
            Priekšskats
          </button>
        </div>
      </div>
      <AdminReportPreviewDialog
        open={reportPreview !== null}
        vin={vinBar}
        html={reportPreview?.html ?? null}
        busy={reportPreview?.busy === true}
        error={reportPreview?.error ?? null}
        onClose={closeReportPreview}
      />
      {factCheckPublishItems && typeof document !== "undefined"
        ? createPortal(
            <AdminFactCheckPublishConfirm
              items={factCheckPublishItems}
              onBack={() => {
                pendingPrintOptsRef.current?.onServerPdf?.(null, "Atcelts faktu pārbaudē.");
                pendingPrintOptsRef.current = undefined;
                setFactCheckPublishItems(null);
              }}
              onContinue={() => {
                const opts = pendingPrintOptsRef.current;
                pendingPrintOptsRef.current = undefined;
                setFactCheckPublishItems(null);
                factCheckPdfSkipRef.current = true;
                void openPrintReport(opts);
              }}
            />,
            document.body,
          )
        : null}
    </div>
    </AdminAutoIngestChipProvider>
    </AdminPdfClientLangContext.Provider>
    </AdminClientLangControlContext.Provider>
    </ContradictionFeedbackContext.Provider>
    </ListingCoverPickContext.Provider>
    </PdfFieldTogglesProvider>
  );
}
