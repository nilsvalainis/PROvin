import "server-only";

import { runDealerDataJob } from "@/lib/dealer-data-job";
import { sendDealerDataAlertIfNeeded } from "@/lib/dealer-data-alert";
import {
  claimDealerDataSweepRun,
  listUnfinishedDealerDataJobs,
  releaseDealerDataSweepRun,
  upsertDealerDataJob,
} from "@/lib/dealer-data-job-store";
import {
  DEALER_DATA_MAX_AUTO_ATTEMPTS,
  DEALER_DATA_STALE_RUNNING_MS,
} from "@/lib/dealer-data-job-types";
import {
  dealerJobsDueForSweep,
  dealerSweepNeedsAlertPass,
  dealerSweepWorkFlagsNeedRun,
  type DealerSweepWorkFlags,
} from "@/lib/dealer-data-sweep-plan";
import { countOrderPhotoDropboxPendingDue } from "@/lib/order-photo-dropbox";
import { retryDealerNoVinFromPlate } from "@/lib/order-plate-vin-resolve";
import { quickEvalSmartIdSweepHasLocalWork, sweepQuickEvalSmartId } from "@/lib/quick-eval-auto";
import {
  countThecarapiPhotoWaitPendingDue,
  sweepThecarapiPhotoWait,
} from "@/lib/thecarapi-photo-wait-index";
import { readThecarapiPhotoWaitIndex } from "@/lib/vin-scan/store";

export type DealerDataSweepCronResult =
  | {
      ok: true;
      skipped?: "sweep_locked" | "store_disabled" | "idle";
      earlyExit?: boolean;
      quickEvalSmartId: { checked: number; updated: number } | null;
      thecarapiPhotos: Awaited<ReturnType<typeof sweepThecarapiPhotoWait>> | null;
      photoDropbox: Awaited<ReturnType<typeof import("@/lib/order-photo-dropbox").sweepOrderPhotoDropbox>> | null;
      unfinished?: number;
      processed?: Array<{ sessionId: string; status: string; reason: string }>;
      needsOperator?: Array<{ sessionId: string; error: string }>;
      work?: DealerSweepWorkFlags;
    }
  | { ok: false; error: "sweep_failed"; detail: string };

export type DealerDataSweepCronDeps = {
  claimLock: typeof claimDealerDataSweepRun;
  releaseLock: typeof releaseDealerDataSweepRun;
  listUnfinished: typeof listUnfinishedDealerDataJobs;
  readThecarapiIndex: typeof readThecarapiPhotoWaitIndex;
  countDropboxDue: typeof countOrderPhotoDropboxPendingDue;
  hasQuickEvalWork: typeof quickEvalSmartIdSweepHasLocalWork;
  sweepQuickEval: typeof sweepQuickEvalSmartId;
  sweepThecarapi: typeof sweepThecarapiPhotoWait;
  sweepDropbox: typeof import("@/lib/order-photo-dropbox").sweepOrderPhotoDropbox;
  runJob: typeof runDealerDataJob;
  retryNoVin: typeof retryDealerNoVinFromPlate;
  upsertJob: typeof upsertDealerDataJob;
  sendAlert: typeof sendDealerDataAlertIfNeeded;
};

const defaultDeps = (): DealerDataSweepCronDeps => ({
  claimLock: claimDealerDataSweepRun,
  releaseLock: releaseDealerDataSweepRun,
  listUnfinished: listUnfinishedDealerDataJobs,
  readThecarapiIndex: readThecarapiPhotoWaitIndex,
  countDropboxDue: countOrderPhotoDropboxPendingDue,
  hasQuickEvalWork: quickEvalSmartIdSweepHasLocalWork,
  sweepQuickEval: sweepQuickEvalSmartId,
  sweepThecarapi: sweepThecarapiPhotoWait,
  sweepDropbox: async (opts) => (await import("@/lib/order-photo-dropbox")).sweepOrderPhotoDropbox(opts),
  runJob: runDealerDataJob,
  retryNoVin: retryDealerNoVinFromPlate,
  upsertJob: upsertDealerDataJob,
  sendAlert: sendDealerDataAlertIfNeeded,
});

