import { after, NextResponse } from "next/server";
import { logSafeError } from "@/lib/log-redact";
import { getAdminSession } from "@/lib/admin-auth";
import {
  applyBgJobAction,
  bgJobView,
  createBgJobInStore,
  decideBgJobCreate,
  isSafeBgJobId,
  newBgJobId,
  readBgJobDoc,
  updateBgJob,
  type BgJob,
} from "@/lib/admin-bg-jobs-core";
import {
  parseReportSendJobInput,
  REPORT_SEND_JOB_TYPE,
  reportSendAttachmentNames,
  reportSendContentKey,
} from "@/lib/admin-bg-jobs-report-send";
import {
  isSourceIngestJobType,
  parseSourceIngestJobInput,
  SOURCE_INGEST_DUPLICATE_WINDOW_MS,
  SOURCE_INGEST_LABEL,
  sourceIngestContentKey,
  type SourceIngestJobType,
} from "@/lib/admin-bg-jobs-source-ingest";
import { isOrderTaskJobType, parseOrderTaskJobInput, type OrderTaskJobType } from "@/lib/admin-bg-jobs-order-tasks";
import {
  FLASHMAX_CHAIN_JOB_TYPE,
  flashMaxProgress,
  initialFlashMaxProgress,
  isFlashMaxChainJob,
  parseFlashMaxChainInput,
  resumeFlashMaxChain,
} from "@/lib/admin-bg-jobs-flashmax";
import { runAdminFlashMaxChainStep, type FlashMaxForward } from "@/lib/admin-bg-jobs-flashmax-server";
import { BG_JOB_MAX_ATTEMPTS, bgJobHandler, reconcileStaleAdminBgJobs, runAdminBgJob } from "@/lib/admin-bg-jobs-server";
import { adminBgJobStore, isAdminBgJobsEnabled } from "@/lib/admin-bg-jobs-store";
import { isSafeAdminOrderId } from "@/lib/admin-source-pdf-blob-constants";
import { resolveNotifyRecipient } from "@/lib/notify-report-ready-handler";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
/** Darbs turpinās `after()` pēc atbildes - PDF (līdz ~150 s ar atkārtojumiem) + sūtīšana. */
export const maxDuration = 300;

/**
 * Admin fona darbi (Nils 02.12): admins var aizvērt pasūtījumu, darbs turpinās serverī.
 * GET  ?sessionId=…            - pasūtījuma žurnāls
 * GET  ?refs=sid~id,sid~id     - konkrēti darbi (paziņojums stūrī)
 * POST { op: "preflight" | "create" | "cancel" | "retry" | "dismiss" | "flashmax_step", … }
 */

const MAX_REFS = 20;

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/** FlashMax nākamais solis - tā paša admina sesija (sīkdatne tikai atmiņā), tā pati izcelsme. */
function flashMaxForward(request: Request): FlashMaxForward {
  return { origin: new URL(request.url).origin, cookie: request.headers.get("cookie") ?? "" };
}

function runFlashMaxStepAfter(request: Request, sessionId: string, chainId: string, index: number): void {
  const fwd = flashMaxForward(request);
  after(() => runAdminFlashMaxChainStep(sessionId, chainId, index, fwd).catch((e) => console.error("[flashmax-chain] step", logSafeError(e))));
}

