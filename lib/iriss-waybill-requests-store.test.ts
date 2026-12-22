import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WaybillRequest, WaybillRequestsDoc } from "@/lib/iriss-waybill-requests";

/** Atmiņas krātuve tā paša līguma (read/update) vietā, lai pārbaudītu atcelšanu zem slēdzenes. */
const mem = vi.hoisted(() => ({ doc: null as unknown, audits: [] as Array<{ action: string; target: string }> }));

vi.mock("@/lib/b2b-json-doc-store", () => ({
  createJsonDocStore: (opts: { parse: (raw: unknown) => unknown; empty: () => unknown }) => ({
    read: async () => opts.parse(mem.doc ?? opts.empty()),
    update: async (_key: string, fn: (doc: unknown) => Promise<{ value: unknown; next?: unknown }>) => {
      const decision = await fn(opts.parse(mem.doc ?? opts.empty()));
      if (decision.next !== undefined) mem.doc = JSON.parse(JSON.stringify(decision.next));
      return decision.value;
    },
  }),
}));
vi.mock("@/lib/staff-store", () => ({
  appendStaffAudit: async (entry: { action: string; target: string }) => {
    mem.audits.push({ action: entry.action, target: entry.target });
  },
}));
vi.mock("@/lib/admin-push", () => ({ sendAdminPush: vi.fn(async () => ({ sent: 0, removed: 0 })) }));
const saveCsddPlatesReport = vi.fn(async () => ({ version: 1 as const, updatedAt: "", plates: [] }));
vi.mock("@/lib/iriss-waybill-csdd-plates-store", () => ({ saveCsddPlatesReport }));

const {
  cancelWaybillRequest,
  claimWaybillRequest,
  appendWaybillRequestEvent,
  completeWaybillRequest,
  queueWaybillStop,
  readWaybillRequestsDoc,
  listPendingWaybillRequests,
  createWaybillRequest,
  retryWaybillRequest,
  findWaybillByClientRequestId,
  replaceBusyWaybillRequest,
} = await import("@/lib/iriss-waybill-requests-store");

const future = new Date(Date.now() + 3_600_000).toISOString();
const now = new Date().toISOString();

const sample = (over: Partial<WaybillRequest>): WaybillRequest => ({
  id: "wbr_a1",
  createdBy: "usr_1",
  createdByName: "Nils",
  createdAt: now,
  updatedAt: now,
  vehicle: { brandModel: "PEUGEOT 5008", vin: "VF30ARHHAAS201388", plate: "B193-7", orderId: "" },
  routeFrom: "",
  routeTo: "",
  validDays: 1,
  validHours: 1,
  validFrom: now,
  validUntil: future,
  noteUntrusted: "",
  status: "queued",
  waybillNo: "",
  pdfUrl: "",
  errorReason: "",
  lastReplyText: "",
  attempts: 1,
  pickedBy: "",
  pickedAt: "",
  plateBusyAtCreate: false,
  autoDisabled: false,
  tradeAct: true,
  representative: "Nils Valainis",
  stage: "",
  stageAt: "",
  dropboxPath: "",
  dropboxError: "",
  dropboxAt: "",
  ...over,
});

function seed(requests: WaybillRequest[]) {
  const doc: WaybillRequestsDoc = { version: 1, updatedAt: now, requests, events: [] };
  mem.doc = JSON.parse(JSON.stringify(doc));
  mem.audits = [];
}

const actor = { actorId: "usr_1", actorName: "Nils" };

