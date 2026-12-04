import { describe, expect, it } from "vitest";

import type { DealerDataJob } from "@/lib/dealer-data-job-types";
import {
  dealerJobsDueForSweep,
  dealerSweepNeedsAlertPass,
  dealerSweepWorkFlagsNeedRun,
} from "@/lib/dealer-data-sweep-plan";

function job(partial: Partial<DealerDataJob> & Pick<DealerDataJob, "sessionId" | "status">): DealerDataJob {
  const now = new Date().toISOString();
  return {
    vin: "WVWZZZ1JZ3W386752",
    attempts: 0,
    createdAt: now,
    updatedAt: now,
    serviceEventCount: 0,
    ...partial,
  };
}

describe("dealer-data-sweep-plan", () => {
  it("early idle when no flags", () => {
    expect(
      dealerSweepWorkFlagsNeedRun({
        quickEvalSmartId: false,
        thecarapiPhotosDue: false,
        photoDropboxDue: false,
        dealerJobsDue: false,
        dealerAlerts: false,
      }),
    ).toBe(false);
  });

  it("picks due dealer jobs respecting nextRetryAt", () => {
    const now = Date.parse("2026-01-01T12:00:00.000Z");
    const due = dealerJobsDueForSweep(
      [
        job({
          sessionId: "s_due",
          status: "failed",
          attempts: 1,
          nextRetryAt: "2026-01-01T11:00:00.000Z",
        }),
        job({
          sessionId: "s_wait",
          status: "failed",
          attempts: 1,
          nextRetryAt: "2026-01-01T13:00:00.000Z",
        }),
      ],
      now,
    );
    expect(due.map((j) => j.sessionId)).toEqual(["s_due"]);
  });

  it("alert pass when attempts exhausted", () => {
    const now = Date.now();
    expect(
      dealerSweepNeedsAlertPass(
        [job({ sessionId: "s_x", status: "failed", attempts: 3, nextRetryAt: new Date(now + 3600_000).toISOString() })],
        now,
      ),
    ).toBe(true);
  });
});