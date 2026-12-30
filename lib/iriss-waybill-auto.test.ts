import { describe, expect, it, vi } from "vitest";
import {
  AUTO_WAYBILL_GRACE_MS,
  classifyWaybillForAuto,
  hiddenFromAivars,
  isStandardWaybillComment,
  plateTakenByOtherRequest,
} from "@/lib/iriss-waybill-auto";
import { toAivarsCreateWaybillAction } from "@/lib/iriss-waybill-create";
import type { WaybillRequest } from "@/lib/iriss-waybill-requests";
import {
  ALLOWED_SCRIPTS,
  localStandardCheck,
  jobRepresentative,
  processJob,
  resolveWorkerScript,
} from "@/scripts/iriss-ttr/waybill-worker-core.mjs";

const req = (over: Partial<WaybillRequest> = {}): WaybillRequest => ({
  id: "wbr_abc123",
  createdBy: "usr_1",
  createdByName: "Jānis",
  createdAt: "2026-10-22T18:00:00.000Z",
  updatedAt: "2026-10-22T18:00:00.000Z",
  vehicle: { brandModel: "BMW 330", vin: "", plate: "B1937", orderId: "" },
  routeFrom: "Tukums, Rīgas iela",
  routeTo: "Tukuma CSDD",
  validDays: 2,
  validHours: 48,
  validFrom: "2026-10-22T18:00:00.000Z",
  validUntil: "2026-10-24T18:00:00.000Z",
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
  tradeAct: false,
  representative: "",
  stage: "",
  stageAt: "",
  dropboxPath: "",
  dropboxError: "",
  dropboxAt: "",
  ...over,
});

const NOW = Date.parse("2026-10-22T18:00:30.000Z");
const free = { plateBusyNow: false, nowMs: NOW };
/** Nila reālā plūsma: pieņemts auto, 1 h, tikai laiks + pārstāvis, bez maršruta. */
const tradeReq = (over: Partial<WaybillRequest> = {}) =>
  req({
    vehicle: { brandModel: "Peugeot 5008", vin: "VF30ARHHAAS201388", plate: "B1937", orderId: "" },
    routeFrom: "",
    routeTo: "",
    validHours: 1,
    validDays: 1,
    validUntil: "2026-10-22T19:00:00.000Z",
    tradeAct: true,
    representative: "Nils Valainis",
    ...over,
  });

