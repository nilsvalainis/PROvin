import { describe, expect, it } from "vitest";
import {
  inProgressIsStale,
  isStaleWaybillRequest,
  parseWaybillRequest,
  pendingWaybillRequests,
  waybillPendingExpired,
  waybillRequestCancellable,
  waybillCancelConfirmText,
  waybillNoProgressMinutes,
  waybillRequestRetryable,
  waybillDisplayText,
  aivarsWaybillStatusPayload,
  remainingWaybillDays,
  waybillDocForCreator,
  remainingWaybillLabel,
  waybillAivarsReply,
  waybillChatPayload,
  waybillChatTimeline,
  waybillChatTimelineNewestFirst,
  waybillSoonTone,
  WAYBILL_WORKER_STAGE_TEXT,
  withWaybillLegacyTimeFixes,
  type WaybillRequest,
  type WaybillRequestsDoc,
} from "@/lib/iriss-waybill-requests";

const sample = (over: Partial<WaybillRequest> = {}): WaybillRequest => ({
  id: "wbr_abcdefgh",
  createdBy: "usr_abcdefgh",
  createdByName: "Jānis",
  createdAt: "2026-10-20T10:00:00.000Z",
  updatedAt: "2026-10-20T10:00:00.000Z",
  vehicle: { brandModel: "VW Passat", vin: "WVWZZZ3CZE1234567", plate: "B193-7", orderId: "" },
  routeFrom: "Bremen",
  routeTo: "Riga",
  validDays: 10,
  validHours: 48,
  validFrom: "2026-10-20",
  validUntil: "2026-10-30",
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

describe("waybill requests", () => {
  it("maps a legacy freeText field to noteUntrusted", () => {
    const raw = { ...sample(), freeText: "a\u0007b" } as Record<string, unknown>;
    delete raw.noteUntrusted;
    expect(parseWaybillRequest(raw)?.noteUntrusted).toBe("a b");
  });

  it("reads comment_untrusted and ISO validity timestamps", () => {
    const raw = {
      ...sample(),
      validFrom: "2026-10-20T16:50:00.000Z",
      validUntil: "2026-10-22T16:50:00.000Z",
      comment_untrusted: "B762 uz 48h",
    } as Record<string, unknown>;
    delete raw.noteUntrusted;
    const parsed = parseWaybillRequest(raw);
    expect(parsed?.noteUntrusted).toBe("B762 uz 48h");
    expect(parsed?.validFrom).toBe("2026-10-20T16:50:00.000Z");
    expect(parsed?.validHours).toBe(48);
  });

  it("parses a queued request and builds chat order", () => {
    const req = parseWaybillRequest(sample());
    expect(req?.status).toBe("queued");
    const doc: WaybillRequestsDoc = {
      version: 1,
      updatedAt: "2026-10-20T10:01:00.000Z",
      requests: [req!],
      events: [
        {
          id: "wbe_1",
          requestId: req!.id,
          kind: "received",
          text: "Saņemts",
          waybillNo: "",
          pdfUrl: "",
          createdAt: "2026-10-20T10:00:05.000Z",
          by: "aivars",
        },
      ],
    };
    const timeline = waybillChatTimeline(doc);
    expect(timeline.map((i) => i.type)).toEqual(["request", "event"]);
  });

  it("marks in-progress older than 30 min as stale", () => {
    const now = Date.parse("2026-10-20T11:00:00.000Z");
    expect(
      inProgressIsStale(
        sample({ status: "in_progress", pickedAt: "2026-10-20T10:00:00.000Z" }),
        now,
      ),
    ).toBe(true);
    expect(
      inProgressIsStale(
        sample({ status: "in_progress", pickedAt: "2026-10-20T10:50:00.000Z" }),
        now,
      ),
    ).toBe(false);
  });

  it("colors remaining days: orange under 5, expired at 0", () => {
    const now = new Date("2026-10-20T12:00:00.000Z");
    expect(remainingWaybillDays("2026-10-26T12:00:00.000Z", now)).toBe(6);
    expect(waybillSoonTone(6)).toBe("ok");
    expect(waybillSoonTone(4)).toBe("soon");
    expect(waybillSoonTone(0)).toBe("expired");
  });

  it("reads lastReplyText and builds Aivars status plus result per request", () => {
    const raw = { ...sample(), last_reply_text: "CSDD: izdota B193-7" };
    const parsed = parseWaybillRequest(raw);
    expect(parsed?.lastReplyText).toBe("CSDD: izdota B193-7");
    const issued = sample({
      status: "issued",
      waybillNo: "B861-6",
      pdfUrl: "/api/admin/iriss-pavadzimes/wb1/pdf",
      lastReplyText: "",
    });
    const reply = waybillAivarsReply(issued, [
      {
        id: "wbe_2",
        requestId: issued.id,
        kind: "issued",
        text: "Izdota B861-6",
        waybillNo: "B861-6",
        pdfUrl: "/api/admin/iriss-pavadzimes/wb1/pdf",
        createdAt: "2026-10-20T10:05:00.000Z",
        by: "aivars",
      },
    ]);
    expect(reply.statusLabel).toBe("Izdota");
    expect(reply.text).toBe("Izdota B861-6");
    expect(reply.waybillNo).toBe("B861-6");
    const payload = waybillChatPayload({
      version: 1,
      updatedAt: "2026-10-20T10:05:00.000Z",
      requests: [sample({ status: "issued", waybillNo: "B861-6", lastReplyText: "Izdota B861-6" })],
      events: [],
    });
    expect(payload.replies[0]?.status).toBe("issued");
    expect(payload.replies[0]?.text).toBe("Izdota B861-6");
    expect(payload.replies[0]?.waybillNo).toBe("B861-6");
  });
});

describe("novecojuši pieprasījumi (24 h bez virzības)", () => {
  it("Gaida/Izveido ilgāk par 24 h kopš pēdējām izmaiņām ir novecojis; izrakstīta un kļūda nav", () => {
    const t = Date.parse("2026-10-21T10:00:00.000Z");
    const q = sample({ status: "queued", createdAt: "2026-10-20T09:00:00.000Z", updatedAt: "2026-10-20T09:00:00.000Z" });
    expect(isStaleWaybillRequest(q, t)).toBe(true);
    expect(isStaleWaybillRequest({ ...q, updatedAt: "2026-10-20T11:00:00.000Z" }, t)).toBe(false);
    expect(isStaleWaybillRequest({ ...q, status: "in_progress" }, t)).toBe(true);
    expect(isStaleWaybillRequest({ ...q, status: "issued" }, t)).toBe(false);
    expect(isStaleWaybillRequest({ ...q, status: "error" }, t)).toBe(false);
  });

  it("atbildē statuss 'Novecojis', ieraksts nemainās", () => {
    const q = sample({ status: "queued", createdAt: "2026-10-20T09:00:00.000Z", updatedAt: "2026-10-20T09:00:00.000Z" });
    const before = JSON.stringify(q);
    const reply = waybillAivarsReply(q, [], Date.parse("2026-10-22T09:00:00.000Z"));
    expect(reply.statusLabel).toBe("Novecojis");
    expect(reply.status).toBe("queued");
    expect(JSON.stringify(q)).toBe(before);
  });

  it("tirdzniecības akta lauki tiek nolasīti; bez tradeAct pārstāvis netiek glabāts", () => {
    const raw = { ...sample(), tradeAct: true, representative: "Taivo Batiņš" };
    expect(parseWaybillRequest(raw)).toMatchObject({ tradeAct: true, representative: "Taivo Batiņš" });
    expect(parseWaybillRequest({ ...sample(), representative: "X" })).toMatchObject({ tradeAct: false, representative: "" });
  });
});

describe("honest status (cancel, test mode, expiry)", () => {
  const nowMs = Date.parse("2026-10-23T12:30:00.000Z");
  const q = (over: Partial<WaybillRequest> = {}) =>
    sample({ createdAt: "2026-10-23T12:00:00.000Z", updatedAt: "2026-10-23T12:00:00.000Z", validUntil: "2026-10-23T13:00:00.000Z", ...over });

  it("07.11: cancellable in any state before Izdota (waiting, at the automation, at Aivars)", () => {
    expect(waybillRequestCancellable(q())).toBe(true);
    expect(waybillRequestCancellable(q({ status: "in_progress", pickedBy: "aivars" }))).toBe(true);
    expect(waybillRequestCancellable(q({ status: "in_progress", pickedBy: "auto" }))).toBe(true);
    // 22.12: arī «Kļūda» - dežūra to var atkārtot, tāpēc pirms pavadzīmes ar roku to atceļ.
    expect(waybillRequestCancellable(q({ status: "error" }))).toBe(true);
    for (const status of ["issued", "cancelled"] as const) {
      expect(waybillRequestCancellable(q({ status }))).toBe(false);
    }
    expect(waybillCancelConfirmText(q())).toBe("Automātika to vairs neizrakstīs.");
    expect(waybillCancelConfirmText(q({ status: "in_progress", pickedBy: "aivars" }))).toContain("Darbu jau sāka cits cilvēks");
    expect(waybillCancelConfirmText(q({ status: "in_progress", pickedBy: "auto" }))).toContain("Darbu jau sāka automātika");
  });

  it("07.11: no news for > 5 min shows minutes and allows retry; fresh work does not", () => {
    const at = (minAgo: number) => new Date(nowMs - minAgo * 60_000).toISOString();
    const quiet = q({ status: "in_progress", pickedBy: "aivars", pickedAt: at(12), updatedAt: at(12) });
    expect(waybillNoProgressMinutes(quiet, nowMs)).toBe(12);
    expect(waybillRequestRetryable(quiet, nowMs)).toBe(true);
    expect(waybillAivarsReply(quiet, [], nowMs).text).toBe("Nav ziņu 12 min. Ja CSDD pavadzīmes vēl nav, vari atcelt vai atkārtot.");
    const fresh = q({ status: "in_progress", pickedBy: "aivars", pickedAt: at(2), updatedAt: at(2) });
    expect(waybillNoProgressMinutes(fresh, nowMs)).toBeNull();
    expect(waybillRequestRetryable(fresh, nowMs)).toBe(false);
    expect(waybillNoProgressMinutes(q({ updatedAt: at(30) }), nowMs)).toBeNull();
  });

  it("history shows the CSDD word Pārtraukt, never anulēt (stored text unchanged)", () => {
    expect(waybillDisplayText("Iepriekšējā pavadzīme P02873 CSDD anulēta.")).toBe("Iepriekšējā pavadzīme P02873 CSDD pārtraukta.");
    expect(waybillDisplayText("Iepriekšējā P1 anulēta, jauno izraksta Aivars.")).toBe("Iepriekšējā P1 pārtraukta, jauno izraksta Aivars.");
    expect(waybillDisplayText("Anulēšana neizdevās")).toBe("Pārtraukšana neizdevās");
    expect(waybillDisplayText("Neko neanulēju")).toBe("Neko neanulēju");
  });

  it("status for Aivars (GET /:id): cancelled says so, no comment or creator", () => {
    const payload = aivarsWaybillStatusPayload(q({ status: "cancelled", noteUntrusted: "slepens" }));
    expect(payload).toMatchObject({ status: "cancelled", cancelled: true });
    expect(JSON.stringify(payload)).not.toContain("slepens");
  });

  it("reply text: test mode, live automation, expired, cancelled and real worker stage", () => {
    const test = { mode: "test" as const, isStandard: () => true };
    const live = { mode: "live" as const, isStandard: () => true };
    expect(waybillAivarsReply(q(), [], nowMs, test)).toMatchObject({
      text: "Automātika nestrādā - pavadzīme pati netiks izrakstīta. Jāizraksta cilvēkam CSDD.",
      statusLabel: "Vajag cilvēku",
      autoMode: "test",
      autoStandard: true,
    });
    // j16: pirmās 2 min - "Rindā automātikai"; pēc tam skaidri "nesāka" (nekad kluss Gaida).
    const fresh = q({ createdAt: "2026-10-23T12:29:00.000Z", updatedAt: "2026-10-23T12:29:00.000Z" });
    expect(waybillAivarsReply(fresh, [], nowMs, live).text).toBe("Rindā automātikai. Sāks pēc brīža.");
    expect(waybillAivarsReply(q(), [], nowMs, live).text).toBe(
      "Automātika 2 min laikā darbu nesāka (CSDD savienojums vai serveris nav pieejams). Ja steidzami - izraksti CSDD ar roku un šo atcel.",
    );
    // Automātikas ziņa (updatedAt) taimeri neatliek.
    expect(waybillAivarsReply(q({ updatedAt: "2026-10-23T12:29:50.000Z" }), [], nowMs, live).text).toContain("nesāka");
    // Nestandarta: iemesls redzams.
    const notAuto = { mode: "live" as const, isStandard: () => false, reasonFor: () => "numurs aizņemts" };
    expect(waybillAivarsReply(fresh, [], nowMs, notAuto)).toMatchObject({
      text: "Automātika to nedara (numurs aizņemts). Jāizdara cilvēkam CSDD, tad šo pieprasījumu atcel.",
      statusLabel: "Vajag cilvēku",
      autoStandard: false,
      autoReason: "numurs aizņemts",
    });
    expect(waybillAivarsReply(q({ validUntil: "2026-10-23T12:10:00.000Z" }), [], nowMs, live)).toMatchObject({
      text: "Termiņš beidzies - atcel un izveido jaunu",
      expired: true,
    });
    expect(waybillAivarsReply(q({ status: "cancelled" }), [], nowMs)).toMatchObject({ statusLabel: "Atcelts", text: "Atcelts." });
    expect(waybillAivarsReply(q({ kind: "stop", stopWaybillNo: "P02819", status: "queued", lastReplyText: "Saņemts. Rindā: pārtraukt CSDD." }), [], nowMs)).toMatchObject({
      statusLabel: "Gaida",
      text: "Saņemts. Rindā: pārtraukt CSDD.",
    });
    expect(waybillAivarsReply(q({ kind: "stop", status: "issued", lastReplyText: "Pārtraukta CSDD." }), [], nowMs).statusLabel).toBe("Pārtraukta");
    expect(waybillAivarsReply(q({ status: "in_progress", pickedAt: "2026-10-23T12:29:00.000Z", stage: "saving" }), [], nowMs)).toMatchObject({
      statusLabel: "Izveido",
      text: "Saglabā CSDD...",
      stage: "saving",
    });
    // j16: solis nav mainījies > 4 min - godīgs teksts (pēc Saglabāt: pārbaudi CSDD).
    expect(
      waybillAivarsReply(q({ status: "in_progress", pickedAt: "2026-10-23T12:20:00.000Z", stage: "saving", stageAt: "2026-10-23T12:21:00.000Z" }), [], nowMs).text,
    ).toBe("Automātika nav ziņojusi 9 min (pēdējais solis: Saglabā CSDD). Iespējams, pavadzīme CSDD jau ir - pārbaudi, pirms atkārto.");
    expect(
      waybillAivarsReply(q({ status: "in_progress", pickedAt: "2026-10-23T12:20:00.000Z", stage: "vpn", stageAt: "2026-10-23T12:25:00.000Z" }), [], nowMs).text,
    ).toBe("Automātika nav ziņojusi 5 min (pēdējais solis: Gaida CSDD savienojumu (VPN)). Pavadzīme vēl nav saglabāta.");
  });

  it("parses cancelled status and worker stage; unknown stage is dropped", () => {
    expect(parseWaybillRequest({ ...sample(), status: "cancelled", stage: "vpn" })).toMatchObject({ status: "cancelled", stage: "vpn" });
    expect(parseWaybillRequest({ ...sample(), kind: "stop", stopWaybillNo: "P02819" })).toMatchObject({
      kind: "stop",
      stopWaybillNo: "P02819",
    });
    expect(parseWaybillRequest(sample())?.kind).toBe("create");
    expect(WAYBILL_WORKER_STAGE_TEXT.annulling).toBe("Pārtrauc iepriekšējo pavadzīmi CSDD...");
    expect(WAYBILL_WORKER_STAGE_TEXT.annulling).not.toMatch(/anul/i);
    expect(parseWaybillRequest({ ...sample(), stage: "partraukt" })?.stage).toBe("");
  });

  it("queued pēc pieprasītā termiņa vairs nav rindā; izdota paliek", () => {
    expect(waybillPendingExpired(q({ validUntil: "2026-10-23T12:10:00.000Z" }), nowMs)).toBe(true);
    expect(waybillPendingExpired(q({ validUntil: "2026-10-23T13:00:00.000Z" }), nowMs)).toBe(false);
    expect(waybillPendingExpired(q({ status: "issued", validUntil: "2026-10-23T12:10:00.000Z" }), nowMs)).toBe(false);
    expect(waybillPendingExpired(q({ status: "in_progress", validUntil: "2026-10-23T12:10:00.000Z" }), nowMs)).toBe(false);
    expect(waybillPendingExpired(q({ validUntil: "nav-datums" }), nowMs)).toBe(false);
  });

  it("pending list skips cancelled, stale and expired requests", () => {
    const rows = [
      q({ id: "wbr_ok" }),
      q({ id: "wbr_cx", status: "cancelled" }),
      q({ id: "wbr_exp", validUntil: "2026-10-23T12:10:00.000Z" }),
      q({ id: "wbr_old", createdAt: "2026-10-22T10:00:00.000Z", updatedAt: "2026-10-22T10:00:00.000Z" }),
    ];
    expect(pendingWaybillRequests(rows, nowMs).map((r) => r.id)).toEqual(["wbr_ok"]);
  });
});

describe("j13: Pavadzīmes atveras ar jaunāko augšā", () => {
  it("čata laika josla: jaunākais pieprasījums augšā, tā notikumi tieši zem tā hronoloģiski", () => {
    const old = sample({ id: "wbr_old00000", createdAt: "2026-10-20T08:00:00.000Z" });
    const mid = sample({ id: "wbr_mid00000", createdAt: "2026-10-21T08:00:00.000Z" });
    const neu = sample({ id: "wbr_new00000", createdAt: "2026-10-22T08:00:00.000Z" });
    const ev = (id: string, requestId: string, createdAt: string) => ({
      id, requestId, kind: "message" as const, text: id, waybillNo: "", pdfUrl: "", createdAt, by: "aivars",
    });
    const doc: WaybillRequestsDoc = {
      version: 1,
      updatedAt: "2026-10-22T09:00:00.000Z",
      requests: [old, neu, mid],
      events: [ev("e_old2", old.id, "2026-10-22T09:00:00.000Z"), ev("e_old1", old.id, "2026-10-20T08:01:00.000Z"), ev("e_new1", neu.id, "2026-10-22T08:01:00.000Z")],
    };
    const shown = waybillChatTimelineNewestFirst(waybillChatTimeline(doc)).map((i) => (i.type === "request" ? i.request.id : i.event.id));
    expect(shown).toEqual(["wbr_new00000", "e_new1", "wbr_mid00000", "wbr_old00000", "e_old1", "e_old2"]);
  });
});

describe("withWaybillLegacyTimeFixes (j57: P00746 - CSDD laiki pārrakstīti tikai šim ierakstam)", () => {
  it("izdotai P00746 pārrakstā laikus uz CSDD piešķirtajiem", () => {
    const req = sample({ id: "wbr_p746", status: "issued", waybillNo: "P00746", validFrom: "2026-10-24T09:00:00.000Z", validUntil: "2026-10-26T16:10:00.000Z" });
    const [fixed] = withWaybillLegacyTimeFixes([req]);
    expect(fixed).toMatchObject({ validFrom: "2026-10-24T17:49:00.000Z", validUntil: "2026-10-26T18:49:00.000Z" });
  });

  it("neaiztiek citu pavadzīmju numurus, pat ja tie nejauši sakrīt virknes formā", () => {
    const req = sample({ id: "wbr_other", status: "issued", waybillNo: "P00747" });
    const [untouched] = withWaybillLegacyTimeFixes([req]);
    expect(untouched).toBe(req);
  });

  it("neaiztiek P00746, kamēr tā nav izdota (gaida/kļūda/atcelts)", () => {
    const queued = sample({ id: "wbr_q", status: "queued", waybillNo: "P00746" });
    const [untouched] = withWaybillLegacyTimeFixes([queued]);
    expect(untouched).toBe(queued);
  });

  it("ir idempotents - otrreiz piemērojot nekas vairāk nemainās", () => {
    const req = sample({ id: "wbr_p746", status: "issued", waybillNo: "P00746", validFrom: "2026-10-24T09:00:00.000Z", validUntil: "2026-10-26T16:10:00.000Z" });
    const once = withWaybillLegacyTimeFixes([req]);
    const twice = withWaybillLegacyTimeFixes(once);
    expect(twice).toBe(once);
  });
});

describe("remainingWaybillLabel", () => {
  const now = new Date("2026-10-26T20:00:00.000Z");
  it("1 h pavadzīme: minūtes, ne 'vēl 1 d.'", () => {
    expect(remainingWaybillLabel("2026-10-26T20:58:00.000Z", now)).toBe("vēl 58 min");
  });
  it("līdz 24 h - stundas, tālāk dienas un stundas", () => {
    expect(remainingWaybillLabel("2026-10-27T07:30:00.000Z", now)).toBe("vēl 11 h");
    expect(remainingWaybillLabel("2026-10-28T11:30:00.000Z", now)).toBe("vēl 1 d. 15 h");
    expect(remainingWaybillLabel("2026-10-28T20:00:00.000Z", now)).toBe("vēl 2 d.");
  });
  it("beigusies un nederīgs datums", () => {
    expect(remainingWaybillLabel("2026-10-26T19:00:00.000Z", now)).toBe("beigusies");
    expect(remainingWaybillLabel("", now)).toBe("");
  });
});

describe("waybillDocForCreator (partneris redz tikai savus)", () => {
  it("atstāj tikai šī lietotāja pieprasījumus un to notikumus", () => {
    const base = { version: 1 as const, updatedAt: "", requests: [], events: [] };
    const doc = {
      ...base,
      requests: [
        { id: "a", createdBy: "usr_partner" },
        { id: "b", createdBy: "env-admin" },
        { id: "c", createdBy: "usr_toms" },
      ] as unknown as WaybillRequestsDoc["requests"],
      events: [
        { id: "e1", requestId: "a" },
        { id: "e2", requestId: "b" },
      ] as unknown as WaybillRequestsDoc["events"],
    };
    const mine = waybillDocForCreator(doc, "usr_partner");
    expect(mine.requests.map((r) => r.id)).toEqual(["a"]);
    expect(mine.events.map((e) => e.id)).toEqual(["e1"]);
  });
});
