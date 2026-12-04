/**
 * FlashMax ķēdes izpildītājs (bez servera atkarībām - tās nāk caur `deps`, testējams).
 *
 * Viens izsaukums = viens AI solis: sāk soli, izveido esošo `ai_field` darbu, izpilda to, ieraksta rezultātu
 * ķēdē un - ja ir nākamais - sāk to JAUNĀ pieprasījumā (`dispatchNext`), lai katram solim ir savs maršruta 300 s
 * logs. Soļi bez datiem tiek izlaisti uzreiz (bez AI). Kļūda -> ķēde apstājas; atkārtošanas nav.
 */

import { readBgJobDoc, updateBgJob, type BgJob, type BgJobDocStore } from "@/lib/admin-bg-jobs-core";
import {
  attachFlashMaxStepJob,
  FLASHMAX_CHAIN_JOB_TYPE,
  FLASHMAX_REVIEW_STEP_ID,
  flashMaxAiField,
  flashMaxOutcomeFromStepJob,
  flashMaxProgress,
  flashMaxRunJobForStep,
  flashMaxStoppedText,
  recordFlashMaxStep,
  startFlashMaxStep,
  type FlashMaxChainInput,
  type FlashMaxChainReview,
  type FlashMaxStepOutcome,
} from "@/lib/admin-bg-jobs-flashmax";
import { AI_FIELD_JOB_TYPE, parseOrderTaskJobInput, type OrderTaskJobSpec } from "@/lib/admin-bg-jobs-order-tasks";
import { formatFlashMaxSkipLabel, shouldSkipFlashMaxJob, type FlashMaxRunJob } from "@/lib/admin-flash-max";
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { sourceBlockCommentsPlainForAi } from "@/lib/admin-source-comment-blocks";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import type { FlashMaxReviewField } from "@/lib/flash-max-final-review";
import { logRouteError } from "@/lib/api-route-errors";

/** Saglabātā melnraksta daļa, ko vajag ķēdei (katru soli lasa no jauna - iepriekšējo soļu teksti jau tur). */
export type FlashMaxDraftSnapshot = {
  sourceBlocks: WorkspaceSourceBlocks;
  iriss: string;
  apskatesPlāns: string;
  tehniskoRiskuAnalize: string;
  hideCostBands: boolean;
  orderEdits: { internalComment?: string; mileageComment?: string; sourcesComparisonComment?: string };
};

export type FlashMaxChainDeps = {
  store: BgJobDocStore;
  now: () => number;
  readDraft: (sessionId: string) => Promise<FlashMaxDraftSnapshot>;
  /** Izveido `ai_field` darbu (tā pati idempotence kā pogai). */
  createStepJob: (sessionId: string, spec: OrderTaskJobSpec) => Promise<{ kind: "created" | "existing" | "duplicate"; job: BgJob }>;
  /** Izpilda soļa darbu līdz galam (šajā pieprasījumā). */
  runStepJob: (sessionId: string, jobId: string) => Promise<BgJob | null>;
  runReview: (sessionId: string, fields: FlashMaxReviewField[], input: FlashMaxChainInput) => Promise<FlashMaxChainReview>;
  /** Sāk soli `index` jaunā pieprasījumā (savs 300 s logs). `false` - neizdevās. */
  dispatchNext: (sessionId: string, chainId: string, index: number) => Promise<boolean>;
};

function plain(html: string | undefined | null): string {
  return adminRichHtmlToPlainText(html ?? "").trim();
}

/** Lauka pašreizējais teksts melnrakstā (tas pats, ko pārlūks `flashMaxJobPlain`). */
export function flashMaxFieldPlain(job: FlashMaxRunJob, d: FlashMaxDraftSnapshot): string {
  if (job.kind === "source") {
    return plain(sourceBlockCommentsPlainForAi(job.blockKey, d.sourceBlocks, job.citiAvotiSectionIndex, job.targetField));
  }
  if (job.kind === "listing") {
    const la = d.sourceBlocks.listing_analysis;
    if (job.id === "seller") return plain(la.sellerPortrait);
    if (job.id === "photo") return plain(la.photoAnalysis);
    return plain(la.listingSalesContext);
  }
  if (job.id === "incidents") return plain(d.orderEdits.internalComment);
  if (job.id === "mileage") return plain(d.orderEdits.mileageComment);
  if (job.id === "sources_comparison") return plain(d.orderEdits.sourcesComparisonComment);
  if (job.id === "technical_risks") return plain(d.tehniskoRiskuAnalize);
  if (job.id === "inspection") return plain(d.apskatesPlāns);
  return plain(d.iriss);
}

