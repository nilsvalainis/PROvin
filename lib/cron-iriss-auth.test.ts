import { afterEach, describe, expect, it, vi } from "vitest";

const ran = vi.hoisted(() => ({ n: 0 }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/marketplace/store", () => ({
  purgeExpiredMarketplaceListings: async () => {
    ran.n += 1;
    return { removed: 0 };
  },
}));
vi.mock("@/lib/marketplace/auto-load", () => ({
  runMarketplaceAutoLoadNow: async () => {
    ran.n += 1;
    return { ok: true };
  },
}));
vi.mock("@/lib/iriss-listings-search-costs-store", () => ({ primeListingSearchCostsFromStore: async () => undefined }));
vi.mock("@/lib/iriss-listings-schedule", () => ({
  irissListingsAutomaticSlot: () => null,
  irissListingsClockInContinuationWindow: () => false,
}));
vi.mock("@/lib/iriss-listings-sync", () => ({ runIrissListingsDailySync: async () => ({ ok: true }) }));

const ROUTES = {
  sync: () => import("@/app/api/cron/iriss-listings-daily-sync/route"),
  auto: () => import("@/app/api/cron/iriss-marketplace-auto/route"),
  ttl: () => import("@/app/api/cron/iriss-marketplace-ttl/route"),
};

describe("IRISS cron autorizācija", () => {
  afterEach(() => {
    ran.n = 0;
    vi.unstubAllEnvs();
  });

  it("tikai pareizs Bearer; bez noslēpuma vidē - slēgts", async () => {
    for (const load of Object.values(ROUTES)) {
      const { GET } = await load();
      const call = (authorization?: string) => GET(new Request("http://localhost/api/cron/x", { headers: authorization ? { authorization } : {} }));
      vi.stubEnv("ADMIN_IRISS_LISTINGS_CRON_SECRET", "");
      vi.stubEnv("CRON_SECRET", "");
      expect((await call("Bearer ")).status).toBeGreaterThanOrEqual(400);
      vi.stubEnv("CRON_SECRET", "cron-secret-aaaa");
      vi.stubEnv("ADMIN_IRISS_LISTINGS_CRON_SECRET", "iriss-secret-bbbb");
      for (const bad of [undefined, "cron-secret-aaaa", "Bearer cron-secret-aaab", "Bearer cron-secret-aaaaa"]) {
        expect([401, 403]).toContain((await call(bad)).status);
      }
      expect(ran.n).toBe(0);
      expect((await call("Bearer cron-secret-aaaa")).status).toBe(200);
      expect((await call("Bearer iriss-secret-bbbb")).status).toBe(200);
      ran.n = 0;
    }
  });
});
