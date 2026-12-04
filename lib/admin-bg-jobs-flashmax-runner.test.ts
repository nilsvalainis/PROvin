import { describe, expect, it, vi } from "vitest";
import {
  buildBgJob,
  createBgJobInStore,
  readBgJobDoc,
  updateBgJob,
  type BgJob,
  type BgJobDoc,
  type BgJobDocStore,
} from "@/lib/admin-bg-jobs-core";
import {
  FLASHMAX_CHAIN_JOB_TYPE,
  flashMaxProgress,
  initialFlashMaxProgress,
  parseFlashMaxChainInput,
  resumeFlashMaxChain,
} from "@/lib/admin-bg-jobs-flashmax";
import { runFlashMaxChainStep, type FlashMaxChainDeps, type FlashMaxDraftSnapshot } from "@/lib/admin-bg-jobs-flashmax-runner";
import { AI_FIELD_EMPTY_DATA_ERRORS, type AiFieldJobInput } from "@/lib/admin-bg-jobs-order-tasks";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";

const SID = "manual_order_1700000000000_testaa";
const CHAIN = "jchain00001";

function memStore(): BgJobDocStore {
  const rows = new Map<string, { value: BgJobDoc; etag: string }>();
  let seq = 0;
  return {
    async read(k) {
      const r = rows.get(k);
      return r ? { value: structuredClone(r.value), etag: r.etag } : { value: null, etag: null };
    },
    async write(k, v, etag) {
      if ((rows.get(k)?.etag ?? null) !== etag) throw Object.assign(new Error("precondition failed"), { name: "BlobPreconditionFailedError" });
      rows.set(k, { value: structuredClone(v), etag: `e${++seq}` });
    },
  };
}

const draft: FlashMaxDraftSnapshot = {
  sourceBlocks: mergeSourceBlocksWithDefaults({}),
  iriss: "<p>Admina kopsavilkums</p>",
  apskatesPlāns: "",
  tehniskoRiskuAnalize: "",
  hideCostBands: false,
  orderEdits: { internalComment: "" },
};

/** Ķēde: negadījumi, kopsavilkums, CSDD (tukšs - izlaists), apskate, pārbaude. */
async function setup(stepIds = ["incidents", "summary", "csdd", "inspection"]) {
  const store = memStore();
  const parsed = parseFlashMaxChainInput({
    steps: [...stepIds.map((id) => ({ runId: id, jobId: id, label: id, modelTier: "gemini-flash", commentBreadth: "wide" })), { runId: "review", jobId: "review" }],
    operatorNotes: "īsāk",
    ctx: { vin: "WBA5R1C09LFZ00102" },
  });
  if (!parsed.ok) throw new Error(parsed.error);
  const job = buildBgJob({
    id: CHAIN,
    sessionId: SID,
    type: FLASHMAX_CHAIN_JOB_TYPE,
    label: "FlashMax",
    input: parsed.input as unknown as Record<string, unknown>,
    contentKey: "k",
    maxAttempts: 1,
    nowIso: new Date().toISOString(),
  });
  await store.write(SID, { jobs: [{ ...job, result: initialFlashMaxProgress(parsed.input) as unknown as Record<string, unknown> }] }, null);

  const aiCalls: AiFieldJobInput[] = [];
  /** Soļa AI rezultāts pēc lauka (noklusējums - veiksmīgi ierakstīts). */
  const aiResult = new Map<string, { error?: string; result?: Record<string, unknown> }>();
  const dispatched: number[] = [];
  const deps: FlashMaxChainDeps = {
    store,
    now: () => Date.now(),
    readDraft: async () => draft,
    createStepJob: (sessionId, spec) =>
      createBgJobInStore(store, sessionId, {
        id: `jstep${String(aiCalls.length + dispatched.length).padStart(6, "0")}${Math.random().toString(36).slice(2, 6)}`,
        type: "ai_field",
        label: spec.label,
        input: spec.input as unknown as Record<string, unknown>,
        contentKey: spec.contentKey,
        maxAttempts: 1,
        allowRepeat: true,
        nowMs: Date.now(),
        ...(spec.scope ? { scope: spec.scope } : {}),
      }),
    runStepJob: vi.fn(async (sessionId: string, jobId: string) => {
      const doc = await readBgJobDoc(store, sessionId);
      const input = doc.jobs.find((j) => j.id === jobId)!.input as unknown as AiFieldJobInput;
      aiCalls.push(input);
      const r = aiResult.get(input.field) ?? { result: { title: "ok", errorCode: null, draftUpdated: true } };
      const iso = new Date().toISOString();
      return updateBgJob(store, sessionId, jobId, (j) =>
        r.error
          ? { ...j, status: "error", error: r.error, finishedAt: iso, updatedAt: iso }
          : { ...j, status: "done", result: r.result, finishedAt: iso, updatedAt: iso },
      );
    }),
    runReview: vi.fn(async (_sid: string, fields: { id: string; label: string }[]) => ({ status: "done" as const, findings: [], fieldLabels: Object.fromEntries(fields.map((f) => [f.id, f.label])) })),
    dispatchNext: vi.fn(async (_sid: string, _id: string, index: number) => {
      dispatched.push(index);
      return true;
    }),
  };
  const chainJob = async (): Promise<BgJob> => (await readBgJobDoc(store, SID)).jobs.find((j) => j.id === CHAIN)!;
  return { store, deps, aiCalls, aiResult, dispatched, chainJob };
}

