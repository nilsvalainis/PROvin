/**
 * FlashMax fonā (Nils 02.12: «darbība nedrīkst apstāties, ja pārslēdzu lapu») - soļu ķēde.
 *
 * Viens `flashmax_chain` darbs = ķēdes stāvoklis (soļu saraksts, pašreizējais, pabeigti, kļūdas). Katrs solis ir
 * esošais `ai_field` fona darbs (viens lauks - viens darbs). Soļus izpilda viens izpildītājs pēc kārtas tajā pašā
 * funkcijā (bez HTTP pašizsaukumiem - 04.12 Vercel 508 «Loop Detected»), kamēr pietiek laika; tad ķēde gaida un
 * to turpina nākamais admina pieprasījums (aptauja). Pēdējais solis - noslēguma pārbaude (ieteikumi; tekstus
 * nemaina - pieņem admins kā līdz šim).
 *
 * Automātiskas atkārtošanas NAV (AI tokeni): solis ar kļūdu aptur ķēdi («FlashMax: apstājās pie <solis>»);
 * «Turpināt no šī soļa» tikai ar admina apstiprinājumu. Tīrs fails (bez servera atkarībām) - lieto arī pārlūks.
 */

import type { BgJob, BgJobLogEntry, BgJobStatus } from "@/lib/admin-bg-jobs-core";
import {
  AI_FIELD_EMPTY_DATA_ERRORS,
  type AiFieldJobField,
  type AiSourceCommentJobTargetField,
} from "@/lib/admin-bg-jobs-order-task-types";
import {
  FLASH_MAX_JOBS,
  parseCitiAvotiFlashMaxJobId,
  type FlashMaxJob,
  type FlashMaxJobResult,
  type FlashMaxRunJob,
  type FlashMaxSelection,
  flashMaxJobBreadth,
  flashMaxJobTier,
  flashMaxOverwritesManual,
} from "@/lib/admin-flash-max";
import type { FlashMaxReviewFinding } from "@/lib/flash-max-final-review";
import { parseCommentBreadth } from "@/lib/ai-comment-breadth";
import { isManualFactsKeptError } from "@/lib/ai-field-origin";

export const FLASHMAX_CHAIN_JOB_TYPE = "flashmax_chain";
export const FLASHMAX_REVIEW_STEP_ID = "review";
export const FLASHMAX_REVIEW_STEP_LABEL = "Noslēguma pārbaude";
/** Vairāk soļu nav (FLASH_MAX_JOBS ~24 + «Citi avoti» sadaļas + pārbaude). */
export const FLASHMAX_CHAIN_MAX_STEPS = 45;

/** Viens ķēdes solis (ievadē). Lauku serveris atjauno no `FLASH_MAX_JOBS` pēc `jobId` - klientam netic. */
export type FlashMaxChainStepSpec = {
  runId: string;
  jobId: string;
  label: string;
  citiAvotiSectionIndex?: number;
  modelTier: "pro" | "gemini-flash";
  commentBreadth?: string;
  /** 17.12: ar roku labotu lauku pārrakstīt pilnībā (operatora ķeksis). Nav - papildināt. */
  overwriteManual?: boolean;
};

/** Pasūtījuma konteksts AI (kā `buildAiOrderPayload`); avotu bloki un teksti - no saglabātā melnraksta katrā solī. */
export type FlashMaxChainContext = {
  vin: string;
  listingUrl: string;
  customerName: string;
  notes: string;
  checkoutLine?: string;
  amountTotalCents?: number;
};

export type FlashMaxChainInput = {
  steps: FlashMaxChainStepSpec[];
  operatorNotes: string;
  ctx: FlashMaxChainContext;
};

export type FlashMaxStepStatus = "pending" | "running" | "ok" | "skipped" | "error";

export type FlashMaxStepState = {
  runId: string;
  label: string;
  status: FlashMaxStepStatus;
  detail?: string;
  /** Šī soļa `ai_field` darbs (žurnālam). */
  stepJobId?: string;
};

