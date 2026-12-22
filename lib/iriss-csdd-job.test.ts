import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  claimCsddJob,
  currentCsddJob,
  decideCsddJob,
  emptyCsddJobDoc,
  finishCsddJob,
  lastIrissCheckAt,
  parseCsddJobDoc,
  tryLoginAccounts,
  type CsddJobDoc,
} from "@/lib/iriss-csdd-job";
import type { CsddAccountAlert } from "@/lib/iriss-ttr-control";
import loginGuardMod from "@/scripts/iriss-ttr/csdd-login-guard.cjs";
import { createPermitStore, portalLoginAccounts, processCsddJob, revokeUnusedPermits } from "@/scripts/iriss-ttr/csdd-portal-job.mjs";

const T0 = Date.parse("2026-12-22T12:00:00.000Z");
const MIN = 60_000;
const alert: CsddAccountAlert = { account: "IRISS", kind: "rejected", at: "2026-12-22T11:00:00.000Z", text: "", notifiedAt: "" };
const decide = (doc: CsddJobDoc, over: object = {}) =>
  decideCsddJob(doc, { kind: "check", account: "IRISS", by: "u1", id: "csj_aaaaaaaa11", nowMs: T0, workerLive: true, alerts: [], plates: [], allowedAccounts: ["IRISS"], ...over });
const queued = (over: object = {}) => {
  const d = decide(emptyCsddJobDoc(), over);
  if (!d.ok || !d.doc) throw new Error("fixture");
  return d.doc;
};

describe("«Pārbaudīt CSDD» portālā", () => {
  it("viens vienlaikus; 2 min atpūta no lūguma brīža; robeža", () => {
    const doc = queued();
    expect(decide(doc, { id: "csj_bbbbbbbb22", nowMs: T0 + 1000 })).toMatchObject({ ok: true, doc: null, job: { id: "csj_aaaaaaaa11" } });
    const done = finishCsddJob(claimCsddJob(doc, "csj_aaaaaaaa11", T0 + 2000)!, "csj_aaaaaaaa11", true, "", T0 + 9000)!;
    expect(decide(done, { nowMs: T0 + 2 * MIN - 1 })).toMatchObject({ ok: false, status: 429, retryAfterSec: 1 });
    expect(decide(done, { nowMs: T0 + 2 * MIN })).toMatchObject({ ok: true, job: { status: "queued" } });
  });

  it("apturēts konts vai nestrādājošs serviss -> skaidra kļūda, darbs netiek veidots", () => {
    expect(decide(emptyCsddJobDoc(), { alerts: [alert] })).toMatchObject({ ok: false, status: 409, error: expect.stringContaining("CSDD noraidīja pieslēgšanos") });
    expect(decide(emptyCsddJobDoc(), { workerLive: false })).toMatchObject({ ok: false, status: 503 });
    // Pēc apturēšanas CSDD atkal nolasīts: vairs nav apturēts.
    expect(decide(emptyCsddJobDoc(), { alerts: [alert], plates: [{ plate: "B193-7", ok: true, checkedAt: "2026-12-22T11:30:00.000Z" }] }).ok).toBe(true);
  });

  it("nepaņemts vai apklusis darbs nebloķē mūžīgi", () => {
    const doc = queued();
    expect(currentCsddJob(doc, T0 + 5 * MIN)).toMatchObject({ status: "failed", error: expect.stringContaining("nav aiztikts") });
    const running = claimCsddJob(doc, "csj_aaaaaaaa11", T0)!;
    expect(currentCsddJob(running, T0 + 6 * MIN - 1)?.status).toBe("running");
    expect(decide(running, { nowMs: T0 + 6 * MIN }).ok).toBe(true);
  });

  it("«Pēdējā pārbaude» ir vecākais no ĪRISS numuriem; B192-7 neskaitās", () => {
    const p = (plate: string, checkedAt: string) => ({ plate, ok: true, checkedAt });
    expect(lastIrissCheckAt([p("B192-7", "2026-12-18T10:00:00.000Z"), p("B193-7", "2026-12-22T10:00:00.000Z"), p("B762-7", "2026-12-22T09:00:00.000Z")])).toBe("2026-12-22T09:00:00.000Z");
    expect(lastIrissCheckAt([p("B193-7", "2026-12-22T10:00:00.000Z")])).toBe("");
  });
});