describe("cancelWaybillRequest (Atcelt)", () => {
  beforeEach(() => seed([]));

  it("cancels only a pending, unclaimed request: status cancelled, event + audit, leaves the queue", async () => {
    seed([sample({ id: "wbr_q" })]);
    const res = await cancelWaybillRequest({ id: "wbr_q", ...actor });
    expect(res).toMatchObject({ ok: true, request: { id: "wbr_q", status: "cancelled" } });
    const doc = await readWaybillRequestsDoc();
    expect(doc.requests[0]?.status).toBe("cancelled");
    expect(doc.events.map((e) => e.kind)).toEqual(["cancelled"]);
    expect(mem.audits).toEqual([{ action: "waybill_cancelled", target: "wbr_q" }]);
    expect(await listPendingWaybillRequests()).toEqual([]);
    // Atceltu vairs nevar paņemt ne Aivars, ne automātika.
    expect(await claimWaybillRequest("wbr_q")).toBeNull();
    expect(await claimWaybillRequest("wbr_q", "auto")).toBeNull();
  });

  it("07.11 (B762): cancels also a job already at the automation or at Aivars, with an honest text", async () => {
    seed([
      sample({ id: "wbr_work", status: "in_progress", pickedBy: "auto", pickedAt: now }),
      sample({ id: "wbr_aiv", status: "in_progress", pickedBy: "aivars", pickedAt: now, vehicle: { brandModel: "VW ARTEON", vin: "", plate: "B762-7", orderId: "" } }),
    ]);
    for (const id of ["wbr_work", "wbr_aiv"]) {
      const res = await cancelWaybillRequest({ id, ...actor });
      expect(res).toMatchObject({ ok: true, request: { id, status: "cancelled" } });
      if (res.ok) expect(res.request.lastReplyText).toContain("Ja CSDD pavadzīme jau saglabāta, tā parādīsies kā Izdota");
    }
    // Atcelto vairs neņem ne automātika, ne Aivars (arī ne "savu" claim).
    expect(await claimWaybillRequest("wbr_aiv")).toBeNull();
    expect(await claimWaybillRequest("wbr_work", "auto")).toBeNull();
    expect(await listPendingWaybillRequests()).toEqual([]);
  });

  it("refuses (409) issued, failed or already cancelled - and changes nothing", async () => {
    const rows = [
      sample({ id: "wbr_issued", status: "issued", waybillNo: "P02811", pdfUrl: "/x.pdf" }),
      sample({ id: "wbr_err", status: "error" }),
      sample({ id: "wbr_cx", status: "cancelled" }),
    ];
    seed(rows);
    const before = JSON.stringify(mem.doc);
    for (const row of rows) {
      expect(await cancelWaybillRequest({ id: row.id, ...actor })).toEqual({
        ok: false,
        reason: row.status === "cancelled" ? "already_cancelled" : "not_pending",
      });
    }
    expect(await cancelWaybillRequest({ id: "wbr_nav", ...actor })).toEqual({ ok: false, reason: "not_found" });
    expect(JSON.stringify(mem.doc)).toBe(before);
    expect(mem.audits).toEqual([]);
  });

  it("race: once issued, a late cancel loses", async () => {
    seed([sample({ id: "wbr_r" })]);
    expect(await claimWaybillRequest("wbr_r", "auto")).toMatchObject({ status: "in_progress", stage: "claimed" });
    await completeWaybillRequest({ id: "wbr_r", ok: true, waybillNo: "P02900", by: "auto" });
    expect(await cancelWaybillRequest({ id: "wbr_r", ...actor })).toEqual({ ok: false, reason: "not_pending" });
  });

  it("a late worker event never revives a cancelled request; a real issued result is still recorded", async () => {
    seed([sample({ id: "wbr_l", status: "cancelled" })]);
    expect(await appendWaybillRequestEvent({ id: "wbr_l", kind: "in_progress", by: "aivars" })).toMatchObject({ status: "cancelled" });
    expect(await appendWaybillRequestEvent({ id: "wbr_l", kind: "issued", waybillNo: "P02812", by: "aivars" })).toMatchObject({
      status: "issued",
      waybillNo: "P02812",
    });
  });
});

