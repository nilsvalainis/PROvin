import { describe, expect, it } from "vitest";
import {
  applyBgJobAction,
  BG_JOB_DUPLICATE_WINDOW_MS,
  BG_JOB_STALE_MS,
  BgJobPermanentError,
  createBgJobInStore,
  readBgJobDoc,
  reconcileStaleBgJob,
  runBgJob,
  updateBgJob,
  type BgJob,
  type BgJobDoc,
  type BgJobDocStore,
  type BgJobHandler,
} from "@/lib/admin-bg-jobs-core";
import { createMemoryConditionalStore } from "@/lib/conditional-write";

const SID = "cs_test_123";

function memStore(): BgJobDocStore & { raw: ReturnType<typeof createMemoryConditionalStore<BgJobDoc>> } {
  const raw = createMemoryConditionalStore<BgJobDoc>();
  return { raw, read: (k) => raw.read(k), write: (k, v, e) => raw.write(k, v, e) };
}

let clock = Date.parse("2026-12-02T10:00:00Z");
const now = () => clock;

function deps(store: BgJobDocStore, handler: BgJobHandler, over: Partial<Parameters<typeof runBgJob>[2]> = {}) {
  let n = 0;
  return {
    store,
    handler,
    now,
    sleep: async (ms: number) => {
      clock += ms;
    },
    newRunId: () => `r${++n}`,
    retryDelayMs: 5_000,
    prepareBudgetMs: 150_000,
    ...over,
  };
}

async function create(store: BgJobDocStore, over: { contentKey?: string; allowRepeat?: boolean; id?: string } = {}) {
  return createBgJobInStore(store, SID, {
    id: over.id ?? `j${Math.random().toString(36).slice(2, 10)}`,
    type: "report_send",
    label: "Audi A6",
    input: { a: 1 },
    contentKey: over.contentKey ?? "k1",
    maxAttempts: 3,
    allowRepeat: over.allowRepeat ?? false,
    nowMs: clock,
  });
}