describe("classifyWaybillForAuto", () => {
  it("accepts the standard request and maps the CSDD context", () => {
    expect(classifyWaybillForAuto(req(), free)).toEqual({ standard: true, plate: "B193-7", company: "iriss", ctx: "ctx1", flow: "new" });
  });

  it("j31: B192-7 (Dzintarzeme Auto) is never standard - always Aivars by hand, even if otherwise a clean request", () => {
    expect(classifyWaybillForAuto(req({ vehicle: { brandModel: "Audi A4", vin: "", plate: "B1927", orderId: "" } }), free)).toEqual({
      standard: false,
      reason: "B192 - tikai ar roku",
    });
  });

  it("22.12: «Pārtraukt» ir automātikai (flow stop), ja aizstāšana ieslēgta; B192-7, vecs vai cits darbs ar numuru - cilvēkam", () => {
    const stop = (over: Partial<WaybillRequest> = {}) => req({ kind: "stop", stopWaybillNo: "P02819", plateBusyAtCreate: true, ...over });
    const on = { ...free, plateBusyNow: true, replaceEnabled: true };
    expect(classifyWaybillForAuto(stop(), on)).toEqual({ standard: true, plate: "B193-7", company: "iriss", ctx: "ctx1", flow: "stop" });
    expect(classifyWaybillForAuto(stop(), { ...on, replaceEnabled: false }).standard).toBe(false);
    expect(classifyWaybillForAuto(stop({ autoDisabled: true }), on).standard).toBe(false);
    expect(classifyWaybillForAuto(stop({ stopWaybillNo: "" }), on).standard).toBe(false);
    expect(classifyWaybillForAuto(stop({ vehicle: { brandModel: "Audi A4", vin: "", plate: "B1927", orderId: "" } }), on)).toEqual({
      standard: false,
      reason: "B192 - tikai ar roku",
    });
    // Pati izdotā pavadzīme numuram «Pārtraukt» nebloķē; darbā esošs cits pieprasījums - jā.
    const until = new Date(Date.now() + 3_600_000).toISOString();
    const issued = req({ id: "wbr_i", status: "issued", waybillNo: "P02819", validUntil: until });
    const working = req({ id: "wbr_w", status: "in_progress", pickedAt: new Date().toISOString() });
    expect(plateTakenByOtherRequest([issued], stop({ id: "wbr_s" }))).toBe(false);
    expect(plateTakenByOtherRequest([issued, working], stop({ id: "wbr_s" }))).toBe(true);
  });

  it("a busy plate is never standard (confirmBusy at create or busy now)", () => {
    expect(classifyWaybillForAuto(req({ plateBusyAtCreate: true }), free)).toEqual({ standard: false, reason: "numurs aizņemts" });
    expect(classifyWaybillForAuto(req(), { plateBusyNow: true, nowMs: NOW })).toEqual({ standard: false, reason: "numurs aizņemts" });
  });

  it("accepts Nils's real flows: accepted car (1 h, time + representative, no route) and new waybill with any hours", () => {
    expect(classifyWaybillForAuto(tradeReq(), free)).toEqual({ standard: true, plate: "B193-7", company: "iriss", ctx: "ctx1", flow: "tradeAct" });
    expect(classifyWaybillForAuto(req({ validHours: 1, validUntil: "2026-10-22T19:00:00.000Z" }), free)).toMatchObject({ standard: true, flow: "new" });
    expect(classifyWaybillForAuto(req({ validHours: 12 }), free)).toMatchObject({ standard: true, flow: "new" });
    // j31: B192-7 (Dzintarzeme Auto) nekad nav standarta, pat ar pareizu pārstāvi (jauno vai veco diakritiku variantu).
    expect(
      classifyWaybillForAuto(tradeReq({ vehicle: { brandModel: "Audi A4", vin: "WAUZZZ8K0BA000001", plate: "B1927", orderId: "" }, representative: "Taivo Batiņš" }), free),
    ).toEqual({ standard: false, reason: "B192 - tikai ar roku" });
    expect(
      classifyWaybillForAuto(tradeReq({ vehicle: { brandModel: "Audi A4", vin: "WAUZZZ8K0BA000001", plate: "B1927", orderId: "" }, representative: "Taivo Batins" }), free),
    ).toEqual({ standard: false, reason: "B192 - tikai ar roku" });
  });

  it("accepted car stays with Aivars without VIN or with another representative ('Cits')", () => {
    expect(classifyWaybillForAuto(tradeReq({ vehicle: { brandModel: "Peugeot 5008", vin: "", plate: "B1937", orderId: "" } }), free)).toEqual({
      standard: false,
      reason: "aktam vajag VIN",
    });
    expect(classifyWaybillForAuto(tradeReq({ representative: "Jānis Bērziņš" }), free)).toEqual({ standard: false, reason: "cits pārstāvis" });
    // Dzintarzemes numuram ĪRISS pārstāvis neder.
    expect(
      classifyWaybillForAuto(tradeReq({ vehicle: { brandModel: "Audi A4", vin: "WAUZZZ8K0BA000001", plate: "B1927", orderId: "" } }), free).standard,
    ).toBe(false);
  });

  it("an expired pending request or a plate already in another job is never auto", () => {
    expect(classifyWaybillForAuto(tradeReq(), { ...free, nowMs: Date.parse("2026-10-22T19:00:01.000Z") })).toEqual({
      standard: false,
      reason: "termiņš beidzies",
    });
    expect(classifyWaybillForAuto(req(), { ...free, plateInOtherRequest: true })).toEqual({ standard: false, reason: "numurs jau citā darbā" });
  });

  it("plateTakenByOtherRequest: another job in progress or a fresh issued waybill on the same plate", () => {
    const me = req({ id: "wbr_me" });
    const working = req({ id: "wbr_w", status: "in_progress", pickedAt: "2026-10-22T18:00:10.000Z" });
    const issued = req({ id: "wbr_i", status: "issued", validUntil: "2026-10-23T18:00:00.000Z" });
    const oldIssued = req({ id: "wbr_o", status: "issued", validUntil: "2026-10-21T18:00:00.000Z" });
    const otherPlate = req({ id: "wbr_p", status: "in_progress", pickedAt: "2026-10-22T18:00:10.000Z", vehicle: { brandModel: "X", vin: "", plate: "B7627", orderId: "" } });
    expect(plateTakenByOtherRequest([me, working], me, NOW)).toBe(true);
    expect(plateTakenByOtherRequest([me, issued], me, NOW)).toBe(true);
    expect(plateTakenByOtherRequest([me, oldIssued, otherPlate, req({ id: "wbr_c", status: "cancelled" })], me, NOW)).toBe(false);
  });

  it("30.12 (B762-7): agrāk pārtraukta pavadzīme ar vēl nebeigušos laiku nebloķē pārrakstīšanu; jaunāka par apstiprināto bloķē", () => {
    const until = "2026-10-23T18:00:00.000Z";
    const active = req({ id: "wbr_a", status: "issued", waybillNo: "P02989", validUntil: until });
    const stopped = req({ id: "wbr_b", status: "issued", waybillNo: "P02987", validUntil: until });
    const stopRow = req({ id: "wbr_c", kind: "stop", status: "issued", waybillNo: "P02987", validUntil: until });
    const me = req({ id: "wbr_me", plateBusyAtCreate: true, replaceWaybillNo: "P02989" });
    const all = [me, active, stopped, stopRow];
    expect(plateTakenByOtherRequest(all, me, NOW, true)).toBe(false);
    expect(
      classifyWaybillForAuto(me, { plateBusyNow: true, plateInOtherRequest: plateTakenByOtherRequest(all, me, NOW, true), nowMs: NOW, replaceEnabled: true }),
    ).toMatchObject({ standard: true, flow: "new", replace: { waybillNo: "P02989" } });
    expect(plateTakenByOtherRequest([...all, req({ id: "wbr_d", status: "issued", waybillNo: "P02990", validUntil: until })], me, NOW, true)).toBe(true);
    expect(plateTakenByOtherRequest([...all, req({ id: "wbr_e", status: "issued", waybillNo: "", validUntil: until })], me, NOW, true)).toBe(true);
    // Bez apstiprinātas pārtraukšanas - kā līdz šim.
    expect(plateTakenByOtherRequest([me, stopped], req({ id: "wbr_me" }), NOW, true)).toBe(true);
  });

  it("j16 (Audi 23.10): apstiprināta anulēšana - aizstājamā izdotā pavadzīme nebloķē; cita derīga vai darbā esoša bloķē", () => {
    const issued = req({ id: "wbr_i", status: "issued", waybillNo: "P02814", validUntil: "2026-10-23T18:00:00.000Z" });
    const replacing = req({ id: "wbr_me", plateBusyAtCreate: true, replaceWaybillNo: "P02814" });
    expect(plateTakenByOtherRequest([replacing, issued], replacing, NOW)).toBe(false);
    expect(plateTakenByOtherRequest([replacing, issued], replacing, NOW, true)).toBe(false);
    expect(
      classifyWaybillForAuto(replacing, { plateBusyNow: true, plateInOtherRequest: plateTakenByOtherRequest([replacing, issued], replacing, NOW, true), nowMs: NOW, replaceEnabled: true }),
    ).toMatchObject({ standard: true, replace: { waybillNo: "P02814" } });
    // Cita pavadzīme (ne apstiprinātā) vai darbs procesā - joprojām bloķē.
    const otherIssued = req({ id: "wbr_x", status: "issued", waybillNo: "P02815", validUntil: "2026-10-23T18:00:00.000Z" });
    expect(plateTakenByOtherRequest([replacing, otherIssued], replacing, NOW)).toBe(true);
    const working = req({ id: "wbr_w", status: "in_progress", pickedAt: "2026-10-22T18:00:10.000Z" });
    expect(plateTakenByOtherRequest([replacing, issued, working], replacing, NOW)).toBe(true);
    // Bez apstiprinājuma - kā līdz šim.
    expect(plateTakenByOtherRequest([req({ id: "wbr_me" }), issued], req({ id: "wbr_me" }), NOW)).toBe(true);
  });

  it("B762-7 26.10: CSDD/index Brīvs - FABLE izdotais spoks nebloķē; in_progress joprojām bloķē", () => {
    const now = Date.parse("2026-10-26T08:00:00.000Z");
    const me = tradeReq({
      id: "wbr_df9b09e1390e5494",
      vehicle: { brandModel: "MB E250", vin: "WDD2120471A000001", plate: "B7627", orderId: "" },
      validUntil: "2026-10-26T09:00:00.000Z",
    });
    const ghost = req({
      id: "wbr_ghost_fable",
      status: "issued",
      waybillNo: "P02822",
      validUntil: "2026-10-28T08:00:00.000Z",
      vehicle: { brandModel: "FABLE", vin: "", plate: "B7627", orderId: "" },
    });
    const otherPlate = req({
      id: "wbr_p00746",
      status: "issued",
      waybillNo: "P00746",
      validUntil: "2026-10-27T08:00:00.000Z",
      vehicle: { brandModel: "VW Touran", vin: "", plate: "B1927", orderId: "" },
    });
    const working = req({
      id: "wbr_w",
      status: "in_progress",
      pickedAt: "2026-10-26T07:59:50.000Z",
      vehicle: { brandModel: "X", vin: "", plate: "B7627", orderId: "" },
    });
    // Bez 4. arg / plateBusyNow=true: kā līdz šim - derīgs issued bloķē (drošais noklusējums).
    expect(plateTakenByOtherRequest([me, ghost, otherPlate], me, now)).toBe(true);
    expect(plateTakenByOtherRequest([me, ghost], me, now, true)).toBe(true);
    // CSDD/index saka Brīvs: issued spoks un cita numura aktīvā (P00746 uz B192-7) nebloķē.
    expect(plateTakenByOtherRequest([me, ghost, otherPlate], me, now, false)).toBe(false);
    expect(
      classifyWaybillForAuto(me, {
        plateBusyNow: false,
        plateInOtherRequest: plateTakenByOtherRequest([me, ghost, otherPlate], me, now, false),
        nowMs: now,
      }),
    ).toEqual({ standard: true, plate: "B762-7", company: "iriss", ctx: "ctx1", flow: "tradeAct" });
    // in_progress joprojām bloķē, arī ja CSDD saka Brīvs.
    expect(plateTakenByOtherRequest([me, ghost, working], me, now, false)).toBe(true);
    expect(
      classifyWaybillForAuto(me, {
        plateBusyNow: false,
        plateInOtherRequest: plateTakenByOtherRequest([me, ghost, working], me, now, false),
        nowMs: now,
      }),
    ).toEqual({ standard: false, reason: "numurs jau citā darbā" });
  });

  it("leaves own routes, invalid hours, unclear, cancelled and released jobs to a human", () => {
    expect(classifyWaybillForAuto(req({ validHours: 0 }), free).standard).toBe(false);
    expect(classifyWaybillForAuto(req({ validHours: 3000 }), free).standard).toBe(false);
    expect(classifyWaybillForAuto(req({ routeTo: "Rīga, Brīvības 1" }), free).standard).toBe(false);
    expect(classifyWaybillForAuto(req({ routeFrom: "Talsi, Lielā iela 5" }), free).standard).toBe(false);
    // «Atkārtot» automātika ņem; ja nav zināms, vai CSDD kas izveidots - nekad.
    expect(classifyWaybillForAuto(req({ attempts: 2 }), free).standard).toBe(true);
    expect(classifyWaybillForAuto(req({ attempts: 2, handoffCheckCsdd: true }), free)).toEqual({ standard: false, reason: "vispirms jāpārbauda CSDD" });
    expect(classifyWaybillForAuto(req({ autoDisabled: true }), free).standard).toBe(false);
    expect(classifyWaybillForAuto(req({ status: "cancelled" }), free).standard).toBe(false);
    expect(classifyWaybillForAuto(req({ status: "in_progress" }), free).standard).toBe(false);
    expect(classifyWaybillForAuto(req({ vehicle: { brandModel: "BMW", vin: "", plate: "AB1234", orderId: "" } }), free).standard).toBe(
      false,
    );
  });

  it("comments: empty, Tukums or '<plate> uz <this car>' only", () => {
    expect(isStandardWaybillComment("", "B1937", "BMW 330")).toBe(true);
    expect(isStandardWaybillComment("Tukums", "B1937", "BMW 330")).toBe(true);
    expect(isStandardWaybillComment("193 uz BMW 330", "B1937", "BMW 330")).toBe(true);
    expect(isStandardWaybillComment("B193-7 uz bmw  330", "B1937", "BMW 330")).toBe(true);
    expect(isStandardWaybillComment("762 uz BMW 330", "B1937", "BMW 330")).toBe(false);
    expect(isStandardWaybillComment("193 uz Audi A6", "B1937", "BMW 330")).toBe(false);
    expect(isStandardWaybillComment("193 uz BMW 330, pārtrauc veco", "B1937", "BMW 330")).toBe(false);
    expect(isStandardWaybillComment("uz Rīgu", "B1937", "BMW 330")).toBe(false);
    expect(classifyWaybillForAuto(req({ noteUntrusted: "lūdzu uz 72h" }), free)).toEqual({ standard: false, reason: "komentārs" });
  });

  it("hides standard jobs from Aivars only during the grace window and only when enabled", () => {
    const now = Date.parse("2026-10-22T18:01:00.000Z");
    const std = classifyWaybillForAuto(req(), free);
    expect(hiddenFromAivars(std, req().createdAt, now, true)).toBe(true);
    expect(hiddenFromAivars(std, req().createdAt, now, false)).toBe(false);
    expect(hiddenFromAivars(std, req().createdAt, Date.parse(req().createdAt) + AUTO_WAYBILL_GRACE_MS, true)).toBe(false);
    expect(hiddenFromAivars({ standard: false, reason: "x" }, req().createdAt, now, true)).toBe(false);
  });
});