export async function collectDealerSweepWorkFlags(
  now: number,
  deps: Pick<
    DealerDataSweepCronDeps,
    "listUnfinished" | "readThecarapiIndex" | "countDropboxDue" | "hasQuickEvalWork"
  >,
): Promise<{ flags: DealerSweepWorkFlags; unfinished: Awaited<ReturnType<typeof listUnfinishedDealerDataJobs>> }> {
  const [unfinished, thecarapiEntries, dropboxCounts, quickEvalSmartId] = await Promise.all([
    deps.listUnfinished(),
    deps.readThecarapiIndex(),
    deps.countDropboxDue(now),
    deps.hasQuickEvalWork(now),
  ]);
  const thecarapi = countThecarapiPhotoWaitPendingDue(thecarapiEntries, now);
  const dealerJobsDue = dealerJobsDueForSweep(unfinished, now).length > 0;
  const dealerAlerts = dealerSweepNeedsAlertPass(unfinished, now);
  return {
    unfinished,
    flags: {
      quickEvalSmartId,
      thecarapiPhotosDue: thecarapi.due > 0,
      photoDropboxDue: dropboxCounts.due > 0,
      dealerJobsDue,
      dealerAlerts,
    },
  };
}

export async function runDealerDataSweepCron(
  startedAt: number,
  partialDeps: Partial<DealerDataSweepCronDeps> = {},
): Promise<DealerDataSweepCronResult> {
  const deps = { ...defaultDeps(), ...partialDeps };
  const now = Date.now();
  const lock = await deps.claimLock(now);
  if (!lock.ok) {
    return {
      ok: true,
      skipped: lock.reason === "store_disabled" ? "store_disabled" : "sweep_locked",
      earlyExit: true,
      quickEvalSmartId: null,
      thecarapiPhotos: null,
      photoDropbox: null,
    };
  }

  try {
    const { flags, unfinished } = await collectDealerSweepWorkFlags(now, deps);
    if (!dealerSweepWorkFlagsNeedRun(flags)) {
      return {
        ok: true,
        skipped: "idle",
        earlyExit: true,
        quickEvalSmartId: null,
        thecarapiPhotos: null,
        photoDropbox: null,
        unfinished: unfinished.length,
        work: flags,
      };
    }

    const quickEvalSmartId = flags.quickEvalSmartId
      ? await deps.sweepQuickEval(now).catch((err) => {
          console.warn("[cron/dealer-data-sweep] quick-eval smart-id", err instanceof Error ? err.message : "unknown");
          return null;
        })
      : null;

    const thecarapiPhotos = flags.thecarapiPhotosDue
      ? await deps
          .sweepThecarapi({ deadlineAt: now + 60_000, maxOrders: 1, now })
          .catch((err) => {
            console.warn("[cron/dealer-data-sweep] thecarapi photos", err instanceof Error ? err.message : "unknown");
            return null;
          })
      : null;

    const photoDropbox = flags.photoDropboxDue
      ? await deps
          .sweepDropbox({ deadlineAt: now + 45_000, maxOrders: 2, now })
          .catch((err) => {
            console.warn("[cron/dealer-data-sweep] photo dropbox", err instanceof Error ? err.message : "unknown");
            return null;
          })
      : null;

    const due = flags.dealerJobsDue ? dealerJobsDueForSweep(unfinished, now) : [];
    const processed: Array<{ sessionId: string; status: string; reason: string }> = [];

    for (const job of due) {
      if (job.status === "no_vin") {
        const r = await deps.retryNoVin(job);
        processed.push({ sessionId: job.sessionId, ...r });
        continue;
      }
      const r = await deps.runJob({
        sessionId: job.sessionId,
        vin: job.vin,
        trigger: "cron",
        respectNextRetry: true,
        deadlineAt: startedAt + 270_000,
      });
      processed.push({ sessionId: job.sessionId, status: r.status, reason: r.reason });
    }

    if (flags.dealerAlerts) {
      for (const job of unfinished) {
        if (job.status === "no_vin" || job.status === "retry_wait" || job.attempts < DEALER_DATA_MAX_AUTO_ATTEMPTS) continue;
        if (job.status === "running") {
          const started = Date.parse(job.startedAt ?? job.updatedAt);
          if (Number.isFinite(started) && now - started < DEALER_DATA_STALE_RUNNING_MS) continue;
          await deps.upsertJob(job.sessionId, { vin: job.vin, status: "failed", error: job.error || "stalled", runId: "" });
        }
        await deps.sendAlert(job.sessionId, { trigger: "cron" });
      }
    }

    return {
      ok: true,
      quickEvalSmartId,
      thecarapiPhotos,
      photoDropbox,
      unfinished: unfinished.length,
      processed,
      needsOperator: unfinished
        .filter((job) => job.status !== "retry_wait" && job.attempts >= DEALER_DATA_MAX_AUTO_ATTEMPTS)
        .map((job) => ({ sessionId: job.sessionId, error: job.error ?? "" })),
      work: flags,
    };
  } catch (e) {
    return {
      ok: false,
      error: "sweep_failed",
      detail: e instanceof Error ? e.message : String(e),
    };
  } finally {
    await deps.releaseLock(lock.runId, Date.now());
  }
}