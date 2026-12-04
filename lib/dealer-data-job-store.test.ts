import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const dir = path.join(os.tmpdir(), `dealer-store-test-${process.pid}-${Date.now()}`);
process.env.DEALER_DATA_JOB_DIR = dir;
delete process.env.BLOB_READ_WRITE_TOKEN;

import {
  claimDealerDataJobRun,
  claimDealerDataSweepRun,
  dealerDataRunLeaseHeld,
  listUnfinishedDealerDataJobs,
  readDealerDataJob,
  releaseDealerDataSweepRun,
  upsertDealerDataJob,
} from "@/lib/dealer-data-job-store";

import { recordManualOneautoPurchase } from "@/lib/oneauto-manual-purchase";

const VIN = "WAUZZZ4M0JD000001";

describe("dealer-data-job-store CAS", () => {
  beforeEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });
  afterAll(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it("divas paralēlas palaišanas - nomu iegūst tikai viena", async () => {
    await upsertDealerDataJob("s_a", { vin: VIN, status: "pending" });
    const [a, b] = await Promise.all([
      claimDealerDataJobRun({ sessionId: "s_a", vin: VIN, runId: "run_a", trigger: "cron" }),
      claimDealerDataJobRun({ sessionId: "s_a", vin: VIN, runId: "run_b", trigger: "webhook" }),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    const winner = a.ok ? "run_a" : "run_b";
    expect(await dealerDataRunLeaseHeld("s_a", winner)).toBe(true);
    expect(await dealerDataRunLeaseHeld("s_a", winner === "run_a" ? "run_b" : "run_a")).toBe(false);
    expect((await readDealerDataJob("s_a"))?.attempts).toBe(1);
  });

  it("cron respektē nextRetryAt svaigā ierakstā", async () => {
    await upsertDealerDataJob("s_b", {
      vin: VIN,
      status: "failed",
      attempts: 1,
      nextRetryAt: new Date(Date.now() + 60_000).toISOString(),
    });
    const r = await claimDealerDataJobRun({ sessionId: "s_b", vin: VIN, runId: "r", trigger: "cron", respectNextRetry: true });
    expect(r).toMatchObject({ ok: false, reason: "not_due" });
  });

  it("raksts ar svešu nomu netiek ierakstīts", async () => {
    await claimDealerDataJobRun({ sessionId: "s_c", vin: VIN, runId: "run_1", trigger: "webhook" });
    expect(await upsertDealerDataJob("s_c", { vin: VIN, status: "done" }, { expectRunId: "run_2" })).toBeNull();
    expect((await readDealerDataJob("s_c"))?.status).toBe("running");
    expect(await upsertDealerDataJob("s_c", { vin: VIN, status: "done" }, { expectRunId: "run_1" })).not.toBeNull();
  });

  it("paralēli ieraksti nepazaudē indeksu; gala kļūda ar paziņojumu izņemta", async () => {
    await Promise.all(
      ["s_1", "s_2", "s_3", "s_4"].map((id) => upsertDealerDataJob(id, { vin: VIN, status: "pending" })),
    );
    expect((await listUnfinishedDealerDataJobs()).map((j) => j.sessionId).sort()).toEqual(["s_1", "s_2", "s_3", "s_4"]);
    await upsertDealerDataJob("s_2", { vin: VIN, status: "failed", attempts: 3, alert: { key: "failed_final", at: "x" } });
    expect((await listUnfinishedDealerDataJobs()).map((j) => j.sessionId).sort()).toEqual(["s_1", "s_3", "s_4"]);
  });

  it("manuāla ielase, kamēr automātika strādā: sapludina, nepārraksta un neatņem nomu", async () => {
    await claimDealerDataJobRun({ sessionId: "s_m", vin: VIN, runId: "run_auto", trigger: "webhook" });
    await upsertDealerDataJob(
      "s_m",
      { vin: VIN, oneautoResults: { oe_vin_lookup: { ok: true, payload: { make: "Audi" } } } },
      { expectRunId: "run_auto" },
    );
    await recordManualOneautoPurchase({
      sessionId: "s_m",
      vin: VIN,
      results: {
        oe_service_history: { ok: true, payload: { result: { service_events: [{ date: "2024-01-10", odometer: "12000", works: "Oil" }] } } },
        oe_vin_lookup: { ok: false, error: "http_502", payload: null },
      },
    });
    const job = await readDealerDataJob("s_m");
    expect(job?.status).toBe("running");
    expect(job?.runId).toBe("run_auto");
    expect((job?.oneautoResults?.oe_vin_lookup as { ok: boolean }).ok).toBe(true);
    expect((job?.oneautoResults?.oe_service_history as { ok: boolean }).ok).toBe(true);
    expect(await dealerDataRunLeaseHeld("s_m", "run_auto")).toBe(true);
  });

  it("manuāla ielase pēc automātikas kļūdas -> atpakaļ rindā AI komentāriem, ne «Ielasīts» bez AI (BF 27.11, S6)", async () => {
    await upsertDealerDataJob("s_n", { vin: VIN, status: "failed", attempts: 3, error: "insufficient_balance", trigger: "webhook" });
    await recordManualOneautoPurchase({
      sessionId: "s_n",
      vin: VIN,
      results: {
        oe_service_history: { ok: true, payload: { result: { service_events: [{ date: "2024-01-10", odometer: "12000", works: "Oil" }] } } },
      },
    });
    const job = await readDealerDataJob("s_n");
    expect(job?.status).toBe("pending");
    expect(job?.serviceEventCount).toBe(1);
    expect(job?.paidOutcomes?.oe_service_history).toBe("ok");
    expect(Date.parse(job?.nextRetryAt ?? "")).toBeLessThanOrEqual(Date.now());
    // Cron to pārņem: maksas vēsture jau «ok», tātad jauns maksas solis netiks pirkts.
    const claim = await claimDealerDataJobRun({ sessionId: "s_n", vin: VIN, runId: "r_n", trigger: "cron", respectNextRetry: true });
    expect(claim.ok).toBe(true);
  });

  it("manuāla ielase bez dīlera automātikas (audits) -> «Ielasīts» kā līdz šim", async () => {
    await recordManualOneautoPurchase({
      sessionId: "s_o",
      vin: VIN,
      results: {
        oe_service_history: { ok: true, payload: { result: { service_events: [{ date: "2024-01-10", odometer: "12000", works: "Oil" }] } } },
      },
    });
    const job = await readDealerDataJob("s_o");
    expect(job?.status).toBe("done");
    expect(job?.trigger).toBe("manual");
    expect(job?.error).toBeUndefined();
  });

  it("darbs ar jau ģenerētiem AI komentāriem paliek «Ielasīts»", async () => {
    await upsertDealerDataJob("s_p", { vin: VIN, status: "done", trigger: "webhook", aiGenerated: true, serviceEventCount: 4 });
    await recordManualOneautoPurchase({
      sessionId: "s_p",
      vin: VIN,
      results: {
        oe_service_history: { ok: true, payload: { result: { service_events: [{ date: "2024-01-10", odometer: "12000", works: "Oil" }] } } },
      },
    });
    expect((await readDealerDataJob("s_p"))?.status).toBe("done");
  });

  it("dealer-data-sweep globālo nomu iegūst tikai viena instances", async () => {
    const first = await claimDealerDataSweepRun();
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = await claimDealerDataSweepRun();
    expect(second.ok).toBe(false);
    if (second.ok) return;
    expect(second.reason).toBe("locked");
    await releaseDealerDataSweepRun(first.runId);
    const third = await claimDealerDataSweepRun();
    expect(third.ok).toBe(true);
  });
});