function autoJob(over: Partial<WaybillRequest> = {}) {
  const r = req(over);
  return { ...toAivarsCreateWaybillAction(r), auto: classifyWaybillForAuto(r, free) };
}

function tradeJob(over: Partial<WaybillRequest> = {}) {
  const r = tradeReq(over);
  return { ...toAivarsCreateWaybillAction(r), auto: classifyWaybillForAuto(r, free) };
}

/** CSDD sync.js (tikai lasa) noklusējumā: visi firmas numuri brīvi. */
const freeSync = (input: unknown) => {
  const plates = ((input as { plates?: string[] })?.plates ?? []) as string[];
  return { ok: true, plates: Object.fromEntries(plates.map((p) => [p, []])), platesChecked: plates, maxNumber: "P02809" };
};

function deps(over: Record<string, unknown> = {}) {
  let t = Date.parse("2026-10-22T18:00:35.000Z");
  const { runScript: scripts, sync, ...rest } = over as {
    runScript?: (step: string, input?: unknown) => Promise<unknown>;
    sync?: (input: unknown) => unknown;
  };
  const fallback = async (step: string, _input?: unknown) =>
    step === "fill"
      ? { ok: true, fields: { plate: "B193-7", validHours: 48 } }
      : { ok: true, waybillNo: "TTR123", pdfPath: "out/TTR123.pdf" };
  return {
    api: {
      claim: vi.fn(async () => true),
      event: vi.fn(async () => {}),
      result: vi.fn(async () => {}),
      plates: vi.fn(async () => {}),
    },
    vpnLease: vi.fn(async () => {}),
    vpnRelease: vi.fn(async () => {}),
    runScript: vi.fn(async (step: string, input?: unknown) => (step === "sync" ? (sync ?? freeSync)(input) : (scripts ?? fallback)(step, input))),
    readPdfBase64: vi.fn(async () => "JVBERi0="),
    now: () => (t += 1000),
    log: vi.fn(),
    dryRun: false,
    ...rest,
  };
}

/** Skriptu izsaukumi bez sync.js (tikai lasīšana). */
const scriptCalls = (d: ReturnType<typeof deps>) => d.runScript.mock.calls.filter((c) => c[0] !== "sync") as unknown[][];