describe("fona darbu stāvokļi", () => {
  it("veiksmīgs darbs: queued -> running -> committing -> done, commit izsaukts vienreiz", async () => {
    const store = memStore();
    const c = await create(store);
    expect(c.kind).toBe("created");
    let commits = 0;
    const done = await runBgJob(SID, c.job.id, deps(store, {
      prepare: async () => ({ pdf: "x.pdf" }),
      commit: async (job) => {
        commits++;
        expect(job.input.pdf).toBe("x.pdf");
        expect(job.status).toBe("committing");
        return { sentTo: "a@b.example.lv" };
      },
    }));
    expect(done?.status).toBe("done");
    expect(done?.result).toEqual({ sentTo: "a@b.example.lv" });
    expect(done?.log.map((l) => l.status)).toEqual(["queued", "running", "committing", "done"]);
    expect(commits).toBe(1);
  });

  it("otrs palaidējs to pašu darbu nepaņem (commit nenotiek divreiz)", async () => {
    const store = memStore();
    const c = await create(store);
    let commits = 0;
    const h: BgJobHandler = { commit: async () => ({ n: ++commits }) };
    const [a, b] = await Promise.all([runBgJob(SID, c.job.id, deps(store, h)), runBgJob(SID, c.job.id, deps(store, h))]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
    expect(commits).toBe(1);
    expect(await runBgJob(SID, c.job.id, deps(store, h))).toBeNull();
    expect(commits).toBe(1);
  });
});

describe("idempotence", () => {
  it("kamēr darbs aktīvs, otrs klikšķis atgriež to pašu darbu", async () => {
    const store = memStore();
    const a = await create(store, { contentKey: "k1" });
    const b = await create(store, { contentKey: "cits" });
    expect(b.kind).toBe("existing");
    expect(b.job.id).toBe(a.job.id);
    expect((await readBgJobDoc(store, SID)).jobs).toHaveLength(1);
  });

  it("vienlaicīgi divi izveidošanas pieprasījumi -> viens darbs", async () => {
    const store = memStore();
    const [a, b] = await Promise.all([create(store, { id: "jaaaaaaa" }), create(store, { id: "jbbbbbbb" })]);
    expect([a.kind, b.kind].sort()).toEqual(["created", "existing"]);
    expect((await readBgJobDoc(store, SID)).jobs).toHaveLength(1);
  });

  it("tas pats saturs pēc nosūtīšanas - dublikāts; ar apstiprinājumu vai pēc loga - drīkst", async () => {
    const store = memStore();
    const a = await create(store, { contentKey: "k1" });
    await runBgJob(SID, a.job.id, deps(store, { commit: async () => ({}) }));
    expect((await create(store, { contentKey: "k1" })).kind).toBe("duplicate");
    expect((await create(store, { contentKey: "k2" })).kind).toBe("created");
  });

  it("dublikāta logs beidzas", async () => {
    const store = memStore();
    const a = await create(store, { contentKey: "k1" });
    await runBgJob(SID, a.job.id, deps(store, { commit: async () => ({}) }));
    expect((await create(store, { contentKey: "k1", allowRepeat: true })).kind).toBe("created");
    const s2 = memStore();
    const b = await create(s2, { contentKey: "k1" });
    await runBgJob(SID, b.job.id, deps(s2, { commit: async () => ({}) }));
    clock += BG_JOB_DUPLICATE_WINDOW_MS + 1;
    expect((await create(s2, { contentKey: "k1" })).kind).toBe("created");
  });
});

describe("atkārtošana", () => {
  it("PDF kļūda tiek atkārtota automātiski, e-pasts tikai pēc veiksmes", async () => {
    const store = memStore();
    const c = await create(store);
    let tries = 0;
    let commits = 0;
    const done = await runBgJob(SID, c.job.id, deps(store, {
      prepare: async () => {
        tries++;
        if (tries < 3) throw new Error("page.setContent: Target page, context or browser has been closed");
        return { pdf: "ok.pdf" };
      },
      commit: async () => ({ n: ++commits }),
    }));
    expect(tries).toBe(3);
    expect(commits).toBe(1);
    expect(done?.status).toBe("done");
    expect(done?.log.filter((l) => l.note?.includes("mēģinājums"))).toHaveLength(2);
  });

  it("pēc maxAttempts - kļūda, commit neizsaukts", async () => {
    const store = memStore();
    const c = await create(store);
    let commits = 0;
    const r = await runBgJob(SID, c.job.id, deps(store, {
      prepare: async () => {
        throw new Error("render_failed");
      },
      commit: async () => ({ n: ++commits }),
    }));
    expect(r?.status).toBe("error");
    expect(r?.attempts).toBe(3);
    expect(r?.error).toBe("render_failed");
    expect(commits).toBe(0);
  });

  it("pastāvīga kļūda netiek atkārtota", async () => {
    const store = memStore();
    const c = await create(store);
    let tries = 0;
    const r = await runBgJob(SID, c.job.id, deps(store, {
      prepare: async () => {
        tries++;
        throw new BgJobPermanentError("HTML nav atrasts");
      },
      commit: async () => ({}),
    }));
    expect(tries).toBe(1);
    expect(r?.status).toBe("error");
  });

  it("e-pasta kļūda netiek atkārtota automātiski; «Mēģināt vēlreiz» palaiž no jauna", async () => {
    const store = memStore();
    const c = await create(store);
    let commits = 0;
    const failing: BgJobHandler = {
      commit: async () => {
        commits++;
        throw new Error("send_failed");
      },
    };
    const r = await runBgJob(SID, c.job.id, deps(store, failing));
    expect(r?.status).toBe("error");
    expect(commits).toBe(1);
    const retried = await updateBgJob(store, SID, c.job.id, (j) => {
      const a = applyBgJobAction(j, "retry", new Date(clock).toISOString());
      return a.ok ? a.job : null;
    });
    expect(retried?.status).toBe("queued");
    const ok = await runBgJob(SID, c.job.id, deps(store, { commit: async () => ({ ok: 1 }) }));
    expect(ok?.status).toBe("done");
  });
});

describe("atcelšana", () => {
  it("atcelts rindā - netiek palaists", async () => {
    const store = memStore();
    const c = await create(store);
    await updateBgJob(store, SID, c.job.id, (j) => {
      const a = applyBgJobAction(j, "cancel", new Date(clock).toISOString());
      return a.ok ? a.job : null;
    });
    let commits = 0;
    expect(await runBgJob(SID, c.job.id, deps(store, { commit: async () => ({ n: ++commits }) }))).toBeNull();
    expect(commits).toBe(0);
  });

  it("atcelts renderēšanas laikā - e-pasts netiek sūtīts, PDF notīrīts", async () => {
    const store = memStore();
    const c = await create(store);
    let commits = 0;
    const cleaned: unknown[] = [];
    const r = await runBgJob(SID, c.job.id, deps(store, {
      prepare: async () => {
        await updateBgJob(store, SID, c.job.id, (j) => {
          const a = applyBgJobAction(j, "cancel", new Date(clock).toISOString());
          return a.ok ? a.job : null;
        });
        return { pdf: "tmp.pdf" };
      },
      commit: async () => ({ n: ++commits }),
      cleanup: async (job) => {
        cleaned.push(job.input.pdf);
      },
    }));
    expect(r).toBeNull();
    expect(commits).toBe(0);
    expect(cleaned).toEqual(["tmp.pdf"]);
    expect((await readBgJobDoc(store, SID)).jobs[0]?.status).toBe("cancelled");
  });

  it("sūtīšanas laikā atcelt nevar", () => {
    const job = { status: "committing" } as BgJob;
    const r = applyBgJobAction(job, "cancel", "2026-12-02T10:00:00Z");
    expect(r.ok).toBe(false);
  });
});

describe("pārtraukts serveris", () => {
  const base = (status: BgJob["status"]): BgJob => ({
    id: "jabcdefg",
    sessionId: SID,
    type: "report_send",
    label: "x",
    status,
    input: {},
    contentKey: "k",
    attempts: 1,
    maxAttempts: 3,
    createdAt: "2026-12-02T10:00:00Z",
    updatedAt: "2026-12-02T10:00:00Z",
    log: [],
  });

  it("renderēšanā - kļūda, ko drīkst atkārtot", () => {
    const r = reconcileStaleBgJob(base("running"), "2026-12-02T10:10:00Z", null);
    expect(r.status).toBe("error");
    expect(r.uncertain).toBeUndefined();
    expect(applyBgJobAction(r, "retry", "2026-12-02T10:11:00Z").ok).toBe(true);
  });

  it("sūtīšanā: ieraksts žurnālā -> done; nav zināms -> atkārtot tikai ar apstiprinājumu", () => {
    expect(reconcileStaleBgJob(base("committing"), "2026-12-02T10:10:00Z", true).status).toBe("done");
    const u = reconcileStaleBgJob(base("committing"), "2026-12-02T10:10:00Z", null);
    expect(u.status).toBe("error");
    expect(u.uncertain).toBe(true);
    expect(applyBgJobAction(u, "retry", "x").ok).toBe(false);
    expect(applyBgJobAction(u, "retry", "x", { confirmUncertain: true }).ok).toBe(true);
  });

  it("pārtraukts aktīvs darbs netraucē jaunu izveidi", async () => {
    const store = memStore();
    await create(store, { contentKey: "k1" });
    clock += BG_JOB_STALE_MS + 1_000;
    expect((await create(store, { contentKey: "k2" })).kind).toBe("created");
  });
});