describe("vienreizējā atļauja portālā", () => {
  const login = { kind: "login" as const, alerts: [alert] };
  it("tikai apturētam un atļautam kontam; DZA noklusējumā izslēgts", () => {
    expect(decide(emptyCsddJobDoc(), { kind: "login" })).toMatchObject({ ok: false, status: 409 });
    expect(decide(emptyCsddJobDoc(), { ...login, account: "DZA", alerts: [{ ...alert, account: "DZA" }] })).toMatchObject({ ok: false, status: 403, error: expect.stringContaining("pagaidām izslēgts") });
    expect(tryLoginAccounts({})).toEqual(["IRISS"]);
    expect(tryLoginAccounts({ IRISS_CSDD_TRY_LOGIN_ACCOUNTS: "" })).toEqual([]);
    expect(portalLoginAccounts(undefined)).toEqual(["IRISS"]);
    expect(portalLoginAccounts("IRISS,DZA,X")).toEqual(["IRISS", "DZA"]);
  });

  it("derīga 10 min un paņemama tieši vienreiz", () => {
    const doc = queued(login);
    expect(claimCsddJob(doc, "csj_aaaaaaaa11", T0 + 10 * MIN)).toBeNull();
    const taken = claimCsddJob(doc, "csj_aaaaaaaa11", T0 + 10 * MIN - 1)!;
    expect(claimCsddJob(taken, "csj_aaaaaaaa11", T0 + 10 * MIN - 1)).toBeNull();
    expect(decide(taken, { ...login, id: "csj_cccccccc33", nowMs: T0 + 10 * MIN })).toMatchObject({ ok: true, doc: null });
    const failed = finishCsddJob(taken, "csj_aaaaaaaa11", false, "noraidīts", T0 + 11 * MIN)!;
    expect(claimCsddJob(failed, "csj_aaaaaaaa11", T0 + 11 * MIN)).toBeNull();
    expect(parseCsddJobDoc(JSON.parse(JSON.stringify(failed)))).toEqual(failed);
  });
});