describe("waybill worker (scripts/iriss-ttr)", () => {
  it("script allowlist has only fill/save/sync; stop (Pārtraukt) / annul only with their explicit switches; never cancel", () => {
    expect(Object.values(ALLOWED_SCRIPTS).sort()).toEqual(["refill.js", "save.js", "sync.js"]);
    for (const step of ["partraukt", "pārtraukt", "anulet", "cancel", "stop", "x", "run", "annul"]) {
      expect(() => resolveWorkerScript(step)).toThrow(/script_not_allowed/);
    }
    expect(() => resolveWorkerScript("annul", { annulEnabled: "1" })).toThrow(/script_not_allowed/);
    expect(resolveWorkerScript("annul", { annulEnabled: true })).toBe("annul.js");
    // Aizstāšana (20.11): «Pārtraukt» skripts tikai ar savu slēdzi; annul slēdzis to neatļauj un otrādi.
    expect(() => resolveWorkerScript("stop", { annulEnabled: true })).toThrow(/script_not_allowed/);
    expect(() => resolveWorkerScript("stop", { replaceStopEnabled: "1" })).toThrow(/script_not_allowed/);
    expect(resolveWorkerScript("stop", { replaceStopEnabled: true })).toBe("stop.js");
    expect(() => resolveWorkerScript("annul", { replaceStopEnabled: true })).toThrow(/script_not_allowed/);
    expect(resolveWorkerScript("fill")).toBe("refill.js");
  });

  it("07.11: a job cancelled by the user stops before CSDD Save; VPN is released, no result is sent", async () => {
    const d = deps();
    d.api.event = vi.fn(async (_id: string, body: { stage?: string }) => (body.stage === "saving" ? "cancelled" : "in_progress")) as never;
    const res = await processJob(autoJob(), d);
    expect(res.outcome).toBe("cancelled");
    expect(scriptCalls(d).map((c) => c[0])).toEqual(["fill"]);
    expect(d.api.result).not.toHaveBeenCalled();
    expect(d.vpnRelease).toHaveBeenCalled();
    const texts = (d.api.event as unknown as { mock: { calls: Array<[string, { text?: string }]> } }).mock.calls.map((c) => c[1].text ?? "");
    expect(texts).toContain("Atcelts. Pavadzīme NAV izveidota.");
  });

  it("07.11: cancelled already before the form - no CSDD script runs at all", async () => {
    const d = deps();
    d.api.event = vi.fn(async (_id: string, body: { stage?: string }) => (body.stage === "filling" ? "cancelled" : "")) as never;
    const res = await processJob(autoJob(), d);
    expect(res.outcome).toBe("cancelled");
    expect(scriptCalls(d)).toEqual([]);
  });

  it("a busy-plate job (confirmBusy) is skipped: no claim, no VPN, no scripts", async () => {
    for (const job of [
      autoJob({ plateBusyAtCreate: true }),
      { ...autoJob(), confirmBusy: true },
      { ...autoJob(), plateBusy: true },
    ]) {
      const d = deps();
      const res = await processJob(job, d);
      expect(res.outcome).toBe("skipped");
      expect(d.api.claim).not.toHaveBeenCalled();
      expect(d.vpnLease).not.toHaveBeenCalled();
      expect(d.runScript).not.toHaveBeenCalled();
    }
  });

  it("re-checks locally even if the server marked the job standard", () => {
    expect(localStandardCheck({ ...autoJob(), validHours: 3000 }, NOW).ok).toBe(false);
    expect(localStandardCheck({ ...autoJob(), comment_untrusted: "anulē veco" }, NOW).ok).toBe(false);
    expect(localStandardCheck({ ...autoJob(), routeTo: "Rīga" }, NOW).ok).toBe(false);
    expect(localStandardCheck(autoJob(), NOW)).toEqual({ ok: true, company: "iriss", flow: "new" });
    expect(localStandardCheck(autoJob({ validHours: 1, validUntil: "2026-10-22T19:00:00.000Z" }), NOW).ok).toBe(true);
  });

  it("worker core accepts the trade-act job (1 h, no route) and rejects a wrong representative, no VIN or expiry", () => {
    expect(localStandardCheck(tradeJob(), NOW)).toEqual({ ok: true, company: "iriss", flow: "tradeAct" });
    expect(localStandardCheck({ ...tradeJob(), representative: "Cits Cilvēks" }, NOW).ok).toBe(false);
    expect(localStandardCheck({ ...tradeJob(), vehicle: { ...tradeJob().vehicle, vin: "" } }, NOW).ok).toBe(false);
    expect(localStandardCheck({ ...tradeJob(), auto: { ...tradeJob().auto, flow: "new" } }, NOW).ok).toBe(false);
    expect(localStandardCheck(tradeJob(), Date.parse("2026-10-22T19:00:01.000Z"))).toEqual({ ok: false, reason: "termiņš beidzies" });
  });

  it("trade-act job: reports real stages, passes flow + representative to the scripts and always releases the VPN lease", async () => {
    const d = deps({
      runScript: vi.fn(async (step: string, _input?: unknown) =>
        step === "fill" ? { ok: true, fields: { plate: "B193-7", validHours: 1 } } : { ok: true, waybillNo: "P02811", pdfPath: "pdf/x.pdf" },
      ),
    });
    const res = await processJob(tradeJob(), d);
    expect(res.outcome).toBe("issued");
    const input = scriptCalls(d)[0][1] as Record<string, unknown>;
    expect(input).toMatchObject({ flow: "tradeAct", representative: "Nils Valainis", preferTradeAct: true, validHours: 1, vin: "VF30ARHHAAS201388" });
    const stages = d.api.event.mock.calls.map((c) => (c as unknown[])[1] as { stage?: string }).filter((b) => b.stage).map((b) => b.stage);
    expect(stages).toEqual(["vpn", "checking", "filling", "saving", "pdf"]);
    expect(d.vpnRelease).toHaveBeenCalledTimes(1);
  });

  it("releases the VPN lease also when the job fails (before and after save)", async () => {
    const before = deps({ vpnLease: vi.fn(async () => { throw new Error("vpn_lease_409"); }) });
    expect((await processJob(autoJob(), before)).outcome).toBe("not_created");
    expect(before.vpnRelease).toHaveBeenCalledTimes(1);
    const after = deps({
      runScript: vi.fn(async (step: string) =>
        step === "fill" ? { ok: true, fields: { plate: "B1937", validHours: 48 } } : { ok: false, error: "timeout" },
      ),
    });
    expect((await processJob(autoJob(), after)).outcome).toBe("unknown");
    expect(after.vpnRelease).toHaveBeenCalledTimes(1);
  });

  it("issues a standard job: claim -> VPN -> fill -> save -> result, with timings", async () => {
    const d = deps();
    const res = await processJob(autoJob({ noteUntrusted: "193 uz BMW 330" }), d);
    expect(res.outcome).toBe("issued");
    expect(d.runScript.mock.calls.map((c) => c[0])).toEqual(["sync", "fill", "save", "sync"]);
    const input = scriptCalls(d)[0][1] as Record<string, unknown>;
    expect(input).not.toHaveProperty("comment_untrusted");
    expect(d.api.result).toHaveBeenCalledWith("wbr_abc123", expect.objectContaining({ ok: true, waybillNo: "TTR123", by: "auto" }));
    expect(res.timings?.totalSec).toBeGreaterThan(0);
  });

  it("fails before save -> honest 'not created' result, no save", async () => {
    const d = deps({ runScript: vi.fn(async () => ({ ok: true, fields: { plate: "B762-7", validHours: 48 } })) });
    const res = await processJob(autoJob(), d);
    expect(res.outcome).toBe("not_created");
    expect(scriptCalls(d)).toHaveLength(1);
    expect(d.api.result).toHaveBeenCalledWith("wbr_abc123", expect.objectContaining({ ok: false, outcome: "not_created", errorReason: expect.stringContaining("NAV izveidota: lauki nesakrīt") }));
  });

  it("fails during save -> error result for a human, no release or retry", async () => {
    const d = deps({
      runScript: vi.fn(async (step: string) =>
        step === "fill" ? { ok: true, fields: { plate: "B1937", validHours: 48 } } : { ok: false, error: "timeout" },
      ),
    });
    const res = await processJob(autoJob(), d);
    expect(res.outcome).toBe("unknown");
    const body = (d.api.result.mock.calls[0] as unknown[])[1] as { outcome: string; errorReason: string };
    expect(body.outcome).toBe("unknown");
    expect(body.errorReason).toMatch(/^NAV ZINĀMS, vai pavadzīme ir izveidota\. Pārbaudi CSDD, vai numuram B193-7/);
    expect(body.errorReason).not.toContain("NAV izveidota");
    expect(d.runScript.mock.calls.filter((c) => c[0] === "save")).toHaveLength(1);
  });

  it("dry-run never claims and never touches the VPN", async () => {
    const d = deps({ dryRun: true });
    expect((await processJob(autoJob(), d)).outcome).toBe("dry_run");
    expect(d.api.claim).not.toHaveBeenCalled();
    expect(d.vpnLease).not.toHaveBeenCalled();
    expect(d.vpnRelease).not.toHaveBeenCalled();
  });
});