export type FlashMaxChainReview =
  | { status: "done"; findings: FlashMaxReviewFinding[]; fieldLabels: Record<string, string> }
  | { status: "error"; error: string };

/** Ķēdes progress darba `result` laukā (klients to redz - `input` klientam netiek rādīts). */
export type FlashMaxChainProgress = {
  flashmax: true;
  total: number;
  /** Pašreizējā soļa indekss (== total - visi pabeigti). */
  current: number;
  steps: FlashMaxStepState[];
  review?: FlashMaxChainReview;
  /** Solis, pie kura ķēde apstājās. */
  stoppedAt?: string;
  /**
   * Izpildītājam beidzās laika budžets - ķēde gaida turpinājumu (nākamais admina pieprasījums to paņem).
   * Pašreizējais solis vēl «pending», neviens to nav sācis.
   */
  waitingAt?: string;
};

export type FlashMaxStepOutcome = { status: "ok" | "skipped" | "error"; detail?: string };

// ---------------------------------------------------------------------------------------------
// Soļi
// ---------------------------------------------------------------------------------------------

/** FlashMax darbs -> `ai_field` lauks (avota komentārs / kopsavilkuma lauks / sludinājuma lauks). */
export function flashMaxAiField(job: FlashMaxJob): {
  field: AiFieldJobField;
  blockKey?: string;
  targetField?: AiSourceCommentJobTargetField;
} {
  if (job.kind === "source") return { field: "source_comment", blockKey: job.blockKey, targetField: job.targetField };
  if (job.kind === "listing") {
    if (job.id === "seller") return { field: "listing_seller" };
    if (job.id === "photo") return { field: "listing_photo" };
    return { field: "listing_sales" };
  }
  return { field: job.id };
}

export function findFlashMaxJob(jobId: string): FlashMaxJob | null {
  return FLASH_MAX_JOBS.find((j) => j.id === jobId) ?? null;
}

/** Solis -> FLASH MAX palaišanas darbs (noslēguma pārbaudei un lauka tekstam pārlūkā). */
export function flashMaxRunJobForStep(step: Pick<FlashMaxChainStepSpec, "runId" | "jobId" | "label" | "citiAvotiSectionIndex">): FlashMaxRunJob | null {
  const job = findFlashMaxJob(step.jobId);
  if (!job) return null;
  return {
    ...job,
    runId: step.runId,
    runLabel: step.label,
    ...(step.citiAvotiSectionIndex != null ? { citiAvotiSectionIndex: step.citiAvotiSectionIndex } : {}),
  };
}

/** Progresa solis (tikai `runId` + nosaukums) -> FLASH MAX palaišanas darbs; `null` - pārbaude vai nezināms. */
export function flashMaxRunJobForRunId(runId: string, label: string): FlashMaxRunJob | null {
  const section = parseCitiAvotiFlashMaxJobId(runId);
  if (section != null) return flashMaxRunJobForStep({ runId, jobId: "citi_avoti", label, citiAvotiSectionIndex: section });
  if (runId === FLASHMAX_REVIEW_STEP_ID) return null;
  return flashMaxRunJobForStep({ runId, jobId: runId, label });
}

/** Pārlūks: izvēlētie FLASH MAX darbi -> ķēdes soļi (+ noslēguma pārbaude beigās). Izvēles (B2B ķekši u.c.) - kā līdz šim. */
export function buildFlashMaxChainSteps(runs: readonly FlashMaxRunJob[], selection: FlashMaxSelection): FlashMaxChainStepSpec[] {
  const steps: FlashMaxChainStepSpec[] = runs.map((job) => ({
    runId: job.runId,
    jobId: job.id,
    label: job.runLabel,
    ...(job.citiAvotiSectionIndex != null ? { citiAvotiSectionIndex: job.citiAvotiSectionIndex } : {}),
    modelTier: flashMaxJobTier(job, selection) === "pro" ? "pro" : "gemini-flash",
    commentBreadth: flashMaxJobBreadth(job, selection, job.runId),
    ...(flashMaxOverwritesManual(selection, job.runId) || flashMaxOverwritesManual(selection, job.id) ? { overwriteManual: true } : {}),
  }));
  if (steps.length === 0) return [];
  return [...steps, { runId: FLASHMAX_REVIEW_STEP_ID, jobId: FLASHMAX_REVIEW_STEP_ID, label: FLASHMAX_REVIEW_STEP_LABEL, modelTier: "pro" }];
}