export async function GET(request: Request) {
  if (!(await getAdminSession())) return json({ error: "unauthorized" }, 401);
  if (!isAdminBgJobsEnabled()) return json({ error: "bg_jobs_disabled" }, 503);
  const u = new URL(request.url);
  const sessionId = str(u.searchParams.get("sessionId"));
  if (sessionId) {
    if (!isSafeAdminOrderId(sessionId)) return json({ error: "invalid_session_id" }, 400);
    const doc = await readBgJobDoc(adminBgJobStore, sessionId);
    const jobs = await reconcileStaleAdminBgJobs(doc.jobs);
    return json({ ok: true, jobs: jobs.map(bgJobView).reverse() });
  }
  const refs = str(u.searchParams.get("refs"))
    .split(",")
    .map((r) => r.split("~"))
    .filter((p): p is [string, string] => p.length === 2 && isSafeAdminOrderId(p[0]) && isSafeBgJobId(p[1]))
    .slice(0, MAX_REFS);
  const bySession = new Map<string, string[]>();
  for (const [sid, id] of refs) bySession.set(sid, [...(bySession.get(sid) ?? []), id]);
  const out: BgJob[] = [];
  const missing: string[] = [];
  await Promise.all(
    [...bySession.entries()].map(async ([sid, ids]) => {
      const doc = await readBgJobDoc(adminBgJobStore, sid);
      const found = doc.jobs.filter((j) => ids.includes(j.id));
      out.push(...(await reconcileStaleAdminBgJobs(found)));
      for (const id of ids) if (!found.some((j) => j.id === id)) missing.push(`${sid}~${id}`);
    }),
  );
  return json({ ok: true, jobs: out.map(bgJobView), missing });
}

export async function POST(request: Request) {
  if (!(await getAdminSession())) return json({ error: "unauthorized" }, 401);
  if (!isAdminBgJobsEnabled()) return json({ error: "bg_jobs_disabled" }, 503);
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return json({ error: "invalid_json" }, 400);
  const op = str(b.op);
  const sessionId = str(b.sessionId);
  if (!isSafeAdminOrderId(sessionId)) return json({ error: "invalid_session_id" }, 400);

  if (op === "flashmax_step") return flashMaxStep(request, sessionId, b);

  if (op === "cancel" || op === "retry" || op === "dismiss") {
    const id = str(b.id);
    if (!isSafeBgJobId(id)) return json({ error: "invalid_id" }, 400);
    let refusal = "";
    const next = await updateBgJob(adminBgJobStore, sessionId, id, (j) => {
      // FlashMax «Turpināt no šī soļa»: no apstājušās vietas, pabeigtie soļi paliek (apstiprinājums pārlūkā).
      const r =
        op === "retry" && isFlashMaxChainJob(j)
          ? resumeFlashMaxChain(j, new Date().toISOString())
          : applyBgJobAction(j, op, new Date().toISOString(), { confirmUncertain: b.confirmUncertain === true });
      if (!r.ok) {
        refusal = r.error;
        return null;
      }
      return r.job;
    });
    if (!next) return json({ error: refusal === "uncertain_needs_confirm" ? refusal : "action_refused", message: refusal || "Darbs nav atrasts." }, 409);
    if (op === "retry" && isFlashMaxChainJob(next)) {
      runFlashMaxStepAfter(request, sessionId, id, flashMaxProgress(next)?.current ?? 0);
      return json({ ok: true, job: bgJobView(next) });
    }
    if (op === "retry") after(() => runAdminBgJob(sessionId, id).catch((e) => console.error("[admin-bg-jobs] retry", logSafeError(e))));
    if (op === "cancel") {
      const handler = bgJobHandler(next.type);
      // Atcelts pirms sūtīšanas: pagaidu faili (HTML/PDF/pielikumi) vairs nav vajadzīgi.
      if (handler?.cleanup) after(() => handler.cleanup!(next).catch(() => undefined));
    }
    return json({ ok: true, job: bgJobView(next) });
  }

  const type = str(b.type);
  const allowRepeat = b.allowRepeat === true;
  if (isSourceIngestJobType(type)) return createSourceIngestJob(type, sessionId, b, allowRepeat);
  if (isOrderTaskJobType(type)) return createOrderTaskJob(type, sessionId, b);
  if (type === FLASHMAX_CHAIN_JOB_TYPE) return createFlashMaxChainJob(request, sessionId, b);
  if (type !== REPORT_SEND_JOB_TYPE) return json({ error: "unknown_type" }, 400);

  if (op === "preflight") {
    const f = (b.content ?? {}) as Record<string, unknown>;
    const pre = await resolveNotifyRecipient({
      sessionId,
      requested: str(f.customerEmail),
      confirmOverride: f.confirmRecipientOverride === true,
    });
    if (!pre.ok) return json(pre.body, pre.status);
    const names = Array.isArray(f.attachmentNames) ? f.attachmentNames.filter((x): x is string => typeof x === "string") : [];
    const doc = await readBgJobDoc(adminBgJobStore, sessionId);
    const d = decideBgJobCreate(doc, { type, contentKey: reportSendContentKey({ ...f, attachmentNames: names }), nowMs: Date.now(), allowRepeat });
    if (d.kind === "existing") return json({ ok: true, existing: bgJobView(d.job) });
    if (d.kind === "duplicate") return json({ error: "duplicate", job: bgJobView(d.job) }, 409);
    return json({ ok: true });
  }

  if (op !== "create") return json({ error: "unknown_op" }, 400);
  const parsed = parseReportSendJobInput(sessionId, b.input);
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  const contentKey = reportSendContentKey({ ...parsed.input.notify, attachmentNames: reportSendAttachmentNames(parsed.input.notify) });
  const r = await createBgJobInStore(adminBgJobStore, sessionId, {
    id: newBgJobId(Date.now()),
    type,
    label: str(b.label) || sessionId,
    input: parsed.input as unknown as Record<string, unknown>,
    contentKey,
    maxAttempts: BG_JOB_MAX_ATTEMPTS,
    allowRepeat,
    nowMs: Date.now(),
  });
  if (r.kind === "duplicate") return json({ error: "duplicate", job: bgJobView(r.job) }, 409);
  if (r.kind === "existing") return json({ ok: true, existing: true, job: bgJobView(r.job) });
  const jobId = r.job.id;
  after(() => runAdminBgJob(sessionId, jobId).catch((e) => console.error("[admin-bg-jobs] run", logSafeError(e))));
  return json({ ok: true, job: bgJobView(r.job) });
}

