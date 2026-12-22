import "server-only";

import { randomBytes } from "node:crypto";
import { createJsonDocStore } from "@/lib/b2b-json-doc-store";
import { appendStaffAudit } from "@/lib/staff-store";
import { sendAdminPush } from "@/lib/admin-push";
import type { AdminPushMessage } from "@/lib/admin-push-shared";
import {
  waybillCancelMaybeSavedMessage,
  waybillPushIsMaybeSaved,
  waybillPushMessage,
  waybillPushRecipients,
} from "@/lib/iriss-waybill-push";
import { waybillAddressText, type CsddModelChoice, type WaybillAddress } from "@/lib/iriss-csdd-catalog";
import { sanitizeNoteUntrusted, waybillCsddSelection, waybillValidityWindow, type CreateWaybillInput } from "@/lib/iriss-waybill-create";
import {
  emptyWaybillRequestsDoc,
  inProgressIsStale,
  isStaleWaybillRequest,
  parseWaybillClientRequestId,
  waybillNoProgressMinutes,
  parseWaybillRequestsDoc,
  pendingWaybillRequestForPlate,
  pendingWaybillRequests,
  waybillPendingExpired,
  WaybillPendingSamePlateError,
  waybillRequestCancellable,
  withWaybillLegacyTimeFixes,
  modelQuestionField,
  waybillReplaceOffer,
  type WaybillFailureOutcome,
  type WaybillWorkerStage,
  type WaybillRequest,
  type WaybillRequestEvent,
  type WaybillRequestEventKind,
  type WaybillRequestStatus,
  type WaybillRequestsDoc,
} from "@/lib/iriss-waybill-requests";
import { displayDealerPlate } from "@/lib/iriss-waybill-plates";
import { saveCsddPlatesReport } from "@/lib/iriss-waybill-csdd-plates-store";
import {
  isWaybillCsddNo,
  isWaybillStopRequest,
  normalizeWaybillCsddNo,
  pendingStopForWaybill,
  WAYBILL_STOP_DONE_TEXT,
  WAYBILL_STOP_QUEUED_TEXT,
} from "@/lib/iriss-waybill-stop";

const DOC_KEY = "queue";

const store = createJsonDocStore<WaybillRequestsDoc>({
  blobPrefix: "iriss-waybill-requests/",
  dirName: "iriss-waybill-requests",
  isSafeKey: (key) => key === DOC_KEY,
  parse: parseWaybillRequestsDoc,
  empty: emptyWaybillRequestsDoc,
});

let writeChain: Promise<unknown> = Promise.resolve();

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeChain.then(fn, fn);
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function mutateDoc<R>(
  mutate: (doc: WaybillRequestsDoc) => { value: R; next?: WaybillRequestsDoc } | Promise<{ value: R; next?: WaybillRequestsDoc }>,
): Promise<R> {
  return withLock(() =>
    store.update(DOC_KEY, async (doc) => {
      const decision = await mutate(doc);
      if (decision.next === undefined) return { value: decision.value };
      return { value: decision.value, next: { ...decision.next, updatedAt: new Date().toISOString() } };
    }),
  );
}