describe("worker stages and expiry", () => {
  it("stage events are stored while in progress and cleared on the result", async () => {
    seed([sample({ id: "wbr_s" })]);
    await claimWaybillRequest("wbr_s", "auto");
    expect(await appendWaybillRequestEvent({ id: "wbr_s", kind: "message", stage: "filling", by: "auto" })).toMatchObject({
      status: "in_progress",
      stage: "filling",
    });
    expect(await appendWaybillRequestEvent({ id: "wbr_s", kind: "issued", waybillNo: "P1", by: "auto" })).toMatchObject({
      status: "issued",
      stage: "",
    });
  });

  it("19.11: stage notikumi bez teksta notikumu sarakstā tukšus ierakstus neliek (arī pēc atcelšanas)", async () => {
    seed([sample({ id: "wbr_e" })]);
    await claimWaybillRequest("wbr_e", "auto");
    const before = (await readWaybillRequestsDoc()).events.length;
    for (const stage of ["vpn", "checking", "filling"] as const) {
      await appendWaybillRequestEvent({ id: "wbr_e", kind: "message", stage, by: "auto" });
    }
    await appendWaybillRequestEvent({ id: "wbr_e", kind: "message", text: "   ", by: "auto" });
    expect((await readWaybillRequestsDoc()).events.length).toBe(before);
    expect((await readWaybillRequestsDoc()).requests[0]?.stage).toBe("filling");
    await cancelWaybillRequest({ id: "wbr_e", ...actor });
    const afterCancel = (await readWaybillRequestsDoc()).events.length;
    expect(await appendWaybillRequestEvent({ id: "wbr_e", kind: "message", stage: "saving", by: "auto" })).toMatchObject({ status: "cancelled" });
    expect((await readWaybillRequestsDoc()).events.length).toBe(afterCancel);
    // Ziņa ar tekstu paliek («Atcelts. Pavadzīme NAV izveidota.»).
    await appendWaybillRequestEvent({ id: "wbr_e", kind: "message", text: "Atcelts. Pavadzīme NAV izveidota.", by: "auto" });
    const last = (await readWaybillRequestsDoc()).events.at(-1);
    expect(last).toMatchObject({ kind: "message", text: "Atcelts. Pavadzīme NAV izveidota." });
  });

  it("a pending request whose validity already ended is not offered to Aivars or the worker", async () => {
    seed([sample({ id: "wbr_old", validUntil: new Date(Date.now() - 60_000).toISOString() }), sample({ id: "wbr_ok" })]);
    expect((await listPendingWaybillRequests()).map((r) => r.id)).toEqual(["wbr_ok"]);
    expect(await claimWaybillRequest("wbr_old", "auto")).toBeNull();
  });
});

