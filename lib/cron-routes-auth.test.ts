/**
 * Cron maršrutu vārti: bez pareiza Bearer nedrīkst palaist blakusiedarbību (mock).
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: () => undefined,
}));

type CronAuthSpec = {
  slug: string;
  method: "GET" | "POST";
  /** Vienīgais mock export, kura izsaukumu pārbaudām */
  mockModule: string;
  mockExport: string;
  /** Maršruts importē arī auth helperus no tā paša moduļa */
  partialMock?: boolean;
  /** Papildu env noslēpumi, ja route pieņem vairākus */
  extraEnv?: Record<string, string>;
  requestInit?: RequestInit;
  /** Gaidāmā HTTP kļūda bez Authorization (faktiskā uzvedība) */
  unauthStatus: number;
  /** Bez konfigurēta noslēpuma (fail closed, nav 2xx) */
  noSecretStatus: number;
};

const TEST_SECRET = "cron-test-secret-zz999";

const CRON_AUTH_SPECS: CronAuthSpec[] = [
  {
    slug: "admin-audit-sla-warning",
    method: "GET",
    mockModule: "@/lib/admin-audit-sla-warning-run",
    mockExport: "runAdminAuditSlaWarnings",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "admin-drafts-daily-backup",
    method: "GET",
    mockModule: "@/lib/admin-drafts-daily-backup",
    mockExport: "runDailyAdminDraftBackup",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "auction-archive-remind",
    method: "GET",
    mockModule: "@/lib/auction-archive-offer-service",
    mockExport: "runAuctionArchiveReminders",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "business-poga-digest",
    method: "GET",
    mockModule: "@/lib/business-poga-digest-run",
    mockExport: "runBusinessPogaDigest",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "contradiction-dismissed-digest",
    method: "GET",
    mockModule: "@/lib/contradiction-feedback-store",
    mockExport: "loadDismissedFeedbackDigest",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "contradiction-feedback-weekly",
    method: "GET",
    mockModule: "@/lib/contradiction-feedback-store",
    mockExport: "loadContradictionFeedbackSummary",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "csdd-paid-auto",
    method: "GET",
    mockModule: "@/lib/csdd-paid-auto",
    mockExport: "runCsddPaidAutoSweep",
    unauthStatus: 403,
    noSecretStatus: 503,
  },
  {
    slug: "dealer-coverage-refresh",
    method: "GET",
    mockModule: "@/lib/dealer-coverage-kb-store",
    mockExport: "runDealerCoverageRefresh",
    unauthStatus: 403,
    noSecretStatus: 503,
  },
  {
    slug: "dealer-data-sweep",
    method: "GET",
    mockModule: "@/lib/dealer-data-job-store",
    mockExport: "listUnfinishedDealerDataJobs",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "iriss-autoparks-registrs",
    method: "GET",
    mockModule: "@/lib/iriss-autoparks-registry-dropbox",
    mockExport: "runAutoparksRegistryImport",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "iriss-listings-daily-sync",
    method: "GET",
    mockModule: "@/lib/iriss-listings-sync",
    mockExport: "runIrissListingsDailySync",
    extraEnv: { ADMIN_IRISS_LISTINGS_CRON_SECRET: "iriss-alt" },
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "iriss-marketplace-auto",
    method: "GET",
    mockModule: "@/lib/marketplace/auto-load",
    mockExport: "runMarketplaceAutoLoadNow",
    extraEnv: { ADMIN_IRISS_LISTINGS_CRON_SECRET: "iriss-alt" },
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "iriss-marketplace-ttl",
    method: "GET",
    mockModule: "@/lib/marketplace/store",
    mockExport: "purgeExpiredMarketplaceListings",
    extraEnv: { ADMIN_IRISS_LISTINGS_CRON_SECRET: "iriss-alt" },
    unauthStatus: 403,
    noSecretStatus: 403,
  },
  {
    slug: "iriss-offer-deadlines",
    method: "GET",
    mockModule: "@/lib/iriss-offer-expiry-run",
    mockExport: "runIrissOfferExpiryNotices",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "iriss-waybill-reminders",
    method: "GET",
    mockModule: "@/lib/iriss-waybill-reminders",
    mockExport: "runWaybillReminders",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "izmaksas-snapshots",
    method: "GET",
    mockModule: "@/lib/admin-costs-refresh",
    mockExport: "refreshCostSnapshots",
    partialMock: true,
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "morning-summary",
    method: "GET",
    mockModule: "@/lib/admin-morning-summary-load",
    mockExport: "loadMorningSummary",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "order-auto-intake",
    method: "POST",
    mockModule: "@/lib/order-auto-intake",
    mockExport: "runOrderAutoIntake",
    partialMock: true,
    requestInit: {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: "cs_test_zz999" }),
    },
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "order-listing-history-retry",
    method: "POST",
    mockModule: "@/lib/order-listing-history-retry",
    mockExport: "runListingHistoryRetries",
    partialMock: true,
    requestInit: {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: "cs_test_zz999", listingUrl: "https://www.ss.lv/msg/lv/transport/cars/.html" }),
    },
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "quick-eval-cleanup",
    method: "GET",
    mockModule: "@/lib/quick-eval-service",
    mockExport: "cleanupExpiredQuickEvals",
    unauthStatus: 403,
    noSecretStatus: 503,
  },
  {
    slug: "review-ask",
    method: "GET",
    mockModule: "@/lib/review-ask-cron",
    mockExport: "runReviewAskCron",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "termini-atgadinajumi",
    method: "GET",
    mockModule: "@/lib/termini/run",
    mockExport: "runTerminiReminders",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "unpaid-orders-remind",
    method: "GET",
    mockModule: "@/lib/admin-unpaid-remind-cron",
    mockExport: "runUnpaidOrdersAdminReminder",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
  {
    slug: "vin-memory-auction-ingest",
    method: "GET",
    mockModule: "@/lib/vin-memory-auction-ingest",
    mockExport: "runVinMemoryAuctionIngest",
    unauthStatus: 403,
    noSecretStatus: 503,
  },
  {
    slug: "vin-memory-lot-vins",
    method: "GET",
    mockModule: "@/lib/vin-memory-lot-vins-run",
    mockExport: "runVinMemoryLotVins",
    unauthStatus: 403,
    noSecretStatus: 503,
  },
  {
    slug: "vin-memory-sync",
    method: "GET",
    mockModule: "@/lib/vin-memory-sync",
    mockExport: "runVinMemorySync",
    unauthStatus: 403,
    noSecretStatus: 503,
  },
  {
    slug: "vin-model-learn",
    method: "GET",
    mockModule: "@/lib/vin-model-learn-store",
    mockExport: "runVinModelLearn",
    unauthStatus: 403,
    noSecretStatus: 503,
  },
  {
    slug: "vin-scan-canary",
    method: "GET",
    mockModule: "@/lib/vin-scan/canary-run",
    mockExport: "runVinScanCanaryWithAlert",
    unauthStatus: 401,
    noSecretStatus: 503,
  },
];

