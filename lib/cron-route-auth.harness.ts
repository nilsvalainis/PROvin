import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

/** Izdomāta vērtība testos (publisks repo). */
export const FAKE_CRON_SECRET = "test-cron-secret-fake-32chars-xx";
export const FAKE_BACKUP_SECRET = "test-backup-cron-secret-fake-xx";
export const FAKE_DEALER_CRON = "test-dealer-data-cron-secret-xx";
export const FAKE_IRISS_LISTINGS_CRON = "test-iriss-listings-cron-fake";
export const FAKE_BEARER_TOKEN_32 = "fake-internal-bearer-token-32ch";

const REPO = process.cwd();
const CRON_DIR = path.join(REPO, "app/api/cron");

export type CronRouteSpec = {
  slug: string;
  method: "GET" | "POST";
  /** Moduļi, kuru eksportus atmock pirms importa (auth neveiksmes gadījumā netiek izsaukti). */
  mocks: Array<{ module: string; exportName: string }>;
  extraEnv?: Record<string, string>;
};

/** Katrs app/api/cron slug ar galveno darba funkciju mockam. */
export const CRON_ROUTE_SPECS: CronRouteSpec[] = [
  { slug: "admin-audit-sla-warning", method: "GET", mocks: [{ module: "@/lib/admin-audit-sla-warning-run", exportName: "runAdminAuditSlaWarnings" }] },
  { slug: "admin-drafts-daily-backup", method: "GET", mocks: [{ module: "@/lib/admin-drafts-daily-backup", exportName: "runDailyAdminDraftBackup" }], extraEnv: { ADMIN_DRAFT_BACKUP_CRON_SECRET: FAKE_BACKUP_SECRET } },
  { slug: "auction-archive-remind", method: "GET", mocks: [{ module: "@/lib/auction-archive-offer-service", exportName: "runAuctionArchiveReminders" }] },
  { slug: "business-poga-digest", method: "GET", mocks: [{ module: "@/lib/business-poga-digest-run", exportName: "runBusinessPogaDigest" }] },
  { slug: "contradiction-dismissed-digest", method: "GET", mocks: [{ module: "@/lib/contradiction-feedback-store", exportName: "loadDismissedFeedbackDigest" }] },
  { slug: "contradiction-feedback-weekly", method: "GET", mocks: [{ module: "@/lib/contradiction-feedback-store", exportName: "loadContradictionFeedbackSummary" }] },
  { slug: "csdd-paid-auto", method: "GET", mocks: [{ module: "@/lib/csdd-paid-auto", exportName: "runCsddPaidAutoSweep" }] },
  { slug: "dealer-coverage-refresh", method: "GET", mocks: [{ module: "@/lib/dealer-coverage-kb-store", exportName: "runDealerCoverageRefresh" }] },
  {
    slug: "dealer-data-sweep",
    method: "GET",
    mocks: [
      { module: "@/lib/dealer-data-job", exportName: "runDealerDataJob" },
      { module: "@/lib/dealer-data-alert", exportName: "sendDealerDataAlertIfNeeded" },
      { module: "@/lib/dealer-data-job-store", exportName: "listUnfinishedDealerDataJobs" },
      { module: "@/lib/order-plate-vin-resolve", exportName: "retryDealerNoVinFromPlate" },
      { module: "@/lib/quick-eval-auto", exportName: "sweepQuickEvalSmartId" },
      { module: "@/lib/thecarapi-photo-wait-index", exportName: "sweepThecarapiPhotoWait" },
      { module: "@/lib/order-photo-dropbox", exportName: "sweepOrderPhotoDropbox" },
    ],
    extraEnv: { ADMIN_DEALER_DATA_CRON_SECRET: FAKE_DEALER_CRON },
  },
  { slug: "iriss-autoparks-registrs", method: "GET", mocks: [{ module: "@/lib/iriss-autoparks-registry-dropbox", exportName: "runAutoparksRegistryImport" }] },
  { slug: "iriss-listings-daily-sync", method: "GET", mocks: [{ module: "@/lib/iriss-listings-sync", exportName: "runIrissListingsDailySync" }], extraEnv: { ADMIN_IRISS_LISTINGS_CRON_SECRET: FAKE_IRISS_LISTINGS_CRON } },
  { slug: "iriss-marketplace-auto", method: "GET", mocks: [{ module: "@/lib/marketplace/auto-load", exportName: "runMarketplaceAutoLoadNow" }], extraEnv: { ADMIN_IRISS_LISTINGS_CRON_SECRET: FAKE_IRISS_LISTINGS_CRON } },
  { slug: "iriss-marketplace-ttl", method: "GET", mocks: [{ module: "@/lib/marketplace/store", exportName: "purgeExpiredMarketplaceListings" }], extraEnv: { ADMIN_IRISS_LISTINGS_CRON_SECRET: FAKE_IRISS_LISTINGS_CRON } },
  { slug: "iriss-offer-deadlines", method: "GET", mocks: [{ module: "@/lib/iriss-offer-expiry-run", exportName: "runIrissOfferExpiryNotices" }] },
  { slug: "iriss-waybill-reminders", method: "GET", mocks: [{ module: "@/lib/iriss-waybill-reminders", exportName: "runWaybillReminders" }, { module: "@/lib/iriss-waybill-dropbox", exportName: "sweepWaybillRequestsToDropbox" }] },
  { slug: "izmaksas-snapshots", method: "GET", mocks: [{ module: "@/lib/admin-costs-refresh", exportName: "refreshCostSnapshots" }] },
  { slug: "morning-summary", method: "GET", mocks: [{ module: "@/lib/admin-morning-summary-load", exportName: "loadMorningSummary" }] },
  { slug: "order-auto-intake", method: "POST", mocks: [{ module: "@/lib/order-auto-intake", exportName: "runOrderAutoIntake" }] },
  { slug: "order-listing-history-retry", method: "POST", mocks: [{ module: "@/lib/order-listing-history-retry", exportName: "runListingHistoryRetries" }] },
  { slug: "quick-eval-cleanup", method: "GET", mocks: [{ module: "@/lib/quick-eval-service", exportName: "cleanupExpiredQuickEvals" }] },
  { slug: "review-ask", method: "GET", mocks: [{ module: "@/lib/review-ask-cron", exportName: "runReviewAskCron" }] },
  { slug: "termini-atgadinajumi", method: "GET", mocks: [{ module: "@/lib/termini/run", exportName: "runTerminiReminders" }] },
  { slug: "unpaid-orders-remind", method: "GET", mocks: [{ module: "@/lib/admin-unpaid-remind-cron", exportName: "runUnpaidOrdersAdminReminder" }] },
  { slug: "vin-memory-auction-ingest", method: "GET", mocks: [{ module: "@/lib/vin-memory-auction-ingest", exportName: "runVinMemoryAuctionIngest" }] },
  { slug: "vin-memory-lot-vins", method: "GET", mocks: [{ module: "@/lib/vin-memory-lot-vins-run", exportName: "runVinMemoryLotVins" }] },
  { slug: "vin-memory-sync", method: "GET", mocks: [{ module: "@/lib/vin-memory-sync", exportName: "runVinMemorySync" }] },
  { slug: "vin-model-learn", method: "GET", mocks: [{ module: "@/lib/vin-model-learn-store", exportName: "runVinModelLearn" }] },
  { slug: "vin-scan-canary", method: "GET", mocks: [{ module: "@/lib/vin-scan/canary-run", exportName: "runVinScanCanaryWithAlert" }] },
];