/**
 * Avota ielāde (OneAuto / ASV / Speckr) fonā: tikai `create` (pogas apstiprinājumi paliek joslā).
 * Maksas drošība: viens aktīvs darbs veidam; tas pats VIN + produkti 24 h laikā - 409 `duplicate`.
 */
async function createSourceIngestJob(type: SourceIngestJobType, sessionId: string, b: Record<string, unknown>, allowRepeat: boolean) {
  if (str(b.op) !== "create") return json({ error: "unknown_op" }, 400);
  const parsed = parseSourceIngestJobInput(type, b.input);
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  const r = await createBgJobInStore(adminBgJobStore, sessionId, {
    id: newBgJobId(Date.now()),
    type,
    label: str(b.label).slice(0, 80) || `${SOURCE_INGEST_LABEL[type]} · ${parsed.input.vin}`,
    input: parsed.input as unknown as Record<string, unknown>,
    contentKey: sourceIngestContentKey(type, parsed.input),
    // Maksas solis ir neatgriezeniskajā daļā - automātisku atkārtojumu nav.
    maxAttempts: 1,
    allowRepeat,
    nowMs: Date.now(),
    duplicateWindowMs: SOURCE_INGEST_DUPLICATE_WINDOW_MS,
  });
  if (r.kind === "duplicate") return json({ error: "duplicate", job: bgJobView(r.job) }, 409);
  if (r.kind === "existing") return json({ ok: true, existing: true, job: bgJobView(r.job) });
  const jobId = r.job.id;
  after(() => runAdminBgJob(sessionId, jobId).catch((e) => console.error("[admin-bg-jobs] run", logSafeError(e))));
  return json({ ok: true, job: bgJobView(r.job) });
}

/**
 * Pasūtījuma uzdevumi fonā (PDF parsēšana, CSDD, VIN SCAN bildes, AI komentāri): tikai `create`.
 * Viens aktīvs darbs katram veidam + apakšveidam (`scope`, piem. PDF bloks / AI lauks); bez maksas par izsaukumu,
 * tāpēc dublikāta apstiprinājuma nav. Automātiskas atkārtošanas nav (AI tokeni) - «Mēģināt vēlreiz» ar pogu.
 */