function mockRunExport(spec: CronAuthSpec, runSpy: ReturnType<typeof vi.fn>): void {
  if (spec.partialMock) {
    vi.doMock(spec.mockModule, async (importOriginal) => {
      const actual = await importOriginal<Record<string, unknown>>();
      return { ...actual, [spec.mockExport]: runSpy };
    });
    return;
  }
  vi.doMock(spec.mockModule, () => ({ [spec.mockExport]: runSpy }));
}

type CronRouteModule = { GET?: (req: Request) => Promise<Response>; POST?: (req: Request) => Promise<Response> };

async function importCronRoute(slug: string): Promise<CronRouteModule> {
  const routes: Record<string, () => Promise<CronRouteModule>> = {
    "admin-audit-sla-warning": () => import("@/app/api/cron/admin-audit-sla-warning/route"),
    "admin-drafts-daily-backup": () => import("@/app/api/cron/admin-drafts-daily-backup/route"),
    "auction-archive-remind": () => import("@/app/api/cron/auction-archive-remind/route"),
    "business-poga-digest": () => import("@/app/api/cron/business-poga-digest/route"),
    "contradiction-dismissed-digest": () => import("@/app/api/cron/contradiction-dismissed-digest/route"),
    "contradiction-feedback-weekly": () => import("@/app/api/cron/contradiction-feedback-weekly/route"),
    "csdd-paid-auto": () => import("@/app/api/cron/csdd-paid-auto/route"),
    "dealer-coverage-refresh": () => import("@/app/api/cron/dealer-coverage-refresh/route"),
    "dealer-data-sweep": () => import("@/app/api/cron/dealer-data-sweep/route"),
    "iriss-autoparks-registrs": () => import("@/app/api/cron/iriss-autoparks-registrs/route"),
    "iriss-listings-daily-sync": () => import("@/app/api/cron/iriss-listings-daily-sync/route"),
    "iriss-marketplace-auto": () => import("@/app/api/cron/iriss-marketplace-auto/route"),
    "iriss-marketplace-ttl": () => import("@/app/api/cron/iriss-marketplace-ttl/route"),
    "iriss-offer-deadlines": () => import("@/app/api/cron/iriss-offer-deadlines/route"),
    "iriss-waybill-reminders": () => import("@/app/api/cron/iriss-waybill-reminders/route"),
    "izmaksas-snapshots": () => import("@/app/api/cron/izmaksas-snapshots/route"),
    "morning-summary": () => import("@/app/api/cron/morning-summary/route"),
    "order-auto-intake": () => import("@/app/api/cron/order-auto-intake/route"),
    "order-listing-history-retry": () => import("@/app/api/cron/order-listing-history-retry/route"),
    "quick-eval-cleanup": () => import("@/app/api/cron/quick-eval-cleanup/route"),
    "review-ask": () => import("@/app/api/cron/review-ask/route"),
    "termini-atgadinajumi": () => import("@/app/api/cron/termini-atgadinajumi/route"),
    "unpaid-orders-remind": () => import("@/app/api/cron/unpaid-orders-remind/route"),
    "vin-memory-auction-ingest": () => import("@/app/api/cron/vin-memory-auction-ingest/route"),
    "vin-memory-lot-vins": () => import("@/app/api/cron/vin-memory-lot-vins/route"),
    "vin-memory-sync": () => import("@/app/api/cron/vin-memory-sync/route"),
    "vin-model-learn": () => import("@/app/api/cron/vin-model-learn/route"),
    "vin-scan-canary": () => import("@/app/api/cron/vin-scan-canary/route"),
  };
  return routes[slug]!();
}

