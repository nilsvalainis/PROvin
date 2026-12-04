import {
  DEALER_DATA_MAX_AUTO_ATTEMPTS,
  DEALER_DATA_STALE_RUNNING_MS,
  dealerDataJobRetryDue,
  type DealerDataJob,
} from "@/lib/dealer-data-job-types";

export const DEALER_DATA_SWEEP_MAX_JOBS_PER_RUN = 1;

export type DealerSweepWorkFlags = {
  quickEvalSmartId: boolean;
  thecarapiPhotosDue: boolean;
  photoDropboxDue: boolean;
  dealerJobsDue: boolean;
  dealerAlerts: boolean;
};

export function dealerSweepWorkFlagsNeedRun(flags: DealerSweepWorkFlags): boolean {
  return (
    flags.quickEvalSmartId ||
    flags.thecarapiPhotosDue ||
    flags.photoDropboxDue ||
    flags.dealerJobsDue ||
    flags.dealerAlerts
  );
}

export function dealerJobsDueForSweep(unfinished: readonly DealerDataJob[], now: number): DealerDataJob[] {
  return unfinished
    .filter(
      (job) =>
        (job.status === "retry_wait" || job.attempts < DEALER_DATA_MAX_AUTO_ATTEMPTS) &&
        dealerDataJobRetryDue(job, now),
    )
    .slice(0, DEALER_DATA_SWEEP_MAX_JOBS_PER_RUN);
}

/** Vai jācaursta alertu cilpa (bez maksas avotiem), pat ja nav due darbu. */
export function dealerSweepNeedsAlertPass(unfinished: readonly DealerDataJob[], now: number): boolean {
  for (const job of unfinished) {
    if (job.status === "no_vin" || job.status === "retry_wait" || job.attempts < DEALER_DATA_MAX_AUTO_ATTEMPTS) continue;
    if (job.status === "running") {
      const started = Date.parse(job.startedAt ?? job.updatedAt);
      if (Number.isFinite(started) && now - started < DEALER_DATA_STALE_RUNNING_MS) continue;
    }
    return true;
  }
  return false;
}