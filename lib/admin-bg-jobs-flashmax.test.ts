import { describe, expect, it } from "vitest";
import { buildBgJob, BG_JOB_STALE_MS, isBgJobStale, type BgJob } from "@/lib/admin-bg-jobs-core";
import {
  buildFlashMaxChainSteps,
  findResumableFlashMaxChain,
  FLASHMAX_CONTINUE_IDLE_MS,
  flashMaxBannerLine,
  flashMaxChainResults,
  flashMaxOutcomeFromStepJob,
  flashMaxProgress,
  flashMaxRunJobForRunId,
  FLASHMAX_CHAIN_JOB_TYPE,
  FLASHMAX_REVIEW_STEP_ID,
  initialFlashMaxProgress,
  isFlashMaxChainWaiting,
  markFlashMaxChainWaiting,
  parseFlashMaxChainInput,
  reconcileStaleFlashMaxChain,
  recordFlashMaxStep,
  resumeFlashMaxChain,
  shouldContinueFlashMaxChain,
  startFlashMaxStep,
} from "@/lib/admin-bg-jobs-flashmax";
import { AI_FIELD_EMPTY_DATA_ERRORS } from "@/lib/admin-bg-jobs-order-tasks";
import {
  defaultFlashMaxSelection,
  expandFlashMaxRunJobs,
  FLASH_MAX_B2B_UNCHECKED_IDS,
  flashMaxSelectedJobs,
} from "@/lib/admin-flash-max";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";

const T0 = "2026-12-02T20:00:00.000Z";
const at = (s: number) => new Date(Date.parse(T0) + s * 1000).toISOString();

function chain(stepIds: string[]): BgJob {
  const parsed = parseFlashMaxChainInput({
    steps: [...stepIds.map((id) => ({ runId: id, jobId: id, label: id.toUpperCase() })), { runId: "review", jobId: "review" }],
    ctx: { vin: "WBA5R1C0XLFH42873" },
  });
  if (!parsed.ok) throw new Error(parsed.error);
  const job = buildBgJob({
    id: "jchain0001",
    sessionId: "s1",
    type: FLASHMAX_CHAIN_JOB_TYPE,
    label: "FlashMax",
    input: parsed.input as unknown as Record<string, unknown>,
    contentKey: "k",
    maxAttempts: 1,
    nowIso: T0,
  });
  return { ...job, result: initialFlashMaxProgress(parsed.input) as unknown as Record<string, unknown> };
}

function step(job: BgJob, i: number, outcome: Parameters<typeof recordFlashMaxStep>[2], t: number): BgJob {
  const s = startFlashMaxStep(job, i, at(t));
  if (!s) throw new Error(`nevar sākt ${i}`);
  const r = recordFlashMaxStep(s, i, outcome, at(t + 1));
  if (!r) throw new Error(`nevar ierakstīt ${i}`);
  return r;
}

describe("FlashMax ķēdes ievade", () => {
  it("ievēro FLASH MAX izvēli: B2B noklusējumā neatķeksētās sadaļas ķēdē nenonāk", () => {
    const sel = defaultFlashMaxSelection({ b2b: true });
    const runs = expandFlashMaxRunJobs(flashMaxSelectedJobs(sel), mergeSourceBlocksWithDefaults({}), sel.selectedIds);
    const steps = buildFlashMaxChainSteps(runs, sel);
    const ids = steps.map((s) => s.jobId);
    for (const off of FLASH_MAX_B2B_UNCHECKED_IDS) expect(ids).not.toContain(off);
    expect(ids.at(-1)).toBe(FLASHMAX_REVIEW_STEP_ID);
    expect(parseFlashMaxChainInput({ steps, ctx: {} }).ok).toBe(true);
  });

  it("serveris atjauno lauku pēc jobId; nezināms darbs, dublikāts vai pārbaude ne beigās - kļūda", () => {
    expect(parseFlashMaxChainInput({ steps: [{ runId: "x", jobId: "rm -rf" }] })).toEqual({ ok: false, error: "invalid_step" });
    expect(parseFlashMaxChainInput({ steps: [{ runId: "summary", jobId: "summary" }, { runId: "summary", jobId: "summary" }] }).ok).toBe(false);
    expect(parseFlashMaxChainInput({ steps: [{ runId: "review", jobId: "review" }, { runId: "summary", jobId: "summary" }] }).ok).toBe(false);
    const ok = parseFlashMaxChainInput({ steps: [{ runId: "citi_avoti:2", jobId: "citi_avoti", label: "Citi 3", modelTier: "pro", commentBreadth: "wide" }] });
    expect(ok.ok && ok.input.steps[0]).toMatchObject({ citiAvotiSectionIndex: 2, modelTier: "pro", commentBreadth: "wide" });
    expect(flashMaxRunJobForRunId("citi_avoti:2", "Citi 3")).toMatchObject({ kind: "source", blockKey: "citi_avoti", citiAvotiSectionIndex: 2 });
    expect(flashMaxRunJobForRunId("review", "x")).toBeNull();
  });
});

