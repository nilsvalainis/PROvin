/** 22.12: avārija, restarts vai servera kļūda ap «Saglabāt», poga «Pārtraukt» un paziņojums par apturētu CSDD kontu. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLedger } from "@/scripts/iriss-ttr/waybill-scripts-core.mjs";
import { ALERT_RETRY_MS, createAccountAlerts, processJob, recoverJobs } from "@/scripts/iriss-ttr/waybill-worker-core.mjs";

const DAY = Date.parse("2026-12-22T10:00:00Z");
const job = {
  id: "wbr_t1",
  action: "create_waybill",
  vehicle: { plate: "B193-7", brandModel: "VW GOLF", vin: "" },
  auto: { standard: true, plate: "B193-7", company: "iriss", ctx: "ctx1", flow: "new" },
  routeFrom: "Tukums, Rīgas iela",
  routeTo: "Tukuma CSDD",
  validHours: 12,
  createdAt: new Date(DAY).toISOString(),
  validUntil: new Date(DAY + 12 * 3_600_000).toISOString(),
};
const replaceJob = {
  ...job,
  replaceWaybillNo: "P02812",
  knownWaybills: ["P02812"],
  auto: { ...job.auto, replace: { waybillNo: "P02812" } },
};
const stopJob = {
  id: "wbr_s1",
  action: "stop_waybill",
  createdAt: job.createdAt,
  waybillNo: "P02812",
  vehicle: { plate: "B193-7", brandModel: "", vin: "" },
  auto: { standard: true, plate: "B193-7", company: "iriss", ctx: "ctx1", flow: "stop" },
};

type Body = { ok: boolean; outcome?: string; errorReason?: string; waybillNo?: string; pdfBase64?: string };
type Script = (step: string, input: Record<string, unknown>) => Promise<unknown>;

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "wb-rec-"));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

/** Serveris (Vercel): statuss mainās no claim un result; `down` - 500. */
function server() {
  const s = { status: "queued", pickedBy: "", down: false, results: [] as Body[] };
  return {
    s,
    api: {
      claim: vi.fn(async () => {
        s.status = "in_progress";
        s.pickedBy = "auto";
        return true;
      }),
      event: vi.fn(async (_id: string, _body: object) => s.status),
      status: vi.fn(async (): Promise<{ status: string; pickedBy: string } | null> => ({ status: s.status, pickedBy: s.pickedBy })),
      result: vi.fn(async (_id: string, body: Body) => {
        if (s.down) throw new Error("result_http_500");
        s.results.push(body);
        s.status = body.ok ? "issued" : "error";
      }),
      plates: vi.fn(async () => {}),
    },
  };
}
const readPdfBase64 = async () => "JVBERi0=";
const base = (srv: ReturnType<typeof server>, script: Script, journal = createLedger(dir)) => ({
  api: srv.api,
  journal,
  runScript: vi.fn(async (step: string, input: Record<string, unknown>) =>
    step === "sync" ? { ok: true, plates: {}, platesChecked: input.plates } : script(step, input),
  ),
  vpnLease: vi.fn(async () => {}),
  vpnRelease: vi.fn(async () => {}),
  readPdfBase64,
  now: () => DAY,
  log: vi.fn(),
  dryRun: false,
  replaceStopEnabled: true,
});
/** Jauns worker process pēc restarta: tikai disks un serveris, CSDD skriptu nav. */
const restart = (srv: ReturnType<typeof server>) => recoverJobs({ journal: createLedger(dir), api: srv.api, readPdfBase64, log: () => {} });
/** Worker avarē tieši šajā solī: solis nekad nebeidzas, process ir beigts. */
const crashed = () => new Promise<never>(() => {});
const runUntil = async (d: ReturnType<typeof base>, j: object, step: string) => {
  void processJob(j, d);
  await vi.waitFor(() => expect(d.runScript.mock.calls.some((c) => c[0] === step)).toBe(true));
};
const filled = { ok: true, fields: { plate: "B193-7", validHours: 12 } };