function s(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/** Servera validācija. Nezināms darbs / dublikāts / pārbaude ne beigās -> kļūda. */
export function parseFlashMaxChainInput(raw: unknown): { ok: true; input: FlashMaxChainInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "invalid_input" };
  const r = raw as Record<string, unknown>;
  const rawSteps = Array.isArray(r.steps) ? r.steps : [];
  if (rawSteps.length === 0) return { ok: false, error: "no_steps" };
  if (rawSteps.length > FLASHMAX_CHAIN_MAX_STEPS) return { ok: false, error: "too_many_steps" };
  const steps: FlashMaxChainStepSpec[] = [];
  const seen = new Set<string>();
  for (const [i, st] of rawSteps.entries()) {
    if (!st || typeof st !== "object") return { ok: false, error: "invalid_step" };
    const x = st as Record<string, unknown>;
    const jobId = s(x.jobId, 40);
    const runId = s(x.runId, 40);
    if (!runId || seen.has(runId)) return { ok: false, error: "invalid_step" };
    seen.add(runId);
    if (jobId === FLASHMAX_REVIEW_STEP_ID) {
      if (i !== rawSteps.length - 1 || runId !== FLASHMAX_REVIEW_STEP_ID) return { ok: false, error: "invalid_step" };
      steps.push({ runId, jobId, label: FLASHMAX_REVIEW_STEP_LABEL, modelTier: "pro" });
      continue;
    }
    const job = findFlashMaxJob(jobId);
    if (!job) return { ok: false, error: "invalid_step" };
    let section: number | undefined;
    if (job.kind === "source" && job.blockKey === "citi_avoti") {
      section = parseCitiAvotiFlashMaxJobId(runId) ?? undefined;
      if (section == null || section > 200) return { ok: false, error: "invalid_step" };
    } else if (runId !== job.id) {
      return { ok: false, error: "invalid_step" };
    }
    const breadth = parseCommentBreadth(x.commentBreadth);
    steps.push({
      runId,
      jobId,
      label: s(x.label, 80) || job.label,
      ...(section != null ? { citiAvotiSectionIndex: section } : {}),
      modelTier: x.modelTier === "pro" ? "pro" : "gemini-flash",
      ...(breadth ? { commentBreadth: breadth } : {}),
      ...(x.overwriteManual === true ? { overwriteManual: true } : {}),
    });
  }
  const c = r.ctx && typeof r.ctx === "object" ? (r.ctx as Record<string, unknown>) : {};
  const amount = typeof c.amountTotalCents === "number" && Number.isFinite(c.amountTotalCents) ? c.amountTotalCents : undefined;
  const checkoutLine = s(c.checkoutLine, 80);
  return {
    ok: true,
    input: {
      steps,
      operatorNotes: s(r.operatorNotes, 16_000),
      ctx: {
        vin: s(c.vin, 40),
        listingUrl: s(c.listingUrl, 2000),
        customerName: s(c.customerName, 200),
        notes: s(c.notes, 8000),
        ...(checkoutLine ? { checkoutLine } : {}),
        ...(amount != null ? { amountTotalCents: amount } : {}),
      },
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Stāvoklis
// ---------------------------------------------------------------------------------------------

export function isFlashMaxChainJob(job: Pick<BgJob, "type">): boolean {
  return job.type === FLASHMAX_CHAIN_JOB_TYPE;
}

export function initialFlashMaxProgress(input: FlashMaxChainInput): FlashMaxChainProgress {
  return {
    flashmax: true,
    total: input.steps.length,
    current: 0,
    steps: input.steps.map((st) => ({ runId: st.runId, label: st.label, status: "pending" })),
  };
}

/** Progress no darba rezultāta (klients un serveris). `null` - nav ķēdes progresa. */
export function flashMaxProgress(job: Pick<BgJob, "result">): FlashMaxChainProgress | null {
  const r = job.result as Partial<FlashMaxChainProgress> | undefined;
  if (!r || r.flashmax !== true || !Array.isArray(r.steps)) return null;
  const total = r.steps.length;
  return {
    flashmax: true,
    total,
    current: typeof r.current === "number" ? Math.max(0, Math.min(total, r.current)) : 0,
    steps: r.steps,
    ...(r.review ? { review: r.review } : {}),
    ...(r.stoppedAt ? { stoppedAt: r.stoppedAt } : {}),
    ...(typeof r.waitingAt === "string" && r.waitingAt ? { waitingAt: r.waitingAt } : {}),
  };
}

function logged(job: BgJob, status: BgJobStatus, at: string, note?: string): BgJob {
  const entry: BgJobLogEntry = note ? { at, status, note: note.slice(0, 300) } : { at, status };
  return { ...job, status, updatedAt: at, log: [...job.log, entry].slice(-30) };
}

function withProgress(job: BgJob, p: FlashMaxChainProgress): BgJob {
  return { ...job, result: p as unknown as Record<string, unknown> };
}

export function flashMaxStoppedText(label: string, detail?: string): string {
  return `FlashMax: apstājās pie «${label}»${detail ? ` - ${detail}` : ""}`;
}

/**
 * Sāk soli `index`: tikai, ja ķēde gaida tieši šo soli (`queued`/`running`, pašreizējais == index, solis «pending»).
 * Citādi `null` (dubults izsaukums / atcelts / jau pabeigts) - izsaucējs neko nedara.
 */
export function startFlashMaxStep(job: BgJob, index: number, nowIso: string): BgJob | null {
  const p = flashMaxProgress(job);
  if (!p || (job.status !== "queued" && job.status !== "running")) return null;
  if (p.current !== index || index >= p.total || p.steps[index]?.status !== "pending") return null;
  const steps = p.steps.map((st, i) => (i === index ? { ...st, status: "running" as const, detail: undefined } : st));
  const base = job.status === "queued" ? { ...logged(job, "running", nowIso), startedAt: job.startedAt ?? nowIso } : { ...job, updatedAt: nowIso };
  return withProgress(base, { ...p, steps, waitingAt: undefined });
}

/**
 * Ķēde gaida, ka kāds sāks pašreizējo soli (aktīva, solis «pending», neviens izpildītājs to nav paņēmis):
 * pēc laika budžeta pauzes, pēc «Turpināt» vai ja pirmā soļa izpildītājs nesākās.
 */
export function isFlashMaxChainWaiting(job: Pick<BgJob, "status" | "result">): boolean {
  const p = flashMaxProgress(job);
  if (!p || (job.status !== "queued" && job.status !== "running")) return false;
  return p.current < p.total && p.steps[p.current]?.status === "pending";
}

/** Pēc tik ilga klusuma gaidošu ķēdi (bez pauzes atzīmes) drīkst paņemt cits pieprasījums. */
export const FLASHMAX_CONTINUE_IDLE_MS = 15_000;

/**
 * Vai admina pieprasījumam (aptauja / pasūtījuma atvēršana) jāturpina ķēde. Dubults turpinājums ir drošs -
 * soli sāk tikai viens (`startFlashMaxStep` ar CAS), pārējie neko nedara.
 */
export function shouldContinueFlashMaxChain(job: Pick<BgJob, "status" | "result" | "updatedAt">, nowMs: number): boolean {
  if (!isFlashMaxChainWaiting(job)) return false;
  if (flashMaxProgress(job)?.waitingAt) return true;
  const t = Date.parse(job.updatedAt);
  return !Number.isFinite(t) || nowMs - t > FLASHMAX_CONTINUE_IDLE_MS;
}

/** Izpildītājam beidzās laika budžets pirms soļa `index`: ķēde gaida turpinājumu (bez kļūdas, bez AI). */
export function markFlashMaxChainWaiting(job: BgJob, index: number, nowIso: string): BgJob | null {
  const p = flashMaxProgress(job);
  if (!p || job.status !== "running" || p.current !== index || p.steps[index]?.status !== "pending") return null;
  return withProgress({ ...job, updatedAt: nowIso }, { ...p, waitingAt: nowIso });
}

export function attachFlashMaxStepJob(job: BgJob, index: number, stepJobId: string, nowIso: string): BgJob | null {
  const p = flashMaxProgress(job);
  if (!p || job.status !== "running" || p.current !== index || p.steps[index]?.status !== "running") return null;
  const steps = p.steps.map((st, i) => (i === index ? { ...st, stepJobId } : st));
  return withProgress({ ...job, updatedAt: nowIso }, { ...p, steps });
}

/**
 * Soļa rezultāts. `ok`/`skipped` -> nākamais solis (pēdējais -> «gatavs»); `error` -> ķēde apstājas.
 * Tikai, ja ķēde joprojām gaida šo soli (atcelta ķēde -> `null`, nākamais netiek sākts).
 */
export function recordFlashMaxStep(
  job: BgJob,
  index: number,
  outcome: FlashMaxStepOutcome,
  nowIso: string,
  extra: { review?: FlashMaxChainReview } = {},
): BgJob | null {
  const p = flashMaxProgress(job);
  if (!p || job.status !== "running" || p.current !== index || p.steps[index]?.status !== "running") return null;
  const label = p.steps[index]!.label;
  const steps = p.steps.map((st, i) =>
    i === index ? { ...st, status: outcome.status, ...(outcome.detail ? { detail: outcome.detail.slice(0, 300) } : { detail: undefined }) } : st,
  );
  const review = extra.review ?? p.review;
  if (outcome.status === "error") {
    const error = flashMaxStoppedText(label, outcome.detail);
    return withProgress(
      { ...logged(job, "error", nowIso, error), finishedAt: nowIso, error },
      { ...p, steps, current: index, stoppedAt: label, ...(review ? { review } : {}) },
    );
  }
  const current = index + 1;
  const next = { ...p, steps, current, stoppedAt: undefined, ...(review ? { review } : {}) };
  if (current >= p.total) return withProgress({ ...logged(job, "done", nowIso), finishedAt: nowIso, error: undefined }, next);
  return withProgress({ ...job, updatedAt: nowIso }, next);
}

/**
 * «Turpināt no šī soļa» (admins apstiprināja - tērē tokenus): kļūdainais solis atkal «pending», ķēde rindā.
 * Pabeigtie soļi paliek; automātiski šo nekad neizsauc.
 */
export function resumeFlashMaxChain(job: BgJob, nowIso: string): { ok: true; job: BgJob } | { ok: false; error: string } {
  const p = flashMaxProgress(job);
  if (!p || job.status !== "error") return { ok: false, error: "Turpināt var tikai apstājušos FlashMax." };
  if (p.current >= p.total) return { ok: false, error: "Visi soļi jau pabeigti." };
  const label = p.steps[p.current]?.label ?? "";
  const steps = p.steps.map((st, i) => (i === p.current ? { ...st, status: "pending" as const, detail: undefined, stepJobId: undefined } : st));
  return {
    ok: true,
    job: withProgress(
      {
        ...logged(job, "queued", nowIso, `turpināt no «${label}»`),
        runId: undefined,
        error: undefined,
        uncertain: undefined,
        finishedAt: undefined,
        dismissedAt: undefined,
      },
      { ...p, steps, stoppedAt: undefined },
    ),
  };
}

/** Serveris pārtrūka (soļa 300 s robeža / izvietošana): ķēde apstājas pie pašreizējā soļa - bez atkārtošanas. */
export function reconcileStaleFlashMaxChain(job: BgJob, nowIso: string): BgJob {
  const p = flashMaxProgress(job);
  const index = p ? Math.min(p.current, Math.max(0, p.total - 1)) : 0;
  const label = p?.steps[index]?.label ?? "FlashMax";
  const detail = "serveris pārtrūka (soļa laika robeža 300 s)";
  const error = flashMaxStoppedText(label, detail);
  const steps = p ? p.steps.map((st, i) => (i === index && st.status === "running" ? { ...st, status: "error" as const, detail } : st)) : [];
  const stopped = { ...logged({ ...job, runId: undefined }, "error", nowIso, error), finishedAt: nowIso, error };
  return p ? withProgress(stopped, { ...p, steps, current: index, stoppedAt: label }) : stopped;
}

/** AI tukšu datu kļūdas (nav ko ģenerēt) - solis izlaists, nevis kļūda (kā līdz šim FLASH MAX). */
export function isAiFieldEmptyDataError(message: string | undefined): boolean {
  const m = (message ?? "").trim();
  return Object.values(AI_FIELD_EMPTY_DATA_ERRORS).some((e) => m === e || m.startsWith(e));
}

/** Pabeigts `ai_field` darbs -> soļa rezultāts. */
export function flashMaxOutcomeFromStepJob(
  step: Pick<BgJob, "status" | "error" | "result"> | null,
): FlashMaxStepOutcome {
  if (!step) return { status: "error", detail: "soļa darbs nav atrasts" };
  if (step.status === "cancelled") return { status: "error", detail: "solis atcelts" };
  if (step.status === "error") {
    if (isAiFieldEmptyDataError(step.error)) return { status: "skipped", detail: (step.error ?? "").replace(/\.$/, "").toLowerCase() };
    // 17.12: ar roku labots lauks paliek (AI izmeta manuālos faktus) - izlaists, ķēde turpinās.
    if (isManualFactsKeptError(step.error)) return { status: "skipped", detail: step.error ?? "" };
    return { status: "error", detail: step.error || "AI: neizdevās" };
  }
  if (step.status !== "done") return { status: "error", detail: "solis nepabeidzās" };
  const r = step.result ?? {};
  if (r.errorCode === "field_changed") return { status: "skipped", detail: "lauks pa to laiku mainīts - teksts nav ierakstīts" };
  if (typeof r.draftError === "string" && r.draftError) return { status: "error", detail: "pasūtījumā neierakstījās" };
  return { status: "ok" };
}

// ---------------------------------------------------------------------------------------------
// Teksti (paziņojums stūrī, pasūtījums)
// ---------------------------------------------------------------------------------------------

function counts(p: FlashMaxChainProgress): { ok: number; skipped: number; failed: number } {
  const ai = p.steps.filter((st) => st.runId !== FLASHMAX_REVIEW_STEP_ID);
  return {
    ok: ai.filter((st) => st.status === "ok").length,
    skipped: ai.filter((st) => st.status === "skipped").length,
    failed: ai.filter((st) => st.status === "error").length,
  };
}

function reviewLine(review: FlashMaxChainReview | undefined): string {
  if (!review) return "";
  if (review.status === "error") return "Noslēguma pārbaude neizdevās - teksti saglabāti.";
  const n = review.findings.length;
  if (n === 0) return "Noslēguma pārbaude: iebildumu nav.";
  return `Noslēguma pārbaude: ${n} ${n % 10 === 1 && n % 100 !== 11 ? "ieteikums" : "ieteikumi"} - atver pasūtījumu.`;
}

/** Paziņojuma rinda: «FlashMax: 4/12 CarVertical», «FlashMax: gatavs», «FlashMax: apstājās pie …». */
export function flashMaxBannerLine(job: Pick<BgJob, "status" | "error" | "result">): { title: string; detail: string } {
  const p = flashMaxProgress(job);
  const total = p?.total ?? 0;
  switch (job.status) {
    case "queued":
      return { title: "FlashMax: rindā", detail: "" };
    case "running":
    case "committing": {
      const idx = p ? Math.min(p.current, Math.max(0, total - 1)) : 0;
      const label = p?.steps[idx]?.label ?? "";
      return {
        title: `FlashMax: ${Math.min(idx + 1, total)}/${total}${label ? ` ${label}` : ""}`,
        detail: "Vari pārslēgt lapu - teksti ierakstīsies pasūtījumā.",
      };
    }
    case "done": {
      if (!p) return { title: "FlashMax: gatavs", detail: "" };
      const c = counts(p);
      const parts = [`Sagatavoti ${c.ok}`, c.skipped ? `izlaisti ${c.skipped}` : ""].filter(Boolean).join(", ");
      return { title: "FlashMax: gatavs", detail: [`${parts}.`, reviewLine(p.review)].filter(Boolean).join(" ") };
    }
    case "cancelled":
      return { title: "FlashMax: atcelts", detail: "" };
    case "error": {
      const stopped = p?.stoppedAt;
      return {
        title: stopped ? `FlashMax: apstājās pie «${stopped}»` : "FlashMax: kļūda",
        detail: (job.error ?? "").replace(/^FlashMax: apstājās pie «[^»]*»( - )?/, ""),
      };
    }
  }
}

/** Ķēdes soļi -> esošais FLASH MAX rezultātu saraksts (statusa čipam un panelim pasūtījumā). */
export function flashMaxChainResults(p: FlashMaxChainProgress): FlashMaxJobResult[] {
  return p.steps
    .filter((st) => st.runId !== FLASHMAX_REVIEW_STEP_ID && (st.status === "ok" || st.status === "skipped" || st.status === "error"))
    .map((st) => ({
      id: st.runId,
      label: st.label,
      status: st.status as FlashMaxJobResult["status"],
      ...(st.detail ? { detail: st.detail } : {}),
    }));
}

/** Pasūtījuma progresa teksts (`flashMaxPhase`). */
export function flashMaxChainPhase(p: FlashMaxChainProgress): string {
  const idx = Math.min(p.current, Math.max(0, p.total - 1));
  const st = p.steps[idx];
  return `${st?.label ?? ""} (${Math.min(idx + 1, p.total)}/${p.total})`;
}

/** Cik soļu jau pabeigti (pārlūks: pēc katra jauna - ielādē servera melnrakstu). */
export function flashMaxFinishedSteps(p: FlashMaxChainProgress): number {
  return p.steps.filter((st) => st.status === "ok" || st.status === "skipped" || st.status === "error").length;
}

export const FLASHMAX_RESUME_CONFIRM = (label: string) =>
  `Turpināt FlashMax no «${label}»? Atlikušie soļi atkal tērēs AI tokenus (pabeigtie netiek atkārtoti).`;

/** Apstājusies FlashMax ķēde (≤24 h, nav aizvērta), ko jauns palaidiens var turpināt no apstāšanās vietas. */
export type FlashMaxResumable<J> = { job: J; label: string; finished: number; total: number };

export function findResumableFlashMaxChain<
  J extends Pick<BgJob, "id" | "type" | "status" | "result" | "updatedAt"> & { finishedAt?: string; dismissedAt?: string },
>(jobs: readonly J[], nowMs: number): FlashMaxResumable<J> | null {
  const chains = jobs
    .filter((j) => isFlashMaxChainJob(j) && !j.dismissedAt)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const last = chains[0];
  if (!last || last.status !== "error") return null;
  const p = flashMaxProgress(last);
  if (!p || p.current >= p.total) return null;
  const t = Date.parse(last.finishedAt ?? last.updatedAt);
  if (!Number.isFinite(t) || nowMs - t > 24 * 3_600_000) return null;
  return { job: last, label: p.steps[p.current]?.label ?? "", finished: p.current, total: p.total };
}

export const FLASHMAX_RESUME_ON_START_CONFIRM = (r: { label: string; finished: number; total: number }) =>
  `Iepriekšējais FlashMax apstājās pie «${r.label}» (pabeigti ${r.finished}/${r.total}).\n\n` +
  `OK - turpināt no turienes (pabeigtie netiek ģenerēti vēlreiz, iepriekšējā izvēle).\n` +
  `Atcelt - sākt no jauna ar pašreizējo izvēli.`;
