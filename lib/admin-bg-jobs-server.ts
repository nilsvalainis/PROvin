import "server-only";

import { del, get, put } from "@vercel/blob";
import {
  BgJobPermanentError,
  isBgJobStale,
  readBgJobDoc,
  reconcileStaleBgJob,
  runBgJob,
  updateBgJob,
  type BgJob,
  type BgJobHandler,
} from "@/lib/admin-bg-jobs-core";
import { REPORT_SEND_JOB_TYPE, type ReportSendJobInput } from "@/lib/admin-bg-jobs-report-send";
import { ASV_INGEST_JOB_TYPE, ONEAUTO_INGEST_JOB_TYPE, SPECKR_INGEST_JOB_TYPE } from "@/lib/admin-bg-jobs-source-ingest";
import { asvIngestHandler, oneautoIngestHandler, speckrIngestHandler } from "@/lib/admin-bg-jobs-source-ingest-server";
import { isFlashMaxChainJob, isFlashMaxChainWaiting, reconcileStaleFlashMaxChain } from "@/lib/admin-bg-jobs-flashmax";
import { ORDER_TASK_HANDLERS } from "@/lib/admin-bg-jobs-order-tasks-server";
import { adminBgJobStore } from "@/lib/admin-bg-jobs-store";
import { readClientReportSends } from "@/lib/client-report-sends";
import { deleteNotifyBlobUrls } from "@/lib/email/notify-blob-attachments-fetch";
import { handleNotifyReportReady } from "@/lib/notify-report-ready-handler";
import { reportPdfPathPrefix } from "@/lib/report-pdf-constants";
import { renderReportHtmlToPdf } from "@/lib/report-pdf-server";

/** Atkārtojamā daļa (PDF) ne ilgāk par šo, lai sūtīšanai paliek laiks līdz maršruta maxDuration (300 s). */
const PREPARE_BUDGET_MS = 150_000;
const RETRY_DELAY_MS = 5_000;
export const BG_JOB_MAX_ATTEMPTS = 3;

type ServerHandler = BgJobHandler & {
  /** Pārtraukts sūtīšanas laikā: vai neatgriezeniskā daļa notika? `null` - nav zināms. */
  verifyCommitted?: (job: BgJob) => Promise<boolean | null>;
};

function reportInput(job: BgJob): ReportSendJobInput {
  return job.input as unknown as ReportSendJobInput;
}

const reportSendHandler: ServerHandler = {
  async prepare(job) {
    const input = reportInput(job);
    if (input.pdfPathname) return;
    const htmlPathname = input.htmlPathname ?? "";
    const res = await get(htmlPathname, { access: "private", useCache: false }).catch(() => null);
    if (!res || res.statusCode !== 200 || !res.stream) throw new BgJobPermanentError("Atskaites HTML nav atrasts - sūti vēlreiz no pasūtījuma.");
    const html = await new Response(res.stream).text();
    const r = await renderReportHtmlToPdf(html);
    const pdfPathname = `${reportPdfPathPrefix(job.sessionId)}${Date.now()}-${input.filename}`;
    await put(pdfPathname, Buffer.from(r.pdf), { access: "private", addRandomSuffix: false, contentType: "application/pdf" });
    // HTML vairs nav vajadzīgs tikai pēc veiksmīga PDF (citādi atkārtojumam to vajag).
    await del(htmlPathname).catch(() => undefined);
    return { pdfPathname, pdfBytes: r.pdf.byteLength, renderMs: r.ms, fontsReady: r.fontsReady };
  },
  async commit(job) {
    const input = reportInput(job);
    if (!input.pdfPathname) throw new Error("PDF nav izveidots.");
    const req = new Request("https://internal.provin/api/admin/notify-report-ready", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input.notify, sessionId: job.sessionId, serverPdfPathname: input.pdfPathname }),
    });
    const res = await handleNotifyReportReady(req);
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || data.ok !== true) {
      const msg = [data.message, data.detail].filter((x) => typeof x === "string" && x).join(" - ");
      throw new Error(msg || (typeof data.error === "string" ? data.error : `HTTP ${res.status}`));
    }
    const ss = (data.serverSend ?? {}) as Record<string, unknown>;
    return {
      sentTo: typeof data.sentTo === "string" ? data.sentTo : "",
      ...(typeof ss.version === "number" ? { version: ss.version } : {}),
      ...(typeof ss.dropboxPath === "string" ? { dropboxPath: ss.dropboxPath } : {}),
      ...(typeof ss.dropboxError === "string" ? { dropboxError: ss.dropboxError } : {}),
      ...(typeof ss.completedAt === "string" ? { completedAt: ss.completedAt } : {}),
      filename: input.filename,
    };
  },
  async cleanup(job) {
    const input = reportInput(job);
    const paths = [input.htmlPathname, input.pdfPathname].filter((p): p is string => Boolean(p));
    await Promise.all(paths.map((p) => del(p).catch(() => undefined)));
    const urls = (Array.isArray(input.notify?.blobAttachments) ? input.notify.blobAttachments : [])
      .map((x) => (x && typeof x === "object" ? String((x as Record<string, unknown>).url ?? "") : ""))
      .filter(Boolean);
    const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
    if (urls.length > 0 && token) await deleteNotifyBlobUrls(urls, token);
  },
  async verifyCommitted(job) {
    if (!job.commitStartedAt) return null;
    const since = Date.parse(job.commitStartedAt);
    const sends = await readClientReportSends(job.sessionId).catch(() => null);
    if (!sends) return null;
    return sends.some((s) => Date.parse(s.sentAt) >= since) ? true : null;
  },
};