describe("j8: laiks 1/12/48/brīvs abām plūsmām, akts bez maršruta, VPN cilvēkam", () => {
  const hoursReq = (flow: "tradeAct" | "new", validHours: number) => {
    const until = new Date(Date.parse("2026-10-22T18:00:00.000Z") + validHours * 3_600_000).toISOString();
    return flow === "tradeAct" ? tradeReq({ validHours, validUntil: until }) : req({ validHours, validUntil: until });
  };

  for (const flow of ["tradeAct", "new"] as const) {
    it(`${flow}: serveris pieņem 1, 12, 48, brīvu (36) h (CSDD max 48); noraida 0, 49 un 2161 (arī worker pats)`, () => {
      for (const h of [1, 12, 48, 36]) {
        const r = hoursReq(flow, h);
        expect(classifyWaybillForAuto(r, free)).toMatchObject({ standard: true, flow });
        const job = { ...toAivarsCreateWaybillAction(r), auto: classifyWaybillForAuto(r, free) };
        expect(localStandardCheck(job, NOW)).toMatchObject({ ok: true, flow });
      }
      for (const h of [0, 49, 2161]) {
        expect(classifyWaybillForAuto(hoursReq(flow, h), free)).toEqual({ standard: false, reason: "nederīgs laiks" });
        const ok = hoursReq(flow, 12);
        const job = { ...toAivarsCreateWaybillAction(ok), auto: classifyWaybillForAuto(ok, free), validHours: h };
        expect(localStandardCheck(job, NOW)).toEqual({ ok: false, reason: "nederīgs laiks" });
      }
    });
  }

  it("akta darbam skripti nesaņem maršrutu (tikai laiks + pārstāvis), arī ja pieprasījumā tas būtu", async () => {
    const d = deps({
      runScript: vi.fn(async (step: string, _input?: unknown) =>
        step === "fill" ? { ok: true, fields: { plate: "B193-7", validHours: 1 } } : { ok: true, waybillNo: "P1", pdfPath: "pdf/x.pdf" },
      ),
    });
    await processJob({ ...tradeJob(), routeFrom: "Rīga", routeTo: "Rīga" }, d);
    const input = scriptCalls(d)[0][1] as Record<string, unknown>;
    expect(input).toMatchObject({ flow: "tradeAct", routeFrom: "", routeTo: "", representative: "Nils Valainis", validHours: 1 });
  });

  it("ja Nils lieto VPN (vpn-ctl blocked) vai stāvoklis nav zināms: neko nedara - bez claim, bez VPN, bez skriptiem", async () => {
    for (const status of [{ vpn: "down", blocked: true }, null]) {
      const d = deps({ vpnStatus: vi.fn(async () => status) });
      expect(await processJob(tradeJob(), d)).toEqual({ outcome: "vpn_busy" });
      expect(d.api.claim).not.toHaveBeenCalled();
      expect(d.vpnLease).not.toHaveBeenCalled();
      expect(d.vpnRelease).not.toHaveBeenCalled();
      expect(d.runScript).not.toHaveBeenCalled();
    }
    const failing = deps({ vpnStatus: vi.fn(async () => { throw new Error("ECONNREFUSED"); }) });
    expect((await processJob(tradeJob(), failing)).outcome).toBe("vpn_busy");
    expect(failing.api.claim).not.toHaveBeenCalled();
  });

  it("VPN brīvs: darbs notiek un lease vienmēr tiek atbrīvots; dry-run VPN neaiztiek vispār", async () => {
    const d = deps({
      vpnStatus: vi.fn(async () => ({ vpn: "down", blocked: false })),
      runScript: vi.fn(async (step: string, _input?: unknown) =>
        step === "fill" ? { ok: true, fields: { plate: "B193-7", validHours: 1 } } : { ok: true, waybillNo: "P1", pdfPath: "pdf/x.pdf" },
      ),
    });
    expect((await processJob(tradeJob(), d)).outcome).toBe("issued");
    expect(d.vpnLease).toHaveBeenCalledTimes(1);
    expect(d.vpnRelease).toHaveBeenCalledTimes(1);
    const dryStatus = vi.fn(async () => ({ blocked: false }));
    const dry = deps({ dryRun: true, vpnStatus: dryStatus });
    expect((await processJob(tradeJob(), dry)).outcome).toBe("dry_run");
    expect(dryStatus).not.toHaveBeenCalled();
    expect(dry.vpnLease).not.toHaveBeenCalled();
    expect(dry.api.claim).not.toHaveBeenCalled();
  });
});