function newId(prefix: string): string {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function pushEvent(
  doc: WaybillRequestsDoc,
  input: Omit<WaybillRequestEvent, "id" | "createdAt"> & { createdAt?: string },
): WaybillRequestsDoc {
  const event: WaybillRequestEvent = {
    id: newId("wbe"),
    createdAt: input.createdAt ?? new Date().toISOString(),
    requestId: input.requestId,
    kind: input.kind,
    text: input.text,
    waybillNo: input.waybillNo,
    pdfUrl: input.pdfUrl,
    by: input.by,
  };
  return { ...doc, events: [...doc.events, event].slice(-4000) };
}

export async function readWaybillRequestsDoc(): Promise<WaybillRequestsDoc> {
  const doc = await store.read(DOC_KEY);
  const requests = withWaybillLegacyTimeFixes(doc.requests);
  return requests === doc.requests ? doc : { ...doc, requests };
}

export async function createWaybillRequest(input: {
  createdBy: string;
  createdByName: string;
  payload: CreateWaybillInput;
  plateBusyAtCreate?: boolean;
  /** Apstiprinātā pārtraucamā pavadzīme (tikai, ja plateBusyAtCreate). */
  replaceWaybillNo?: string;
  /** Pārlūka iesniegšanas atslēga: tā pati atslēga (tas pats lietotājs un numurs) -> tas pats pieprasījums. */
  clientRequestId?: string;
}): Promise<WaybillRequest> {
  const clientRequestId = parseWaybillClientRequestId(input.clientRequestId);
  const now = new Date().toISOString();
  const payload = input.payload;
  const request: WaybillRequest = {
    id: newId("wbr"),
    createdBy: input.createdBy,
    createdByName: input.createdByName.slice(0, 120),
    createdAt: now,
    updatedAt: now,
    vehicle: {
      brandModel: payload.brandModel.slice(0, 120),
      vin: payload.vin,
      plate: payload.plate,
      orderId: payload.orderId.slice(0, 80),
    },
    routeFrom: payload.routeFrom,
    routeTo: payload.routeTo,
    validDays: payload.validDays,
    validHours: payload.validHours,
    validFrom: payload.validFrom,
    validUntil: payload.validUntil,
    noteUntrusted: sanitizeNoteUntrusted(payload.noteUntrusted),
    status: "queued",
    waybillNo: "",
    pdfUrl: "",
    errorReason: "",
    lastReplyText: "Saņemts. Rindā.",
    attempts: 1,
    pickedBy: "",
    pickedAt: "",
    plateBusyAtCreate: input.plateBusyAtCreate === true,
    kind: "create",
    stopWaybillNo: "",
    replaceWaybillNo:
      input.plateBusyAtCreate === true && /^P\d{5,6}$/.test(String(input.replaceWaybillNo || "").toUpperCase())
        ? String(input.replaceWaybillNo).toUpperCase()
        : "",
    autoDisabled: false,
    tradeAct: payload.tradeAct === true,
    representative: payload.tradeAct === true || payload.csddRepresentative ? payload.representative.slice(0, 60) : "",
    stage: "",
    stageAt: "",
    dropboxPath: "",
    dropboxError: "",
    dropboxAt: "",
    ...(clientRequestId ? { clientRequestId } : {}),
    ...waybillCsddSelection(payload),
  };
  const saved = await mutateDoc<{ request: WaybillRequest; duplicate: boolean }>((doc) => {
    // 07.11 (B762): dubults klikšķis / atkārtots POST ar to pašu atslēgu - tas pats pieprasījums, ne otrs un ne 409.
    const same = clientRequestId ? findWaybillByClientRequestId(doc.requests, input.createdBy, clientRequestId, request.vehicle.plate) : null;
    if (same) return { value: { request: same, duplicate: true } };
    // Zem tās pašas slēdzenes: divi vienlaicīgi pieprasījumi vienam numuram nevar abi nonākt rindā.
    const pending = pendingWaybillRequestForPlate(doc.requests, request.vehicle.plate);
    if (pending) throw new WaybillPendingSamePlateError(pending);
    let next: WaybillRequestsDoc = { ...doc, requests: [request, ...doc.requests].slice(0, 2000) };
    next = pushEvent(next, {
      requestId: request.id,
      kind: "received",
      text: "Saņemts. Rindā.",
      waybillNo: "",
      pdfUrl: "",
      by: input.createdBy,
    });
    return { value: { request, duplicate: false }, next };
  });
  if (saved.duplicate) return saved.request;
  await recordWaybillAudit({
    userId: input.createdBy,
    action: "waybill_requested",
    target: request.id,
    meta: {
      vin: request.vehicle.vin,
      plate: request.vehicle.plate,
      brandModel: request.vehicle.brandModel,
      routeFrom: request.routeFrom,
      routeTo: request.routeTo,
      tradeAct: request.tradeAct,
      // Lietotāja apstiprinātā pārtraucamā pavadzīme ("Vai tiešām pārtraukt iepriekšējo..." -> Jā); tukšs = nekas.
      replaceWaybillNo: request.replaceWaybillNo ?? "",
      noteUntrusted: request.noteUntrusted.slice(0, 200),
    },
  });
  return request;
}

/** Tā paša lietotāja pieprasījums ar to pašu iesniegšanas atslēgu un numuru (pēdējās 24 h). */
export function findWaybillByClientRequestId(
  requests: readonly WaybillRequest[],
  createdBy: string,
  clientRequestId: string,
  plate: string,
  nowMs = Date.now(),
): WaybillRequest | null {
  const want = plate.trim().toUpperCase().replace(/[\s-]/g, "");
  return (
    requests.find((r) => {
      if (r.clientRequestId !== clientRequestId || r.createdBy !== createdBy) return false;
      if (r.vehicle.plate.trim().toUpperCase().replace(/[\s-]/g, "") !== want) return false;
      const t = Date.parse(r.createdAt);
      return Number.isFinite(t) && nowMs - t <= 24 * 60 * 60 * 1000;
    }) ?? null
  );
}

export type QueueWaybillStopInput = {
  createdBy: string;
  createdByName: string;
  waybillNo: string;
  plate: string;
  brandModel: string;
  vin?: string;
  orderId?: string;
  validFrom?: string;
  validUntil?: string;
};

export type QueueWaybillStopResult =
  | { ok: true; request: WaybillRequest; alreadyQueued: boolean }
  | { ok: false; reason: "pending"; pending: WaybillRequest }
  | { ok: false; reason: "invalid_number" };

/** «Pārtraukt» darbs (kind=stop): tikai CSDD «Pārtraukt» šim numuram, bez jaunas izdošanas. Kopš 22.12 to izpilda automātika. */
function buildStopRequest(input: QueueWaybillStopInput, now: string): WaybillRequest {
  const waybillNo = normalizeWaybillCsddNo(input.waybillNo);
  const plate = displayDealerPlate(input.plate) || input.plate.trim().toUpperCase();
  const validUntil = input.validUntil?.trim() || now;
  return {
    id: newId("wbr"),
    createdBy: input.createdBy,
    createdByName: input.createdByName.slice(0, 120),
    createdAt: now,
    updatedAt: now,
    vehicle: {
      brandModel: input.brandModel.slice(0, 120),
      vin: (input.vin ?? "").trim().toUpperCase().slice(0, 17),
      plate,
      orderId: (input.orderId ?? "").slice(0, 80),
    },
    routeFrom: "",
    routeTo: "",
    validDays: 1,
    validHours: 1,
    validFrom: input.validFrom?.trim() || now,
    validUntil,
    noteUntrusted: "",
    status: "queued",
    waybillNo: "",
    pdfUrl: "",
    errorReason: "",
    lastReplyText: WAYBILL_STOP_QUEUED_TEXT,
    attempts: 1,
    pickedBy: "",
    pickedAt: "",
    plateBusyAtCreate: true,
    replaceWaybillNo: "",
    kind: "stop",
    stopWaybillNo: waybillNo,
    autoDisabled: false,
    tradeAct: false,
    representative: "",
    stage: "",
    stageAt: "",
    dropboxPath: "",
    dropboxError: "",
    dropboxAt: "",
  };
}

/**
 * Rinda: CSDD «Pārtraukt» šo pavadzīmi, bez jaunas izdošanas (izpilda automātika; B192-7 - cilvēks). Dubults POST atgriež to pašu pieprasījumu.
 */
export async function queueWaybillStop(input: QueueWaybillStopInput): Promise<QueueWaybillStopResult> {
  const waybillNo = normalizeWaybillCsddNo(input.waybillNo);
  if (!isWaybillCsddNo(waybillNo)) return { ok: false, reason: "invalid_number" };
  const plate = displayDealerPlate(input.plate) || input.plate.trim().toUpperCase();
  const now = new Date().toISOString();
  const result = await mutateDoc<QueueWaybillStopResult>((doc) => {
    const existing = pendingStopForWaybill(doc.requests, waybillNo, plate);
    if (existing) return { value: { ok: true, request: existing, alreadyQueued: true } };
    const pending = pendingWaybillRequestForPlate(doc.requests, plate);
    if (pending) return { value: { ok: false, reason: "pending", pending } };
    const request = buildStopRequest({ ...input, waybillNo, plate }, now);
    let next: WaybillRequestsDoc = { ...doc, requests: [request, ...doc.requests].slice(0, 2000) };
    next = pushEvent(next, {
      requestId: request.id,
      kind: "received",
      text: WAYBILL_STOP_QUEUED_TEXT,
      waybillNo,
      pdfUrl: "",
      by: input.createdBy,
    });
    return { value: { ok: true, request, alreadyQueued: false }, next };
  });
  if (result.ok && !result.alreadyQueued) {
    await recordWaybillAudit({
      userId: input.createdBy,
      action: "waybill_requested",
      target: result.request.id,
      meta: { kind: "stop", waybillNo, plate, brandModel: input.brandModel.slice(0, 120) },
    });
  }
  return result;
}

/** Iela vairs nav brīvs teksts: koka mezgls un tā CSDD nosaukums. */
function chosenStreet(address: WaybillAddress, street: { id: string; name: string }): Pick<WaybillRequest, "address" | "routeFrom"> {
  const { street: _typed, ...rest } = address;
  const next = { ...rest, kavId: street.id, path: [...address.path, street.name] };
  return { address: next, routeFrom: waybillAddressText(next) };
}

export async function retryWaybillRequest(input: {
  id: string;
  actorId: string;
  actorName: string;
  /** Cilvēka izvēlēts modelis: tikai pieprasījumam, kas to jautā (modelQuestion). Apstiprinātā aizstāšana paliek, kāda bija. */
  csddModel?: CsddModelChoice;
  /** Izvēlētā iela no jautājuma kandidātiem (addressQuestion). */
  addressId?: string;
}): Promise<WaybillRequest | null> {
  const updated = await mutateDoc((doc) => {
    const current = doc.requests.find((r) => r.id === input.id);
    if (!current) return { value: null };
    // Novecojis "Izveido" (24 h bez virzības) arī drīkst atkārtot; tad tas atkal ir tagadējs.
    // 07.11: arī "Izveido" bez ziņām > 5 min (iestrēdzis) - tad darbs iet Aivaram ar norādi vispirms pārbaudīt CSDD.
    const quietMin = current.status === "in_progress" ? waybillNoProgressMinutes(current) : null;
    if (current.status !== "error" && current.status !== "queued" && !isStaleWaybillRequest(current) && quietMin == null) {
      return { value: null };
    }
    // «Pārrakstīt» gaida «Pārtraukt»: atkārtot tagad nozīmētu izrakstīt pāri aktīvajai pavadzīmei.
    if (current.waitStopId) return { value: null };
    // 22.12: nezināms rezultāts pēc Saglabāt / «Pārtraukt» - šo darbu vairs neatkārto (sk. WAYBILL_RETRY_CHECK_CSDD_TEXT).
    if (current.status === "error" && current.handoffCheckCsdd) return { value: null };
    if (input.csddModel && !(current.status === "error" && current.modelQuestion)) return { value: null };
    // Vecā lapā nospiests «Atkārtot», kad dežūra to jau ielika rindā: tas pats darbs, nevis vēl viens mēģinājums.
    const last = doc.events.filter((e) => e.requestId === current.id).at(-1);
    if (current.status === "queued" && last?.by === "dezura" && last.kind === "received") return { value: current };
    const street = input.addressId ? current.addressQuestion?.candidates.find((c) => c.id === input.addressId) : undefined;
    if (input.addressId && !(current.status === "error" && street && current.address)) return { value: null };
    const now = new Date().toISOString();
    // Pārējām kļūdām nekas CSDD nav izveidots: atkal parasts darbs automātikai, derīgums no šī brīža (kā settleResubmitAfterStop).
    const validity = current.status === "error" && current.validHours ? waybillValidityWindow(current.validHours, new Date(now)) : null;
    const wasWorking = current.status === "in_progress";
    const handoff = wasWorking
      ? {
          autoDisabled: true,
          handoffReason: `atkārtots pēc ${quietMin ?? "?"} min bez ziņām`,
          handoffCheckCsdd: true,
          handoffAt: now,
        }
      : current.status === "error"
        ? { autoDisabled: false, handoffReason: "", handoffAt: "", ...(validity ? { validFrom: validity.validFrom, validUntil: validity.validUntil } : {}) }
        : {};
    const nextReq: WaybillRequest = {
      ...current,
      ...handoff,
      ...(input.csddModel ? { csddModel: input.csddModel } : {}),
      ...(street && current.address ? chosenStreet(current.address, street) : {}),
      status: "queued",
      errorReason: "",
      activeWaybillNo: "",
      modelQuestion: undefined,
      addressQuestion: undefined,
      lastReplyText: wasWorking
        ? `Atkārtots (mēģinājums ${current.attempts + 1}). Vispirms jāpārbauda CSDD, vai pavadzīme jau nav izveidota - to dara cilvēks.`
        : `Atkārtots (mēģinājums ${current.attempts + 1}).`,
      attempts: current.attempts + 1,
      pickedBy: "",
      pickedAt: "",
      stage: "",
      stageAt: "",
      updatedAt: now,
    };
    let next = {
      ...doc,
      requests: doc.requests.map((r) => (r.id === current.id ? nextReq : r)),
    };
    next = pushEvent(next, {
      requestId: current.id,
      kind: "received",
      text: `Atkārtots (mēģinājums ${nextReq.attempts}).`,
      waybillNo: "",
      pdfUrl: "",
      by: input.actorId,
    });
    return { value: nextReq, next };
  });
  if (updated) {
    await recordWaybillAudit({
      userId: input.actorId,
      action: "waybill_retry",
      target: updated.id,
      meta: { attempts: updated.attempts },
    });
  }
  return updated;
}

export type ReplaceBusyWaybillResult =
  | { ok: true; request: WaybillRequest; stop: WaybillRequest }
  | { ok: false; reason: "not_found" | "not_offered" | "pending"; pendingId?: string };

export const WAYBILL_RESUBMIT_WAIT_TEXT = (no: string) => `Vispirms CSDD «Pārtraukt» ${no}, pēc tam tiks izrakstīta jaunā.`;

/**
 * «Pārrakstīt (pārtraukt P0xxxx un izrakstīt jaunu)»: automātika atteica (numurs CSDD aizņemts).
 * 1) rindā «Pārtraukt» darbs (kind=stop, tā pati plūsma kā pogai «Pārtraukt») TIKAI šai pavadzīmei;
 * 2) kad tas izdots, TAS PATS pieprasījums atkal rindā kā parasts jauns (sk. settleResubmitAfterStop).
 * NEKAD neizmanto anulēšanas ceļu: nav plateBusyAtCreate/replaceWaybillNo, tāpēc nav arī auto.replace/annul.js.
 */
export async function replaceBusyWaybillRequest(input: {
  id: string;
  waybillNo: string;
  actorId: string;
  actorName: string;
}): Promise<ReplaceBusyWaybillResult> {
  const want = normalizeWaybillCsddNo(input.waybillNo);
  const result = await mutateDoc<ReplaceBusyWaybillResult>((doc) => {
    const current = doc.requests.find((r) => r.id === input.id);
    if (!current) return { value: { ok: false, reason: "not_found" } };
    const offer = waybillReplaceOffer(current, { waybillOnly: false });
    if (!offer || !isWaybillCsddNo(want) || offer.waybillNo !== want || current.waitStopId) {
      return { value: { ok: false, reason: "not_offered" } };
    }
    const plate = displayDealerPlate(current.vehicle.plate) || current.vehicle.plate;
    const now = new Date().toISOString();
    let next: WaybillRequestsDoc = doc;
    let stop = pendingStopForWaybill(doc.requests, want, plate);
    if (!stop) {
      const pending = pendingWaybillRequestForPlate(
        doc.requests.filter((r) => r.id !== current.id),
        plate,
      );
      if (pending) return { value: { ok: false, reason: "pending", pendingId: pending.id } };
      stop = buildStopRequest(
        {
          createdBy: input.actorId,
          createdByName: input.actorName,
          waybillNo: want,
          plate,
          brandModel: "",
          vin: "",
          // Aktīvās pavadzīmes beigas nav zināmas; tā nevar būt derīga ilgāk par CSDD max 48 h (citādi darbs uzreiz "beidzies").
          validUntil: new Date(Date.parse(now) + 48 * 3_600_000).toISOString(),
        },
        now,
      );
      next = { ...next, requests: [stop, ...next.requests].slice(0, 2000) };
      next = pushEvent(next, { requestId: stop.id, kind: "received", text: WAYBILL_STOP_QUEUED_TEXT, waybillNo: want, pdfUrl: "", by: input.actorId });
    }
    const text = `Pārrakstīt (apstiprināja ${input.actorName || input.actorId}). ${WAYBILL_RESUBMIT_WAIT_TEXT(want)}`;
    const nextReq: WaybillRequest = {
      ...current,
      // Gaida «Pārtraukt»: nav rindā (neviens to neizraksta pirms pārtraukšanas), piedāvājuma vairs nav.
      activeWaybillNo: "",
      waitStopId: stop.id,
      waitStopWaybillNo: want,
      errorReason: text,
      lastReplyText: text,
      updatedAt: now,
    };
    next = { ...next, requests: next.requests.map((r) => (r.id === current.id ? nextReq : r)) };
    next = pushEvent(next, { requestId: current.id, kind: "message", text, waybillNo: "", pdfUrl: "", by: input.actorId });
    return { value: { ok: true, request: nextReq, stop }, next };
  });
  if (result.ok) {
    await recordWaybillAudit({
      userId: input.actorId,
      action: "waybill_requested",
      target: result.stop.id,
      meta: { kind: "stop", waybillNo: want, plate: result.request.vehicle.plate, resubmit: result.request.id },
    });
  }
  return result;
}

/**
 * «Pārrakstīt» otrais solis: «Pārtraukt» darbs beidzies. Izdots (CSDD pārtraukta) -> gaidošais pieprasījums atkal
 * rindā kā jauns (bez anulēšanas, derīgums no šī brīža). Kļūda vai atcelts -> paliek «Kļūda» ar skaidru tekstu un
 * atkal piedāvā «Pārrakstīt». Atgriež atkal rindā ieliktos pieprasījumus.
 */
async function settleResubmitAfterStop(stop: WaybillRequest): Promise<WaybillRequest[]> {
  if (!isWaybillStopRequest(stop) || (stop.status !== "issued" && stop.status !== "error" && stop.status !== "cancelled")) return [];
  return mutateDoc<WaybillRequest[]>((doc) => {
    const waiting = doc.requests.filter((r) => r.waitStopId === stop.id);
    if (!waiting.length) return { value: [] };
    const now = new Date();
    const nowIso = now.toISOString();
    const no = stop.stopWaybillNo || "";
    let next = doc;
    const requeued: WaybillRequest[] = [];
    for (const current of waiting) {
      const stopped = stop.status === "issued";
      const validity = stopped && current.validHours ? waybillValidityWindow(current.validHours, now) : null;
      const text = stopped
        ? `${no} CSDD pārtraukta. Jaunā pavadzīme atkal rindā.`
        : stop.handoffCheckCsdd
          ? `Nav zināms, vai ${no} ir pārtraukta - pārbaudi CSDD. Jaunā pavadzīme nav izrakstīta.`
          : `${no} pārtraukt neizdevās (${stop.status === "cancelled" ? "atcelts" : "kļūda"}). Jaunā pavadzīme nav izrakstīta.`;
      const nextReq: WaybillRequest = stopped
        ? {
            ...current,
            status: "queued",
            plateBusyAtCreate: false,
            replaceWaybillNo: "",
            activeWaybillNo: "",
            waitStopId: "",
            waitStopWaybillNo: "",
            errorReason: "",
            lastReplyText: text,
            pickedBy: "",
            pickedAt: "",
            stage: "",
            stageAt: "",
            updatedAt: nowIso,
            ...(validity ? { validFrom: validity.validFrom, validUntil: validity.validUntil } : {}),
          }
        : {
            ...current,
            activeWaybillNo: no,
            waitStopId: "",
            waitStopWaybillNo: "",
            errorReason: text,
            lastReplyText: text,
            updatedAt: nowIso,
          };
      if (stopped) requeued.push(nextReq);
      next = { ...next, requests: next.requests.map((r) => (r.id === current.id ? nextReq : r)) };
      next = pushEvent(next, { requestId: current.id, kind: stopped ? "received" : "message", text, waybillNo: "", pdfUrl: "", by: "system" });
    }
    return { value: requeued, next };
  });
}

export async function listPendingWaybillRequests(nowMs = Date.now()): Promise<WaybillRequest[]> {
  const doc = await readWaybillRequestsDoc();
  return pendingWaybillRequests(doc.requests, nowMs);
}

export type CancelWaybillResult =
  | { ok: true; request: WaybillRequest }
  | { ok: false; reason: "not_found" | "not_pending" | "already_cancelled" };

/**
 * "Atcelt" (07.11, B762): jebkurā stāvoklī pirms "Izdota" - Gaida, pie automātikas vai pie Aivara (pārbaude zem
 * slēdzenes). Izdotas pavadzīmes nekad neaiztiek un CSDD neko nepārtrauc. Ieraksts paliek (statuss "cancelled").
 * Automātika un Aivars atcelto vairs nesaņem (GET, claim); ja CSDD tomēr jau saglabāja, rezultāts to ieraksta.
 */
export async function cancelWaybillRequest(input: {
  id: string;
  actorId: string;
  actorName: string;
}): Promise<CancelWaybillResult> {
  const now = new Date().toISOString();
  const result = await mutateDoc<CancelWaybillResult & { maybeSaved?: AdminPushMessage | null }>((doc) => {
    const current = doc.requests.find((r) => r.id === input.id);
    if (!current) return { value: { ok: false, reason: "not_found" } };
    // 19.11: atkārtota atcelšana - godīgs «Jau atcelts», nevis «vēl nav izdots» (07.11 atradums).
    if (current.status === "cancelled") return { value: { ok: false, reason: "already_cancelled" } };
    if (!waybillRequestCancellable(current)) return { value: { ok: false, reason: "not_pending" } };
    const who = input.actorName ? ` (${input.actorName.slice(0, 60)})` : "";
    const text =
      current.status === "in_progress"
        ? `Atcelts${who}, kad darbs jau bija sākts. Ja CSDD pavadzīme jau saglabāta, tā parādīsies kā Izdota.`
        : `Atcelts${who}.`;
    const nextReq: WaybillRequest = {
      ...current,
      status: "cancelled",
      updatedAt: now,
      lastReplyText: text,
      // «Pārrakstīt» gaidīja «Pārtraukt»: atceltu pieprasījumu tas vairs neatgriež rindā.
      waitStopId: "",
      waitStopWaybillNo: "",
      stage: "",
      stageAt: "",
    };
    let next = { ...doc, requests: doc.requests.map((r) => (r.id === current.id ? nextReq : r)) };
    next = pushEvent(next, {
      requestId: current.id,
      kind: "cancelled",
      text,
      waybillNo: "",
      pdfUrl: "",
      by: input.actorId,
    });
    return { value: { ok: true, request: nextReq, maybeSaved: waybillCancelMaybeSavedMessage(current) }, next };
  });
  const maybeSaved = result.ok ? result.maybeSaved : null;
  if (result.ok) delete result.maybeSaved;
  if (result.ok && maybeSaved) {
    for (const userKey of waybillPushRecipients(result.request.createdBy, true)) {
      try {
        await sendAdminPush(maybeSaved, userKey);
      } catch (err) {
        console.error("[iriss-waybill] push_failed", err instanceof Error ? err.message : err);
      }
    }
  }
  if (result.ok && isWaybillStopRequest(result.request)) await settleResubmitAfterStop(result.request);
  if (result.ok) {
    await recordWaybillAudit({
      userId: input.actorId,
      action: "waybill_cancelled",
      target: result.request.id,
      meta: {
        plate: result.request.vehicle.plate,
        brandModel: result.request.vehicle.brandModel,
        createdBy: result.request.createdBy,
      },
    });
  }
  return result;
}

export async function claimWaybillRequest(
  id: string,
  pickedBy = "aivars",
  /** Papildu pārbaude zem slēdzenes (automātikai: tikai standarta darbi). */
  guard?: (current: WaybillRequest, doc: WaybillRequestsDoc) => boolean,
): Promise<WaybillRequest | null> {
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const claimed = await mutateDoc((doc) => {
    const current = doc.requests.find((r) => r.id === id);
    if (!current) return { value: null };
    // 07.11 (B762): Aivars atkārtoti "claim" savam darbam (lai uzzinātu statusu) - tas pats darbs, ne 409.
    if (current.status === "in_progress" && pickedBy !== AUTO_PICKED_BY && current.pickedBy === pickedBy && !guard) {
      return { value: current };
    }
    const stale = inProgressIsStale(current, nowMs);
    if (current.status !== "queued" && !stale) return { value: null };
    if (isStaleWaybillRequest(current, nowMs)) return { value: null };
    if (waybillPendingExpired(current, nowMs)) return { value: null };
    if (guard && !guard(current, doc)) return { value: null };
    const nextReq: WaybillRequest = {
      ...current,
      status: "in_progress",
      pickedBy,
      pickedAt: now,
      updatedAt: now,
      errorReason: "",
      lastReplyText: "Paņemts darbā.",
      stage: pickedBy === "auto" ? "claimed" : "",
      stageAt: pickedBy === "auto" ? now : "",
    };
    let next = { ...doc, requests: doc.requests.map((r) => (r.id === id ? nextReq : r)) };
    next = pushEvent(next, {
      requestId: id,
      kind: "in_progress",
      text: "Paņemts darbā.",
      waybillNo: "",
      pdfUrl: "",
      by: pickedBy,
    });
    return { value: nextReq, next };
  });
  if (claimed) {
    await recordWaybillAudit({
      userId: claimed.createdBy,
      action: "waybill_claimed",
      target: claimed.id,
      meta: { pickedBy },
    });
  }
  return claimed;
}

/**
 * Automātika nodod darbu Aivaram (pirms Saglabāt): atpakaļ rindā, vairs neautomātisks.
 * Tikai, ja darbu tur automātika.
 */
export async function releaseWaybillRequestToAivars(input: {
  id: string;
  by: string;
  reason: string;
}): Promise<WaybillRequest | null> {
  const now = new Date().toISOString();
  const text = `Automātika nodod Aivaram: ${input.reason}`.trim().slice(0, 500);
  const released = await mutateDoc<WaybillRequest | null>((doc) => {
    const current = doc.requests.find((r) => r.id === input.id);
    if (!current || current.status !== "in_progress" || current.pickedBy !== input.by) return { value: null };
    const nextReq: WaybillRequest = {
      ...current,
      status: "queued",
      pickedBy: "",
      pickedAt: "",
      autoDisabled: true,
      updatedAt: now,
      lastReplyText: text,
      stage: "",
      stageAt: "",
      handoffReason: input.reason.slice(0, 300),
      handoffCheckCsdd: false,
      handoffAt: now,
    };
    let next = { ...doc, requests: doc.requests.map((r) => (r.id === input.id ? nextReq : r)) };
    next = pushEvent(next, {
      requestId: input.id,
      kind: "message",
      text,
      waybillNo: "",
      pdfUrl: "",
      by: input.by,
    });
    return { value: nextReq, next };
  });
  if (released) {
    await recordWaybillAudit({
      userId: released.createdBy,
      action: "waybill_handoff_aivars",
      target: released.id,
      meta: { reason: released.handoffReason ?? "", checkCsddFirst: false },
    });
  }
  return released;
}

const AUTO_PICKED_BY = "auto";

/** ISO datums, ja derīgs; citādi tukšs (nederīgu vai tukšu vērtību nekad nerakstām pāri). */
function validIso(v: string | undefined): string {
  if (typeof v !== "string" || !v.trim()) return "";
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : "";
}

export async function appendWaybillRequestEvent(input: {
  id: string;
  kind: WaybillRequestEventKind;
  text?: string;
  waybillNo?: string;
  pdfUrl?: string;
  errorReason?: string;
  by?: string;
  /** Automātikas solis (tikai kamēr darbā). */
  stage?: WaybillWorkerStage;
  /**
   * j57: CSDD rezultātā piešķirtais derīguma laiks (ja zināms) - uzvar pāri portāla pieprasījuma brīdī
   * aprēķinātajam (sk. createWaybillRequest). Piemēro tikai, kad šis notikums izdod pavadzīmi.
   */
  validFrom?: string;
  validUntil?: string;
  /** Kļūda «numurs CSDD aizņemts»: aktīvā pavadzīme (UI piedāvā «Pārrakstīt»). Citos notikumos netiek lietots. */
  activeWaybillNo?: string;
  /** Automātikas kļūdas veids: nezināms -> neatkārto; vecā pārtraukta -> «Atkārtot» ir parasta jauna pavadzīme. */
  outcome?: WaybillFailureOutcome;
  /** Worker `choice`: modelis nav drošs, jāizvēlas cilvēkam (tikai kļūdai). */
  modelQuestion?: unknown;
}): Promise<WaybillRequest | null> {
  const by = (input.by ?? "aivars").slice(0, 80);
  const now = new Date().toISOString();
  const statusMap: Partial<Record<WaybillRequestEventKind, WaybillRequestStatus>> = {
    received: "queued",
    in_progress: "in_progress",
    issued: "issued",
    error: "error",
  };
  const changed = await mutateDoc<{ before: WaybillRequest; after: WaybillRequest } | null>((doc) => {
    const current = doc.requests.find((r) => r.id === input.id);
    if (!current) return { value: null };
    // Atcelts paliek atcelts. Izņēmums: ja CSDD pavadzīme tomēr izdota, patiesība (numurs, PDF) tiek ierakstīta.
    const mapped = statusMap[input.kind] ?? current.status;
    const status = current.status === "cancelled" && mapped !== "issued" ? "cancelled" : mapped;
    const working = status === "in_progress";
    const replyText = (input.text ?? input.errorReason ?? "").trim().slice(0, 2000);
    const nextReq: WaybillRequest = {
      ...current,
      status,
      updatedAt: now,
      waybillNo: input.waybillNo?.trim() ? input.waybillNo.trim().slice(0, 24) : current.waybillNo,
      pdfUrl: input.pdfUrl?.trim() ? input.pdfUrl.trim().slice(0, 500) : current.pdfUrl,
      errorReason: input.kind === "error" ? (input.errorReason ?? input.text ?? "").slice(0, 500) : current.errorReason,
      lastReplyText: replyText || current.lastReplyText,
      pickedBy: input.kind === "in_progress" && working ? by : current.pickedBy,
      pickedAt: input.kind === "in_progress" && working ? now : current.pickedAt,
      stage: working ? (input.stage ?? current.stage) : "",
      stageAt: working ? (input.stage ? now : current.stageAt) : "",
      // j57: izdodot, CSDD īstie laiki (ja zināmi) pārraksta pieprasījuma brīdī aprēķinātos.
      validFrom: status === "issued" ? validIso(input.validFrom) || current.validFrom : current.validFrom,
      validUntil: status === "issued" ? validIso(input.validUntil) || current.validUntil : current.validUntil,
      // Tikai kļūdai: jauna kļūda nomaina (vai notīra) aktīvo numuru; ārpus «Kļūda» piedāvājuma nav.
      activeWaybillNo:
        status !== "error"
          ? ""
          : input.kind === "error"
            ? /^P\d{5,6}$/.test((input.activeWaybillNo ?? "").trim().toUpperCase())
              ? (input.activeWaybillNo ?? "").trim().toUpperCase()
              : ""
            : (current.activeWaybillNo ?? ""),
      ...(status === "error" && input.kind === "error"
        ? {
            handoffCheckCsdd: input.outcome === "unknown",
            modelQuestion: undefined,
            addressQuestion: undefined,
            ...(input.outcome === "unknown" ? {} : modelQuestionField(input.modelQuestion)),
            ...(input.outcome === "stopped_not_created" ? { plateBusyAtCreate: false, replaceWaybillNo: "" } : {}),
          }
        : {}),
    };
    let next = { ...doc, requests: doc.requests.map((r) => (r.id === input.id ? nextReq : r)) };
    // 19.11: automātikas soļi (stage) ir «message» bez teksta - tie maina tikai pieprasījuma stage, notikumu sarakstā
    // tukšu ierakstu neliek (07.11: krājās rindā, arī pēc atcelšanas, un ēda 4000 notikumu limitu).
    if (input.kind !== "message" || replyText) {
      next = pushEvent(next, {
        requestId: input.id,
        kind: input.kind,
        text: (input.text ?? input.errorReason ?? "").slice(0, 2000),
        waybillNo: nextReq.waybillNo,
        pdfUrl: nextReq.pdfUrl,
        by,
      });
    }
    return { value: { before: current, after: nextReq }, next };
  });
  if (!changed) return null;
  await notifyWaybillRequester(changed.before, changed.after);
  return changed.after;
}

/** Push pieprasītāja telefonam: izrakstīta vai kļūda. Kļūda nekad neaptur Aivara atbildi. */
async function notifyWaybillRequester(before: WaybillRequest, after: WaybillRequest): Promise<void> {
  const msg = waybillPushMessage(before, after);
  if (!msg) return;
  for (const userKey of waybillPushRecipients(after.createdBy, waybillPushIsMaybeSaved(before, after))) {
    try {
      await sendAdminPush(msg, userKey);
    } catch (err) {
      console.error("[iriss-waybill] push_failed", err instanceof Error ? err.message : err);
    }
  }
}

export async function completeWaybillRequest(input: {
  id: string;
  ok: boolean;
  waybillNo?: string;
  pdfUrl?: string;
  errorReason?: string;
  by?: string;
  /** CSDD piešķirtais derīguma laiks (ja zināms); uzvar pāri pieprasījuma brīdī aprēķinātajam. */
  validFrom?: string;
  validUntil?: string;
  /** Neveiksme «numurs CSDD aizņemts»: aktīvā pavadzīme (sk. plateBusyActiveWaybillNo). */
  activeWaybillNo?: string;
  outcome?: WaybillFailureOutcome;
  modelQuestion?: unknown;
}): Promise<WaybillRequest | null> {
  const current = (await readWaybillRequestsDoc()).requests.find((row) => row.id === input.id);
  // 07.11 (B762): tas pats rezultāts otrreiz (Aivars sūtīja 2x) - nekādu jaunu notikumu un push ziņu.
  if (
    current &&
    input.ok &&
    current.status === "issued" &&
    (!input.waybillNo?.trim() || input.waybillNo.trim().toUpperCase() === current.waybillNo.toUpperCase())
  ) {
    return current;
  }
  // Automātikas kļūda nekad nepārraksta jau izdotu vai atceltu pieprasījumu (piem. novēlots rezultāts pēc worker restarta).
  if (current && !input.ok && input.by === AUTO_PICKED_BY && (current.status === "issued" || current.status === "cancelled")) return current;
  const stop = current ? isWaybillStopRequest(current) : false;
  const result = await appendWaybillRequestEvent({
    id: input.id,
    kind: input.ok ? "issued" : "error",
    text: input.ok
      ? stop
        ? `${WAYBILL_STOP_DONE_TEXT}${input.waybillNo ? ` ${input.waybillNo}` : ""}`.trim()
        : `Izdota ${input.waybillNo ?? ""}`.trim()
      : input.errorReason || "Kļūda",
    waybillNo: input.waybillNo,
    pdfUrl: input.pdfUrl,
    errorReason: input.errorReason,
    by: input.by,
    validFrom: input.validFrom,
    validUntil: input.validUntil,
    activeWaybillNo: input.ok ? "" : input.activeWaybillNo,
    outcome: input.outcome,
    modelQuestion: input.modelQuestion,
  });
  if (result) {
    await recordWaybillAudit({
      userId: result.createdBy,
      action: "waybill_result",
      target: result.id,
      meta: {
        ok: input.ok,
        waybillNo: result.waybillNo,
        errorReason: result.errorReason.slice(0, 200),
        kind: result.kind ?? "create",
      },
    });
    if (input.ok) {
      if (isWaybillStopRequest(result)) await refreshCsddPlateSnapshotCleared(result);
      else await refreshCsddPlateSnapshot(result);
    }
    // «Pārrakstīt»: «Pārtraukt» beidzies -> gaidošais pieprasījums atkal rindā (vai atpakaļ «Kļūda»).
    if (isWaybillStopRequest(result)) await settleResubmitAfterStop(result);
  }
  return result;
}

/**
 * j57: numura momentuzņēmumu (CSDD, sk. lib/iriss-waybill-csdd-plates.ts) sync.js atjaunina tikai nākamajā
 * cikla, bet aplim "aizņemts" jārāda uzreiz pēc izdošanas - tāpēc paši ieliekam svaigu ierakstu, nevis gaidām.
 * Kļūda nav fatāla (momentuzņēmums tad vienkārši paliek vecs līdz nākamajam sync.js ciklam).
 */
/** Pēc CSDD «Pārtraukt»: numurs vairs nav aizņemts (aplis atbrīvojas pirms nākamā sync.js). */
async function refreshCsddPlateSnapshotCleared(request: WaybillRequest): Promise<void> {
  const plate = displayDealerPlate(request.vehicle.plate);
  if (!plate) return;
  try {
    await saveCsddPlatesReport([
      {
        plate,
        ok: true,
        checkedAt: new Date().toISOString(),
        active: [],
        error: "",
      },
    ]);
  } catch (err) {
    console.error("[iriss-waybill] csdd_snapshot_clear_failed", err instanceof Error ? err.message : err);
  }
}

async function refreshCsddPlateSnapshot(request: WaybillRequest): Promise<void> {
  const plate = displayDealerPlate(request.vehicle.plate);
  if (!plate || !request.waybillNo) return;
  try {
    await saveCsddPlatesReport([
      {
        plate,
        ok: true,
        checkedAt: new Date().toISOString(),
        active: [{ waybillNo: request.waybillNo, validUntil: request.validUntil, brandModel: request.vehicle.brandModel }],
        error: "",
      },
    ]);
  } catch (err) {
    console.error("[iriss-waybill] csdd_snapshot_refresh_failed", err instanceof Error ? err.message : err);
  }
}

async function recordWaybillAudit(entry: Parameters<typeof appendStaffAudit>[0]): Promise<void> {
  try {
    await appendStaffAudit(entry);
  } catch (err) {
    console.error("[iriss-waybill] audit_failed", err instanceof Error ? err.message : err);
  }
}

/**
 * Dropbox saglabāšanas rezultāts izdotajai pavadzīmei. Maina TIKAI dropbox* laukus (statusu, numuru, PDF neaiztiek).
 * Jau saglabātu ceļu ar kļūdu nepārraksta.
 */
export async function setWaybillRequestDropbox(input: {
  id: string;
  dropboxPath?: string;
  error?: string;
}): Promise<WaybillRequest | null> {
  const now = new Date().toISOString();
  return mutateDoc<WaybillRequest | null>((doc) => {
    const current = doc.requests.find((r) => r.id === input.id);
    if (!current) return { value: null };
    const path = (input.dropboxPath ?? "").trim().slice(0, 300);
    if (!path && current.dropboxPath) return { value: current };
    const nextReq: WaybillRequest = {
      ...current,
      dropboxPath: path || current.dropboxPath,
      dropboxError: path ? "" : (input.error ?? "").trim().slice(0, 300),
      dropboxAt: now,
    };
    return { value: nextReq, next: { ...doc, requests: doc.requests.map((r) => (r.id === input.id ? nextReq : r)) } };
  });
}

/** Tikai lib/iriss-waybill-duty-store.ts (dežūra): tā pati slēdzene un tie paši notikumi, lēmumu pieņem lib/iriss-waybill-duty.ts. */
export { mutateDoc as mutateWaybillRequestsDoc, pushEvent as pushWaybillRequestEvent, notifyWaybillRequester };
