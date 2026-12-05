/**
 * Maksas avotu izmaksu uzskaite un griesti (mock, bez tīkla).
 * Kanons: lib/marketplace/cost-caps.ts, lib/admin-costs.ts, lib/iriss-logistics-maps-quota.ts
 */
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildCostDashboard,
  collectCostAlerts,
  costAlertBannerText,
  costAlertLevel,
  costUsagePercent,
  formatAdminCostUsd,
} from "@/lib/admin-costs";
import {
  decideMarketplaceBudget,
  emptyMarketplaceUsageMonth,
  formatMarketplaceUsd,
  marketplaceMonthKey,
  marketplacePerRunUsdCap,
  marketplaceMonthlyUsdCap,
} from "@/lib/marketplace/cost-caps";
import { loadMarketplaceForOrder } from "@/lib/marketplace/load";
import {
  decideLogisticsMapsQuota,
  emptyLogisticsMapsUsageMonth,
  LOGISTICS_MAPS_LIMIT_NOTICE,
  LOGISTICS_MAPS_MONTHLY_CAP,
} from "@/lib/iriss-logistics-maps-quota";
import { writeMarketplaceUsageMonth } from "@/lib/marketplace/store";
import type { ListingProvider, MarketplaceRawListing } from "@/lib/marketplace/types";
import {
  freeVinScanSourceIds,
  isFreeVinScanSourceId,
  VIN_SCAN_METERED_SOURCE_IDS,
  VIN_SCAN_PAID_SOURCE_IDS,
} from "@/lib/vin-scan/free-sources";

const APIFY_MONTHLY_CAP_USD = 4.5;
const APIFY_PER_RUN_CAP_USD = 0.25;
const NOW = Date.parse("2026-10-20T14:47:00.000+03:00");
const AT = new Date("2026-10-20T12:00:00.000Z");

const RAW: MarketplaceRawListing = {
  externalId: "md-limit-1",
  url: "https://example.test/listing/md-limit-1",
  title: "Test Auto",
  make: "Volvo",
  model: "XC60",
  year: "2019",
  mileageKm: 90000,
  priceEur: 18900,
  fuel: "Diesel",
  gearbox: "Automatic",
  powerKw: 140,
  countryCode: "DE",
};

function highCostProvider(maxUsd: number): ListingProvider {
  return {
    id: "apify-mobilede",
    platform: "mobilede",
    label: "mobile.de",
    usdPerThousand: 1,
    isConfigured: () => true,
    buildQuery: (q) => ({ make: q.make }),
    estimateCost: () => ({
      providerId: "apify-mobilede",
      platform: "mobilede",
      maxItems: 150,
      maxUsd,
      usdPerThousand: 1,
      configured: true,
    }),
    search: vi.fn(async () => ({ items: [RAW], chargedUsd: maxUsd })),
  };
}

const order = {
  brandModel: "Volvo XC60",
  productionYears: "2018-2020",
  maxMileage: "150000",
  totalBudget: "10000-25000",
  engineType: "diesel",
  transmission: "automatic",
};

