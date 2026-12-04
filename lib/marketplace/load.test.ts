import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadMarketplaceForOrder, MARKETPLACE_RADAR_AUTO_FORBIDDEN, previewMarketplaceLoad } from "@/lib/marketplace/load";
import { emptyIrissScanRecord } from "@/lib/iriss-scan-types";
import { MOBILE_DE_CIRCUIT_OPEN_REASON } from "@/lib/marketplace/mobile-de-guard";
import { emptyMarketplaceUsageMonth, marketplaceMonthKey } from "@/lib/marketplace/cost-caps";
import {
  readMarketplaceListingsState,
  readMarketplaceUsageMonth,
  readMobileDeCircuit,
  writeMarketplaceUsageMonth,
  writeMobileDeCircuit,
} from "@/lib/marketplace/store";
import type { ListingProvider, MarketplaceRawListing } from "@/lib/marketplace/types";

const RAW: MarketplaceRawListing[] = [
  {
    externalId: "md-1",
    url: "https://suchen.mobile.de/fahrzeuge/details.html?id=md-1",
    title: "Volvo XC60 D4",
    make: "Volvo",
    model: "XC60",
    year: "2019",
    mileageKm: 90000,
    priceEur: 18900,
    fuel: "Diesel",
    gearbox: "Automatic",
    powerKw: 140,
    countryCode: "DE",
    description: "secret text",
    images: ["https://cdn.example/x.jpg"],
    sellerEmail: "hide@me.example.de",
  },
  {
    externalId: "as-1",
    url: "https://www.autoscout24.com/offers/as-1",
    title: "Volvo XC60 D4",
    make: "Volvo",
    model: "XC60",
    year: "2019",
    mileageKm: 90500,
    priceEur: 19100,
    fuel: "Diesel",
    gearbox: "Automatic",
    powerKw: 140,
    countryCode: "DE",
    vin: "YV1DZ57H5F1234567",
  },
];

function mockProvider(platform: "mobilede" | "autoscout24", raw: MarketplaceRawListing[]): ListingProvider {
  return {
    id: platform === "mobilede" ? "apify-mobilede" : "apify-autoscout24",
    platform,
    label: platform === "mobilede" ? "mobile.de" : "AutoScout24",
    usdPerThousand: 0.1,
    isConfigured: () => true,
    buildQuery: (q) => ({ make: q.make }),
    estimateCost: () => ({
      providerId: platform === "mobilede" ? "apify-mobilede" : "apify-autoscout24",
      platform,
      maxItems: 10,
      maxUsd: 0.01,
      usdPerThousand: 0.1,
      configured: true,
    }),
    search: async () => ({ items: raw, chargedUsd: 0.01 }),
  };
}

