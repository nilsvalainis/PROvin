import "server-only";

/**
 * FlashMax ķēde serverī: īstās atkarības izpildītājam (`admin-bg-jobs-flashmax-runner`).
 * Soļi iet pēc kārtas vienā izsaukumā (bez HTTP pašizsaukumiem, bez sīkdatņu pārsūtīšanas); ja beidzas laiks,
 * ķēdi turpina nākamais admina pieprasījums uz `/api/admin/bg-jobs` (sk. `shouldContinueFlashMaxChain`).
 */

import { createBgJobInStore, newBgJobId } from "@/lib/admin-bg-jobs-core";
import { flashMaxProgress, type FlashMaxChainReview, type FlashMaxChainInput } from "@/lib/admin-bg-jobs-flashmax";
import { runFlashMaxChain, type FlashMaxChainDeps, type FlashMaxDraftSnapshot } from "@/lib/admin-bg-jobs-flashmax-runner";
import { AI_FIELD_JOB_TYPE } from "@/lib/admin-bg-jobs-order-tasks";
import { runAdminBgJob } from "@/lib/admin-bg-jobs-server";
import { adminBgJobStore } from "@/lib/admin-bg-jobs-store";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import type { FlashMaxReviewField } from "@/lib/flash-max-final-review";

export async function readFlashMaxDraftSnapshot(sessionId: string): Promise<FlashMaxDraftSnapshot> {
  const { readOrderDraftUncached } = await import("@/lib/admin-order-draft-store");
  const draft = await readOrderDraftUncached(sessionId);
  const ws = draft?.workspace ?? null;
  const e = draft?.orderEdits ?? {};
  return {
    sourceBlocks: mergeSourceBlocksWithDefaults(ws?.sourceBlocks),
    iriss: ws?.iriss ?? "",
    apskatesPlāns: ws?.apskatesPlāns ?? "",
    tehniskoRiskuAnalize: ws?.tehniskoRiskuAnalize ?? "",
    hideCostBands: ws?.technicalRiskMap?.hide_cost_bands === true,
    orderEdits: {
      internalComment: e.internalComment,
      mileageComment: e.mileageComment,
      sourcesComparisonComment: e.sourcesComparisonComment,
    },
  };
}

