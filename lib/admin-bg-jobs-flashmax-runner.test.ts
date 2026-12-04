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
  isFlashMaxChainWaiting,
  parseFlashMaxChainInput,
  resumeFlashMaxChain,
  shouldContinueFlashMaxChain,
} from "@/lib/admin-bg-jobs-flashmax";
import {
  FLASHMAX_NEW_AI_STEP_CUTOFF_MS,
  runFlashMaxChain,
  type FlashMaxChainDeps,
  type FlashMaxDraftSnapshot,
} from "@/lib/admin-bg-jobs-flashmax-runner";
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
    ctx: { vin: "WBA5R1C0XLFH42873" },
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
  /** Virtuālais pulkstenis: katrs AI solis «ilgst» `stepMs`. */
  const clock = { now: 1_800_000_000_000, stepMs: 20_000 };
  const deps: FlashMaxChainDeps = {
    store,
    now: () => clock.now,
    invocationStartMs: clock.now,
    readDraft: async () => draft,
    createStepJob: (sessionId, spec) =>
      createBgJobInStore(store, sessionId, {
        id: `jstep${String(aiCalls.length).padStart(6, "0")}${Math.random().toString(36).slice(2, 6)}`,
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
      clock.now += clock.stepMs;
      const r = aiResult.get(input.field) ?? { result: { title: "ok", errorCode: null, draftUpdated: true } };
      const iso = new Date().toISOString();
      return updateBgJob(store, sessionId, jobId, (j) =>
        r.error
          ? { ...j, status: "error", error: r.error, finishedAt: iso, updatedAt: iso }
          : { ...j, status: "done", result: r.result, finishedAt: iso, updatedAt: iso },
      );
    }),
    runReview: vi.fn(async (_sid: string, fields: { id: string; label: string }[]) => ({ status: "done" as const, findings: [], fieldLabels: Object.fromEntries(fields.map((f) => [f.id, f.label])) })),
  };
  const chainJob = async (): Promise<BgJob> => (await readBgJobDoc(store, SID)).jobs.find((j) => j.id === CHAIN)!;
  /** Jauns izsaukums (svaigs pieprasījums) - laika budžets no jauna. */
  const fresh = (): FlashMaxChainDeps => ({ ...deps, invocationStartMs: clock.now });
  return { store, deps, aiCalls, aiResult, clock, chainJob, fresh };
}

const TWELVE = ["mileage", "incidents", "csdd", "autodna", "carvertical", "seller", "photo", "listing_sales", "technical_risks", "inspection", "summary", "sources_comparison"];

