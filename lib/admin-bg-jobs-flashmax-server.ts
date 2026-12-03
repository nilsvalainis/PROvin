import "server-only";

/**
 * FlashMax ķēde serverī: īstās atkarības izpildītājam (`admin-bg-jobs-flashmax-runner`).
 * Nākamo soli sāk ar iekšēju POST uz `/api/admin/bg-jobs` (`op: "flashmax_step"`) ar tā paša admina sesijas
 * sīkdatni, kas sāka ķēdi (tikai atmiņā, nekur netiek saglabāta) - tā katrs solis dabū savu 300 s logu.
 */

import { createBgJobInStore, newBgJobId } from "@/lib/admin-bg-jobs-core";
import type { FlashMaxChainReview, FlashMaxChainInput } from "@/lib/admin-bg-jobs-flashmax";
import { runFlashMaxChainStep, type FlashMaxChainDeps, type FlashMaxDraftSnapshot } from "@/lib/admin-bg-jobs-flashmax-runner";
import { AI_FIELD_JOB_TYPE } from "@/lib/admin-bg-jobs-order-tasks";
import { runAdminBgJob } from "@/lib/admin-bg-jobs-server";
import { adminBgJobStore } from "@/lib/admin-bg-jobs-store";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import type { FlashMaxReviewField } from "@/lib/flash-max-final-review";

export type FlashMaxForward = {
  /** Pieprasījuma izcelsme (piem. https://www.provin.lv). */
  origin: string;
  /** Admina sesijas sīkdatne (Cookie galvene) - tikai pārsūtīšanai nākamajam solim. */
  cookie: string;
};

const DISPATCH_TIMEOUT_MS = 20_000;

async function readDraft(sessionId: string): Promise<FlashMaxDraftSnapshot> {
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
  if (!getAnthropicApiKeyFromEnv()) return { status: "error", error: "Serverī nav AI atslēgas." };
  const guard = await assertAiAllowedForSession(sessionId);
  if (!guard.ok) return { status: "error", error: guard.detail || guard.error };
  const clipped = clipFlashMaxReviewFields(fields);
  if (clipped.length === 0) return { status: "done", findings: [], fieldLabels: {} };
  const draft = await readOrderDraftUncached(sessionId);
  const ws = draft?.workspace ?? null;
  const e = draft?.orderEdits ?? {};
  const sourceBlocks = mergeSourceBlocksWithDefaults(ws?.sourceBlocks);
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
  );
  const r = await runFlashMaxFinalReview({
    fields: clipped,
    facts: context,
    sourceEvidence: buildFlashMaxReviewSourceEvidence(sourceBlocks),
    otherComments: buildFlashMaxReviewOtherComments(sourceBlocks, new Set(clipped.map((f) => f.id))),
    budget: createAiRequestBudget(AI_ROUTE_BUDGET_MS.text),
  });
  if (!r.ok) return { status: "error", error: r.error };
  return { status: "done", findings: r.findings, fieldLabels: Object.fromEntries(clipped.map((f) => [f.id, f.label])) };
}

export function adminFlashMaxChainDeps(fwd: FlashMaxForward): FlashMaxChainDeps {
  return {
    store: adminBgJobStore,
    now: () => Date.now(),
    readDraft,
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
    async dispatchNext(sessionId, chainId, index) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), DISPATCH_TIMEOUT_MS);
      try {
        const res = await fetch(`${fwd.origin}/api/admin/bg-jobs`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: fwd.cookie, Origin: fwd.origin },
          body: JSON.stringify({ op: "flashmax_step", sessionId, id: chainId, index }),
          cache: "no-store",
          signal: ctrl.signal,
        });
        if (!res.ok) console.error("[flashmax-chain] dispatch", { sessionId, chainId, index, status: res.status });
        return res.ok;
      } catch (e) {
        console.error("[flashmax-chain] dispatch", { sessionId, chainId, index, error: e instanceof Error ? e.message : String(e) });
        return false;
      } finally {
        clearTimeout(t);
      }
    },
  };
}

export async function runAdminFlashMaxChainStep(sessionId: string, chainId: string, index: number, fwd: FlashMaxForward): Promise<void> {
  const r = await runFlashMaxChainStep(sessionId, chainId, index, adminFlashMaxChainDeps(fwd));
  console.info("[flashmax-chain] step", { sessionId, chainId, index, status: r?.status ?? "skipped", error: r?.error?.slice(0, 160) });
}