describe("j10: aizņemts numurs pēc CSDD reģistra, anulēt un izveidot jaunu", () => {
  const busySync = (nos: string[]) => (input: unknown) => {
    const r = freeSync(input);
    r.plates["B193-7"] = nos.map((waybillNo) => ({ waybillNo, validUntil: "2026-10-25T05:35:00.000Z", brandModel: "MERCEDES-BENZ ML 350" })) as never[];
    return r;
  };
  /** Lietotājs apstiprināja "anulēt iepriekšējo" (P02812); Vercel slēdzis ieslēgts. */
  const replaceJob = (no = "P02812") => {
    const r = req({ plateBusyAtCreate: true, replaceWaybillNo: no });
    return {
      ...toAivarsCreateWaybillAction(r),
      auto: classifyWaybillForAuto(r, { ...free, plateBusyNow: true, replaceEnabled: true }),
      knownWaybills: ["P02812", "P02811"],
    };
  };

  it("CSDD numurs aizņemts (ar roku izrakstīta P02812): nav formas, nav Saglabāt, skaidrs teksts, momentuzņēmums uz Vercel", async () => {
    const d = deps({ sync: busySync(["P02812"]) });
    const res = await processJob(autoJob(), d);
    expect(res).toMatchObject({ outcome: "plate_busy", active: ["P02812"] });
    expect(scriptCalls(d)).toEqual([]);
    const body = (d.api.result.mock.calls[0] as unknown[])[1] as { ok: boolean; errorReason: string; activeWaybillNo?: string };
    expect(body.ok).toBe(false);
    // «Pārrakstīt»: serveris saglabā aktīvo numuru; worker pats neko nepārtrauc (nav annul skripta).
    expect(body.activeWaybillNo).toBe("P02812");
    expect(body.errorReason).toContain("Numurs B193-7 CSDD aizņemts (P02812 MERCEDES-BENZ ML 350, līdz 25.10.2026 07:35)");
    expect(body.errorReason).toContain("Jaunā pavadzīme nav izveidota");
    expect(body.errorReason).not.toMatch(/[–—]/);
    const snap = (d.api.plates.mock.calls[0] as unknown[])[0] as { plates: { plate: string; ok: boolean; active: { waybillNo: string }[] }[] };
    expect(snap.plates.map((p) => p.plate)).toEqual(["B193-7", "B762-7"]);
    expect(snap.plates[0]).toMatchObject({ ok: true, active: [{ waybillNo: "P02812" }] });
    expect(d.vpnRelease).toHaveBeenCalledTimes(1);
  });

  it("CSDD statusu nevar nolasīt -> kļūda pirms formas (nekas netiek saglabāts)", async () => {
    const d = deps({ sync: () => ({ ok: false, error: "saraksts tukšs", platesChecked: ["B193-7", "B762-7"] }) });
    const res = await processJob(autoJob(), d);
    expect(res.outcome).toBe("not_created");
    expect(scriptCalls(d)).toEqual([]);
    expect(d.api.result).toHaveBeenCalledWith("wbr_abc123", expect.objectContaining({ errorReason: expect.stringContaining("CSDD numura statusu nevarēja nolasīt") }));
    const snap = (d.api.plates.mock.calls[0] as unknown[])[0] as { plates: { ok: boolean }[] };
    expect(snap.plates.every((p) => p.ok === false)).toBe(true);
  });

  /** Veiksmīga aizstāšana: stop.js pārtrauc P02812, pēc tam CSDD numurs brīvs. */
  const stopOk = () => {
    let stopped = false;
    return {
      sync: (input: unknown) => (stopped ? freeSync(input) : busySync(["P02812"])(input)),
      runScript: async (step: string) => {
        if (step === "stop") {
          stopped = true;
          return { ok: true, waybillNo: "P02812" };
        }
        return step === "fill" ? { ok: true, fields: { plate: "B193-7", validHours: 48 } } : { ok: true, waybillNo: "P02814", pdfPath: "pdf/x.pdf" };
      },
    };
  };
  const eventTexts = (d: ReturnType<typeof deps>) =>
    d.api.event.mock.calls.map((c) => (c as unknown[])[1] as { text?: string; stage?: string }).filter((b) => !b.stage).map((b) => b.text);

  it("aizstāšana bez slēdža (IRISS_WAYBILL_REPLACE_STOP=0) netiek ņemta: bez claim, bez VPN", async () => {
    const job = replaceJob();
    expect(job.auto).toMatchObject({ standard: true, replace: { waybillNo: "P02812" } });
    const d = deps();
    expect(await processJob(job, d)).toEqual({ outcome: "skipped", reason: "aizstāšana izslēgta" });
    expect(d.api.claim).not.toHaveBeenCalled();
    expect(d.vpnLease).not.toHaveBeenCalled();
  });

  it("20.11 (A): VISPIRMS «Pārtraukt» (stop.js) TIKAI P02812, CSDD pārbauda, ka tā vairs nav aktīva, TAD izraksta jauno", async () => {
    const d = deps({ replaceStopEnabled: true, ...stopOk() });
    const res = await processJob(replaceJob(), d);
    expect(res).toMatchObject({ outcome: "issued", waybillNo: "P02814", stoppedWaybillNo: "P02812" });
    expect(d.runScript.mock.calls.map((c) => c[0])).toEqual(["sync", "stop", "sync", "fill", "save", "sync"]);
    expect((d.runScript.mock.calls[1] as unknown[])[1]).toMatchObject({ replaceWaybillNo: "P02812", plate: "B1937" });
    const stages = d.api.event.mock.calls.map((c) => (c as unknown[])[1] as { stage?: string }).filter((b) => b.stage).map((b) => b.stage);
    expect(stages).toEqual(["vpn", "checking", "annulling", "filling", "saving", "pdf"]);
    // Abas izmaiņas pieprasījumā, bez tukšām ziņām.
    const texts = eventTexts(d);
    expect(texts.every((t) => typeof t === "string" && t.trim().length > 0)).toBe(true);
    expect(texts).toContain("Iepriekšējā pavadzīme P02812 CSDD pārtraukta. Izraksta jauno.");
    expect(texts.some((t) => /Aizstāta: P02812 pārtraukta, jaunā P02814/.test(t ?? ""))).toBe(true);
    expect(texts.join(" ")).not.toMatch(/anul/i);
    // Vecā atzīmēta kā pārtraukta: momentuzņēmums pēc Pārtraukt rāda numuru bez P02812.
    const snaps = d.api.plates.mock.calls.map((c) => (c as unknown[])[0] as { plates: { plate: string; active: { waybillNo: string }[] }[] });
    expect(snaps[1].plates.find((p) => p.plate === "B193-7")?.active).toEqual([]);
    expect(d.vpnRelease).toHaveBeenCalledTimes(1);
  });

  it("annul.js aizstāšanā NEKAD netiek izsaukts - arī ar IRISS_WAYBILL_ANNUL_LIVE=1 (annulEnabled)", async () => {
    // Tikai annul slēdzis: aizstāšana nav atļauta, darbs Aivaram.
    const onlyAnnul = deps({ annulEnabled: true, sync: busySync(["P02812"]) });
    expect(await processJob(replaceJob(), onlyAnnul)).toEqual({ outcome: "skipped", reason: "aizstāšana izslēgta" });
    expect(onlyAnnul.runScript).not.toHaveBeenCalled();
    // Abi slēdži: tiek lietots «Pārtraukt» (stop), ne annul.
    const both = deps({ annulEnabled: true, replaceStopEnabled: true, ...stopOk() });
    expect((await processJob(replaceJob(), both)).outcome).toBe("issued");
    const steps = both.runScript.mock.calls.map((c) => c[0]);
    expect(steps).toContain("stop");
    expect(steps).not.toContain("annul");
    // Arī kļūdu ceļos annul netiek izsaukts.
    const failing = deps({
      annulEnabled: true,
      replaceStopEnabled: true,
      sync: busySync(["P02812"]),
      runScript: async () => ({ ok: false, error: "x" }),
    });
    await processJob(replaceJob(), failing);
    expect(failing.runScript.mock.calls.map((c) => c[0])).not.toContain("annul");
  });

  it("CSDD numuru aizņem cita pavadzīme, nevis apstiprinātā -> neko nepārtrauc, jaunā nav izveidota", async () => {
    const d = deps({ replaceStopEnabled: true, sync: busySync(["P02813"]) });
    const res = await processJob(replaceJob("P02812"), d);
    expect(res.outcome).toBe("plate_busy_other");
    expect(scriptCalls(d)).toEqual([]);
    expect(d.api.result).toHaveBeenCalledWith(
      "wbr_abc123",
      expect.objectContaining({ ok: false, activeWaybillNo: "P02813", errorReason: expect.stringContaining("Neko nepārtraucu") }),
    );
    // Divas aktīvas (arī apstiprinātā) - nav pārliecības, neko nepārtrauc.
    const two = deps({ replaceStopEnabled: true, sync: busySync(["P02812", "P02813"]) });
    expect((await processJob(replaceJob("P02812"), two)).outcome).toBe("plate_busy_other");
    expect(scriptCalls(two)).toEqual([]);
  });

  it("Pārtraukt neizdodas -> apstājas: jauno NEizraksta (nav fill/save); droši nepārtraukta vai nezināms", async () => {
    const d = deps({
      replaceStopEnabled: true,
      sync: busySync(["P02812"]),
      runScript: async (step: string) => (step === "stop" ? { ok: false, nothingStopped: true, error: "modelis nav atrasts: SUMMUM" } : { ok: true }),
    });
    const res = await processJob(replaceJob(), d);
    expect(res.outcome).toBe("not_created");
    expect(scriptCalls(d).map((c) => c[0])).toEqual(["stop"]);
    expect(d.api.result).toHaveBeenCalledWith("wbr_abc123", {
      ok: false,
      outcome: "not_created",
      by: "auto",
      errorReason: "Pavadzīme NAV izveidota: modelis nav atrasts: SUMMUM. Vecā P02812 paliek spēkā.",
    });
    // Bez nothingStopped (taimauts, sabojāta atbilde): nav zināms, vai vecā pārtraukta.
    const lost = deps({
      replaceStopEnabled: true,
      sync: busySync(["P02812"]),
      runScript: async () => {
        throw new Error("step_timeout:stop");
      },
    });
    expect((await processJob(replaceJob(), lost)).outcome).toBe("unknown");
    expect(scriptCalls(lost).map((c) => c[0])).toEqual(["stop"]);
    expect((lost.api.result.mock.calls[0] as unknown[])[1]).toMatchObject({ outcome: "unknown", errorReason: expect.stringMatching(/^NAV ZINĀMS, vai P02812 ir pārtraukta\. Pārbaudi CSDD\. Jaunā pavadzīme NAV izveidota\./) });
  });

  it("pēc Pārtraukt CSDD vecā joprojām aktīva vai statusu nevar nolasīt -> jauno NEizraksta, STEIDZAMI", async () => {
    const still = deps({
      replaceStopEnabled: true,
      sync: busySync(["P02812"]),
      runScript: async (step: string) => (step === "stop" ? { ok: true, waybillNo: "P02812" } : { ok: true }),
    });
    expect((await processJob(replaceJob(), still)).outcome).toBe("stopped_not_created");
    expect(scriptCalls(still).map((c) => c[0])).toEqual(["stop"]);
    const body = (still.api.result.mock.calls[0] as unknown[])[1] as { errorReason: string };
    expect(body.errorReason).toContain("pēc pārtraukšanas numurs joprojām aizņemts (P02812)");
    expect(body.errorReason).toMatch(/^STEIDZAMI: P02812 ir pārtraukta, jaunā NAV izveidota/);

    let n = 0;
    const unreadable = deps({
      replaceStopEnabled: true,
      sync: (input: unknown) => (n++ === 0 ? busySync(["P02812"])(input) : { ok: false, error: "timeout", platesChecked: ["B193-7", "B762-7"] }),
      runScript: async (step: string) => (step === "stop" ? { ok: true, waybillNo: "P02812" } : { ok: true }),
    });
    expect((await processJob(replaceJob(), unreadable)).outcome).toBe("stopped_not_created");
    expect(scriptCalls(unreadable).map((c) => c[0])).toEqual(["stop"]);

    // stop.js atgriež citu numuru -> nav pārliecības.
    const other = deps({
      replaceStopEnabled: true,
      sync: busySync(["P02812"]),
      runScript: async (step: string) => (step === "stop" ? { ok: true, waybillNo: "P02813" } : { ok: true }),
    });
    expect((await processJob(replaceJob(), other)).outcome).toBe("unknown");
    expect(scriptCalls(other).map((c) => c[0])).toEqual(["stop"]);
  });

  it("lietotājs atcēla pirms Pārtraukt -> neko nepārtrauc un neizraksta", async () => {
    const d = deps({ replaceStopEnabled: true, ...stopOk() });
    d.api.event.mockImplementation((async (_id: string, body: { stage?: string }) => (body.stage === "annulling" ? "cancelled" : "")) as never);
    expect((await processJob(replaceJob(), d)).outcome).toBe("cancelled");
    expect(scriptCalls(d)).toEqual([]);
  });

  it("lokālā pārbaude: numurs P\\d{5,6}, sakrīt ar lietotāja apstiprināto, zināms firmas numuriem; B192-7 tikai ar roku", () => {
    const now = Date.parse("2026-10-22T18:01:00.000Z");
    const ok = { replaceStopEnabled: true };
    expect(localStandardCheck(replaceJob(), now, ok)).toMatchObject({ ok: true, flow: "new" });
    const job = replaceJob();
    expect(localStandardCheck({ ...job, auto: { ...job.auto, replace: { waybillNo: "X1" } } }, now, ok)).toEqual({
      ok: false,
      reason: "nav pārtraucamās pavadzīmes numura",
    });
    expect(localStandardCheck({ ...job, replaceWaybillNo: "P02813" }, now, ok)).toEqual({ ok: false, reason: "aizstājamā pavadzīme nesakrīt" });
    expect(localStandardCheck({ ...job, knownWaybills: ["P02813"] }, now, ok)).toEqual({ ok: false, reason: "aizstājamā pavadzīme nav zināma" });
    expect(localStandardCheck({ ...job, knownWaybills: undefined }, now, ok)).toEqual({ ok: false, reason: "aizstājamā pavadzīme nav zināma" });
    const b192 = { ...job, vehicle: { ...job.vehicle, plate: "B1927" }, auto: { ...job.auto, plate: "B192-7" } };
    expect(localStandardCheck(b192, now, ok)).toEqual({ ok: false, reason: "B192 - tikai ar roku" });
    const otherPlate = { ...job, auto: { ...job.auto, plate: "B762-7" } };
    expect(localStandardCheck(otherPlate, now, ok)).toEqual({ ok: false, reason: "numurs nesakrīt" });
  });

  it("Saglabāt: CSDD pārbaudīts - pavadzīme nav izveidota -> skaidrs 'NAV izveidota', nevis 'Pārbaudi CSDD'", async () => {
    const d = deps({
      runScript: async (step: string) =>
        step === "fill"
          ? { ok: true, fields: { plate: "B1937", validHours: 48 } }
          : { ok: false, outcome: "not_created", error: "CSDD pavadzīmi nesaglabāja: numura zīme B193-7 jau tiek izmantota" },
    });
    const res = await processJob(autoJob(), d);
    expect(res.outcome).toBe("not_created");
    const body = (d.api.result.mock.calls[0] as unknown[])[1] as { errorReason: string };
    expect(body.errorReason).toContain("Pavadzīme NAV izveidota");
    expect(body.errorReason).not.toContain("Pārbaudi CSDD");
  });

  it("refill pēkšņi atrod aktīvu pavadzīmi (sacensība) -> tas pats skaidrais 'aizņemts' teksts", async () => {
    const d = deps({ runScript: async () => ({ ok: false, busy: { waybillNo: "P02815", validUntil: "" }, error: "numuram jau ir aktīva pavadzīme P02815" }) });
    const res = await processJob(autoJob(), d);
    expect(res).toMatchObject({ outcome: "plate_busy", active: ["P02815"] });
    expect(scriptCalls(d).map((c) => c[0])).toEqual(["fill"]);
    expect(d.api.result).toHaveBeenCalledWith("wbr_abc123", expect.objectContaining({ ok: false, activeWaybillNo: "P02815" }));
  });
});