describe("completeWaybillRequest (j57: CSDD laiki un momentuzņēmums uzreiz)", () => {
  beforeEach(() => {
    seed([]);
    saveCsddPlatesReport.mockClear();
  });

  it("ar CSDD validFrom/validUntil pārraksta pieprasījuma brīdī aprēķinātos laikus", async () => {
    seed([sample({ id: "wbr_csdd", vehicle: { brandModel: "MB VIANO", vin: "V1", plate: "B192-7", orderId: "" } })]);
    const csddFrom = "2026-10-24T17:49:00.000Z";
    const csddUntil = "2026-10-26T18:49:00.000Z";
    const result = await completeWaybillRequest({
      id: "wbr_csdd",
      ok: true,
      waybillNo: "P00746",
      validFrom: csddFrom,
      validUntil: csddUntil,
    });
    expect(result).toMatchObject({ status: "issued", validFrom: csddFrom, validUntil: csddUntil });
  });

  it("bez CSDD laikiem (nav zināmi) patur pieprasījuma brīdī aprēķinātos", async () => {
    seed([sample({ id: "wbr_keep" })]);
    const before = (await readWaybillRequestsDoc()).requests[0];
    const result = await completeWaybillRequest({ id: "wbr_keep", ok: true, waybillNo: "P9" });
    expect(result).toMatchObject({ validFrom: before?.validFrom, validUntil: before?.validUntil });
  });

  it("neveiksmes gadījumā CSDD laikus nepiemēro un momentuzņēmumu neatjauno", async () => {
    seed([sample({ id: "wbr_err" })]);
    await completeWaybillRequest({ id: "wbr_err", ok: false, errorReason: "kļūda", validFrom: "2026-10-24T17:49:00.000Z" });
    const after = (await readWaybillRequestsDoc()).requests[0];
    expect(after?.status).toBe("error");
    expect(after?.validFrom).toBe(now);
    expect(saveCsddPlatesReport).not.toHaveBeenCalled();
  });

  it("izdodot uzreiz atjauno CSDD numura momentuzņēmumu (nevis gaida sync.js)", async () => {
    seed([sample({ id: "wbr_snap", vehicle: { brandModel: "MB VIANO", vin: "V1", plate: "B192-7", orderId: "" } })]);
    await completeWaybillRequest({
      id: "wbr_snap",
      ok: true,
      waybillNo: "P00746",
      validFrom: "2026-10-24T17:49:00.000Z",
      validUntil: "2026-10-26T18:49:00.000Z",
    });
    expect(saveCsddPlatesReport).toHaveBeenCalledTimes(1);
    expect(saveCsddPlatesReport).toHaveBeenCalledWith([
      expect.objectContaining({
        plate: "B192-7",
        ok: true,
        active: [{ waybillNo: "P00746", validUntil: "2026-10-26T18:49:00.000Z", brandModel: "MB VIANO" }],
      }),
    ]);
  });
});

describe("readWaybillRequestsDoc legacy time fix (j57: P00746)", () => {
  beforeEach(() => seed([]));

  it("labo TIKAI P00746 izdotās pavadzīmes laikus uz CSDD piešķirtajiem", async () => {
    seed([
      sample({
        id: "wbr_p746",
        status: "issued",
        waybillNo: "P00746",
        vehicle: { brandModel: "MB VIANO", vin: "V1", plate: "B192-7", orderId: "" },
        validFrom: now,
        validUntil: "2026-10-26T16:10:00.000Z",
      }),
      sample({ id: "wbr_other", status: "issued", waybillNo: "P00747", validFrom: now, validUntil: future }),
    ]);
    const doc = await readWaybillRequestsDoc();
    const fixed = doc.requests.find((r) => r.id === "wbr_p746");
    expect(fixed).toMatchObject({ validFrom: "2026-10-24T17:49:00.000Z", validUntil: "2026-10-26T18:49:00.000Z" });
    const other = doc.requests.find((r) => r.id === "wbr_other");
    expect(other).toMatchObject({ validFrom: now, validUntil: future });
  });

  it("neko nemaina uzglabātajos datos - tas ir tikai lasīšanas brīža labojums", async () => {
    seed([
      sample({
        id: "wbr_p746",
        status: "issued",
        waybillNo: "P00746",
        validFrom: now,
        validUntil: "2026-10-26T16:10:00.000Z",
      }),
    ]);
    const before = JSON.stringify(mem.doc);
    await readWaybillRequestsDoc();
    expect(JSON.stringify(mem.doc)).toBe(before);
  });
});

