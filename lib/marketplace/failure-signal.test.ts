import { describe, expect, it, vi } from "vitest";

import { marketplaceApifyAuthStatus } from "@/lib/marketplace/apify-client";
import {
  lastMarketplaceAutoLoadAt,
  lastMarketplaceLoadAt,
  MARKETPLACE_APIFY_AUTH_LV,
  runMarketplaceAutoSweep,
  trackMarketplaceFailure,
  type MarketplaceAutoOrderBrief,
  type MarketplaceAutoSweepDeps,
} from "@/lib/marketplace/auto-load";
import { emptyMarketplaceUsageMonth } from "@/lib/marketplace/cost-caps";
import { normalizeMarketplaceAutoCronState } from "@/lib/marketplace/store";
import { marketplaceFailingSourceRow, type MarketplaceAutoCronState, type MarketplaceLoadResult, type MarketplaceRunRecord } from "@/lib/marketplace/types";

const NOW = new Date("2026-12-29T07:00:00.000Z");
const ORDER = { brandModel: "Volvo XC60", productionYears: "2018-2020", maxMileage: "150000", totalBudget: "10000-25000" };
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const brief = (n: number): MarketplaceAutoOrderBrief => ({ id: id(n), createdAt: "2026-10-01T00:00:00.000Z", updatedAt: "2026-10-10T00:00:00.000Z", listStatus: "active" });
const est = { providerId: "apify-mobilede", platform: "mobilede", configured: true, estimatedUsd: 0.05, maxItems: 40 } as never;

const http401: MarketplaceLoadResult = { ok: false, error: "Avota kļūda: mobile.de: Apify HTTP 401", added: 0, grouped: 0, estimatedUsd: 0.05, remainingMonthlyUsd: 20 };
const good: MarketplaceLoadResult = { ok: true, added: 2, grouped: 0, estimatedUsd: 0.05, remainingMonthlyUsd: 20, run: { chargedUsd: 0.05 } as never };

function deps(over: Partial<MarketplaceAutoSweepDeps> & { many?: number } = {}): MarketplaceAutoSweepDeps {
  const { many = 22, ...rest } = over;
  return {
    now: NOW,
    listActiveOrders: async () => Array.from({ length: many }, (_, i) => brief(i + 1)),
    readOrder: async () => ORDER,
    readListingsRuns: async () => [],
    readUsage: async () => emptyMarketplaceUsageMonth("2026-12"),
    providersReady: () => ({ ok: true, reason: "" }),
    loadForOrder: async () => good,
    estimateForOrder: () => ({ estimates: [est] }),
    ...rest,
  };
}

function run(partial: Partial<MarketplaceRunRecord>): MarketplaceRunRecord {
  return { id: "r", orderId: id(1), status: "ok", trigger: "auto", itemCount: 0, startedAt: "2026-12-28T07:00:00.000Z", finishedAt: "2026-12-28T07:00:30.000Z", ...partial } as MarketplaceRunRecord;
}

