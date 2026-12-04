import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { DealerDataJob } from "@/lib/dealer-data-job-types";
import { runDealerDataSweepCron } from "@/lib/dealer-data-sweep-cron";

const sweepQuickEval = vi.fn();
const sweepThecarapi = vi.fn();
const sweepDropbox = vi.fn();
const runJob = vi.fn();
const retryNoVin = vi.fn();
const sendAlert = vi.fn();
const upsertJob = vi.fn();

function baseDeps(overrides: Record<string, unknown> = {}) {
  return {
    claimLock: vi.fn(async () => ({ ok: true as const, runId: "run_test" })),
    releaseLock: vi.fn(async () => undefined),
    listUnfinished: vi.fn(async () => [] as DealerDataJob[]),
    readThecarapiIndex: vi.fn(async () => []),
    countDropboxDue: vi.fn(async () => ({ waiting: 0, due: 0 })),
    hasQuickEvalWork: vi.fn(async () => false),
    sweepQuickEval,
    sweepThecarapi,
    sweepDropbox,
    runJob,
    retryNoVin,
    upsertJob,
    sendAlert,
    ...overrides,
  };
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("runDealerDataSweepCron", () => {
  it("bez darba neizsauc ārējos slaucītājus", async () => {
    const deps = baseDeps();
    const result = await runDealerDataSweepCron(Date.now(), deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.skipped).toBe("idle");
    expect(result.earlyExit).toBe(true);
    expect(sweepQuickEval).not.toHaveBeenCalled();
    expect(sweepThecarapi).not.toHaveBeenCalled();
    expect(sweepDropbox).not.toHaveBeenCalled();
    expect(runJob).not.toHaveBeenCalled();
    expect(deps.releaseLock).toHaveBeenCalledWith("run_test", expect.any(Number));
  });

  it("aizņemts lock izlaiž bez slaucītājiem", async () => {
    const deps = baseDeps({
      claimLock: vi.fn(async () => ({ ok: false as const, reason: "locked" as const })),
    });
    const result = await runDealerDataSweepCron(Date.now(), deps);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.skipped).toBe("sweep_locked");
    expect(sweepQuickEval).not.toHaveBeenCalled();
    expect(deps.releaseLock).not.toHaveBeenCalled();
  });

  it("ar darbu palaiž tikai nepieciešamos moduļus", async () => {
    sweepThecarapi.mockResolvedValue({ waiting: 1, processed: [] });
    const deps = baseDeps({
      readThecarapiIndex: vi.fn(async () => [
        { sessionId: "cs_test", vin: "WVWZZZ1JZ3W386752", nextAt: "2020-01-01T00:00:00.000Z", updatedAt: "2020-01-01" },
      ]),
      hasQuickEvalWork: vi.fn(async () => false),
    });

    const result = await runDealerDataSweepCron(Date.now(), deps);
    expect(result.ok).toBe(true);
    expect(sweepQuickEval).not.toHaveBeenCalled();
    expect(sweepThecarapi).toHaveBeenCalledOnce();
    expect(sweepDropbox).not.toHaveBeenCalled();
  });

  it("ar due dīlera darbu izsauc runDealerDataJob", async () => {
    runJob.mockResolvedValue({ status: "done", reason: "ok" });
    const deps = baseDeps({
      listUnfinished: vi.fn(async () => [
        {
          sessionId: "s_job",
          vin: "WVWZZZ1JZ3W386752",
          status: "failed",
          attempts: 1,
          nextRetryAt: "2020-01-01T00:00:00.000Z",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
          serviceEventCount: 0,
        },
      ]),
    });

    await runDealerDataSweepCron(Date.now(), deps);
    expect(runJob).toHaveBeenCalledOnce();
    expect(sweepQuickEval).not.toHaveBeenCalled();
  });
});