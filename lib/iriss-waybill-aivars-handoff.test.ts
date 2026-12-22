/**
 * Automātikas neveiksme un darbi, ko tā neņem, nonāk pie cilvēka ar godīgu tekstu un paziņojumu (22.12; j47 laikā - pie Aivara).
 * Arī: CSDD konts apturēts -> Nilam vienreiz, ar atkārtojumu, ja nosūtīt neizdodas.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WaybillRequest, WaybillRequestsDoc } from "@/lib/iriss-waybill-requests";

const mem = vi.hoisted(() => ({
  doc: null as unknown,
  audits: [] as Array<{ action: string; target: string }>,
  pushes: [] as Array<{ userKey: string; title: string; body: string }>,
  pushOk: true,
  emails: [] as Array<{ subject: string; body: string }>,
  emailOk: false,
  live: true,
  control: null as unknown,
  entries: {} as Record<string, string>,
  after: [] as Array<() => unknown>,
}));

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => unknown) => {
    mem.after.push(fn);
  },
}));
vi.mock("@/lib/b2b-json-doc-store", () => ({
  createJsonDocStore: (opts: { dirName: string; parse: (raw: unknown) => unknown; empty: () => unknown }) => {
    const slot = opts.dirName === "iriss-ttr-control" ? "control" : "doc";
    return {
      read: async () => opts.parse(mem[slot] ?? opts.empty()),
      update: async (_key: string, fn: (doc: unknown) => Promise<{ value: unknown; next?: unknown }>) => {
        const decision = await fn(opts.parse(mem[slot] ?? opts.empty()));
        if (decision.next !== undefined) mem[slot] = JSON.parse(JSON.stringify(decision.next));
        return decision.value;
      },
    };
  },
}));
vi.mock("@/lib/staff-store", () => ({
  appendStaffAudit: async (entry: { action: string; target: string }) => {
    mem.audits.push({ action: entry.action, target: entry.target });
  },
}));
vi.mock("@/lib/admin-push", () => ({
  sendAdminPush: async (msg: { title: string; body: string }, userKey: string) => {
    if (!mem.pushOk) return { sent: 0, removed: 0 };
    mem.pushes.push({ userKey, title: msg.title, body: msg.body });
    return { sent: 1, removed: 0 };
  },
}));
vi.mock("@/lib/email/send-transactional", () => ({
  sendAdminAlertEmail: async (m: { subject: string; body: string }) => {
    if (mem.emailOk) mem.emails.push(m);
    return mem.emailOk;
  },
}));
vi.mock("@/lib/notify", () => ({ getAdminOrderNotifyEmail: () => "admin@example.test" }));
vi.mock("@/lib/cron-notify-dedupe-store", () => ({
  isCronNotifyStoreDurable: () => true,
  readCronNotifyEntries: async () => ({ ...mem.entries }),
  writeCronNotifyEntries: async (_s: string, e: Record<string, string>) => {
    mem.entries = e;
  },
  pruneCronNotifyEntries: (e: Record<string, string>) => ({ ...e }),
}));
vi.mock("@/lib/iriss-waybill-auto-server", async () => {
  const { classifyWaybillForAuto } = await import("@/lib/iriss-waybill-auto");
  return {
    waybillAutoContext: async () => {
      const c = (r: WaybillRequest) => classifyWaybillForAuto(r, { plateBusyNow: false, replaceEnabled: true });
      return {
        mode: mem.live ? "live" : "test",
        isStandard: (r: WaybillRequest) => c(r).standard,
        reasonFor: (r: WaybillRequest) => {
          const x = c(r);
          return x.standard ? "" : x.reason;
        },
      };
    },
  };
});
vi.mock("@/lib/iriss-aivars-api-token", () => ({
  irissAivarsApiTokenConfigured: () => true,
  verifyIrissAivarsApiToken: (h: string | null) => h === "Bearer test-token-123456",
}));
vi.mock("@/lib/iriss-pavadzimes-store", () => ({ uploadIrissPavadzime: vi.fn() }));
vi.mock("@/lib/iriss-waybill-dropbox", () => ({ ensureWaybillRequestInDropbox: vi.fn() }));

const { POST: resultPost } = await import("@/app/api/iriss/aivars/waybill-requests/[id]/result/route");
const { POST: ttrPost } = await import("@/app/api/iriss/aivars/ttr/route");
const { wakeAivars } = await import("@/lib/iriss-aivars-wake");
const { runWaybillReminders } = await import("@/lib/iriss-waybill-reminders");
const { listPendingWaybillRequests, readWaybillRequestsDoc, retryWaybillRequest } = await import("@/lib/iriss-waybill-requests-store");
const { autoFailureOutcome, waybillAivarsReply } = await import("@/lib/iriss-waybill-requests");

const now = new Date().toISOString();
const future = new Date(Date.now() + 48 * 3_600_000).toISOString();

const sample = (over: Partial<WaybillRequest>): WaybillRequest => ({
  id: "wbr_a1",
  createdBy: "usr_1",
  createdByName: "Andris",
  createdAt: now,
  updatedAt: now,
  vehicle: { brandModel: "MB E350", vin: "", plate: "B7627", orderId: "" },
  routeFrom: "Tukums, Rīgas iela",
  routeTo: "Tukuma CSDD",
  validDays: 2,
  validHours: 48,
  validFrom: now,
  validUntil: future,
  noteUntrusted: "",
  status: "in_progress",
  waybillNo: "",
  pdfUrl: "",
  errorReason: "",
  lastReplyText: "",
  attempts: 1,
  pickedBy: "auto",
  pickedAt: now,
  plateBusyAtCreate: false,
  autoDisabled: false,
  tradeAct: false,
  representative: "",
  stage: "saving",
  stageAt: now,
  dropboxPath: "",
  dropboxError: "",
  dropboxAt: "",
  ...over,
});

function seed(requests: WaybillRequest[]) {
  const doc: WaybillRequestsDoc = { version: 1, updatedAt: now, requests, events: [] };
  mem.doc = JSON.parse(JSON.stringify(doc));
  mem.audits = [];
  mem.pushes = [];
  mem.emails = [];
  mem.pushOk = true;
  mem.emailOk = false;
  mem.live = true;
  mem.control = null;
  mem.entries = {};
  mem.after = [];
}

async function postResult(id: string, body: Record<string, unknown>) {
  const res = await resultPost(
    new Request(`https://x/api/iriss/aivars/waybill-requests/${id}/result`, {
      method: "POST",
      headers: { authorization: "Bearer test-token-123456", "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
  for (const fn of mem.after.splice(0)) await fn();
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

const only = async () => (await readWaybillRequestsDoc()).requests[0]!;
const actor = { actorId: "usr_1", actorName: "Toms" };
beforeEach(() => seed([]));

describe("automātikas rezultāts -> godīgs statuss, nekas nepazūd rindā", () => {
  it("pierādīti nav: «Kļūda» ar iemeslu, ziņa pieprasītājam; «Atkārtot» to atkal dod automātikai ar svaigu derīgumu", async () => {
    seed([sample({ validHours: 12, validUntil: now })]);
    const errorReason = "Pavadzīme NAV izveidota: modelis nav atrasts: SUMMUM. Vecā P02812 paliek spēkā.";
    const { json } = await postResult("wbr_a1", { ok: false, by: "auto", outcome: "not_created", errorReason });
    expect(json).toMatchObject({ ok: true, status: "error", errorReason });
    expect(await listPendingWaybillRequests()).toEqual([]);
    expect(mem.pushes).toEqual([expect.objectContaining({ userKey: "staff:usr_1", title: "Pavadzīme nav izdota" })]);
    const again = await retryWaybillRequest({ id: "wbr_a1", ...actor });
    expect(again).toMatchObject({ status: "queued", autoDisabled: false, attempts: 2, errorReason: "" });
    expect(Date.parse(again!.validUntil)).toBeGreaterThan(Date.now() + 11 * 3_600_000);
    // Automātika to ņems - cilvēkam papildu ziņa nav vajadzīga.
    expect(await wakeAivars("wbr_a1")).toEqual({ ok: true, notified: false });
  });

  it("nezināms: ziņa pieprasītājam un Nilam; atkārtot nevar ne lietotājs, ne automātika", async () => {
    seed([sample({})]);
    const errorReason = "NAV ZINĀMS, vai pavadzīme ir izveidota. Pārbaudi CSDD, vai numuram B762-7 ir derīga pavadzīme.";
    await postResult("wbr_a1", { ok: false, by: "auto", outcome: "unknown", errorReason });
    expect(await only()).toMatchObject({ status: "error", handoffCheckCsdd: true, errorReason });
    expect(mem.pushes.map((p) => [p.userKey, p.title])).toEqual([["staff:usr_1", "Pārbaudi pavadzīmi"], ["admin", "Pārbaudi pavadzīmi"]]);
    expect(await retryWaybillRequest({ id: "wbr_a1", ...actor })).toBeNull();
    expect((await only()).status).toBe("error");
  });

  it("vecā pārtraukta, jaunās nav: STEIDZAMI abiem; «Atkārtot» ir parasta jauna (veco vairs nemeklē)", async () => {
    seed([sample({ plateBusyAtCreate: true, replaceWaybillNo: "P02812" })]);
    await postResult("wbr_a1", {
      ok: false,
      by: "auto",
      outcome: "stopped_not_created",
      errorReason: "STEIDZAMI: P02812 ir pārtraukta, jaunā NAV izveidota - numuram B762-7 šobrīd nav derīgas pavadzīmes.",
    });
    expect(mem.pushes.map((p) => [p.userKey, p.title])).toEqual([
      ["staff:usr_1", "STEIDZAMI: auto bez pavadzīmes"],
      ["admin", "STEIDZAMI: auto bez pavadzīmes"],
    ]);
    expect(await retryWaybillRequest({ id: "wbr_a1", ...actor })).toMatchObject({ status: "queued", plateBusyAtCreate: false, replaceWaybillNo: "" });
  });

  it("vecs worker bez outcome: «nav» tikai, ja tā rakstīts", () => {
    expect(autoFailureOutcome(undefined, "Automātika: x. Pavadzīme NAV izveidota.")).toBe("not_created");
    expect(autoFailureOutcome(undefined, "Numurs B193-7 CSDD aizņemts (P1).")).toBe("not_created");
    expect(autoFailureOutcome(undefined, "timeout")).toBe("unknown");
    expect(autoFailureOutcome("cits", "")).toBe("unknown");
  });

  it("novēlota automātikas kļūda nepārraksta izdotu vai atceltu; izdota pēc atcelšanas tiek ierakstīta", async () => {
    for (const status of ["issued", "cancelled"] as const) {
      seed([sample({ status, waybillNo: status === "issued" ? "P02900" : "" })]);
      expect((await postResult("wbr_a1", { ok: false, by: "auto", outcome: "unknown", errorReason: "x" })).json).toMatchObject({ status });
    }
    expect((await postResult("wbr_a1", { ok: true, by: "auto", waybillNo: "P02901" })).json).toMatchObject({ status: "issued", waybillNo: "P02901" });
  });

  it("«Pārtraukt» rezultāts nezināms -> ziņa saka par pārtraukšanu, ne izrakstīšanu", async () => {
    seed([sample({ kind: "stop", stopWaybillNo: "P02812" })]);
    await postResult("wbr_a1", { ok: false, by: "auto", outcome: "unknown", errorReason: "NAV ZINĀMS, vai P02812 ir pārtraukta. Pārbaudi CSDD." });
    expect(mem.pushes[0]).toMatchObject({ title: "Pārbaudi pavadzīmi", body: expect.stringContaining("vai P02812 ir pārtraukta") });
  });
});

describe("ko automātika neņem -> «Vajag cilvēku» un paziņojums, ne kluss Gaida", () => {
  const queued = (over: Partial<WaybillRequest> = {}) => sample({ status: "queued", pickedBy: "", pickedAt: "", stage: "", stageAt: "", ...over });
  const b192 = { brandModel: "MB E350", vin: "", plate: "B192-7", orderId: "" };

  it("B192-7: teksts, statuss un ziņa pieprasītājam + Nilam; cron to pašu vairs nesūta", async () => {
    seed([queued({ vehicle: b192, createdAt: new Date(Date.now() - 5 * 60_000).toISOString() })]);
    expect(await wakeAivars("wbr_a1")).toEqual({ ok: true, notified: true });
    expect(mem.pushes.map((p) => p.userKey)).toEqual(["staff:usr_1", "admin"]);
    expect(mem.pushes[0]).toMatchObject({ title: "Pavadzīme jāizraksta ar roku", body: expect.stringContaining("B192 - tikai ar roku") });
    const r = await only();
    expect(waybillAivarsReply(r, [], Date.now(), { mode: "live", isStandard: () => false, reasonFor: () => "B192 - tikai ar roku" })).toMatchObject({
      statusLabel: "Vajag cilvēku",
      text: expect.stringContaining("Jāizdara cilvēkam CSDD"),
    });
    await runWaybillReminders();
    expect(mem.pushes).toHaveLength(2);
  });

  it("«Pārtraukt» automātika izpilda pati; ja tā nestrādā - paziņo ar pavadzīmes numuru", async () => {
    seed([queued({ kind: "stop", stopWaybillNo: "P02812" })]);
    expect(await wakeAivars("wbr_a1")).toEqual({ ok: true, notified: false });
    mem.live = false;
    expect(await wakeAivars("wbr_a1")).toEqual({ ok: true, notified: true });
    expect(mem.pushes[0]).toMatchObject({ title: "Pavadzīme jāpārtrauc ar roku", body: expect.stringMatching(/^P02812 · B762-7: .*automātika nestrādā/) });
  });

  it("nevienas ierīces -> e-pasts Nilam; ja arī tas neizdodas, cron mēģina vēlreiz", async () => {
    seed([queued({ vehicle: b192, createdAt: new Date(Date.now() - 5 * 60_000).toISOString() })]);
    mem.pushOk = false;
    expect(await wakeAivars("wbr_a1")).toEqual({ ok: false, reason: "not_sent" });
    await runWaybillReminders();
    expect(mem.emails).toEqual([]);
    mem.emailOk = true;
    await runWaybillReminders();
    await runWaybillReminders();
    expect(mem.emails).toEqual([expect.objectContaining({ subject: "IRISS: Pavadzīme jāizraksta ar roku" })]);
  });
});

describe("CSDD konts apturēts -> Nilam", () => {
  const stopped = { account: "IRISS", kind: "rejected", at: "2026-12-22T08:00:00.000Z", text: "Nepareizs lietotājs\nvai parole" };
  const post = async (alert: unknown) => {
    const res = await ttrPost(
      new Request("https://x/api/iriss/aivars/ttr", {
        method: "POST",
        headers: { authorization: "Bearer test-token-123456", "content-type": "application/json" },
        body: JSON.stringify({ csddAccountStopped: alert }),
      }),
    );
    return { status: res.status, json: (await res.json()) as { notified?: boolean } };
  };

  it("vienreiz uz apturēšanu: konts, CSDD teksts un ko darīt; tikai Nilam; jauna apturēšana - jauna ziņa", async () => {
    mem.emailOk = true;
    expect((await post(stopped)).json.notified).toBe(true);
    expect((await post(stopped)).json.notified).toBe(true);
    expect(mem.pushes).toEqual([{ userKey: "admin", title: "CSDD konts apturēts: SIA ĪRISS", body: expect.stringMatching(/noraidīja pieslēgšanos: «Nepareizs lietotājs vai parole».*Pieslēdzies CSDD pats/) }]);
    expect(mem.emails).toHaveLength(1);
    await post({ ...stopped, at: "2026-12-23T08:00:00.000Z" });
    await post({ ...stopped, account: "DZA" });
    expect(mem.pushes).toHaveLength(3);
  });

  it("nosūtīt neizdevās -> notified:false, worker vai cron atkārto; VPN stāvokļa ziņojums to neizdzēš", async () => {
    mem.pushOk = false;
    expect((await post(stopped)).json.notified).toBe(false);
    await ttrPost(
      new Request("https://x/", { method: "POST", headers: { authorization: "Bearer test-token-123456" }, body: JSON.stringify({ vpn: "down" }) }),
    );
    mem.pushOk = true;
    await runWaybillReminders();
    await runWaybillReminders();
    expect(mem.pushes.filter((p) => p.title.startsWith("CSDD konts"))).toHaveLength(1);
    expect((await post(stopped)).json.notified).toBe(true);
    expect(mem.pushes).toHaveLength(1);
  });

  it("nezināms konts vai nederīgs laiks -> 400, nekas netiek sūtīts", async () => {
    expect((await post({ ...stopped, account: "CITS" })).status).toBe(400);
    expect((await post({ ...stopped, at: "rīt" })).status).toBe(400);
    expect(mem.pushes).toEqual([]);
  });
});
