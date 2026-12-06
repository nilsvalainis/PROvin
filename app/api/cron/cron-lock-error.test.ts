import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  lockResult: { acquired: false as const, reason: "lock_error" as "overlap" | "lock_error" | "no_durable_store" },
  csddSweepCalls: 0,
  dealerListCalls: 0,
}));

vi.mock("@/lib/cron-run-lock", () => ({
  beginCronRunLock: vi.fn(async () => mocks.lockResult),
  endCronRunLock: vi.fn(async () => undefined),
}));

vi.mock("@/lib/csdd-paid-auto", () => ({
  runCsddPaidAutoSweep: vi.fn(async () => {
    mocks.csddSweepCalls += 1;
    return { checked: 0 };
  }),
}));

vi.mock("@/lib/csdd-paid-auto-logic", () => ({
  csddPaidAutoEnabled: () => true,
}));

vi.mock("@/lib/dealer-data-job-store", () => ({
  listUnfinishedDealerDataJobs: vi.fn(async () => {
    mocks.dealerListCalls += 1;
    return [];
  }),
  upsertDealerDataJob: vi.fn(async () => undefined),
}));

vi.mock("@/lib/dealer-data-job", () => ({ runDealerDataJob: vi.fn() }));
vi.mock("@/lib/dealer-data-alert", () => ({ sendDealerDataAlertIfNeeded: vi.fn() }));
vi.mock("@/lib/order-plate-vin-resolve", () => ({ retryDealerNoVinFromPlate: vi.fn() }));
vi.mock("@/lib/quick-eval-auto", () => ({ sweepQuickEvalSmartId: vi.fn(async () => null) }));
vi.mock("@/lib/thecarapi-photo-wait-index", () => ({ sweepThecarapiPhotoWait: vi.fn(async () => null) }));
vi.mock("@/lib/order-photo-dropbox", () => ({ sweepOrderPhotoDropbox: vi.fn(async () => null) }));

import { GET as getCsddCron } from "@/app/api/cron/csdd-paid-auto/route";
import { GET as getDealerCron } from "@/app/api/cron/dealer-data-sweep/route";

function authReq(url: string): Request {
  return new Request(url, {
    method: "GET",
    headers: { authorization: "Bearer test-cron-secret" },
  });
}

describe("cron routes apstrādā lock_error atsevišķi no overlap (CC-015 / P1-6)", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", "test-cron-secret");
    mocks.csddSweepCalls = 0;
    mocks.dealerListCalls = 0;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("lock_error -> HTTP 503 abos cron maršrutos bez darba palaišanas", async () => {
    mocks.lockResult = { acquired: false, reason: "lock_error" };

    const csddRes = await getCsddCron(authReq("http://localhost/api/cron/csdd-paid-auto"));
    expect(csddRes.status).toBe(503);
    expect(await csddRes.json()).toEqual({ ok: false, error: "lock_unavailable" });
    expect(mocks.csddSweepCalls).toBe(0);

    const dealerRes = await getDealerCron(authReq("http://localhost/api/cron/dealer-data-sweep"));
    expect(dealerRes.status).toBe(503);
    expect(await dealerRes.json()).toEqual({ ok: false, error: "lock_unavailable" });
    expect(mocks.dealerListCalls).toBe(0);
  });

  it("overlap -> HTTP 200 skipped: true abos cron maršrutos", async () => {
    mocks.lockResult = { acquired: false, reason: "overlap" };

    const csddRes = await getCsddCron(authReq("http://localhost/api/cron/csdd-paid-auto"));
    expect(csddRes.status).toBe(200);
    expect(await csddRes.json()).toEqual({ ok: true, skipped: true, reason: "overlap" });

    const dealerRes = await getDealerCron(authReq("http://localhost/api/cron/dealer-data-sweep"));
    expect(dealerRes.status).toBe(200);
    expect(await dealerRes.json()).toEqual({ ok: true, skipped: true, reason: "overlap" });
  });
});