describe("j10: servera klasifikācija - anulēt un izveidot", () => {
  it("aizņemts numurs ar apstiprinātu numuru ir automātikai tikai ar IRISS_WAYBILL_AUTO_REPLACE", () => {
    const r = req({ plateBusyAtCreate: true, replaceWaybillNo: "P02812" });
    expect(classifyWaybillForAuto(r, { ...free, plateBusyNow: true })).toEqual({ standard: false, reason: "numurs aizņemts" });
    expect(classifyWaybillForAuto(r, { ...free, plateBusyNow: true, replaceEnabled: true })).toMatchObject({
      standard: true,
      replace: { waybillNo: "P02812" },
    });
    // Bez apstiprinātā numura - nekad.
    expect(classifyWaybillForAuto(req({ plateBusyAtCreate: true }), { ...free, plateBusyNow: true, replaceEnabled: true }).standard).toBe(false);
    // Numurs aizņemts tagad, bet pieprasījums nebija "anulēt" - nekad.
    expect(classifyWaybillForAuto(req(), { ...free, plateBusyNow: true, replaceEnabled: true }).standard).toBe(false);
    // Parasts darbs bez aizņemtības - bez replace.
    expect(classifyWaybillForAuto(req(), free)).not.toHaveProperty("replace");
  });

  it("Aivars redz apstiprināto anulējamo numuru (tikai aizņemtam pieprasījumam)", () => {
    expect(toAivarsCreateWaybillAction(req({ plateBusyAtCreate: true, replaceWaybillNo: "P02812" })).replaceWaybillNo).toBe("P02812");
    expect(toAivarsCreateWaybillAction(req({ replaceWaybillNo: "P02812" })).replaceWaybillNo).toBe("");
  });
});

describe("j13: CSDD sync pēc katra darba rezultāta (pirms VPN atlaišanas)", () => {
  it("kļūda pēc Saglabāt un pirms Saglabāt: pēc rezultāta vēlreiz sync, tad VPN release", async () => {
    const order: string[] = [];
    const d = deps({
      runScript: async (step: string) =>
        step === "fill" ? { ok: true, fields: { plate: "B1937", validHours: 48 } } : { ok: false, error: "timeout" },
      vpnRelease: vi.fn(async () => {
        order.push("release");
      }),
    });
    d.runScript.mockImplementation(async (step: string, input?: unknown) => {
      order.push(step);
      if (step === "sync") return freeSync(input);
      return step === "fill" ? { ok: true, fields: { plate: "B1937", validHours: 48 } } : { ok: false, error: "timeout" };
    });
    expect((await processJob(autoJob(), d)).outcome).toBe("unknown");
    expect(order).toEqual(["sync", "fill", "save", "sync", "release"]);
    expect(d.api.plates).toHaveBeenCalledTimes(2);

    const before = deps({ runScript: vi.fn(async () => ({ ok: false, error: "forma" })) });
    expect((await processJob(autoJob(), before)).outcome).toBe("not_created");
    expect(before.runScript.mock.calls.map((c) => c[0])).toEqual(["sync", "fill", "sync"]);
  });

  it("aizņemts numurs priekšpārbaudē: CSDD nekas nav darīts - otrs sync nav vajadzīgs; VPN nav -> sync nav", async () => {
    const busy = deps({ sync: (input: unknown) => ({ ...freeSync(input), plates: { "B193-7": [{ waybillNo: "P02812", validUntil: "", brandModel: "" }], "B762-7": [] } }) });
    expect((await processJob(autoJob(), busy)).outcome).toBe("plate_busy");
    expect(busy.runScript.mock.calls.map((c) => c[0])).toEqual(["sync"]);
    const noVpn = deps({ vpnLease: vi.fn(async () => { throw new Error("vpn_lease_409"); }) });
    expect((await processJob(autoJob(), noVpn)).outcome).toBe("not_created");
    expect(noVpn.runScript).not.toHaveBeenCalled();
  });
});

describe("j16: nekad kluss Gaida (worker ziņo, kāpēc darbu neņem)", () => {
  it("lokāli nestandarta darbs: paliek rindā, bet pieprasījumā ir iemesls; bez claim un VPN", async () => {
    const d = deps();
    const job = { ...tradeJob(), auto: { ...tradeJob().auto, replace: { waybillNo: "P02812" } } };
    expect(await processJob(job, d)).toEqual({ outcome: "skipped", reason: "aizstāšana izslēgta" });
    expect(d.api.event).toHaveBeenCalledWith(job.id, expect.objectContaining({ kind: "message", text: expect.stringContaining("aizstāšana izslēgta") }));
    expect(d.api.claim).not.toHaveBeenCalled();
    expect(d.vpnLease).not.toHaveBeenCalled();
  });

  it("VPN aizņemts / vadība neatbild: ziņo vienreiz uz darbu, ne katrā 10 s mēģinājumā", async () => {
    const notified = new Set<string>();
    const d = deps({ vpnStatus: vi.fn(async () => null), vpnBusyNotified: notified });
    await processJob(tradeJob(), d);
    await processJob(tradeJob(), d);
    expect(d.api.event).toHaveBeenCalledTimes(1);
    expect(d.api.event).toHaveBeenCalledWith(tradeJob().id, expect.objectContaining({ text: expect.stringContaining("VPN vadība neatbild") }));
    expect(d.api.claim).not.toHaveBeenCalled();
  });

  it("dry-run neko neraksta serverim", async () => {
    const d = deps({ dryRun: true });
    const job = { ...tradeJob(), auto: { ...tradeJob().auto, standard: false } };
    expect((await processJob(job, d)).outcome).toBe("skipped");
    expect(d.api.event).not.toHaveBeenCalled();
  });
});

