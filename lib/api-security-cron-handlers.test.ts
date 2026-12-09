/**
 * Cron handleri: bez CRON_SECRET / nepareizs Bearer, autorizēts ar mockiem (bez tīkla).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => unknown) => {
    void fn();
  },
}));

vi.mock("@/lib/quick-eval-service", () => ({ cleanupExpiredQuickEvals: vi.fn(async () => ({ removed: 0 })) }));
vi.mock("@/lib/review-ask-cron", () => ({ runReviewAskCron: vi.fn(async () => ({ ok: true, sent: 0 })) }));
vi.mock("@/lib/termini/run", () => ({ runTerminiReminders: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/admin-unpaid-remind-cron", () => ({
  runUnpaidOrdersAdminReminder: vi.fn(async () => ({ ok: true, notified: 0, pushSent: 0 })),
}));
vi.mock("@/lib/vin-memory-auction-ingest", () => ({ runVinMemoryAuctionIngest: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/vin-memory-lot-vins-run", () => ({ runVinMemoryLotVins: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/vin-memory-sync", () => ({ runVinMemorySync: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/vin-model-learn-store", () => ({ runVinModelLearn: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/vin-scan/canary-run", () => ({ runVinScanCanaryWithAlert: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/admin-audit-sla-warning-run", () => ({ runAdminAuditSlaWarnings: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/admin-drafts-daily-backup", () => ({ runDailyAdminDraftBackup: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/auction-archive-offer-service", () => ({ runAuctionArchiveReminders: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/business-poga-digest-run", () => ({ runBusinessPogaDigest: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/contradiction-feedback-store", () => ({
  loadDismissedFeedbackDigest: vi.fn(async () => ({ count: 0, rows: [] })),
  loadContradictionFeedbackSummary: vi.fn(async () => ({ total: 0 })),
}));
vi.mock("@/lib/contradiction-feedback", () => ({
  formatDismissedFeedbackDigest: () => "ok",
  contradictionWeeklyPushBody: () => "ok",
}));
vi.mock("@/lib/admin-push", () => ({
  isAdminPushConfigured: () => false,
  sendAdminPush: vi.fn(async () => ({ sent: 0, removed: 0 })),
}));
const runCsddPaidAutoSweep = vi.fn(async () => ({ open: 0, processed: 0 }));
vi.mock("@/lib/csdd-paid-auto", () => ({ runCsddPaidAutoSweep }));
vi.mock("@/lib/csdd-paid-auto-logic", () => ({ csddPaidAutoEnabled: () => false }));
vi.mock("@/lib/dealer-coverage-kb-store", () => ({ runDealerCoverageRefresh: vi.fn(async () => ({ ok: true })) }));
const runDealerDataJob = vi.fn();
vi.mock("@/lib/dealer-data-job", () => ({ runDealerDataJob }));
vi.mock("@/lib/dealer-data-alert", () => ({ sendDealerDataAlertIfNeeded: vi.fn(async () => undefined) }));
vi.mock("@/lib/dealer-data-job-store", () => ({
  listUnfinishedDealerDataJobs: vi.fn(async () => []),
  upsertDealerDataJob: vi.fn(),
}));
vi.mock("@/lib/order-plate-vin-resolve", () => ({ retryDealerNoVinFromPlate: vi.fn(async () => null) }));
vi.mock("@/lib/quick-eval-auto", () => ({ sweepQuickEvalSmartId: vi.fn(async () => null) }));
vi.mock("@/lib/thecarapi-photo-wait-index", () => ({ sweepThecarapiPhotoWait: vi.fn(async () => null) }));
vi.mock("@/lib/order-photo-dropbox", () => ({ sweepOrderPhotoDropbox: vi.fn(async () => null) }));
vi.mock("@/lib/iriss-autoparks-registry-dropbox", () => ({
  runAutoparksRegistryImport: vi.fn(async () => ({ ok: true, skipped: true, unmatched: [] })),
}));
vi.mock("@/lib/iriss-listings-sync", () => ({
  runIrissListingsDailySync: vi.fn(async () => ({ ok: true, skipped: true, warnings: [], summary: {}, progress: {} })),
}));
vi.mock("@/lib/marketplace/auto-load", () => ({ runMarketplaceAutoLoadNow: vi.fn(async () => ({ ok: true, skipped: true })) }));
vi.mock("@/lib/iriss-listings-search-costs-store", () => ({ primeListingSearchCostsFromStore: vi.fn(async () => undefined) }));
vi.mock("@/lib/marketplace/store", () => ({ purgeExpiredMarketplaceListings: vi.fn(async () => ({ removed: 0 })) }));
vi.mock("@/lib/iriss-offer-expiry-run", () => ({ runIrissOfferExpiryNotices: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/iriss-waybill-reminders", () => ({ runWaybillReminders: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/iriss-waybill-dropbox", () => ({ sweepWaybillRequestsToDropbox: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/admin-costs", () => ({ resolveCostMonth: () => "2026-01" }));
vi.mock("@/lib/admin-costs-refresh", () => ({
  authorizeCostSnapshotCron: (auth: string | null) => {
    const secret = process.env.CRON_SECRET?.trim() ?? "";
    if (!secret) return { ok: false as const, status: 503, error: "missing_cron_secret" };
    if (!auth?.trim()) return { ok: false as const, status: 401, error: "missing_authorization" };
    if (auth !== `Bearer ${secret}`) return { ok: false as const, status: 403, error: "forbidden" };
    return { ok: true as const };
  },
  isCostSnapshotRefreshSlot: () => false,
  refreshCostSnapshots: vi.fn(async () => []),
}));
vi.mock("@/lib/admin-morning-summary-load", () => ({
  loadMorningSummary: vi.fn(async () => ({ summary: { counts: { openOrders: 0 } } })),
}));
vi.mock("@/lib/email/mail-config", () => ({ getSiteOrigin: () => "http://localhost" }));
vi.mock("@/lib/email/send-transactional", () => ({
  isSmtpConfigured: () => false,
  sendMorningSummaryEmail: vi.fn(),
}));
vi.mock("@/lib/order-listing-history-retry", () => ({
  listingHistoryRetryRouteGate: (auth: string | null) => {
    const secret = process.env.CRON_SECRET?.trim() ?? "";
    if (!secret) return { ok: false as const, status: 503, error: "missing_cron_secret" };
    if (!auth?.trim()) return { ok: false as const, status: 401, error: "missing_authorization" };
    if (auth !== `Bearer ${secret}`) return { ok: false as const, status: 403, error: "forbidden" };
    return { ok: true as const };
  },
  runListingHistoryRetries: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/order-auto-intake", () => ({
  orderAutoIntakeRouteGate: (auth: string | null) => {
    const secret = process.env.CRON_SECRET?.trim() ?? "";
    if (!secret) return { ok: false as const, status: 503, error: "missing_cron_secret" };
    if (!auth?.trim()) return { ok: false as const, status: 401, error: "missing_authorization" };
    if (auth !== `Bearer ${secret}`) return { ok: false as const, status: 403, error: "forbidden" };
    return { ok: true as const };
  },
  runOrderAutoIntake: vi.fn(async () => ({ ok: true })),
}));

const CRON_SECRET = "cron-test-secret-fixed-len";
const AUTH = { authorization: `Bearer ${CRON_SECRET}` };

type CronCase = {
  label: string;
  importPath: string;
  method: "GET" | "POST";
  body?: BodyInit;
};

const CRON_CASES: CronCase[] = [
  { label: "admin-audit-sla-warning", importPath: "@/app/api/cron/admin-audit-sla-warning/route", method: "GET" },
  { label: "admin-drafts-daily-backup", importPath: "@/app/api/cron/admin-drafts-daily-backup/route", method: "GET" },
  { label: "auction-archive-remind", importPath: "@/app/api/cron/auction-archive-remind/route", method: "GET" },
  { label: "business-poga-digest", importPath: "@/app/api/cron/business-poga-digest/route", method: "GET" },
  { label: "contradiction-dismissed-digest", importPath: "@/app/api/cron/contradiction-dismissed-digest/route", method: "GET" },
  { label: "contradiction-feedback-weekly", importPath: "@/app/api/cron/contradiction-feedback-weekly/route", method: "GET" },
  { label: "csdd-paid-auto", importPath: "@/app/api/cron/csdd-paid-auto/route", method: "GET" },
  { label: "dealer-coverage-refresh", importPath: "@/app/api/cron/dealer-coverage-refresh/route", method: "GET" },
  { label: "dealer-data-sweep", importPath: "@/app/api/cron/dealer-data-sweep/route", method: "GET" },
  { label: "iriss-autoparks-registrs", importPath: "@/app/api/cron/iriss-autoparks-registrs/route", method: "GET" },
  { label: "iriss-listings-daily-sync", importPath: "@/app/api/cron/iriss-listings-daily-sync/route", method: "GET" },
  { label: "iriss-marketplace-auto", importPath: "@/app/api/cron/iriss-marketplace-auto/route", method: "GET" },
  { label: "iriss-marketplace-ttl", importPath: "@/app/api/cron/iriss-marketplace-ttl/route", method: "GET" },
  { label: "iriss-offer-deadlines", importPath: "@/app/api/cron/iriss-offer-deadlines/route", method: "GET" },
  { label: "iriss-waybill-reminders", importPath: "@/app/api/cron/iriss-waybill-reminders/route", method: "GET" },
  { label: "izmaksas-snapshots", importPath: "@/app/api/cron/izmaksas-snapshots/route", method: "GET" },
  { label: "morning-summary", importPath: "@/app/api/cron/morning-summary/route", method: "GET" },
  { label: "order-auto-intake", importPath: "@/app/api/cron/order-auto-intake/route", method: "POST", body: JSON.stringify({ sessionId: "cs_test_session_01" }) },
  { label: "order-listing-history-retry", importPath: "@/app/api/cron/order-listing-history-retry/route", method: "POST", body: JSON.stringify({ sessionId: "cs_test_session_01", listingUrl: "https://www.ss.lv/msg/example.html" }) },
  { label: "quick-eval-cleanup", importPath: "@/app/api/cron/quick-eval-cleanup/route", method: "GET" },
  { label: "review-ask", importPath: "@/app/api/cron/review-ask/route", method: "GET" },
  { label: "termini-atgadinajumi", importPath: "@/app/api/cron/termini-atgadinajumi/route", method: "GET" },
  { label: "unpaid-orders-remind", importPath: "@/app/api/cron/unpaid-orders-remind/route", method: "GET" },
  { label: "vin-memory-auction-ingest", importPath: "@/app/api/cron/vin-memory-auction-ingest/route", method: "GET" },
  { label: "vin-memory-lot-vins", importPath: "@/app/api/cron/vin-memory-lot-vins/route", method: "GET" },
  { label: "vin-memory-sync", importPath: "@/app/api/cron/vin-memory-sync/route", method: "GET" },
  { label: "vin-model-learn", importPath: "@/app/api/cron/vin-model-learn/route", method: "GET" },
  { label: "vin-scan-canary", importPath: "@/app/api/cron/vin-scan-canary/route", method: "GET" },
];

function cronUrl(slug: string) {
  return `http://x/api/cron/${slug}`;
}

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", CRON_SECRET);
  vi.stubEnv("ADMIN_DEALER_DATA_CRON_SECRET", CRON_SECRET);
  vi.stubEnv("ADMIN_DRAFT_BACKUP_CRON_SECRET", CRON_SECRET);
  vi.stubEnv("ADMIN_IRISS_LISTINGS_CRON_SECRET", CRON_SECRET);
  runDealerDataJob.mockClear();
  runCsddPaidAutoSweep.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe.each(CRON_CASES)("$label bez autentifikācijas", ({ label, importPath, method, body }) => {
  it("neļauj bez Bearer (401 vai 403)", async () => {
    const mod = await import(importPath);
    const handler = mod[method] as (req: Request) => Promise<Response>;
    const res = await handler(
      new Request(cronUrl(label), {
        method,
        headers: body !== undefined ? { "content-type": "application/json" } : undefined,
        body,
      }),
    );
    expect([401, 403]).toContain(res.status);
  }, 30_000);

  it("neļauj ar nepareizu Bearer (403)", async () => {
    const mod = await import(importPath);
    const handler = mod[method] as (req: Request) => Promise<Response>;
    const res = await handler(
      new Request(cronUrl(label), {
        method,
        headers: {
          authorization: "Bearer wrong-secret-value-xx",
          ...(body !== undefined ? { "content-type": "application/json" } : {}),
        },
        body,
      }),
    );
    expect(res.status).toBe(403);
  }, 30_000);
});

describe.each(CRON_CASES)("$label ar pareizu Bearer", ({ label, importPath, method, body }) => {
  it("pieļauj ar mockiem (ne 401/403)", async () => {
    const mod = await import(importPath);
    const handler = mod[method] as (req: Request) => Promise<Response>;
    const res = await handler(
      new Request(cronUrl(label), {
        method,
        headers: {
          ...AUTH,
          ...(body !== undefined ? { "content-type": "application/json" } : {}),
        },
        body,
      }),
    );
    expect([401, 403]).not.toContain(res.status);
    expect(res.status).toBeGreaterThanOrEqual(200);
    expect(res.status).toBeLessThan(600);
  }, 30_000);
});

describe("cron tukšs tick", () => {
  it("dealer-data-sweep: bez nedarītu darbu nepalaiž runDealerDataJob", async () => {
    const { GET } = await import("@/app/api/cron/dealer-data-sweep/route");
    const res = await GET(new Request(cronUrl("dealer-data-sweep"), { headers: AUTH }));
    expect(res.status).toBe(200);
    expect(runDealerDataJob).not.toHaveBeenCalled();
  });

  it("csdd-paid-auto: izslēgta automātika izsauc sweep tikai ar autoEnabled false", async () => {
    const { GET } = await import("@/app/api/cron/csdd-paid-auto/route");
    const res = await GET(new Request(cronUrl("csdd-paid-auto"), { headers: AUTH }));
    expect(res.status).toBe(200);
    expect(runCsddPaidAutoSweep).toHaveBeenCalledWith(expect.any(Number), { autoEnabled: false });
  });
});