/** Soļa `ai_field` ievade (validē tā pati funkcija, kas pogas darbam). */
export function flashMaxStepJobSpec(
  sessionId: string,
  input: FlashMaxChainInput,
  index: number,
  d: FlashMaxDraftSnapshot,
): { ok: true; spec: OrderTaskJobSpec } | { ok: false; error: string } {
  const step = input.steps[index];
  const run = step ? flashMaxRunJobForStep(step) : null;
  if (!step || !run) return { ok: false, error: "nezināms solis" };
  const f = flashMaxAiField(run);
  const c = input.ctx;
  const parsed = parseOrderTaskJobInput(AI_FIELD_JOB_TYPE, sessionId, {
    field: f.field,
    existingDraftPlain: flashMaxFieldPlain(run, d),
    operatorNotes: input.operatorNotes,
    modelTier: step.modelTier,
    ...(step.commentBreadth ? { commentBreadth: step.commentBreadth } : {}),
    vin: c.vin,
    listingUrl: c.listingUrl,
    customerName: c.customerName,
    notes: c.notes,
    internalComment: d.orderEdits.internalComment ?? "",
    mileageComment: d.orderEdits.mileageComment ?? "",
    sourcesComparisonComment: d.orderEdits.sourcesComparisonComment ?? "",
    ...(d.hideCostBands ? { hideTechnicalRiskCostBands: true } : {}),
    ...(f.blockKey ? { blockKey: f.blockKey } : {}),
    ...(f.targetField ? { targetField: f.targetField } : {}),
    ...(run.citiAvotiSectionIndex != null ? { citiAvotiSectionIndex: run.citiAvotiSectionIndex } : {}),
    ...(c.checkoutLine ? { checkoutLine: c.checkoutLine } : {}),
    ...(typeof c.amountTotalCents === "number" ? { amountTotalCents: c.amountTotalCents } : {}),
  });
  if (!parsed.ok) return { ok: false, error: parsed.error };
  return { ok: true, spec: { ...parsed.spec, label: `FlashMax · ${step.label}`.slice(0, 80) } };
}

function errText(e: unknown): string {
  return (e instanceof Error ? e.message : String(e)).slice(0, 200) || "nezināma kļūda";
}

/** Nevarēja sākt nākamo soli (pieprasījums neaizgāja): ķēde apstājas PIE nākamā soļa (tas paliek «pending»). */
export function failFlashMaxDispatch(job: BgJob, nextIndex: number, nowIso: string): BgJob | null {
  const p = flashMaxProgress(job);
  if (!p || job.status !== "running" || p.current !== nextIndex || p.steps[nextIndex]?.status !== "pending") return null;
  const label = p.steps[nextIndex]!.label;
  const error = flashMaxStoppedText(label, "nevarēja sākt soli");
  return {
    ...job,
    status: "error",
    updatedAt: nowIso,
    finishedAt: nowIso,
    error,
    log: [...job.log, { at: nowIso, status: "error" as const, note: error }].slice(-30),
    result: { ...p, stoppedAt: label } as unknown as Record<string, unknown>,
  };
}

/**
 * Izpilda soli `index` (un uzreiz izlaižamos aiz tā). Droši izsaukt vairākkārt: soli sāk tikai, ja ķēde to gaida.
 * Atgriež ķēdes darbu pēc izsaukuma (`null` - nekas netika darīts).
 */