async function runReview(sessionId: string, fields: FlashMaxReviewField[], input: FlashMaxChainInput): Promise<FlashMaxChainReview> {
  const { getAnthropicApiKeyFromEnv } = await import("@/lib/admin-ai");
  const { assertAiAllowedForSession } = await import("@/lib/admin-ai-demo-guard");
  const { parseAiOrderContextFromBody } = await import("@/lib/admin-ai-api-body");
  const { readOrderDraftUncached } = await import("@/lib/admin-order-draft-store");
  const { AI_ROUTE_BUDGET_MS, createAiRequestBudget } = await import("@/lib/ai-request-budget");
  const { clipFlashMaxReviewFields } = await import("@/lib/flash-max-final-review");
  const { runFlashMaxFinalReview } = await import("@/lib/flash-max-final-review-server");
  const { buildFlashMaxReviewOtherComments, buildFlashMaxReviewSourceEvidence } = await import("@/lib/flash-max-review-evidence");
  const { buildCanonicalFacts } = await import("@/lib/canonical-facts-sheet");
  const { buildSituationMap } = await import("@/lib/ai-situation-map");
  const { isAiCriticEnabled, mergeCriticFindings, runAiCritic, runDeterministicCritic } = await import("@/lib/ai-critic");
  const { oilOemUnknownFromFacts } = await import("@/lib/law-order-guards");
  const guard = await assertAiAllowedForSession(sessionId);
  if (!guard.ok) return { status: "error", error: guard.detail || guard.error };
  const clipped = clipFlashMaxReviewFields(fields);
  if (clipped.length === 0) return { status: "done", findings: [], fieldLabels: {} };
  const draft = await readOrderDraftUncached(sessionId);
  const ws = draft?.workspace ?? null;
  const e = draft?.orderEdits ?? {};
  const sourceBlocks = mergeSourceBlocksWithDefaults(ws?.sourceBlocks);
  const { readPhotoTextReviewed } = await import("@/lib/listing-photo-review-server");
  const photoTextReviewed = await readPhotoTextReviewed(sessionId, sourceBlocks.listing_analysis.photoAnalysis);
  const context = parseAiOrderContextFromBody(
    {
      ...input.ctx,
      sessionId,
      iriss: ws?.iriss ?? "",
      apskatesPlāns: ws?.apskatesPlāns ?? "",
      tehniskoRiskuAnalize: ws?.tehniskoRiskuAnalize ?? "",
      cenasAtbilstiba: ws?.cenasAtbilstiba ?? "",
      internalComment: e.internalComment ?? "",
      mileageComment: e.mileageComment ?? "",
      sourcesComparisonComment: e.sourcesComparisonComment ?? "",
    } as unknown as Record<string, unknown>,
    sourceBlocks,
    { photoTextReviewed },
  );
  const fieldLabels = Object.fromEntries(clipped.map((f) => [f.id, f.label]));
  const sourceEvidence = buildFlashMaxReviewSourceEvidence(sourceBlocks, { vinScan: draft?.vinScan });

  // 17.12 LOĢIKAS PĀRBAUDĪTĀJS: vispirms deterministiskie sargi (bez AI), tad (karogs) lēts AI critic, tad Opus.
  const facts = buildCanonicalFacts(context);
  const situation = buildSituationMap(context, { facts });
  const factsSheet = [situation.text, facts.sheet].filter((t) => t.trim()).join("\n\n");
  const { timingCheckContextFromOrder } = await import("@/lib/tech-risk-verify");
  const deterministic = runDeterministicCritic(clipped, {
    evidenceText: [factsSheet, sourceEvidence].join("\n"),
    intermediary: situation.intermediaryImport,
    oilOemUnknown: oilOemUnknownFromFacts(facts),
    odometer: facts,
    situation,
    unseenPhotos: photoTextReviewed ? null : { humanText: input.operatorNotes },
    // 17.12 (D): «ķēde» pret «siksna» ar tabulu visos FLASH MAX laukos.
    ...timingCheckContextFromOrder({ sourceBlocks, vin: context.vin, storedTimingDrive: ws?.technicalRiskMap?.timing_drive }),
  });
  let aiCritic: Awaited<ReturnType<typeof runAiCritic>> | null = null;
  if (isAiCriticEnabled()) {
    const { adminGenerateJsonText } = await import("@/lib/admin-ai-dispatch");
    const { AI_CRITIC_MODEL_TIER } = await import("@/lib/ai-critic");
    aiCritic = await runAiCritic({ fields: clipped, factsSheet, sourceEvidence }, (o) =>
      adminGenerateJsonText({ ...o, modelTier: AI_CRITIC_MODEL_TIER }),
    );
    if (!aiCritic.ok) console.warn("[flashmax-chain] ai_critic_failed", { sessionId, error: aiCritic.error });
  }
  const criticFindings = mergeCriticFindings(deterministic, aiCritic?.ok ? aiCritic.findings : []);

  if (!getAnthropicApiKeyFromEnv()) {
    return criticFindings.length
      ? { status: "done", findings: criticFindings, fieldLabels }
      : { status: "error", error: "Serverī nav AI atslēgas." };
  }
  const r = await runFlashMaxFinalReview({
    fields: clipped,
    facts: context,
    sourceEvidence,
    otherComments: buildFlashMaxReviewOtherComments(sourceBlocks, new Set(clipped.map((f) => f.id))),
    budget: createAiRequestBudget(AI_ROUTE_BUDGET_MS.text),
  });
  // Opus neizdevās, bet sargi atrada - rāda sargu ieteikumus (teksti nemainās).
  if (!r.ok) return criticFindings.length ? { status: "done", findings: criticFindings, fieldLabels } : { status: "error", error: r.error };
  return { status: "done", findings: mergeCriticFindings(criticFindings, r.findings), fieldLabels };
}

export function adminFlashMaxChainDeps(invocationStartMs: number): FlashMaxChainDeps {
  return {
    store: adminBgJobStore,
    now: () => Date.now(),
    invocationStartMs,
    readDraft: readFlashMaxDraftSnapshot,
    createStepJob: (sessionId, spec) =>
      createBgJobInStore(adminBgJobStore, sessionId, {
        id: newBgJobId(Date.now()),
        type: AI_FIELD_JOB_TYPE,
        label: spec.label,
        input: spec.input as unknown as Record<string, unknown>,
        contentKey: spec.contentKey,
        maxAttempts: 1,
        allowRepeat: true,
        nowMs: Date.now(),
        ...(spec.scope ? { scope: spec.scope } : {}),
      }),
    runStepJob: (sessionId, jobId) => runAdminBgJob(sessionId, jobId),
    runReview,
    log: (event, data) => console.info(`[flashmax-chain] ${event}`, data),
  };
}

/**
 * Izpilda ķēdi no soļa `index` šajā izsaukumā (`after()`), kamēr pietiek laika. `invocationStartMs` -
 * pieprasījuma sākums (maršruta `maxDuration` skaitās no tā).
 */
export async function runAdminFlashMaxChain(sessionId: string, chainId: string, index: number, invocationStartMs: number): Promise<void> {
  const r = await runFlashMaxChain(sessionId, chainId, index, adminFlashMaxChainDeps(invocationStartMs));
  const p = r ? flashMaxProgress(r) : null;
  console.info("[flashmax-chain] run", {
    sessionId,
    chainId,
    fromIndex: index,
    status: r?.status ?? "skipped",
    current: p?.current,
    total: p?.total,
    waiting: Boolean(p?.waitingAt),
    elapsedMs: Date.now() - invocationStartMs,
    error: r?.error?.slice(0, 160),
  });
}