describe("Apify izmaksu griesti (0,25 $ / ielāde, 4,50 $ / mēnesis)", () => {
  const capKeys = ["MARKETPLACE_PER_RUN_USD_CAP", "MARKETPLACE_MONTHLY_USD_CAP"] as const;
  const saved: Partial<Record<(typeof capKeys)[number], string | undefined>> = {};

  beforeEach(() => {
    for (const k of capKeys) saved[k] = process.env[k];
    process.env.MARKETPLACE_PER_RUN_USD_CAP = String(APIFY_PER_RUN_CAP_USD);
    process.env.MARKETPLACE_MONTHLY_USD_CAP = String(APIFY_MONTHLY_CAP_USD);
  });

  afterEach(() => {
    for (const k of capKeys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it("formatē summas ar komatu un divām zīmēm", () => {
    expect(formatAdminCostUsd(APIFY_MONTHLY_CAP_USD)).toBe("4,50 $");
    expect(formatMarketplaceUsd(APIFY_MONTHLY_CAP_USD)).toBe("4,50 $");
    expect(formatMarketplaceUsd(APIFY_PER_RUN_CAP_USD)).toBe("0,25 $");
  });

  it("bloķē ielādi, ja vienai ielādei aprēķins pārsniedz 0,25 $", () => {
    const estimates = [
      {
        providerId: "apify-mobilede" as const,
        platform: "mobilede" as const,
        maxItems: 150,
        maxUsd: APIFY_PER_RUN_CAP_USD + 0.01,
        usdPerThousand: 1,
        configured: true,
      },
    ];
    const decision = decideMarketplaceBudget({
      estimates,
      usage: emptyMarketplaceUsageMonth("2026-10"),
    });
    expect(decision.allowed).toBe(false);
    expect(decision.perRunCapUsd).toBe(APIFY_PER_RUN_CAP_USD);
    expect(decision.monthlyCapUsd).toBe(APIFY_MONTHLY_CAP_USD);
    expect(decision.reason).toContain("0,25 $");
  });

  it("bloķē ielādi, ja mēneša atlikums nepietiek (4,50 $ griests)", () => {
    const usage = emptyMarketplaceUsageMonth("2026-10", APIFY_MONTHLY_CAP_USD);
    usage.entries.push({
      runId: "prior",
      orderId: "o1",
      providerId: "apify-mobilede",
      items: 10,
      usd: 4.3,
      at: "2026-10-01T00:00:00.000Z",
      trigger: "manual",
    });
    const decision = decideMarketplaceBudget({
      estimates: [
        {
          providerId: "apify-mobilede",
          platform: "mobilede",
          maxItems: 40,
          maxUsd: 0.21,
          usdPerThousand: 0.5,
          configured: true,
        },
      ],
      usage,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toMatch(/Mēneša griests|4,50/);
  });

  it("loadMarketplaceForOrder neizsauc Apify, ja pārsniedz griestus", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "prov-paid-cap-"));
    process.env.ADMIN_IRISS_MARKETPLACE_DIR = dir;
    process.env.MARKETPLACE_LOADS_ENABLED = "true";
    try {
      const provider = highCostProvider(0.3);
      const blocked = await loadMarketplaceForOrder({
        orderId: "00000000-0000-4000-8000-000000000099",
        order,
        explicit: true,
        providers: [provider],
      });
      expect(blocked.ok).toBe(false);
      expect(blocked.blocked).toBe(true);
      expect(provider.search).not.toHaveBeenCalled();

      const month = marketplaceMonthKey();
      const usage = emptyMarketplaceUsageMonth(month, APIFY_MONTHLY_CAP_USD);
      usage.entries.push({
        runId: "spent",
        orderId: "o0",
        providerId: "apify-mobilede",
        items: 1,
        usd: 4.49,
        at: `${month}-02T00:00:00.000Z`,
        trigger: "manual",
      });
      await writeMarketplaceUsageMonth(usage);
      const cheap = highCostProvider(0.02);
      const overMonth = await loadMarketplaceForOrder({
        orderId: "00000000-0000-4000-8000-000000000100",
        order,
        explicit: true,
        providers: [cheap],
      });
      expect(overMonth.ok).toBe(false);
      expect(overMonth.blocked).toBe(true);
      expect(cheap.search).not.toHaveBeenCalled();
    } finally {
      delete process.env.ADMIN_IRISS_MARKETPLACE_DIR;
      delete process.env.MARKETPLACE_LOADS_ENABLED;
      await rm(dir, { recursive: true, force: true });
    }
  });

  it.todo(
    "P2: .env.example MARKETPLACE_PER_RUN_USD_CAP=0.5, bet Pārvaldība mock un šie testi paredz 0,25 $ - salāgot env dokumentāciju un Vercel",
  );
});

describe("Pārvaldība: 80 % un 100 % brīdinājumi", () => {
  function apifyDashboard(usd: number) {
    return buildCostDashboard({
      month: "2026-10",
      nowMs: NOW,
      events: [],
      snapshots: [],
      limits: [],
      marketplace: {
        usd,
        units: Math.round(usd * 4),
        capUsd: APIFY_MONTHLY_CAP_USD,
        perRunUsd: APIFY_PER_RUN_CAP_USD,
      },
    });
  }

  it("sliekšņi 80 % un 100 % no limita", () => {
    expect(costUsagePercent(3.6, APIFY_MONTHLY_CAP_USD)).toBeCloseTo(80, 5);
    expect(costAlertLevel(80)).toBe(80);
    expect(costAlertLevel(79.99)).toBeNull();
    expect(costAlertLevel(100)).toBe(100);
    expect(costAlertLevel(99.99)).toBe(80);
  });

  it("rāda banneri pie 80 % un 100 % Apify", () => {
    const warn = apifyDashboard(3.6);
    expect(warn.alerts[0]?.source).toBe("apify");
    expect(warn.alerts[0]?.level).toBe(80);
    const warnText = costAlertBannerText(warn.alerts);
    expect(warnText).toMatch(/Apify 80 %/);
    expect(warnText).toContain("ielāde apstājas");

    const full = apifyDashboard(APIFY_MONTHLY_CAP_USD);
    expect(collectCostAlerts(full.groups.flatMap((g) => g.sources))[0]?.level).toBe(100);
    expect(costAlertBannerText(full.alerts)).toMatch(/Apify 100 %/);
  });
});

describe("Google Maps: Dynamic Maps un Geocoding (10 000 / mēn.)", () => {
  it("bloķē maps_js un geocoding pie 10 000 mēneša izsaukumiem", () => {
    for (const api of ["maps_js", "geocoding"] as const) {
      const usage = emptyLogisticsMapsUsageMonth("2026-10");
      if (api === "maps_js") usage.mapsJs = LOGISTICS_MAPS_MONTHLY_CAP;
      else usage.geocoding = LOGISTICS_MAPS_MONTHLY_CAP;
      const d = decideLogisticsMapsQuota({ usage, api, at: AT });
      expect(d.allowed).toBe(false);
      expect(d.reason).toBe("monthly_cap");
      expect(d.notice).toBe(LOGISTICS_MAPS_LIMIT_NOTICE);
      expect(d.monthlyCap).toBe(10_000);
    }
  });

  it("Pārvaldība rāda stingru 10 000 kvotu abiem Maps avotiem", () => {
    const dashboard = buildCostDashboard({
      month: "2026-10",
      nowMs: NOW,
      events: [],
      snapshots: [],
      limits: [
        {
          source: "maps-dynamic",
          sku: "",
          period: "month",
          limitUsd: null,
          limitUnits: 10_000,
          hard: true,
          sourceOfLimit: "account",
          readAt: "2026-10-20T06:00:00.000Z",
        },
        {
          source: "maps-geocoding",
          sku: "",
          period: "month",
          limitUsd: null,
          limitUnits: 10_000,
          hard: true,
          sourceOfLimit: "account",
          readAt: "2026-10-20T06:00:00.000Z",
        },
      ],
      marketplace: null,
      mapsUnits: { "maps-dynamic": 10_000, "maps-geocoding": 10_000 },
    });
    const sources = dashboard.groups.flatMap((g) => g.sources);
    const dynamic = sources.find((s) => s.id === "maps-dynamic")!;
    const geo = sources.find((s) => s.id === "maps-geocoding")!;
    expect(dynamic.hard).toBe(true);
    expect(geo.hard).toBe(true);
    expect(dynamic.remainingUnits).toBe(0);
    expect(geo.remainingUnits).toBe(0);
    const alerts = collectCostAlerts(sources);
    expect(alerts.every((a) => a.level === 100)).toBe(true);
    expect(alerts.some((a) => a.source === "maps-dynamic")).toBe(true);
    expect(alerts.some((a) => a.source === "maps-geocoding")).toBe(true);
  });
});

describe("Maksas avoti neielādējas automātiski", () => {
  it("tirgus ielāde prasa explicit: true (nav auto bez pogas)", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "prov-paid-explicit-"));
    process.env.ADMIN_IRISS_MARKETPLACE_DIR = dir;
    process.env.MARKETPLACE_LOADS_ENABLED = "true";
    const search = vi.fn(async () => ({ items: [RAW], chargedUsd: 0.01 }));
    const provider: ListingProvider = { ...highCostProvider(0.01), search };
    try {
      const implicit = await loadMarketplaceForOrder({
        orderId: "00000000-0000-4000-8000-000000000101",
        order,
        explicit: false,
        providers: [provider],
      });
      expect(implicit.ok).toBe(false);
      expect(implicit.error).toBe("explicit_required");
      expect(search).not.toHaveBeenCalled();
    } finally {
      delete process.env.ADMIN_IRISS_MARKETPLACE_DIR;
      delete process.env.MARKETPLACE_LOADS_ENABLED;
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("VIN SCAN katalogā maksas avoti nav bezmaksas plūsmā", () => {
    const paid = new Set([...VIN_SCAN_PAID_SOURCE_IDS, ...VIN_SCAN_METERED_SOURCE_IDS, "carvertical"]);
    for (const id of paid) {
      expect(isFreeVinScanSourceId(id), id).toBe(false);
      expect(freeVinScanSourceIds()).not.toContain(id);
    }
  });
});

describe("env noklusējumi (tikai lasīšana)", () => {
  const capKeys = ["MARKETPLACE_PER_RUN_USD_CAP", "MARKETPLACE_MONTHLY_USD_CAP"] as const;
  const saved: Partial<Record<(typeof capKeys)[number], string | undefined>> = {};

  afterEach(() => {
    for (const k of capKeys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it("bez env lieto kodā definētos noklusējumus (tests ar 4,50 $ nodod env vai parametru)", () => {
    for (const k of capKeys) {
      saved[k] = process.env[k];
      delete process.env[k];
    }
    expect(marketplaceMonthlyUsdCap()).toBe(20);
    expect(marketplacePerRunUsdCap()).toBe(0.5);
  });
});