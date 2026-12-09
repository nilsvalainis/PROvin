import { afterEach, describe, expect, it, vi } from "vitest";

import {
  gateIrissListingsCron,
  isIrissMarketplaceTtlCronAuthorized,
} from "@/lib/iriss-listings-cron-auth";

const CRON = "cron-test-secret-value-01";
const LISTINGS = "listings-cron-secret-val-02";

describe("iriss listings cron auth", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("gate: 503 bez noslēpuma, 401 bez galvenes, 403 nepareizs, 200 derīgs", () => {
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("ADMIN_IRISS_LISTINGS_CRON_SECRET", "");
    expect(gateIrissListingsCron(`Bearer ${CRON}`)).toMatchObject({ ok: false, status: 503 });

    vi.stubEnv("CRON_SECRET", CRON);
    expect(gateIrissListingsCron(null)).toMatchObject({ ok: false, status: 401 });
    expect(gateIrissListingsCron("Bearer wrong")).toMatchObject({ ok: false, status: 403 });
    expect(gateIrissListingsCron(`Bearer ${CRON}`)).toEqual({ ok: true });
    expect(gateIrissListingsCron(`Bearer ${LISTINGS}`)).toMatchObject({ ok: false, status: 403 });

    vi.stubEnv("ADMIN_IRISS_LISTINGS_CRON_SECRET", LISTINGS);
    expect(gateIrissListingsCron(`Bearer ${LISTINGS}`)).toEqual({ ok: true });
  });

  it("TTL maršruts: bez env vai nepareizs tikai false, derīgs true", () => {
    vi.stubEnv("CRON_SECRET", "");
    vi.stubEnv("ADMIN_IRISS_LISTINGS_CRON_SECRET", "");
    expect(isIrissMarketplaceTtlCronAuthorized(`Bearer ${CRON}`)).toBe(false);

    vi.stubEnv("CRON_SECRET", CRON);
    expect(isIrissMarketplaceTtlCronAuthorized(null)).toBe(false);
    expect(isIrissMarketplaceTtlCronAuthorized("Bearer nope")).toBe(false);
    expect(isIrissMarketplaceTtlCronAuthorized(`Bearer ${CRON}`)).toBe(true);
  });
});