describe("avārija vai restarts starp Saglabāt un rezultāta nosūtīšanu", () => {
  it("Saglabāt nospiests, rezultāta nav -> nezināms ar norādi cilvēkam; CSDD nekas netiek atkārtots; ziņo vienreiz", async () => {
    const srv = server();
    const journal = createLedger(dir);
    const d = base(srv, async (step) => {
      if (step === "fill") return filled;
      journal.beginSave(job.id, { plate: "B193-7" });
      journal.markClicking(job.id);
      return crashed();
    });
    await runUntil(d, job, "save");
    expect(await restart(srv)).toBe(0);
    expect(srv.s.results).toEqual([expect.objectContaining({ ok: false, outcome: "unknown", errorReason: expect.stringMatching(/^NAV ZINĀMS.*Pārbaudi CSDD/) })]);
    await restart(srv);
    expect(srv.s.results).toHaveLength(1);
    // Darbs paliek aizslēgts: Saglabāt šim darbam vairs nav iespējams.
    expect(createLedger(dir).hasLock(job.id)).toBe(true);
  });

  it("Saglabāt izdevās, serveris atbild 500 -> pavadzīme nav «kļūda»; pēc restarta nosūta numuru un PDF", async () => {
    const srv = server();
    srv.s.down = true;
    const journal = createLedger(dir);
    const d = base(srv, async (step) => {
      if (step === "fill") return filled;
      journal.beginSave(job.id, { plate: "B193-7" });
      journal.markSaved(job.id, { waybillNo: "P02810", pdfPath: "pdf/x.pdf" });
      return { ok: true, waybillNo: "P02810", pdfPath: "pdf/x.pdf" };
    });
    expect((await processJob(job, d)).outcome).toBe("issued");
    expect(srv.s.results).toEqual([]);
    expect(await restart(srv)).toBe(1);
    srv.s.down = false;
    expect(await restart(srv)).toBe(0);
    expect(srv.s.results).toEqual([{ ok: true, waybillNo: "P02810", by: "auto", pdfBase64: "JVBERi0=" }]);
    expect(d.runScript.mock.calls.filter((c) => c[0] === "save")).toHaveLength(1);
  });

  it("numurs jau diskā, avārija PDF laikā; lietotājs tikmēr atcēla -> tomēr ziņo, ka pavadzīme CSDD ir", async () => {
    const srv = server();
    const journal = createLedger(dir);
    const d = base(srv, async (step) => {
      if (step === "fill") return filled;
      journal.beginSave(job.id, { plate: "B193-7" });
      journal.markSaved(job.id, { waybillNo: "P02810", pdfPath: "" });
      return crashed();
    });
    await runUntil(d, job, "save");
    srv.s.status = "cancelled";
    await restart(srv);
    expect(srv.s.results).toMatchObject([{ ok: true, waybillNo: "P02810" }]);
  });

  it("avārija pirms Saglabāt -> pierādīti nav; «Atkārtot» drīkst (lock noņemts)", async () => {
    const srv = server();
    const journal = createLedger(dir);
    const d = base(srv, async (step) => {
      if (step === "fill") return filled;
      journal.beginSave(job.id, { plate: "B193-7" });
      return crashed();
    });
    await runUntil(d, job, "save");
    await restart(srv);
    expect(srv.s.results).toMatchObject([{ ok: false, outcome: "not_created" }]);
    expect(createLedger(dir).hasLock(job.id)).toBe(false);
  });

  it("avārija pēc «Pārtraukt», pirms jaunās -> STEIDZAMI; avārija pašā «Pārtraukt» -> nezināms", async () => {
    for (const [done, outcome, text] of [
      [true, "stopped_not_created", /^STEIDZAMI: P02812 ir pārtraukta, jaunā NAV izveidota/],
      [false, "unknown", /^NAV ZINĀMS, vai P02812 ir pārtraukta/],
    ] as const) {
      fs.rmSync(dir, { recursive: true, force: true });
      const srv = server();
      const journal = createLedger(dir);
      const d = base(srv, crashed);
      d.runScript.mockImplementation(async (step: string, input: Record<string, unknown>) => {
        if (step === "sync") return { ok: true, plates: { "B193-7": [{ waybillNo: "P02812", validUntil: "", brandModel: "" }] }, platesChecked: input.plates };
        journal.writeStop(job.id, { waybillNo: "P02812", started: true, ...(done ? { done: true } : {}) });
        return crashed();
      });
      await runUntil(d, replaceJob, "stop");
      await restart(srv);
      expect(srv.s.results).toEqual([expect.objectContaining({ outcome, errorReason: expect.stringMatching(text) })]);
    }
  });

  it("darbu, ko tikmēr pabeidza cilvēks, ar kļūdu nepārraksta; dzēstu darbu aizmirst", async () => {
    for (const status of ["issued", "queued", "error", null]) {
      fs.rmSync(dir, { recursive: true, force: true });
      const srv = server();
      createLedger(dir).startJob(job.id, { plate: "B1937" });
      srv.api.status.mockResolvedValue(status ? { status, pickedBy: "aivars" } : null);
      expect(await restart(srv)).toBe(0);
      expect(srv.s.results).toEqual([]);
      expect(createLedger(dir).openJobs()).toEqual([]);
    }
  });
});