describe("loadMarketplaceForOrder", () => {
  let dir = "";
  let info: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "iriss-mkt-"));
    process.env.ADMIN_IRISS_MARKETPLACE_DIR = dir;
    process.env.MARKETPLACE_LOADS_ENABLED = "true";
    info = vi.spyOn(console, "info").mockImplementation(() => {});
  });

  afterEach(async () => {
    info.mockRestore();
    delete process.env.ADMIN_IRISS_MARKETPLACE_DIR;
    delete process.env.MARKETPLACE_LOADS_ENABLED;
    delete process.env.MOBILE_DE_MAX_ACTOR_STARTS_PER_HOUR;
    await rm(dir, { recursive: true, force: true });
  });

  const order = {
    brandModel: "Volvo XC60",
    productionYears: "2018-2020",
    maxMileage: "150000",
    totalBudget: "10000-25000",
    engineType: "diesel",
    transmission: "automatic",
  };

  it("refuses a load that is not explicit and stores no description or contacts", async () => {
    const blocked = await loadMarketplaceForOrder({
      orderId: "00000000-0000-4000-8000-000000000001",
      order,
      explicit: true,
      providers: [mockProvider("mobilede", [RAW[0]!]), mockProvider("autoscout24", [RAW[1]!])],
    });
    expect(blocked.ok).toBe(true);
    expect(blocked.added).toBeGreaterThan(0);
    const state = await readMarketplaceListingsState();
    const blob = JSON.stringify(state);
    // Nils 31.10: bilžu saites glabā; apraksts un kontakti - nē.
    expect(blob).not.toMatch(/secret text|hide@me/);
    expect(state.items.every((i) => i.listingUrl.startsWith("https://"))).toBe(true);
    expect(state.items.some((i) => i.platform === "mobilede")).toBe(true);
    expect(state.items.some((i) => i.platform === "autoscout24")).toBe(true);

    const sameCar = {
      ...RAW[0]!,
      url: "https://www.autoscout24.de/angebote/same",
      mileageKm: 90040,
      priceEur: 18900,
    };
    const collapsed = await loadMarketplaceForOrder({
      orderId: "00000000-0000-4000-8000-000000000002",
      order,
      explicit: true,
      providers: [mockProvider("mobilede", [RAW[0]!]), mockProvider("autoscout24", [sameCar])],
    });
    expect(collapsed.ok).toBe(true);
    const after = await readMarketplaceListingsState();
    const order2 = after.items.filter((i) => i.orderId === "00000000-0000-4000-8000-000000000002");
    expect(order2).toHaveLength(1);
    expect(order2[0]?.platform).toBe("mobilede");
    expect(order2[0]?.sourceLinks?.some((l) => l.platform === "autoscout24")).toBe(true);
  });

  it("allows an auto trigger without the operator explicit flag", async () => {
    const loaded = await loadMarketplaceForOrder({
      orderId: "00000000-0000-4000-8000-000000000001",
      order,
      trigger: "auto",
      maxItems: 40,
      providers: [mockProvider("mobilede", RAW)],
    });
    expect(loaded.ok).toBe(true);
    const state = await readMarketplaceListingsState();
    expect(state.runs.some((r) => r.trigger === "auto")).toBe(true);
  });

  it("blocks an implicit call and an empty search", async () => {
    const implicit = await loadMarketplaceForOrder({
      orderId: "00000000-0000-4000-8000-000000000001",
      order,
      explicit: false,
      providers: [mockProvider("mobilede", RAW)],
    });
    expect(implicit.ok).toBe(false);
    expect(implicit.blocked).toBe(true);
    const empty = await loadMarketplaceForOrder({
      orderId: "00000000-0000-4000-8000-000000000001",
      order: { brandModel: "" },
      explicit: true,
      providers: [mockProvider("mobilede", RAW)],
    });
    expect(empty.error).toBe("par plāši kritēriji");
    expect(empty.missingFields?.length).toBeGreaterThan(0);
    expect(empty.missingFields?.join(",")).not.toMatch(/nobraukums|tilpums|jauda/);
    expect(empty.needsOneOfExtra).toBe(true);
    const noExtra = await loadMarketplaceForOrder({
      orderId: "00000000-0000-4000-8000-000000000001",
      order: {
        brandModel: "Volvo XC60",
        productionYears: "2018-2020",
        totalBudget: "10000-25000",
      },
      explicit: true,
      providers: [mockProvider("mobilede", RAW)],
    });
    expect(noExtra.ok).toBe(false);
    expect(noExtra.missingFields).toEqual([]);
    expect(noExtra.needsOneOfExtra).toBe(true);
  });

  it("shows the estimated max cost before any paid call", async () => {
    const preview = await previewMarketplaceLoad({
      order,
      providers: [mockProvider("mobilede", RAW)],
    });
    expect(preview.budget.estimatedUsd).toBeGreaterThan(0);
    expect(preview.queryReady).toBe(true);
  });

  it("does not call provider search when MARKETPLACE_LOADS_ENABLED is switched off", async () => {
    process.env.MARKETPLACE_LOADS_ENABLED = "false";
    const search = vi.fn(async () => ({ items: RAW, chargedUsd: 0 }));
    const provider = { ...mockProvider("mobilede", RAW), search };
    const out = await loadMarketplaceForOrder({
      orderId: "00000000-0000-4000-8000-000000000001",
      order,
      explicit: true,
      providers: [provider],
    });
    expect(out.ok).toBe(false);
    expect(out.blocked).toBe(true);
    expect(out.error).toBe("Ielāde izslēgta (izmaksu kontrole)");
    expect(search).not.toHaveBeenCalled();
  });

  it("marks the run failed and surfaces Avota kļūda when Apify is not ok", async () => {
    const provider: ListingProvider = {
      ...mockProvider("mobilede", []),
      search: async () => ({
        items: [],
        chargedUsd: 0.005,
        error: "Avota kļūda: mobile.de: Apify failed",
        apifyRunId: "apify-run-9",
      }),
    };
    const loaded = await loadMarketplaceForOrder({
      orderId: "00000000-0000-4000-8000-000000000001",
      order,
      explicit: true,
      providers: [provider],
    });
    expect(loaded.ok).toBe(false);
    expect(loaded.error).toContain("Avota kļūda:");
    expect(loaded.added).toBe(0);
    expect(loaded.chargedUsd).toBe(0.005);
    expect(loaded.run?.status).toBe("failed");
    expect(loaded.run?.apifyRunIds).toEqual(["apify-run-9"]);
    expect(loaded.run?.note).toContain("Avota kļūda:");
    const state = await readMarketplaceListingsState();
    expect(state.runs[0]?.status).toBe("failed");
    expect(state.runs[0]?.itemCount).toBe(0);
    expect(info).toHaveBeenCalledWith(
      "[marketplace]",
      expect.objectContaining({
        provider: "apify-mobilede",
        apifyRunId: "apify-run-9",
        items: 0,
        chargedUsd: 0.005,
      }),
    );
  });

  it("keeps partial status when one source fails and another returns items", async () => {
    const bad: ListingProvider = {
      ...mockProvider("mobilede", []),
      search: async () => ({
        items: [],
        chargedUsd: 0.005,
        error: "Avota kļūda: mobile.de: Apify failed",
        apifyRunId: "md-bad",
      }),
    };
    const loaded = await loadMarketplaceForOrder({
      orderId: "00000000-0000-4000-8000-000000000001",
      order,
      explicit: true,
      providers: [bad, mockProvider("autoscout24", [RAW[1]!])],
    });
    expect(loaded.ok).toBe(true);
    expect(loaded.added).toBeGreaterThan(0);
    expect(loaded.run?.status).toBe("partial");
    expect(loaded.error).toContain("Avota kļūda:");
    expect(loaded.run?.apifyRunIds).toEqual(["md-bad"]);
  });

  it("writes this run cost and the monthly total on the ledger and result", async () => {
    const loaded = await loadMarketplaceForOrder({
      orderId: "00000000-0000-4000-8000-000000000001",
      order,
      explicit: true,
      providers: [mockProvider("mobilede", RAW)],
    });
    expect(loaded.ok).toBe(true);
    expect(loaded.chargedUsd).toBeGreaterThan(0);
    expect(loaded.monthlyUsedUsd).toBe(loaded.chargedUsd);
    expect(loaded.run?.monthUsd).toBe(loaded.monthlyUsedUsd);
    const state = await readMarketplaceListingsState();
    expect(state.runs[0]?.chargedUsd).toBe(loaded.chargedUsd);
    expect(state.runs[0]?.monthUsd).toBe(loaded.monthlyUsedUsd);
    const usage = await readMarketplaceUsageMonth();
    expect(usage.entries[0]?.usd).toBe(loaded.chargedUsd);
    expect(usage.entries.at(-1)?.monthUsd).toBe(loaded.monthlyUsedUsd);
  });

  it("loads a radar under the same monthly cap and refuses auto trigger", async () => {
    const scan = {
      ...emptyIrissScanRecord("11111111-1111-4111-8111-111111111111", "2026-10-20T00:00:00.000Z"),
      brandModel: "Mercedes-Benz Sprinter",
      productionYears: "2020-2026",
      engineType: "Dīzelis līdz 2.0, no 110 kW",
      transmission: "Manuālā",
      bodyType: "Furgons",
      vehicleCategory: "van" as const,
      apifyMobiledeEnabled: true,
      apifyAutoscout24Enabled: true,
    };
    const auto = await loadMarketplaceForOrder({
      orderId: "scan:11111111-1111-4111-8111-111111111111",
      order: scan,
      scan,
      ownerKind: "radar",
      trigger: "auto",
      providers: [mockProvider("mobilede", RAW)],
    });
    expect(auto.ok).toBe(false);
    expect(auto.error).toBe(MARKETPLACE_RADAR_AUTO_FORBIDDEN);

    const loaded = await loadMarketplaceForOrder({
      orderId: "scan:11111111-1111-4111-8111-111111111111",
      order: scan,
      scan,
      ownerKind: "radar",
      explicit: true,
      providers: [mockProvider("mobilede", RAW)],
    });
    expect(loaded.ok).toBe(true);
    expect(loaded.added).toBeGreaterThan(0);
    expect(loaded.run?.ownerKind).toBe("radar");
    expect(loaded.run?.query.vehicleCategory).toBe("van");
    expect(loaded.monthlyUsedUsd).toBe(loaded.chargedUsd);
    const usage = await readMarketplaceUsageMonth();
    expect(usage.entries[0]?.orderId).toBe("scan:11111111-1111-4111-8111-111111111111");

    const orderFollow = await loadMarketplaceForOrder({
      orderId: "00000000-0000-4000-8000-000000000099",
      order: {
        brandModel: "Volvo XC60",
        productionYears: "2018-2020",
        maxMileage: "150000",
        totalBudget: "10000-25000",
        engineType: "diesel",
        transmission: "automatic",
      },
      explicit: true,
      providers: [mockProvider("autoscout24", [RAW[1]!])],
    });
    expect(orderFollow.ok).toBe(true);
    expect(orderFollow.monthlyUsedUsd).toBeCloseTo((loaded.chargedUsd ?? 0) + (orderFollow.chargedUsd ?? 0), 5);

    const implicitRadar = await loadMarketplaceForOrder({
      orderId: "scan:11111111-1111-4111-8111-111111111111",
      order: scan,
      scan,
      ownerKind: "radar",
      explicit: false,
      providers: [mockProvider("mobilede", RAW)],
    });
    expect(implicitRadar.ok).toBe(false);
    expect(implicitRadar.error).toBe("explicit_required");
  });

  it("does not call mobile.de search while the Akamai circuit is open and writes no run", async () => {
    await writeMobileDeCircuit({
      version: 1,
      pausedUntil: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      trippedAt: new Date().toISOString(),
      reason: "test",
    });
    const search = vi.fn(async () => ({ items: RAW, chargedUsd: 0.01 }));
    const out = await loadMarketplaceForOrder({
      orderId: "00000000-0000-4000-8000-000000000001",
      order,
      explicit: true,
      providers: [{ ...mockProvider("mobilede", RAW), search }],
    });
    expect(search).not.toHaveBeenCalled();
    expect(out.ok).toBe(false);
    expect(out.blocked).toBe(true);
    expect(out.error).toBe(MOBILE_DE_CIRCUIT_OPEN_REASON);
    const state = await readMarketplaceListingsState();
    expect(state.runs).toHaveLength(0);
  });

  it("opens the circuit after an Akamai denial and skips the next mobile.de start", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const search = vi.fn(async () => ({
        items: [],
        chargedUsd: 0.005,
        error: "Access Denied Reference #18.1cec1702.1793787682.9ed545de https://errors.edgesuite.net/18.1cec1702.1793787682.9ed545de",
      }));
      const provider = { ...mockProvider("mobilede", []), search };
      const first = await loadMarketplaceForOrder({
        orderId: "00000000-0000-4000-8000-000000000001",
        order,
        explicit: true,
        providers: [provider],
      });
      expect(first.ok).toBe(false);
      expect(first.error).toContain("edgesuite.net");
      const circuit = await readMobileDeCircuit();
      expect(Date.parse(circuit.pausedUntil)).toBeGreaterThan(Date.now());
      const second = await loadMarketplaceForOrder({
        orderId: "00000000-0000-4000-8000-000000000001",
        order,
        explicit: true,
        providers: [provider],
      });
      expect(second.blocked).toBe(true);
      expect(second.error).toBe(MOBILE_DE_CIRCUIT_OPEN_REASON);
      expect(search).toHaveBeenCalledTimes(1);
    } finally {
      warn.mockRestore();
    }
  });

  it("stops a new mobile.de start after the hourly cap without calling search", async () => {
    process.env.MOBILE_DE_MAX_ACTOR_STARTS_PER_HOUR = "2";
    const now = new Date().toISOString();
    const usage = emptyMarketplaceUsageMonth(marketplaceMonthKey(new Date(now)), 20);
    usage.entries.push(
      { runId: "a", orderId: "o", providerId: "apify-mobilede", items: 1, usd: 0.01, monthUsd: 0.01, at: now, trigger: "auto" },
      { runId: "b", orderId: "o", providerId: "apify-mobilede", items: 1, usd: 0.01, monthUsd: 0.02, at: now, trigger: "auto" },
    );
    await writeMarketplaceUsageMonth(usage);
    const search = vi.fn(async () => ({ items: RAW, chargedUsd: 0.01 }));
    const out = await loadMarketplaceForOrder({
      orderId: "00000000-0000-4000-8000-000000000001",
      order,
      explicit: true,
      now,
      providers: [{ ...mockProvider("mobilede", RAW), search }],
    });
    expect(search).not.toHaveBeenCalled();
    expect(out.blocked).toBe(true);
    expect(out.error).toContain("mobile.de-pauze:");
  });
});