describe("FlashMax ķēdes izpildītājs", () => {
  it("visi soļi vienā izsaukumā pēc kārtas (bez HTTP pašizsaukumiem), izlaižamie bez AI", async () => {
    const t = await setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await runFlashMaxChain(SID, CHAIN, 0, t.deps);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    // CSDD bez datiem - izlaists bez AI.
    expect(t.aiCalls.map((c) => c.field)).toEqual(["incidents", "summary", "inspection"]);
    expect(t.aiCalls[0]).toMatchObject({ operatorNotes: "īsāk", commentBreadth: "wide", modelTier: "gemini-flash", vin: "WBA5R1C0XLFH42873" });
    // Admina teksts iet kā esošais (AI to apvieno, serveris ieraksta tikai, ja lauks nav mainīts).
    expect(t.aiCalls[1]!.existingDraftPlain).toBe("Admina kopsavilkums");
    expect(t.deps.runReview).toHaveBeenCalledTimes(1);
    const done = await t.chainJob();
    expect(done.status).toBe("done");
    expect(flashMaxProgress(done)!.steps.map((s) => s.status)).toEqual(["ok", "ok", "skipped", "ok", "ok"]);
  });

  it("12 soļu ķēde pabeidzas bez HTTP: laika budžets -> pauze, turpinājums svaigā izsaukumā, pabeigtie neatkārtojas", async () => {
    const t = await setup(TWELVE);
    t.clock.stepMs = 40_000;
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    let runs = 0;
    for (let guard = 0; guard < 20; guard++) {
      const j = await t.chainJob();
      if (j.status !== "running" && j.status !== "queued") break;
      expect(shouldContinueFlashMaxChain(j, t.clock.now)).toBe(true);
      runs += 1;
      await runFlashMaxChain(SID, CHAIN, flashMaxProgress(j)!.current, t.fresh());
      const after = await t.chainJob();
      if (after.status === "running") {
        // Pauze: ķēde gaida (nav kļūda, nav «pārtrūka»), pašreizējais solis vēl nav sākts.
        expect(isFlashMaxChainWaiting(after)).toBe(true);
        expect(flashMaxProgress(after)!.waitingAt).toBeTruthy();
      }
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    const done = await t.chainJob();
    expect(done.status).toBe("done");
    expect(runs).toBeGreaterThan(1);
    // Katrs lauks ģenerēts tieši vienreiz (TWELVE bez CSDD/AutoDNA/u.c. izlaistajiem).
    const fields = t.aiCalls.map((c) => `${c.field}:${c.blockKey ?? ""}`);
    expect(new Set(fields).size).toBe(fields.length);
    expect(flashMaxProgress(done)!.steps.every((s) => s.status === "ok" || s.status === "skipped")).toBe(true);
    expect(flashMaxProgress(done)!.waitingAt).toBeUndefined();
  });

  it("laika budžets: pēc robežas jaunu AI soli nesāk; pirmo izsaukumā sāk vienmēr", async () => {
    const t = await setup(["incidents", "summary", "inspection"]);
    t.clock.stepMs = FLASHMAX_NEW_AI_STEP_CUTOFF_MS + 1_000;
    await runFlashMaxChain(SID, CHAIN, 0, t.deps);
    expect(t.aiCalls.map((c) => c.field)).toEqual(["incidents"]);
    const paused = await t.chainJob();
    expect(paused.status).toBe("running");
    expect(flashMaxProgress(paused)!.current).toBe(1);
    expect(flashMaxProgress(paused)!.steps[1]!.status).toBe("pending");
    // Svaigs izsaukums (aptauja) sāk tieši no 1. soļa.
    await runFlashMaxChain(SID, CHAIN, 1, t.fresh());
    expect(t.aiCalls.map((c) => c.field)).toEqual(["incidents", "summary"]);
  });

  it("paralēli turpinājumi (divas aptaujas) - soli sāk tikai viens (nav dubulta AI)", async () => {
    const t = await setup(["incidents", "summary"]);
    await Promise.all([runFlashMaxChain(SID, CHAIN, 0, t.fresh()), runFlashMaxChain(SID, CHAIN, 0, t.fresh())]);
    expect(t.aiCalls.map((c) => c.field)).toEqual(["incidents", "summary"]);
    expect((await t.chainJob()).status).toBe("done");
  });

  it("atkārtots izsaukums tam pašam solim neko nedara (nav dubulta AI)", async () => {
    const t = await setup();
    await runFlashMaxChain(SID, CHAIN, 0, t.deps);
    const n = t.aiCalls.length;
    await runFlashMaxChain(SID, CHAIN, 0, t.fresh());
    await runFlashMaxChain(SID, CHAIN, 3, t.fresh());
    expect(t.aiCalls).toHaveLength(n);
  });

  it("kļūda solī: ķēde apstājas, nākamais netiek sākts, atkārtošanas nav; «Turpināt» sāk no šī soļa", async () => {
    const t = await setup();
    t.aiResult.set("summary", { error: "Gemini: 503" });
    await runFlashMaxChain(SID, CHAIN, 0, t.deps);
    const stopped = await t.chainJob();
    expect(stopped.status).toBe("error");
    expect(stopped.error).toBe("FlashMax: apstājās pie «summary» - Gemini: 503");
    expect(t.aiCalls.map((c) => c.field)).toEqual(["incidents", "summary"]);
    expect(shouldContinueFlashMaxChain(stopped, t.clock.now + 3_600_000)).toBe(false);

    // Bez apstiprinājuma (resume) nekas nenotiek.
    await runFlashMaxChain(SID, CHAIN, 1, t.fresh());
    expect(t.aiCalls).toHaveLength(2);

    t.aiResult.delete("summary");
    await updateBgJob(t.store, SID, CHAIN, (j) => {
      const r = resumeFlashMaxChain(j, new Date().toISOString());
      return r.ok ? r.job : null;
    });
    await runFlashMaxChain(SID, CHAIN, 1, t.fresh());
    // Pabeigtais «incidents» netiek ģenerēts vēlreiz.
    expect(t.aiCalls.map((c) => c.field)).toEqual(["incidents", "summary", "summary", "inspection"]);
    const resumed = await t.chainJob();
    expect(resumed.status).toBe("done");
    expect(flashMaxProgress(resumed)!.steps.map((s) => s.status)).toEqual(["ok", "ok", "skipped", "ok", "ok"]);
  });

  it("nav datu (AI) -> solis izlaists, ķēde turpinās", async () => {
    const t = await setup(["incidents", "summary"]);
    t.aiResult.set("incidents", { error: AI_FIELD_EMPTY_DATA_ERRORS.source });
    await runFlashMaxChain(SID, CHAIN, 0, t.deps);
    const j = await t.chainJob();
    expect(j.status).toBe("done");
    expect(flashMaxProgress(j)!.steps.map((s) => s.status)).toEqual(["skipped", "ok", "ok"]);
  });

  it("atcelta ķēde: pašreizējais solis pabeidzas, nākamais netiek sākts", async () => {
    const t = await setup(["incidents", "summary"]);
    t.deps.runStepJob = async (sessionId, jobId) => {
      await updateBgJob(t.store, SID, CHAIN, (j) => ({ ...j, status: "cancelled" }));
      const iso = new Date().toISOString();
      return updateBgJob(t.store, sessionId, jobId, (j) => ({ ...j, status: "done", result: { errorCode: null, draftUpdated: true }, finishedAt: iso }));
    };
    await runFlashMaxChain(SID, CHAIN, 0, t.deps);
    const j = await t.chainJob();
    expect(j.status).toBe("cancelled");
    expect(flashMaxProgress(j)!.steps[1]!.status).toBe("pending");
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
    await runFlashMaxChain(SID, CHAIN, 0, t.deps);
    expect(t.aiCalls).toHaveLength(0);
    expect((await t.chainJob()).error).toContain("jau tiek gatavots");
  });
});