describe("poga «Pārtraukt» (stop_waybill)", () => {
  it("tikai stop.js ar tieši šo numuru, bez aizpildes un Saglabāt; tad sync", async () => {
    const srv = server();
    const d = base(srv, async () => ({ ok: true, waybillNo: "P02812" }));
    expect(await processJob(stopJob, d)).toEqual({ outcome: "stopped", waybillNo: "P02812" });
    expect(d.runScript.mock.calls.map((c) => c[0])).toEqual(["stop", "sync"]);
    expect(d.runScript.mock.calls[0][1]).toMatchObject({ replaceWaybillNo: "P02812", stopOnly: true, plate: "B193-7", ctx: "ctx1" });
    expect(srv.s.results).toMatchObject([{ ok: true, waybillNo: "P02812" }]);
  });

  it("nav pārtraukta / nav zināms - divi dažādi rezultāti", async () => {
    const no = server();
    await processJob(stopJob, base(no, async () => ({ ok: false, nothingStopped: true, error: "P02812 nav uz B193-7 - neko nepārtraucu" })));
    expect(no.s.results).toMatchObject([{ outcome: "not_created", errorReason: "P02812 NAV pārtraukta: P02812 nav uz B193-7 - neko nepārtraucu." }]);
    const lost = server();
    await processJob(stopJob, base(lost, async () => ({ ok: false, error: "P02812 pēc pārtraukšanas nav nolasāma" })));
    expect(lost.s.results).toMatchObject([{ outcome: "unknown", errorReason: expect.stringMatching(/^NAV ZINĀMS, vai P02812 ir pārtraukta\. Pārbaudi CSDD\./) }]);
  });

  it("B192-7, nederīgs numurs vai izslēgta pārtraukšana -> neņem", async () => {
    const cases: [object, boolean][] = [
      [{ ...stopJob, vehicle: { ...stopJob.vehicle, plate: "B192-7" }, auto: { ...stopJob.auto, plate: "B192-7" } }, true],
      [{ ...stopJob, waybillNo: "GDZ00310" }, true],
      [stopJob, false],
    ];
    for (const [j, replaceStopEnabled] of cases) {
      const srv = server();
      const d = { ...base(srv, async () => ({ ok: true })), replaceStopEnabled };
      expect((await processJob(j, d)).outcome).toBe("skipped");
      expect(srv.api.claim).not.toHaveBeenCalled();
    }
  });
});

describe("paziņojums par apturētu CSDD kontu", () => {
  const guard = (states: Record<string, { status: string; kind?: string; at?: string; pageText?: string }>) => ({
    check: (a: string) => ({ status: states[a].status }),
    read: (a: string) => states[a],
    begin: vi.fn(),
  });

  it("vienreiz uz apturēšanu; neizdevies ziņojums tiek atkārtots, pieslēgšanās - nekad; jauna apturēšana ziņo vēlreiz", async () => {
    const states = {
      IRISS: { status: "stopped", kind: "rejected", at: "2026-12-22T08:00:00.000Z", pageText: "Nepareiza parole" },
      DZA: { status: "ok" },
    };
    const g = guard(states);
    let now = DAY;
    const answers: (boolean | Error)[] = [new Error("500"), false, true];
    const post = vi.fn(async (_a: object) => {
      const a = answers.shift() ?? true;
      if (a instanceof Error) throw a;
      return a;
    });
    const tick = createAccountAlerts({ guard: g, post, log: () => {}, now: () => now });
    await tick();
    await tick();
    expect(post).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 5; i++) {
      now += ALERT_RETRY_MS;
      await tick();
    }
    expect(post).toHaveBeenCalledTimes(3);
    expect(post).toHaveBeenLastCalledWith({ account: "IRISS", kind: "rejected", at: "2026-12-22T08:00:00.000Z", text: "Nepareiza parole" });
    states.IRISS.at = "2026-12-23T08:00:00.000Z";
    await tick();
    expect(post).toHaveBeenCalledTimes(4);
    expect(g.begin).not.toHaveBeenCalled();
  });

  it("ar roku apturētu kontu neziņo", async () => {
    const post = vi.fn(async () => true);
    await createAccountAlerts({ guard: guard({ IRISS: { status: "stopped", kind: "manual", at: "x" }, DZA: { status: "blocked" } }), post, log: () => {} })();
    expect(post).not.toHaveBeenCalled();
  });
});