describe("queueWaybillStop (Pārtraukt)", () => {
  beforeEach(() => seed([]));

  it("queues one stop job for the worker and reuses it on a second POST", async () => {
    const first = await queueWaybillStop({
      createdBy: "usr_1",
      createdByName: "Nils",
      waybillNo: "P02819",
      plate: "B193-7",
      brandModel: "VW Golf",
      validUntil: future,
    });
    expect(first).toMatchObject({ ok: true, alreadyQueued: false, request: { kind: "stop", stopWaybillNo: "P02819", autoDisabled: false } });
    const second = await queueWaybillStop({
      createdBy: "usr_1",
      createdByName: "Nils",
      waybillNo: "P02819",
      plate: "B193-7",
      brandModel: "VW Golf",
      validUntil: future,
    });
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(second.alreadyQueued).toBe(true);
    expect(second.request.id).toBe(first.request.id);
    expect((await readWaybillRequestsDoc()).requests.filter((r) => r.kind === "stop")).toHaveLength(1);
    expect(mem.audits).toEqual([{ action: "waybill_requested", target: first.request.id }]);
  });

  it("does not queue a stop while another request holds the plate", async () => {
    seed([sample({ id: "wbr_create", status: "queued" })]);
    const res = await queueWaybillStop({
      createdBy: "usr_1",
      createdByName: "Nils",
      waybillNo: "P02819",
      plate: "B193-7",
      brandModel: "VW Golf",
      validUntil: future,
    });
    expect(res).toMatchObject({ ok: false, reason: "pending", pending: { id: "wbr_create" } });
  });

  it("on success clears the CSDD snapshot instead of keeping the stopped waybill active", async () => {
    seed([
      sample({
        id: "wbr_stop",
        kind: "stop",
        stopWaybillNo: "P02819",
        status: "in_progress",
        pickedBy: "aivars",
        pickedAt: now,
      }),
    ]);
    const done = await completeWaybillRequest({ id: "wbr_stop", ok: true, waybillNo: "P02819", by: "aivars" });
    expect(done).toMatchObject({ status: "issued", lastReplyText: "Pārtraukta CSDD. P02819" });
    expect(saveCsddPlatesReport).toHaveBeenCalledWith([
      expect.objectContaining({ plate: "B193-7", ok: true, active: [] }),
    ]);
  });
});

describe("07.11 (B762): idempotence and stuck jobs", () => {
  const payload = {
    vin: "",
    plate: "B7627",
    brandModel: "VW ARTEON",
    orderId: "",
    routeFrom: "Tukums, Rīgas iela",
    routeTo: "Tukuma CSDD",
    validDays: 1,
    validHours: 12,
    validFrom: now,
    validUntil: future,
    noteUntrusted: "",
    tradeAct: false,
    representative: "",
  };

  it("the same submit key twice returns the same request (no second job, no 409)", async () => {
    seed([]);
    const a = await createWaybillRequest({ createdBy: "usr_1", createdByName: "Nils", payload, clientRequestId: "wbk_abcdef123456" });
    const b = await createWaybillRequest({ createdBy: "usr_1", createdByName: "Nils", payload, clientRequestId: "wbk_abcdef123456" });
    expect(b.id).toBe(a.id);
    const doc = await readWaybillRequestsDoc();
    expect(doc.requests).toHaveLength(1);
    expect(mem.audits.filter((x) => x.action === "waybill_requested")).toHaveLength(1);
    // Cits lietotājs ar to pašu atslēgu nesaņem svešu pieprasījumu (bet numurs ir aizņemts ar gaidošo -> kļūda).
    expect(findWaybillByClientRequestId(doc.requests, "usr_2", "wbk_abcdef123456", "B7627")).toBeNull();
    await expect(createWaybillRequest({ createdBy: "usr_2", createdByName: "Toms", payload, clientRequestId: "wbk_abcdef123456" })).rejects.toThrow(
      "waybill_pending_same_plate",
    );
  });

  it("Aivars claiming his own job again gets the job (200), not 409; others still cannot", async () => {
    seed([sample({ id: "wbr_c" })]);
    const first = await claimWaybillRequest("wbr_c");
    expect(first).toMatchObject({ status: "in_progress", pickedBy: "aivars" });
    const events = (await readWaybillRequestsDoc()).events.length;
    expect(await claimWaybillRequest("wbr_c")).toMatchObject({ id: "wbr_c", status: "in_progress" });
    expect((await readWaybillRequestsDoc()).events.length).toBe(events);
    expect(await claimWaybillRequest("wbr_c", "auto")).toBeNull();
  });

  it("the same result twice records one event and one waybill", async () => {
    seed([sample({ id: "wbr_d", status: "in_progress", pickedBy: "aivars", pickedAt: now })]);
    await completeWaybillRequest({ id: "wbr_d", ok: true, waybillNo: "P02876" });
    const n = (await readWaybillRequestsDoc()).events.length;
    expect(await completeWaybillRequest({ id: "wbr_d", ok: true, waybillNo: "P02876" })).toMatchObject({ status: "issued", waybillNo: "P02876" });
    expect((await readWaybillRequestsDoc()).events.length).toBe(n);
  });

  it("a job with no news for > 5 min can be retried: a human checks CSDD first", async () => {
    const old = new Date(Date.now() - 7 * 60_000).toISOString();
    seed([
      sample({ id: "wbr_quiet", createdAt: old, status: "in_progress", pickedBy: "auto", pickedAt: old, updatedAt: old, stage: "filling", stageAt: old }),
      sample({ id: "wbr_fresh", status: "in_progress", pickedBy: "aivars", pickedAt: now, updatedAt: now }),
    ]);
    const res = await retryWaybillRequest({ id: "wbr_quiet", ...actor });
    expect(res).toMatchObject({ status: "queued", pickedBy: "", autoDisabled: true, handoffCheckCsdd: true });
    expect(res?.lastReplyText).toContain("Vispirms jāpārbauda CSDD");
    // Svaigu darbu (ziņas < 5 min) atkārtot nedrīkst - Aivars vēl strādā.
    expect(await retryWaybillRequest({ id: "wbr_fresh", ...actor })).toBeNull();
  });
});