describe("FlashMax ķēdes izpildītājs", () => {
  it("katrs AI solis savā izsaukumā (savs 300 s logs): pēc soļa serveris pats sāk nākamo jaunā pieprasījumā", async () => {
    const t = await setup();
    await runFlashMaxChainStep(SID, CHAIN, 0, t.deps);
    // Viens AI solis vienā izsaukumā, nākamais - caur `dispatchNext`.
    expect(t.aiCalls.map((c) => c.field)).toEqual(["incidents"]);
    expect(t.dispatched).toEqual([1]);
    expect(t.aiCalls[0]).toMatchObject({ operatorNotes: "īsāk", commentBreadth: "wide", modelTier: "gemini-flash", vin: "WBA5R1C09LFZ00102" });

    await runFlashMaxChainStep(SID, CHAIN, 1, t.deps);
    expect(t.aiCalls.map((c) => c.field)).toEqual(["incidents", "summary"]);
    // Admina teksts iet kā esošais (AI to apvieno, serveris ieraksta tikai, ja lauks nav mainīts).
    expect(t.aiCalls[1]!.existingDraftPlain).toBe("Admina kopsavilkums");
    expect(t.dispatched).toEqual([1, 2]);

    // CSDD bez datiem - izlaists bez AI, tajā pašā izsaukumā uzreiz apskates solis.
    await runFlashMaxChainStep(SID, CHAIN, 2, t.deps);
    expect(t.aiCalls.map((c) => c.field)).toEqual(["incidents", "summary", "inspection"]);
    expect(t.dispatched).toEqual([1, 2, 4]);

    await runFlashMaxChainStep(SID, CHAIN, 4, t.deps);
    expect(t.deps.runReview).toHaveBeenCalledTimes(1);
    const done = await t.chainJob();
    expect(done.status).toBe("done");
    expect(flashMaxProgress(done)!.steps.map((s) => s.status)).toEqual(["ok", "ok", "skipped", "ok", "ok"]);
    expect(t.dispatched).toEqual([1, 2, 4]);
  });

  it("atkārtots izsaukums tam pašam solim neko nedara (nav dubulta AI)", async () => {
    const t = await setup();
    await runFlashMaxChainStep(SID, CHAIN, 0, t.deps);
    await runFlashMaxChainStep(SID, CHAIN, 0, t.deps);
    await runFlashMaxChainStep(SID, CHAIN, 3, t.deps);
    expect(t.aiCalls).toHaveLength(1);
  });

  it("kļūda solī: ķēde apstājas, nākamais netiek sākts, atkārtošanas nav; «Turpināt» sāk no šī soļa", async () => {
    const t = await setup();
    t.aiResult.set("summary", { error: "Gemini: 503" });
    await runFlashMaxChainStep(SID, CHAIN, 0, t.deps);
    await runFlashMaxChainStep(SID, CHAIN, 1, t.deps);
    const stopped = await t.chainJob();
    expect(stopped.status).toBe("error");
    expect(stopped.error).toBe("FlashMax: apstājās pie «summary» - Gemini: 503");
    expect(t.dispatched).toEqual([1]);
    expect(t.aiCalls.map((c) => c.field)).toEqual(["incidents", "summary"]);

    // Bez apstiprinājuma (resume) nekas nenotiek.
    await runFlashMaxChainStep(SID, CHAIN, 1, t.deps);
    expect(t.aiCalls).toHaveLength(2);

    t.aiResult.delete("summary");
    await updateBgJob(t.store, SID, CHAIN, (j) => {
      const r = resumeFlashMaxChain(j, new Date().toISOString());
      return r.ok ? r.job : null;
    });
    await runFlashMaxChainStep(SID, CHAIN, 1, t.deps);
    expect(t.aiCalls.map((c) => c.field)).toEqual(["incidents", "summary", "summary"]);
    const resumed = await t.chainJob();
    expect(resumed.status).toBe("running");
    expect(flashMaxProgress(resumed)!.steps.slice(0, 2).map((s) => s.status)).toEqual(["ok", "ok"]);
  });

  it("nav datu (AI) -> solis izlaists, ķēde turpinās", async () => {
    const t = await setup(["incidents", "summary"]);
    t.aiResult.set("incidents", { error: AI_FIELD_EMPTY_DATA_ERRORS.source });
    await runFlashMaxChainStep(SID, CHAIN, 0, t.deps);
    expect((await t.chainJob()).status).toBe("running");
    expect(t.dispatched).toEqual([1]);
  });

  it("nevarēja sākt nākamo soli -> ķēde apstājas pie tā (to var turpināt)", async () => {
    const t = await setup(["incidents", "summary"]);
    t.deps.dispatchNext = async () => false;
    await runFlashMaxChainStep(SID, CHAIN, 0, t.deps);
    const j = await t.chainJob();
    expect(j.status).toBe("error");
    expect(j.error).toBe("FlashMax: apstājās pie «summary» - nevarēja sākt soli");
    const r = resumeFlashMaxChain(j, new Date().toISOString());
    expect(r.ok && flashMaxProgress(r.job)!.current).toBe(1);
  });

  it("atcelta ķēde: pašreizējais solis pabeidzas, nākamais netiek sākts", async () => {
    const t = await setup(["incidents", "summary"]);
    t.deps.runStepJob = async (sessionId, jobId) => {
      await updateBgJob(t.store, SID, CHAIN, (j) => ({ ...j, status: "cancelled" }));
      const iso = new Date().toISOString();
      return updateBgJob(t.store, sessionId, jobId, (j) => ({ ...j, status: "done", result: { errorCode: null, draftUpdated: true }, finishedAt: iso }));
    };
    await runFlashMaxChainStep(SID, CHAIN, 0, t.deps);
    expect(t.dispatched).toEqual([]);
    expect((await t.chainJob()).status).toBe("cancelled");
  });

  it("lauks jau tiek ģenerēts citā darbā (poga) -> ķēde apstājas, neko nedublē", async () => {
    const t = await setup(["incidents"]);
    await createBgJobInStore(t.store, SID, {
      id: "jbutton000001",
      type: "ai_field",
      label: "poga",
      input: {},
      contentKey: "x",
      maxAttempts: 1,
      allowRepeat: true,
      nowMs: Date.now(),
      scope: "incidents",
    });
    await runFlashMaxChainStep(SID, CHAIN, 0, t.deps);
    expect(t.aiCalls).toHaveLength(0);
    expect((await t.chainJob()).error).toContain("jau tiek gatavots");
  });
});