describe("FlashMax ķēdes pāreja", () => {
  it("solis pēc soļa līdz «gatavs»; paziņojumā progress «FlashMax: 2/4 …» un beigās «FlashMax: gatavs»", () => {
    let job = chain(["incidents", "summary", "csdd"]);
    expect(flashMaxBannerLine(job).title).toBe("FlashMax: rindā");
    job = step(job, 0, { status: "ok" }, 1);
    const running = startFlashMaxStep(job, 1, at(3))!;
    expect(flashMaxBannerLine(running).title).toBe("FlashMax: 2/4 SUMMARY");
    job = recordFlashMaxStep(running, 1, { status: "ok" }, at(4))!;
    job = step(job, 2, { status: "skipped", detail: "nav avota datu" }, 5);
    expect(job.status).toBe("running");
    job = step(job, 3, { status: "ok" }, 7);
    expect(job.status).toBe("done");
    expect(flashMaxBannerLine(job)).toMatchObject({ title: "FlashMax: gatavs", detail: "Sagatavoti 2, izlaisti 1." });
    expect(flashMaxChainResults(flashMaxProgress(job)!).map((r) => r.status)).toEqual(["ok", "ok", "skipped"]);
  });

  it("dubults sākums / nepareizs solis nedara neko (idempotence)", () => {
    const job = chain(["incidents", "summary"]);
    expect(startFlashMaxStep(job, 1, at(1))).toBeNull();
    const s = startFlashMaxStep(job, 0, at(1))!;
    expect(startFlashMaxStep(s, 0, at(2))).toBeNull();
    expect(recordFlashMaxStep(s, 1, { status: "ok" }, at(2))).toBeNull();
  });

  it("kļūda aptur ķēdi: «FlashMax: apstājās pie <solis>», nākamie paliek «pending»", () => {
    let job = chain(["incidents", "summary", "inspection"]);
    job = step(job, 0, { status: "ok" }, 1);
    job = step(job, 1, { status: "error", detail: "AI: neizdevās" }, 3);
    expect(job.status).toBe("error");
    expect(job.error).toBe("FlashMax: apstājās pie «SUMMARY» - AI: neizdevās");
    expect(flashMaxBannerLine(job)).toEqual({ title: "FlashMax: apstājās pie «SUMMARY»", detail: "AI: neizdevās" });
    const p = flashMaxProgress(job)!;
    expect(p.current).toBe(1);
    expect(p.steps.map((s) => s.status)).toEqual(["ok", "error", "pending", "pending"]);
    // Atkārtošanas nav: ķēde neko nesāk pati.
    expect(startFlashMaxStep(job, 1, at(5))).toBeNull();
    expect(startFlashMaxStep(job, 2, at(5))).toBeNull();
  });

  it("«Turpināt no šī soļa»: no kļūdainā soļa, pabeigtie netiek atkārtoti", () => {
    let job = chain(["incidents", "summary"]);
    job = step(job, 0, { status: "ok" }, 1);
    job = step(job, 1, { status: "error", detail: "x" }, 3);
    const r = resumeFlashMaxChain(job, at(10));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.job.status).toBe("queued");
    expect(r.job.error).toBeUndefined();
    const p = flashMaxProgress(r.job)!;
    expect(p.current).toBe(1);
    expect(p.steps.map((s) => s.status)).toEqual(["ok", "pending", "pending"]);
    expect(startFlashMaxStep(r.job, 0, at(11))).toBeNull();
    let next = step(r.job, 1, { status: "ok" }, 11);
    next = step(next, 2, { status: "ok" }, 13);
    expect(next.status).toBe("done");
    // Darbojošos/gatavu ķēdi turpināt nevar.
    expect(resumeFlashMaxChain(next, at(20)).ok).toBe(false);
  });

  it("atcelta ķēde: soļa beigas neko neieraksta un nākamais netiek sākts", () => {
    const s = startFlashMaxStep(chain(["incidents", "summary"]), 0, at(1))!;
    const cancelled = { ...s, status: "cancelled" as const };
    expect(recordFlashMaxStep(cancelled, 0, { status: "ok" }, at(2))).toBeNull();
    expect(startFlashMaxStep(cancelled, 1, at(2))).toBeNull();
  });

  it("300 s robeža katram solim: solis bez ziņas > 330 s -> ķēde apstājas pie tā soļa (bez atkārtošanas)", () => {
    const s = startFlashMaxStep(chain(["incidents", "summary"]), 0, at(0))!;
    const s2 = recordFlashMaxStep(s, 0, { status: "ok" }, at(250))!;
    const running = startFlashMaxStep(s2, 1, at(251))!;
    // Iepriekšējā soļa ilgums netiek skaitīts klāt - katram solim savs logs no tā sākuma.
    expect(isBgJobStale(running, Date.parse(at(251)) + BG_JOB_STALE_MS - 1000)).toBe(false);
    expect(isBgJobStale(running, Date.parse(at(251)) + BG_JOB_STALE_MS + 1000)).toBe(true);
    const stopped = reconcileStaleFlashMaxChain(running, at(600));
    expect(stopped.status).toBe("error");
    expect(flashMaxBannerLine(stopped).title).toBe("FlashMax: apstājās pie «SUMMARY»");
    expect(flashMaxProgress(stopped)!.steps[1]).toMatchObject({ status: "error" });
    expect(resumeFlashMaxChain(stopped, at(700)).ok).toBe(true);
  });

  it("soļa darba rezultāts -> solis: tukši dati izlaisti, admina mainīts lauks netiek pārrakstīts, kļūda aptur", () => {
    expect(flashMaxOutcomeFromStepJob({ status: "error", error: AI_FIELD_EMPTY_DATA_ERRORS.mileage, result: undefined }).status).toBe("skipped");
    expect(flashMaxOutcomeFromStepJob({ status: "error", error: "Gemini 503", result: undefined })).toEqual({ status: "error", detail: "Gemini 503" });
    expect(flashMaxOutcomeFromStepJob({ status: "done", error: undefined, result: { errorCode: "field_changed", draftUpdated: false } }).status).toBe("skipped");
    expect(flashMaxOutcomeFromStepJob({ status: "done", error: undefined, result: { errorCode: null, draftUpdated: false, draftError: "conflict" } }).status).toBe("error");
    expect(flashMaxOutcomeFromStepJob({ status: "done", error: undefined, result: { errorCode: null, draftUpdated: true } })).toEqual({ status: "ok" });
    expect(flashMaxOutcomeFromStepJob(null).status).toBe("error");
  });

  it("noslēguma pārbaudes ieteikumi paliek ķēdes rezultātā", () => {
    let job = chain(["summary"]);
    job = step(job, 0, { status: "ok" }, 1);
    const s = startFlashMaxStep(job, 1, at(3))!;
    const done = recordFlashMaxStep(s, 1, { status: "ok" }, at(4), {
      review: { status: "done", findings: [{ id: "f1", fieldId: "summary", kind: "fakts", reason: "r", find: "a", replace: "b" }], fieldLabels: { summary: "Kopsavilkums" } },
    })!;
    expect(done.status).toBe("done");
    expect(flashMaxProgress(done)!.review).toMatchObject({ status: "done", findings: [{ id: "f1" }] });
    expect(flashMaxBannerLine(done).detail).toContain("1 ieteikums");
  });
});