describe("19.11: «Pārrakstīt» pēc «numurs CSDD aizņemts»", () => {
  beforeEach(() => seed([]));

  it("worker result plate_busy saglabā aktīvo numuru pieprasījumā (tikai kļūdai)", async () => {
    seed([sample({ id: "wbr_busy", status: "in_progress", pickedBy: "auto", pickedAt: now })]);
    const res = await completeWaybillRequest({
      id: "wbr_busy",
      ok: false,
      by: "auto",
      errorReason: "Numurs B193-7 CSDD aizņemts (P02812 MB ML 350). Jaunā pavadzīme nav izveidota.",
      activeWaybillNo: "p02812",
    });
    expect(res).toMatchObject({ status: "error", activeWaybillNo: "P02812" });
    expect((await readWaybillRequestsDoc()).requests[0]?.activeWaybillNo).toBe("P02812");
  });

  it("apstiprināts: 1) «Pārtraukt» darbs Aivaram TIKAI P02812, pieprasījums gaida (nav rindā, nav anulēšanas)", async () => {
    seed([
      sample({
        id: "wbr_busy",
        status: "error",
        activeWaybillNo: "P02812",
        errorReason: "Numurs B193-7 CSDD aizņemts (P02812).",
        pickedBy: "auto",
        pickedAt: now,
      }),
    ]);
    const res = await replaceBusyWaybillRequest({ id: "wbr_busy", waybillNo: "P02812", actorId: "usr_toms", actorName: "Toms" });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.stop).toMatchObject({ kind: "stop", stopWaybillNo: "P02812", status: "queued", autoDisabled: false, replaceWaybillNo: "" });
    expect(res.request).toMatchObject({ status: "error", waitStopId: res.stop.id, activeWaybillNo: "", replaceWaybillNo: "", plateBusyAtCreate: false });
    const doc = await readWaybillRequestsDoc();
    // Rindā ir TIKAI «Pārtraukt»; jaunā vēl netiek izrakstīta.
    expect((await listPendingWaybillRequests()).map((r) => r.id)).toEqual([res.stop.id]);
    expect(JSON.stringify(doc)).not.toMatch(/anul/i);
    expect(doc.requests.every((r) => !r.replaceWaybillNo)).toBe(true);
    // Gaidot atkārtot nevar (citādi izrakstītu pāri aktīvajai).
    expect(await retryWaybillRequest({ id: "wbr_busy", ...actor })).toBeNull();
  });

  it("2) «Pārtraukt» izdots -> tas pats pieprasījums atkal rindā kā parasts jauns (bez replace), derīgums no šī brīža", async () => {
    const old = new Date(Date.now() - 2 * 3_600_000).toISOString();
    seed([sample({ id: "wbr_busy", status: "error", activeWaybillNo: "P02812", validHours: 12, validFrom: old, validUntil: old })]);
    const res = await replaceBusyWaybillRequest({ id: "wbr_busy", waybillNo: "P02812", ...actor });
    if (!res.ok) throw new Error("expected ok");
    await claimWaybillRequest(res.stop.id);
    await completeWaybillRequest({ id: res.stop.id, ok: true, waybillNo: "P02812" });
    const again = (await readWaybillRequestsDoc()).requests.find((r) => r.id === "wbr_busy");
    expect(again).toMatchObject({ status: "queued", waitStopId: "", replaceWaybillNo: "", plateBusyAtCreate: false, activeWaybillNo: "" });
    expect(Date.parse(again?.validUntil ?? "")).toBeGreaterThan(Date.now() + 11 * 3_600_000);
    // Automātikai nekad «anulēt un izveidot» (auto.replace) - tikai parasts darbs.
    const { classifyWaybillForAuto } = await import("@/lib/iriss-waybill-auto");
    const c = classifyWaybillForAuto(again!, { plateBusyNow: false, replaceEnabled: true });
    expect(c).not.toHaveProperty("replace");
  });

  it("«Pārtraukt» neizdodas -> pieprasījums paliek «Kļūda» un atkal piedāvā «Pārrakstīt»; jaunā netiek izrakstīta", async () => {
    seed([sample({ id: "wbr_busy", status: "error", activeWaybillNo: "P02812" })]);
    const res = await replaceBusyWaybillRequest({ id: "wbr_busy", waybillNo: "P02812", ...actor });
    if (!res.ok) throw new Error("expected ok");
    await completeWaybillRequest({ id: res.stop.id, ok: false, errorReason: "CSDD kļūda" });
    const after = (await readWaybillRequestsDoc()).requests.find((r) => r.id === "wbr_busy");
    expect(after).toMatchObject({ status: "error", waitStopId: "", activeWaybillNo: "P02812" });
    expect(await listPendingWaybillRequests()).toEqual([]);
  });

  it("cits numurs, nekā saglabātais aktīvais, vai pieprasījums bez piedāvājuma - neko nemaina", async () => {
    seed([
      sample({ id: "wbr_busy", status: "error", activeWaybillNo: "P02812" }),
      sample({ id: "wbr_err", status: "error", errorReason: "cits" }),
    ]);
    expect(await replaceBusyWaybillRequest({ id: "wbr_busy", waybillNo: "P02813", ...actor })).toEqual({ ok: false, reason: "not_offered" });
    expect(await replaceBusyWaybillRequest({ id: "wbr_err", waybillNo: "P02812", ...actor })).toEqual({ ok: false, reason: "not_offered" });
    expect(await replaceBusyWaybillRequest({ id: "wbr_none", waybillNo: "P02812", ...actor })).toEqual({ ok: false, reason: "not_found" });
    expect((await readWaybillRequestsDoc()).requests.map((r) => r.status)).toEqual(["error", "error"]);
  });

  it("ja numuram jau ir cits darbā esošs pieprasījums - neliek otru rindā", async () => {
    seed([
      sample({ id: "wbr_busy", status: "error", activeWaybillNo: "P02812" }),
      sample({ id: "wbr_other", status: "queued" }),
    ]);
    expect(await replaceBusyWaybillRequest({ id: "wbr_busy", waybillNo: "P02812", ...actor })).toEqual({
      ok: false,
      reason: "pending",
      pendingId: "wbr_other",
    });
  });
});