export type InternalBearerRouteSpec = {
  pathname: string;
  importPath: string;
  method: "GET" | "POST";
  envKey: string;
  envValue: string;
  mocks: Array<{ module: string; exportName: string }>;
  /** POST ķermenis (ja vajag validācijai pēc auth). */
  body?: string;
  /** GET query (ja vajag). */
  url?: string;
};

export const INTERNAL_BEARER_ROUTE_SPECS: InternalBearerRouteSpec[] = [
  {
    pathname: "/api/ctr/ingest",
    importPath: "@/app/api/ctr/ingest/route",
    method: "POST",
    envKey: "CTR_INGEST_TOKEN",
    envValue: FAKE_BEARER_TOKEN_32,
    mocks: [
      { module: "@/lib/checkthisreg-ingest", exportName: "receiveCtrDocumentChunk" },
      { module: "@/lib/checkthisreg-ingest", exportName: "finalizeCtrIngest" },
      { module: "@/lib/checkthisreg-ingest", exportName: "retryCtrPending" },
    ],
    body: JSON.stringify({ action: "retry_pending" }),
  },
  {
    pathname: "/api/ecsdd/paid-sms",
    importPath: "@/app/api/ecsdd/paid-sms/route",
    method: "GET",
    envKey: "ECSDD_PAID_API_TOKEN",
    envValue: FAKE_BEARER_TOKEN_32,
    mocks: [{ module: "@/lib/ecsdd-paid", exportName: "requestEcsddPaidSmsLink" }, { module: "@/lib/ecsdd-paid-store", exportName: "readAutoSms" }],
    url: "http://test.local/api/ecsdd/paid-sms?query=ZZ999-9",
  },
  {
    pathname: "/api/ecsdd/relay-callback",
    importPath: "@/app/api/ecsdd/relay-callback/route",
    method: "POST",
    envKey: "ECSDD_RELAY_TOKEN",
    envValue: FAKE_BEARER_TOKEN_32,
    mocks: [{ module: "@/lib/ecsdd-auto", exportName: "handleEcsddSessionEvent" }],
    body: JSON.stringify({ kind: "session", session: { state: "idle" } }),
  },
  {
    pathname: "/api/ltab/relay-callback",
    importPath: "@/app/api/ltab/relay-callback/route",
    method: "POST",
    envKey: "LTAB_RELAY_TOKEN",
    envValue: FAKE_BEARER_TOKEN_32,
    mocks: [{ module: "@/lib/ltab-auto", exportName: "handleLtabRelayEvent" }],
    body: JSON.stringify({ ref: "cs_test_session_id_xx", state: "error" }),
  },
  {
    pathname: "/api/traficom/relay-callback",
    importPath: "@/app/api/traficom/relay-callback/route",
    method: "POST",
    envKey: "TRAFICOM_RELAY_TOKEN",
    envValue: FAKE_BEARER_TOKEN_32,
    mocks: [{ module: "@/lib/traficom-fi-auto", exportName: "handleTraficomFiRelayEvent" }],
    body: JSON.stringify({ ref: "cs_test_session_id_xx", state: "error" }),
  },
  {
    pathname: "/api/autodna/relay-callback",
    importPath: "@/app/api/autodna/relay-callback/route",
    method: "POST",
    envKey: "AUTODNA_RELAY_TOKEN",
    envValue: FAKE_BEARER_TOKEN_32,
    mocks: [{ module: "@/lib/autodna-auto", exportName: "handleAutodnaRelayEvent" }],
    body: JSON.stringify({ ref: "cs_test_session_id_xx", state: "error" }),
  },
  {
    pathname: "/api/carvertical/relay-callback",
    importPath: "@/app/api/carvertical/relay-callback/route",
    method: "POST",
    envKey: "CARVERTICAL_RELAY_TOKEN",
    envValue: FAKE_BEARER_TOKEN_32,
    mocks: [{ module: "@/lib/carvertical-auto", exportName: "handleCarverticalRelayEvent" }],
    body: JSON.stringify({ ref: "cs_test_session_id_xx", state: "error" }),
  },
  {
    pathname: "/api/ecsdd/pdf-inbox",
    importPath: "@/app/api/ecsdd/pdf-inbox/route",
    method: "POST",
    envKey: "CSDD_PDF_INBOX_TOKEN",
    envValue: FAKE_BEARER_TOKEN_32,
    mocks: [{ module: "@/lib/admin-orders", exportName: "listAdminOrders" }],
    body: JSON.stringify({ pdfBase64: "YSVi", fileName: "test.pdf" }),
  },
  {
    pathname: "/api/carfax/pdf-inbox",
    importPath: "@/app/api/carfax/pdf-inbox/route",
    method: "POST",
    envKey: "CSDD_PDF_INBOX_TOKEN",
    envValue: FAKE_BEARER_TOKEN_32,
    mocks: [{ module: "@/lib/carfax-inbox", exportName: "receiveCarfaxInboxChunk" }],
    body: JSON.stringify({ md5: "a".repeat(32), fileName: "x.pdf", chunkIndex: 0, chunkCount: 1, chunkBase64: "YSVi" }),
  },
  {
    pathname: "/api/carvertical/login-code",
    importPath: "@/app/api/carvertical/login-code/route",
    method: "POST",
    envKey: "CSDD_PDF_INBOX_TOKEN",
    envValue: FAKE_BEARER_TOKEN_32,
    mocks: [{ module: "@/lib/carvertical-auto", exportName: "submitCarverticalEmailCode" }],
    body: JSON.stringify({ code: "123456", receivedAt: "2026-01-01T00:00:00Z" }),
  },
  {
    pathname: "/api/iriss/csdd-registrs",
    importPath: "@/app/api/iriss/csdd-registrs/route",
    method: "POST",
    envKey: "IRISS_CSDD_REGISTRS_TOKEN",
    envValue: FAKE_BEARER_TOKEN_32,
    mocks: [{ module: "@/lib/iriss-autoparks-registry-dropbox", exportName: "runAutoparksRegistryPush" }],
    body: JSON.stringify({ snapshot: [] }),
  },
];