describe("FlashMax gaidīšana un turpinājums (04.12 - bez HTTP pašizsaukumiem)", () => {
  it("laika budžeta pauze: ķēde gaida, aptauja to turpina; sākot soli, atzīme pazūd", () => {
    const s1 = step({ ...chain(["incidents", "summary"]), status: "running" }, 0, { status: "ok" }, 1);
    expect(isFlashMaxChainWaiting(s1)).toBe(true);
    // Uzreiz pēc soļa (izpildītājs vēl strādā) - neviens cits neķeras klāt.
    expect(shouldContinueFlashMaxChain(s1, Date.parse(at(3)))).toBe(false);
    expect(shouldContinueFlashMaxChain(s1, Date.parse(at(2)) + FLASHMAX_CONTINUE_IDLE_MS + 1000)).toBe(true);
    const waiting = markFlashMaxChainWaiting(s1, 1, at(3))!;
    expect(flashMaxProgress(waiting)!.waitingAt).toBe(at(3));
    expect(shouldContinueFlashMaxChain(waiting, Date.parse(at(4)))).toBe(true);
    // Gaidošā ķēde nav «pārtrūkusi», arī ja aptauja nāk pēc > 330 s.
    expect(isBgJobStale(waiting, Date.parse(at(3)) + BG_JOB_STALE_MS + 1000)).toBe(true);
    const started = startFlashMaxStep(waiting, 1, at(500))!;
    expect(flashMaxProgress(started)!.waitingAt).toBeUndefined();
    expect(isFlashMaxChainWaiting(started)).toBe(false);
    expect(shouldContinueFlashMaxChain(started, Date.parse(at(900)))).toBe(false);
    // Atzīmēt var tikai gaidāmo soli.
    expect(markFlashMaxChainWaiting(started, 1, at(501))).toBeNull();
  });

  it("apstājusies / gatava / atcelta ķēde netiek turpināta automātiski", () => {
    const s = startFlashMaxStep(chain(["incidents"]), 0, at(1))!;
    const err = recordFlashMaxStep(s, 0, { status: "error", detail: "AI" }, at(2))!;
    expect(shouldContinueFlashMaxChain(err, Date.parse(at(9999)))).toBe(false);
    expect(shouldContinueFlashMaxChain({ ...s, status: "cancelled" }, Date.parse(at(9999)))).toBe(false);
  });

  it("jauns palaidiens pēc kļūdas: piedāvā turpināt no apstāšanās vietas", () => {
    let j = step({ ...chain(["incidents", "summary", "inspection"]), status: "running" }, 0, { status: "ok" }, 1);
    j = step(j, 1, { status: "ok" }, 3);
    const s = startFlashMaxStep(j, 2, at(5))!;
    const err = recordFlashMaxStep(s, 2, { status: "error", detail: "nevarēja sākt soli" }, at(6))!;
    const r = findResumableFlashMaxChain([err], Date.parse(at(60)));
    expect(r).toMatchObject({ label: "INSPECTION", finished: 2, total: 4 });
    expect(findResumableFlashMaxChain([{ ...err, dismissedAt: at(7) }], Date.parse(at(60)))).toBeNull();
    expect(findResumableFlashMaxChain([err], Date.parse(at(6)) + 25 * 3_600_000)).toBeNull();
    // Jaunāka gatava ķēde -> nav ko turpināt.
    const done = { ...err, id: "jchain0002", status: "done" as const, updatedAt: at(100) };
    expect(findResumableFlashMaxChain([err, done], Date.parse(at(120)))).toBeNull();
  });
});