describe("mobile.de ielāde: kļūme vairs nav klusa", () => {
  it("atpazīst Apify konta / atslēgas kļūdas (kods un gatavais teksts)", () => {
    expect(marketplaceApifyAuthStatus("apify_http_401")).toBe(401);
    expect(marketplaceApifyAuthStatus("Avota kļūda: mobile.de: Apify HTTP 403")).toBe(403);
    expect(marketplaceApifyAuthStatus("Apify HTTP 402")).toBe(402);
    expect(marketplaceApifyAuthStatus("Apify HTTP 500")).toBeNull();
    expect(marketplaceApifyAuthStatus("Apify HTTP 4010")).toBeNull();
    expect(marketplaceApifyAuthStatus("")).toBeNull();
  });

  it("(a) 401 pirmajam pasūtījumam -> pārējie 21 netiek mēģināti, statuss failed ar saprotamu iemeslu", async () => {
    const loadForOrder = vi.fn(async () => http401);
    const out = await runMarketplaceAutoSweep(deps({ loadForOrder }));
    expect(loadForOrder).toHaveBeenCalledTimes(1);
    expect(out.status).toBe("failed");
    expect(out.ok).toBe(false);
    expect(out.reason).toBe(MARKETPLACE_APIFY_AUTH_LV);
    expect(out.loadedCount).toBe(0);
    expect(out.skipped).toHaveLength(22);
  });

  it("(b) tikai ar kļūdām, nekas neielādēts -> failed; ja kaut viens ielādēts -> ok", async () => {
    const loadForOrder = vi.fn(async () => ({ ...http401, error: "Avota kļūda: mobile.de: Apify HTTP 500" }));
    const bad = await runMarketplaceAutoSweep(deps({ many: 3, loadForOrder }));
    expect(loadForOrder).toHaveBeenCalledTimes(3);
    expect(bad.status).toBe("failed");
    let n = 0;
    const mixed = await runMarketplaceAutoSweep(deps({ many: 3, loadForOrder: async () => (n++ === 0 ? good : { ...http401, error: "Apify HTTP 500" }) }));
    expect(mixed.status).toBe("ok");
    expect(mixed.loadedCount).toBe(1);
  });

  it("nekas nav jāielādē (nav pasūtījumu intervālā) un budžets - nav «failed»", async () => {
    const none = await runMarketplaceAutoSweep(deps({ many: 0 }));
    expect(none.status).toBe("ok");
    expect(none.reason).toBe("nav pasūtījumu intervālā");
  });

  it("(c) paziņojums vienreiz uz pāreju; nākamā kļūda tajā pašā nedēļā klusa; pēc 7 dienām atkal; atlabums nullē virkni", async () => {
    let state: MarketplaceAutoCronState | null = null;
    const notifyFailure = vi.fn(async () => undefined);
    const sweep = (at: string, load: MarketplaceLoadResult) =>
      runMarketplaceAutoSweep(
        deps({
          now: new Date(at),
          many: 2,
          loadForOrder: async () => load,
          readAutoState: async () => state ?? normalizeMarketplaceAutoCronState(null),
          writeAutoState: async (s) => void (state = s),
          notifyFailure,
        }),
      );
    // Cron stāvoklis pēc sweep tiek rakstīts ar finishState; datums šeit nāk no `new Date()`, tāpēc pārbaudām plūsmu pēc kārtas.
    await sweep("2026-12-29T07:00:00.000Z", http401);
    expect(notifyFailure).toHaveBeenCalledTimes(1);
    expect(notifyFailure).toHaveBeenCalledWith(MARKETPLACE_APIFY_AUTH_LV);
    expect(state).toMatchObject({ status: "failed", failStreak: 1 });
    await sweep("2026-12-30T07:00:00.000Z", http401);
    expect(notifyFailure).toHaveBeenCalledTimes(1);
    expect(state).toMatchObject({ failStreak: 2 });
    await sweep("2026-12-31T07:00:00.000Z", good);
    expect(state).toMatchObject({ status: "ok", loadedCount: 2 });
    expect((state as MarketplaceAutoCronState | null)?.failStreak).toBeUndefined();
    expect((state as MarketplaceAutoCronState | null)?.lastAlertAt).toBeTruthy();
  });

  it("paziņojuma biežums: pirmā kļūda - jā; tuvāk par 7 d - nē; 7 d vai vairāk - jā; neitrāls cikls neko nemaina", () => {
    const t0 = "2026-12-01T07:00:00.000Z";
    const first = trackMarketplaceFailure(null, { status: "failed", loadedCount: 0 }, t0);
    expect(first.alert).toBe(true);
    expect(first.tracking).toMatchObject({ failStreak: 1, failingSince: t0, lastAlertAt: t0 });
    const soon = trackMarketplaceFailure(first.tracking, { status: "failed", loadedCount: 0 }, "2026-12-07T07:00:00.000Z");
    expect(soon.alert).toBe(false);
    expect(soon.tracking).toMatchObject({ failStreak: 2, failingSince: t0, lastAlertAt: t0 });
    const neutral = trackMarketplaceFailure(soon.tracking, { status: "skipped", loadedCount: 0 }, "2026-12-08T07:00:00.000Z");
    expect(neutral.tracking).toEqual(soon.tracking);
    const later = trackMarketplaceFailure(soon.tracking, { status: "failed", loadedCount: 0 }, "2026-12-08T07:00:00.000Z");
    expect(later.alert).toBe(true);
    const flap = trackMarketplaceFailure(trackMarketplaceFailure(later.tracking, { status: "ok", loadedCount: 3 }, "2026-12-09T07:00:00.000Z").tracking, { status: "failed", loadedCount: 0 }, "2026-12-10T07:00:00.000Z");
    expect(flap.alert).toBe(false);
  });

  it("(d) kļūdains mēģinājums nav «ielāde»: neatliek nākamo reizi un nav pēdējās ielādes laiks", () => {
    const okRun = run({ id: "ok", status: "ok", itemCount: 5, finishedAt: "2026-12-20T07:00:30.000Z" });
    const failedRun = run({ id: "bad", status: "failed", finishedAt: "2026-12-28T07:00:30.000Z" });
    expect(lastMarketplaceLoadAt([okRun, failedRun], id(1))).toBe("2026-12-20T07:00:30.000Z");
    expect(lastMarketplaceAutoLoadAt([okRun, failedRun], id(1))).toBe("2026-12-20T07:00:30.000Z");
    expect(lastMarketplaceLoadAt([failedRun], id(1))).toBeNull();
  });

  it("rīta kopsavilkuma rinda: tikai, ja kļūme turpinās >= 3 reizes pēc kārtas", () => {
    expect(marketplaceFailingSourceRow({ status: "failed", failStreak: 2, reason: "x" })).toBeNull();
    expect(marketplaceFailingSourceRow({ status: "skipped", failStreak: 5, reason: "x" })).toBeNull();
    expect(marketplaceFailingSourceRow({ status: "failed", failStreak: 3, reason: MARKETPLACE_APIFY_AUTH_LV })).toEqual({ id: "mobile.de ielāde", streak: 3, msg: MARKETPLACE_APIFY_AUTH_LV });
    expect(marketplaceFailingSourceRow(null)).toBeNull();
  });

  it("krātuve saglabā kļūmju virkni", () => {
    const s = normalizeMarketplaceAutoCronState({ version: 1, status: "failed", reason: "x", failStreak: 4, failingSince: "2026-12-26T07:00:00.000Z", lastAlertAt: "2026-12-26T07:00:00.000Z" });
    expect(s).toMatchObject({ status: "failed", failStreak: 4, failingSince: "2026-12-26T07:00:00.000Z" });
  });
});