describe("worker: serverī", () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "csj-"));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  const guardOf = () => loginGuardMod.createLoginGuard({ env: { CSDD_LOGIN_GUARD_DIR: path.join(dir, "guard") }, now: () => T0 });
  type Guard = ReturnType<typeof guardOf>;
  /** Konts apturēts pēc noraidījuma. */
  const stop = (g: Guard) => {
    g.allowOnce("IRISS");
    expect(() => g.finish("IRISS", g.begin("IRISS"), "rejected", "O-004")).toThrow();
  };
  const READ = { ok: true, plates: { "B193-7": [], "B762-7": [] } };

  function setup(run: (g: Guard) => unknown = () => READ, over: object = {}) {
    const guard = guardOf();
    const order: string[] = [];
    const claimed = new Set<string>();
    const deps = {
      api: {
        claimCsdd: vi.fn(async (id: string) => !claimed.has(id) && Boolean(claimed.add(id))),
        csddResult: vi.fn(async (_id: string, _ok: boolean, _error: string) => {}),
        known: async () => ({ ctx1: ["P02975"] }),
        plates: vi.fn(async (_s: object) => {}),
      },
      guard,
      permits: createPermitStore(path.join(dir, "permits")),
      vpnStatus: async (): Promise<object | null> => ({ vpn: "down", blockedForWaybill: false }),
      vpnLease: vi.fn(async () => void order.push("lease")),
      vpnRelease: vi.fn(async () => void order.push("release")),
      runScript: vi.fn(async (step: string, _input: object) => (order.push(step), run(guard))),
      freshSession: vi.fn(async () => void order.push("fresh")),
      loginAccounts: ["IRISS"],
      now: () => T0,
      log: () => {},
      ...over,
    };
    return { guard, deps, order, result: () => deps.api.csddResult.mock.calls.at(-1)! };
  }
  const job = (kind: "check" | "login", id = "csj_aaaaaaaa11", over: object = {}) => ({ id, kind, account: "IRISS", expiresAt: new Date(T0 + MIN).toISOString(), ...over });
  /** Kā guardedLogin: izlieto atļauto mēģinājumu. */
  const attempt = (kind: string) => (g: Guard) => {
    const id = g.begin("IRISS");
    try {
      g.finish("IRISS", id, kind, "O-004");
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
    return READ;
  };

  it("check: nolasa ĪRISS numurus un ziņo; otrreiz to pašu neņem", async () => {
    const t = setup();
    t.guard.allowOnce("IRISS");
    t.guard.finish("IRISS", t.guard.begin("IRISS"), "ok");
    expect(await processCsddJob(job("check"), t.deps)).toEqual({ outcome: "done", error: "" });
    expect(t.order).toEqual(["lease", "sync", "release"]);
    expect(t.deps.runScript.mock.calls[0][1]).toMatchObject({ ctx: 1, plates: ["B193-7", "B762-7"], known: ["P02975"] });
    expect(t.result()).toEqual(["csj_aaaaaaaa11", true, ""]);
    expect((await processCsddJob(job("check"), t.deps)).outcome).toBe("not_claimed");
    expect(t.deps.runScript).toHaveBeenCalledTimes(1);
  });

  it("check apturētam kontam, ar beigušos laiku vai VPN pie cilvēka: iemesls bez VPN un pieslēgšanās", async () => {
    for (const [j, over] of [
      [job("check"), {}],
      [job("login", undefined, { expiresAt: new Date(T0).toISOString() }), {}],
      [job("login"), { vpnStatus: async () => null }],
      [job("login"), { loginAccounts: [] }],
    ] as const) {
      const t = setup(undefined, over);
      stop(t.guard);
      const before = t.guard.read("IRISS");
      expect((await processCsddJob(j, t.deps)).outcome).toBe("failed");
      expect(t.order).toEqual([]);
      expect(t.result()[2]).not.toBe("");
      expect(t.guard.read("IRISS")).toEqual(before);
    }
  });

  it("login izdevās: jauna sesija, viens mēģinājums, konts atkal strādā", async () => {
    const t = setup(attempt("ok"));
    stop(t.guard);
    expect((await processCsddJob(job("login"), t.deps)).outcome).toBe("done");
    expect(t.order).toEqual(["lease", "fresh", "sync", "release"]);
    expect(t.guard.check("IRISS")).toMatchObject({ allowed: true, status: "ok" });
    expect(t.deps.api.plates).toHaveBeenCalledTimes(1);
  });

  it("login noraidīts: atkal apturēts; to pašu atļauju nevar lietot otrreiz pat tad, ja serveris to izsniegtu", async () => {
    const t = setup(attempt("rejected"));
    stop(t.guard);
    expect((await processCsddJob(job("login"), t.deps)).outcome).toBe("failed");
    expect(t.result()[2]).toContain("CSDD noraidīja pieslēgšanos");
    expect(t.guard.check("IRISS").status).toBe("stopped");
    expect(t.deps.api.plates).not.toHaveBeenCalled();

    const again = setup(attempt("ok"));
    expect(await processCsddJob(job("login"), again.deps)).toMatchObject({ outcome: "failed", error: "Šī atļauja jau ir izmantota." });
    expect(again.deps.runScript).not.toHaveBeenCalled();
    expect(again.guard.check("IRISS").status).toBe("stopped");
    // Jauns cilvēka spiediens = jauns id.
    expect((await processCsddJob(job("login", "csj_dddddddd44"), again.deps)).outcome).toBe("done");
  });

  it("neizmantota atļauja (lapa neatvērās) tiek atņemta un iepriekšējā apturēšana paliek tā pati", async () => {
    const t = setup(() => {
      throw new Error("step_timeout:sync");
    });
    stop(t.guard);
    const before = t.guard.read("IRISS");
    expect((await processCsddJob(job("login"), t.deps)).outcome).toBe("failed");
    expect(t.guard.read("IRISS")).toEqual(before);
    expect(t.order.at(-1)).toBe("release");
  });

  it("serviss avarē pēc atļaujas: nākamā palaišana to atņem", () => {
    const guard = guardOf();
    stop(guard);
    const before = guard.read("IRISS");
    const permits = createPermitStore(path.join(dir, "permits"));
    expect(permits.take("csj_eeeeeeee55", "IRISS", before)).toBe(true);
    guard.allowOnce("IRISS");
    revokeUnusedPermits({ permits, guard, log: () => {} });
    expect(guard.read("IRISS")).toEqual(before);
    expect(permits.open()).toEqual([]);
    // Cilvēka atļauja ar roku (csdd-login-ctl) netiek aiztikta.
    guard.allowOnce("IRISS");
    revokeUnusedPermits({ permits, guard, log: () => {} });
    expect(guard.check("IRISS").status).toBe("once");
  });
});