const AUTH_GUARD_RE =
  /cronSecretGate\(|authorizeMorningSummaryCron\(|authorizeCostSnapshotCron\(|bearerMatchesAnySecret\(|orderAutoIntakeRouteGate\(|listingHistoryRetryRouteGate\(|missing_cron_secret|isAuthorized\(|verifyCtrIngestToken\(|verifyEcsddPaidApiToken\(|verifyEcsddRelayToken\(|verifyLtabRelayToken\(|verifyAutodnaRelayToken\(|verifyCarverticalRelayToken\(|verifyCsddRegistrsToken\(|timingSafeEqual\(|extractBearerToken\(/;

export function listCronRouteSlugs(): string[] {
  return readdirSync(CRON_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

export function cronRouteFileExists(slug: string): boolean {
  return existsSync(path.join(CRON_DIR, slug, "route.ts"));
}

export function readVercelCronPaths(): string[] {
  const vercel = JSON.parse(readFileSync(path.join(REPO, "vercel.json"), "utf8")) as {
    crons: Array<{ path: string }>;
  };
  return vercel.crons.map((c) => c.path);
}

export function cronRouteUsesAuthGuard(slug: string): boolean {
  const src = readFileSync(path.join(CRON_DIR, slug, "route.ts"), "utf8");
  return AUTH_GUARD_RE.test(src);
}

const STACK_LINE_RE = /\n\s+at\s+/;
const NODE_MODULES_RE = /node_modules/;
const APP_API_PATH_RE = new RegExp("/app/api/");
const LIB_PATH_RE = new RegExp("/lib/");
const SOURCE_LINE_RE = new RegExp("\\.tsx?:\\d+");

/** Atbilde nedrīkst nopludināt stack vai failu ceļus. */
export function responseBodyLooksSafe(text: string): boolean {
  if (STACK_LINE_RE.test(text)) return false;
  if (NODE_MODULES_RE.test(text)) return false;
  if (APP_API_PATH_RE.test(text)) return false;
  if (LIB_PATH_RE.test(text)) return false;
  if (SOURCE_LINE_RE.test(text)) return false;
  return true;
}