export async function runFlashMaxChainStep(sessionId: string, chainId: string, index: number, deps: FlashMaxChainDeps): Promise<BgJob | null> {
  const iso = () => new Date(deps.now()).toISOString();
  const doc = await readBgJobDoc(deps.store, sessionId);
  const chain = doc.jobs.find((j) => j.id === chainId);
  if (!chain || chain.type !== FLASHMAX_CHAIN_JOB_TYPE) return null;
  const input = chain.input as unknown as FlashMaxChainInput;
  const record = (i: number, outcome: FlashMaxStepOutcome, review?: FlashMaxChainReview) =>
    updateBgJob(deps.store, sessionId, chainId, (j) => recordFlashMaxStep(j, i, outcome, iso(), review ? { review } : {}));

  let i = index;
  let last: BgJob | null = null;
  for (;;) {
    const started = await updateBgJob(deps.store, sessionId, chainId, (j) => startFlashMaxStep(j, i, iso()));
    if (!started) return last;
    const step = input.steps[i];
    if (!step) return record(i, { status: "error", detail: "nezināms solis" });

    if (step.jobId === FLASHMAX_REVIEW_STEP_ID) {
      // Noslēguma pārbaude: šīs ķēdes veiksmīgie lauki (pašreizējais teksts melnrakstā). Kļūda tekstus neaiztiek.
      const p = flashMaxProgress(started);
      const okSteps = (p?.steps ?? []).filter((st) => st.status === "ok" && st.runId !== FLASHMAX_REVIEW_STEP_ID);
      if (okSteps.length === 0) return record(i, { status: "skipped", detail: "nav ģenerētu lauku" });
      let d: FlashMaxDraftSnapshot;
      try {
        d = await deps.readDraft(sessionId);
      } catch (e) {        logRouteError("admin-bg-jobs-flashmax-runner", e);

        return record(i, { status: "ok", detail: "neizdevās" }, { status: "error", error: errText(e) });
      }
      const fields: FlashMaxReviewField[] = [];
      for (const st of okSteps) {
        const spec = input.steps.find((x) => x.runId === st.runId);
        const run = spec ? flashMaxRunJobForStep(spec) : null;
        const text = run ? flashMaxFieldPlain(run, d) : "";
        if (text) fields.push({ id: st.runId, label: st.label, text });
      }
      if (fields.length === 0) return record(i, { status: "skipped", detail: "nav ģenerētu lauku" }, { status: "done", findings: [], fieldLabels: {} });
      const review = await deps.runReview(sessionId, fields, input).catch((e): FlashMaxChainReview => ({ status: "error", error: errText(e) }));
      return record(i, review.status === "done" ? { status: "ok" } : { status: "ok", detail: "neizdevās" }, review);
    }

    let d: FlashMaxDraftSnapshot;
    try {
      d = await deps.readDraft(sessionId);
    } catch (e) {      logRouteError("admin-bg-jobs-flashmax-runner", e);

      return record(i, { status: "error", detail: `melnraksts nav nolasāms (${errText(e)})` });
    }
    const run = flashMaxRunJobForStep(step);
    if (!run) return record(i, { status: "error", detail: "nezināms solis" });
    const skip = shouldSkipFlashMaxJob(run, mergeSourceBlocksWithDefaults(d.sourceBlocks), { citiAvotiSectionIndex: run.citiAvotiSectionIndex });
    if (skip) {
      // Bez AI - nākamo var sākt tajā pašā pieprasījumā.
      last = await record(i, { status: "skipped", detail: formatFlashMaxSkipLabel(skip) });
      if (!last || last.status !== "running") return last;
      i += 1;
      continue;
    }

    const spec = flashMaxStepJobSpec(sessionId, input, i, d);
    if (!spec.ok) return record(i, { status: "error", detail: spec.error });
    let created: Awaited<ReturnType<FlashMaxChainDeps["createStepJob"]>>;
    try {
      created = await deps.createStepJob(sessionId, spec.spec);
    } catch (e) {      logRouteError("admin-bg-jobs-flashmax-runner", e);

      return record(i, { status: "error", detail: errText(e) });
    }
    if (created.kind !== "created") return record(i, { status: "error", detail: "šis lauks jau tiek gatavots citā darbā" });
    await updateBgJob(deps.store, sessionId, chainId, (j) => attachFlashMaxStepJob(j, i, created.job.id, iso()));
    let finished: BgJob | null = null;
    try {
      finished = await deps.runStepJob(sessionId, created.job.id);
    } catch {
      finished = null;
    }
    if (!finished) finished = (await readBgJobDoc(deps.store, sessionId)).jobs.find((j) => j.id === created.job.id) ?? null;
    const rec = await record(i, flashMaxOutcomeFromStepJob(finished));
    if (!rec || rec.status !== "running") return rec;
    // Nākamais solis - jaunā pieprasījumā (savs 300 s logs). Neizdodas -> ķēde apstājas, atkārtošanas nav.
    const ok = await deps.dispatchNext(sessionId, chainId, i + 1).catch(() => false);
    if (ok) return rec;
    return (await updateBgJob(deps.store, sessionId, chainId, (j) => failFlashMaxDispatch(j, i + 1, iso()))) ?? rec;
  }
}