describe("j13: noklusējuma komersanta pārstāvis pēc firmas (worker)", () => {
  it("j31: B192-7 (Dzintarzeme) nekad lokāli nav standarta - pat ja serveris (kļūdaini) atzīmētu standarta un pārstāvis būtu pareizs", () => {
    const dza = { ...tradeJob(), vehicle: { ...tradeJob().vehicle, plate: "B192-7" }, auto: { ...tradeJob().auto, plate: "B192-7" } };
    for (const representative of ["Taivo Batins", "Taivo Batiņš", "", "Nils Valainis"]) {
      expect(localStandardCheck({ ...dza, representative }, NOW)).toEqual({ ok: false, reason: "B192 - tikai ar roku" });
    }
  });

  it("tukšs pārstāvis -> ĪRISS numurs: Nils Valainis, Dzintarzeme numurs: Taivo Batins; norādītais paliek", () => {
    const base = tradeJob();
    expect(jobRepresentative({ ...base, representative: "" })).toBe("Nils Valainis");
    expect(jobRepresentative({ ...base, representative: "", vehicle: { ...base.vehicle, plate: "B192-7" } })).toBe("Taivo Batins");
    expect(jobRepresentative({ ...base, representative: "Cits Cilvēks" })).toBe("Cits Cilvēks");
    expect(localStandardCheck({ ...base, representative: "" }, NOW)).toEqual({ ok: true, company: "iriss", flow: "tradeAct" });
  });
});

describe("22.12: siltajā sesijā save.js pats aizpilda (fillInSave), bez atsevišķa refill.js", () => {
  type Hooks = { beforeSave: () => Promise<boolean> };
  type Save = (input: Record<string, unknown>, hooks: Hooks) => Promise<unknown>;
  const warm = (save: Save, over: Record<string, unknown> = {}) => {
    const d = deps(over);
    d.runScript = vi.fn(async (step: string, input?: unknown, hooks?: unknown) =>
      step === "sync" ? { ...freeSync(input), closed: ["P02801"] } : save(input as Record<string, unknown>, hooks as Hooks),
    ) as never;
    return { ...d, fillInSave: true };
  };
  const steps = (d: { runScript: unknown }) => (d.runScript as { mock: { calls: unknown[][] } }).mock.calls.map((c) => c[0]);
  const resultOf = (d: ReturnType<typeof warm>) => (d.api.result.mock.calls[0] as unknown[])[1] as Record<string, unknown>;

  it("sync -> save -> sync; pirms klikšķa pajautā serverim; jau zināmi pārtrauktās kartītes nodod tālāk", async () => {
    let closed: unknown;
    const d = warm(async (input, hooks) => {
      closed = input.closedWaybills;
      expect(await hooks.beforeSave()).toBe(true);
      return { ok: true, waybillNo: "P02976", pdfPath: "pdf/x.pdf", csddModel: { makeId: "1", make: "VOLVO", modelId: "10", model: "V60" } };
    });
    expect((await processJob(autoJob(), d)).outcome).toBe("issued");
    expect(steps(d)).toEqual(["sync", "save", "sync"]);
    expect(closed).toEqual(["P02801"]);
    expect(resultOf(d)).toMatchObject({ ok: true, waybillNo: "P02976", csddModel: { model: "V60" } });
    const stages = d.api.event.mock.calls.map((c) => ((c as unknown[])[1] as { stage?: string }).stage).filter(Boolean);
    expect(stages).toEqual(["vpn", "checking", "filling", "saving", "pdf"]);
  });

  it("lietotājs atcēla, kamēr pilda formu -> Saglabāt netiek atļauts, rezultāta nav", async () => {
    const d = warm(async (_input, hooks) => ((await hooks.beforeSave()) ? { ok: true, waybillNo: "P1" } : { ok: false, outcome: "not_created", cancelled: true, error: "x" }));
    d.api.event = vi.fn(async (_id: string, b: { stage?: string }) => (b.stage === "saving" ? "cancelled" : "")) as never;
    expect((await processJob(autoJob(), d)).outcome).toBe("cancelled");
    expect(d.api.result).not.toHaveBeenCalled();
  });

  it("kļūda vai taimauts pirms atļaujas = pierādīti nav; pēc tās = nezināms; novēlots save vairs nedabū atļauju", async () => {
    let late: Hooks | null = null;
    const before = warm(async (_input, hooks) => {
      late = hooks;
      throw new Error("step_timeout:save");
    });
    expect((await processJob(autoJob(), before)).outcome).toBe("not_created");
    expect(await late!.beforeSave()).toBe(false);

    const after = warm(async (_input, hooks) => {
      await hooks.beforeSave();
      throw new Error("step_timeout:save");
    });
    expect((await processJob(autoJob(), after)).outcome).toBe("unknown");
    // Agrāks neskaidrs Saglabāt šim darbam: nezināms arī bez jaunas atļaujas.
    const stuck = warm(async () => ({ ok: false, outcome: "unknown", error: "saglabāšana šim darbam jau sākta" }));
    expect((await processJob(autoJob(), stuck)).outcome).toBe("unknown");
  });

  it("numurs aizņemts pēdējā pārbaudē -> kā līdz šim: skaidrs teksts un aktīvais numurs", async () => {
    const d = warm(async () => ({ ok: false, outcome: "not_created", busy: { waybillNo: "P02977", validUntil: "" }, error: "x" }));
    expect((await processJob(autoJob(), d)).outcome).toBe("plate_busy");
    expect(resultOf(d)).toMatchObject({ outcome: "not_created", activeWaybillNo: "P02977", errorReason: expect.stringContaining("CSDD aizņemts") });
  });

  it("modelis nav drošs -> jautājums cilvēkam rezultātā (arī aizstāšanā, pirms vecās «Pārtraukt»)", async () => {
    const choice = { kind: "model", make: { id: "2", name: "BMW" }, candidates: [] };
    const d = warm(async () => ({ ok: false, outcome: "not_created", choice, error: "modelis neviennozīmīgs: IX40" }));
    expect((await processJob(autoJob(), d)).outcome).toBe("not_created");
    expect(resultOf(d)).toMatchObject({ outcome: "not_created", choice });

    const job = { ...autoJob(), replaceWaybillNo: "P02812", knownWaybills: ["P02812"] };
    const replace = { ...job, auto: { ...(job.auto as object), replace: { waybillNo: "P02812" } } };
    const r = deps({
      sync: () => ({ ok: true, plates: { "B193-7": [{ waybillNo: "P02812", validUntil: "", brandModel: "" }] }, platesChecked: ["B193-7"] }),
      runScript: async () => ({ ok: false, nothingStopped: true, choice, error: "modelis neviennozīmīgs: IX40" }),
      replaceStopEnabled: true,
    });
    expect((await processJob(replace, r)).outcome).toBe("not_created");
    expect(scriptCalls(r).map((c) => c[0])).toEqual(["stop"]);
    expect((r.api.result.mock.calls[0] as unknown[])[1]).toMatchObject({ choice, errorReason: expect.stringContaining("Vecā P02812 paliek spēkā") });
  });
});