async function createOrderTaskJob(type: OrderTaskJobType, sessionId: string, b: Record<string, unknown>) {
  if (str(b.op) !== "create") return json({ error: "unknown_op" }, 400);
  const parsed = parseOrderTaskJobInput(type, sessionId, b.input);
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  const { spec } = parsed;
  const r = await createBgJobInStore(adminBgJobStore, sessionId, {
    id: newBgJobId(Date.now()),
    type,
    label: str(b.label).slice(0, 80) || spec.label,
    input: spec.input as unknown as Record<string, unknown>,
    contentKey: spec.contentKey,
    maxAttempts: 1,
    allowRepeat: true,
    nowMs: Date.now(),
    ...(spec.scope ? { scope: spec.scope } : {}),
  });
  if (r.kind === "existing") return json({ ok: true, existing: true, job: bgJobView(r.job) });
  if (r.kind === "duplicate") return json({ error: "duplicate", job: bgJobView(r.job) }, 409);
  const jobId = r.job.id;
  after(() => runAdminBgJob(sessionId, jobId).catch((e) => console.error("[admin-bg-jobs] run", logSafeError(e))));
  return json({ ok: true, job: bgJobView(r.job) });
}

/**
 * FlashMax fonā (soļu ķēde): viens aktīvs katram pasūtījumam (otrs klikšķis rāda esošo). Pirmais solis sākas uzreiz;
 * katrs nākamais - jaunā pieprasījumā (`flashmax_step`), ko sāk serveris pats pēc iepriekšējā soļa.
 */
async function createFlashMaxChainJob(request: Request, sessionId: string, b: Record<string, unknown>) {
  if (str(b.op) !== "create") return json({ error: "unknown_op" }, 400);
  const parsed = parseFlashMaxChainInput(b.input);
  if (!parsed.ok) return json({ error: parsed.error }, 400);
  const nowMs = Date.now();
  const r = await createBgJobInStore(adminBgJobStore, sessionId, {
    id: newBgJobId(nowMs),
    type: FLASHMAX_CHAIN_JOB_TYPE,
    label: str(b.label).slice(0, 80) || `FlashMax · ${parsed.input.ctx.vin || sessionId}`,
    input: parsed.input as unknown as Record<string, unknown>,
    contentKey: `flashmax|${nowMs}`,
    // Ķēdei pašai atkārtošanas nav; soļiem - arī nav (`ai_field` maxAttempts 1).
    maxAttempts: 1,
    allowRepeat: true,
    nowMs,
  });
  if (r.kind !== "created") return json({ ok: true, existing: true, job: bgJobView(r.job) });
  // Progress `result` laukā (klients redz tikai skatu bez ievades).
  const job = await updateBgJob(adminBgJobStore, sessionId, r.job.id, (j) =>
    j.status === "queued" && !j.result ? { ...j, result: initialFlashMaxProgress(parsed.input) as unknown as Record<string, unknown> } : null,
  );
  if (!job) return json({ error: "create_failed" }, 500);
  runFlashMaxStepAfter(request, sessionId, job.id, 0);
  return json({ ok: true, job: bgJobView(job) });
}

/** Servera iekšējais: sāk ķēdes soli `index` (tikai, ja ķēde to gaida). Atbild uzreiz, solis - `after()`. */
async function flashMaxStep(request: Request, sessionId: string, b: Record<string, unknown>) {
  const id = str(b.id);
  const index = typeof b.index === "number" && Number.isInteger(b.index) && b.index >= 0 ? b.index : -1;
  if (!isSafeBgJobId(id) || index < 0) return json({ error: "invalid_step" }, 400);
  const doc = await readBgJobDoc(adminBgJobStore, sessionId);
  const job = doc.jobs.find((j) => j.id === id);
  const p = job && isFlashMaxChainJob(job) ? flashMaxProgress(job) : null;
  if (!job || !p) return json({ error: "not_found" }, 404);
  if ((job.status !== "running" && job.status !== "queued") || p.current !== index) return json({ error: "not_waiting" }, 409);
  runFlashMaxStepAfter(request, sessionId, id, index);
  return json({ ok: true });
}