function applyCronEnv(spec: CronAuthSpec, secret: string | null): void {
  vi.unstubAllEnvs();
  if (secret === null) {
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("ADMIN_DRAFT_BACKUP_CRON_SECRET", "");
    vi.stubEnv("ADMIN_DEALER_DATA_CRON_SECRET", "");
    vi.stubEnv("ADMIN_IRISS_LISTINGS_CRON_SECRET", "");
    return;
  }
  vi.stubEnv("CRON_SECRET", secret);
  if (spec.extraEnv) {
    for (const [k, v] of Object.entries(spec.extraEnv)) vi.stubEnv(k, v);
  }
}

describe.each(CRON_AUTH_SPECS)("$slug cron vārti", (spec) => {
  const url = `http://127.0.0.1/api/cron/${spec.slug}`;

  it("bez Authorization neatļauj (faktiskais statuss)", async () => {
    applyCronEnv(spec, TEST_SECRET);
    const runSpy = vi.fn().mockResolvedValue({ ok: true });
    vi.resetModules();
    mockRunExport(spec, runSpy);
    if (spec.slug === "dealer-data-sweep") {
      vi.doMock("@/lib/dealer-data-job-store", () => ({
        listUnfinishedDealerDataJobs: runSpy.mockResolvedValue([]),
        upsertDealerDataJob: vi.fn(),
      }));
      vi.doMock("@/lib/dealer-data-job", () => ({ runDealerDataJob: vi.fn() }));
      vi.doMock("@/lib/dealer-data-alert", () => ({ sendDealerDataAlertIfNeeded: vi.fn() }));
      vi.doMock("@/lib/order-plate-vin-resolve", () => ({ retryDealerNoVinFromPlate: vi.fn() }));
      vi.doMock("@/lib/quick-eval-auto", () => ({ sweepQuickEvalSmartId: vi.fn() }));
      vi.doMock("@/lib/thecarapi-photo-wait-index", () => ({ sweepThecarapiPhotoWait: vi.fn() }));
      vi.doMock("@/lib/order-photo-dropbox", () => ({ sweepOrderPhotoDropbox: vi.fn() }));
    }
    if (spec.slug === "iriss-waybill-reminders") {
      vi.doMock("@/lib/iriss-waybill-dropbox", () => ({ sweepWaybillRequestsToDropbox: vi.fn() }));
    }
    if (spec.slug === "iriss-marketplace-auto") {
      vi.doMock("@/lib/iriss-listings-search-costs-store", () => ({
        primeListingSearchCostsFromStore: vi.fn().mockResolvedValue(undefined),
      }));
    }
    if (spec.slug === "order-auto-intake" || spec.slug === "order-listing-history-retry") {
      vi.doMock("@/lib/admin-order-draft-store", () => ({ isSafeOrderDraftSessionId: () => true }));
    }
    const mod = await importCronRoute(spec.slug);
    const handler = spec.method === "POST" ? mod.POST : mod.GET;
    if (!handler) throw new Error(`missing ${spec.method} on ${spec.slug}`);
    const init: RequestInit = spec.requestInit ?? { method: spec.method };
    const res = await handler(new Request(url, init));
    expect(res.status).toBe(spec.unauthStatus);
    expect(res.status).toBeGreaterThanOrEqual(401);
    expect(res.status).toBeLessThan(500);
    expect(runSpy).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it("nepareizs Bearer neatļauj", async () => {
    applyCronEnv(spec, TEST_SECRET);
    const runSpy = vi.fn();
    vi.resetModules();
    mockRunExport(spec, runSpy);
    if (spec.slug === "dealer-data-sweep") {
      vi.doMock("@/lib/dealer-data-job-store", () => ({
        listUnfinishedDealerDataJobs: vi.fn().mockResolvedValue([]),
        upsertDealerDataJob: vi.fn(),
      }));
      vi.doMock("@/lib/dealer-data-job", () => ({ runDealerDataJob: vi.fn() }));
    }
    if (spec.slug === "order-auto-intake" || spec.slug === "order-listing-history-retry") {
      vi.doMock("@/lib/admin-order-draft-store", () => ({ isSafeOrderDraftSessionId: () => true }));
    }
    const mod = await importCronRoute(spec.slug);
    const handler = spec.method === "POST" ? mod.POST : mod.GET;
    if (!handler) throw new Error(`missing ${spec.method} on ${spec.slug}`);
    const init: RequestInit = {
      ...(spec.requestInit ?? { method: spec.method }),
      headers: { authorization: "Bearer wrong-secret-zz999" },
    };
    const res = await handler(new Request(url, init));
    expect(res.status).toBe(403);
    expect(runSpy).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it("bez CRON_SECRET (un alt secret) fail closed", async () => {
    applyCronEnv(spec, null);
    const runSpy = vi.fn();
    vi.resetModules();
    mockRunExport(spec, runSpy);
    if (spec.slug === "order-auto-intake" || spec.slug === "order-listing-history-retry") {
      vi.doMock("@/lib/admin-order-draft-store", () => ({ isSafeOrderDraftSessionId: () => true }));
    }
    const mod = await importCronRoute(spec.slug);
    const handler = spec.method === "POST" ? mod.POST : mod.GET;
    if (!handler) throw new Error(`missing ${spec.method} on ${spec.slug}`);
    const init: RequestInit = {
      ...(spec.requestInit ?? { method: spec.method }),
      headers: { authorization: `Bearer ${TEST_SECRET}` },
    };
    const res = await handler(new Request(url, init));
    expect(res.status).toBe(spec.noSecretStatus);
    expect(res.status).not.toBe(200);
    expect(res.status).not.toBe(202);
    expect(runSpy).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });
});