const HANDLERS: Record<string, ServerHandler> = {
  [REPORT_SEND_JOB_TYPE]: reportSendHandler,
  [ONEAUTO_INGEST_JOB_TYPE]: oneautoIngestHandler,
  [ASV_INGEST_JOB_TYPE]: asvIngestHandler,
  [SPECKR_INGEST_JOB_TYPE]: speckrIngestHandler,
  ...ORDER_TASK_HANDLERS,
};

export function bgJobHandler(type: string): ServerHandler | null {
  return HANDLERS[type] ?? null;
}

/** Izpilda darbu līdz galam; atgriež beigu stāvokli (`null` - nav ko darīt / cits izpildītājs). */
export async function runAdminBgJob(sessionId: string, jobId: string): Promise<BgJob | null> {
  const doc = await readBgJobDoc(adminBgJobStore, sessionId);
  const job = doc.jobs.find((j) => j.id === jobId);
  const handler = job ? bgJobHandler(job.type) : null;
  if (!job || !handler) return null;
  const r = await runBgJob(sessionId, jobId, {
    store: adminBgJobStore,
    handler,
    now: () => Date.now(),
    sleep: (ms) => new Promise((res) => setTimeout(res, ms)),
    newRunId: () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
    retryDelayMs: RETRY_DELAY_MS,
    prepareBudgetMs: PREPARE_BUDGET_MS,
  });
  console.info("[admin-bg-jobs] run", { sessionId, jobId, type: job.type, status: r?.status ?? "skipped", error: r?.error?.slice(0, 160) });
  return r;
}

/** Pārtrauktos (serveris apstājās) darbus pārvērš kļūdā / pabeigtā; pārējos atgriež kā ir. */
export async function reconcileStaleAdminBgJobs(jobs: BgJob[]): Promise<BgJob[]> {
  const now = Date.now();
  return Promise.all(
    jobs.map(async (job) => {
      if (!isBgJobStale(job, now)) return job;
      // FlashMax ķēde gaida turpinājumu (neviens solis netiek izpildīts) - nav pārtraukta; to turpina aptauja.
      if (isFlashMaxChainJob(job) && isFlashMaxChainWaiting(job)) return job;
      const committed = job.status === "committing" ? ((await bgJobHandler(job.type)?.verifyCommitted?.(job)) ?? null) : null;
      const next = await updateBgJob(adminBgJobStore, job.sessionId, job.id, (j) => {
        if (!isBgJobStale(j, Date.now())) return null;
        if (isFlashMaxChainJob(j) && isFlashMaxChainWaiting(j)) return null;
        // FlashMax ķēde: apstājas pie pašreizējā soļa («Turpināt no šī soļa» - tikai ar apstiprinājumu).
        if (isFlashMaxChainJob(j)) return reconcileStaleFlashMaxChain(j, new Date().toISOString());
        return reconcileStaleBgJob(j, new Date().toISOString(), committed);
      },
      ).catch(() => null);
      return next ?? job;
    }),
  );
}
