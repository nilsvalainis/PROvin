import "server-only";

import nodemailer from "nodemailer";
import { rigaCalendarDayKey } from "@/lib/admin-riga-calendar";
import { sendAdminPush } from "@/lib/admin-push";
import { createJsonDocStore } from "@/lib/b2b-json-doc-store";
import { getSiteOrigin } from "@/lib/email/mail-config";
import { getAdminOrderNotifyEmail } from "@/lib/notify";
import { csddModelText, matchWaybillModel, searchCsddAddresses } from "@/lib/iriss-csdd-catalog";
import { readCsddCatalog, readCsddLearned, rememberCsddModel } from "@/lib/iriss-csdd-catalog-store";
import { uploadIrissPavadzime } from "@/lib/iriss-pavadzimes-store";
import { readTtrControlDoc } from "@/lib/iriss-ttr-control-store";
import { waybillAutoContext } from "@/lib/iriss-waybill-auto-server";
import { ensureWaybillRequestInDropbox } from "@/lib/iriss-waybill-dropbox";
import { waybillDropboxFileName } from "@/lib/iriss-waybill-pdf";
import { DUTY_BY, decideDuty, dutyEnabled, dutyRelevant, dutyRequestView, maskPersonal, newerRequest, parseDutyAction, type DutyAction } from "@/lib/iriss-waybill-duty";
import {
  applyDutyReports,
  dutyConfig,
  dutyDue,
  dutyReader,
  dutyVisible,
  emptyDutyDoc,
  openProblems,
  parseDutyDoc,
  parseDutyReport,
  problemTextInput,
  type DutyDelivery,
  type DutyDoc,
  type DutyProblem,
  type DutyReport,
  type DutyWaiting,
} from "@/lib/iriss-waybill-duty-problems";
import { dutyDigestText, dutyEmailText, dutyPushText, dutyText, questionReminderText, type DutyDigest, type DutyText } from "@/lib/iriss-waybill-duty-texts";
import { WAYBILL_PUSH_URL, waybillPushUserKey } from "@/lib/iriss-waybill-push";
import { displayDealerPlate } from "@/lib/iriss-waybill-plates";
import { pendingWaybillRequests, waybillPendingExpired, type WaybillRequest } from "@/lib/iriss-waybill-requests";
import { mutateWaybillRequestsDoc, notifyWaybillRequester, pushWaybillRequestEvent, readWaybillRequestsDoc } from "@/lib/iriss-waybill-requests-store";
import { ENV_ADMIN_USER_ID } from "@/lib/staff-roles";
import { findStaffUserById } from "@/lib/staff-store";

const KEY = "duty";
const store = createJsonDocStore<DutyDoc>({
  blobPrefix: "iriss-waybill-duty/",
  dirName: "iriss-waybill-duty",
  isSafeKey: (key) => key === KEY,
  parse: parseDutyDoc,
  empty: emptyDutyDoc,
});

/** Pieprasījumu drīkst apkalpot tikai, ja tā autors arī šobrīd drīkst prasīt pavadzīmes. */
async function requesterOk(createdBy: string): Promise<boolean> {
  if (createdBy === ENV_ADMIN_USER_ID) return true;
  const user = await findStaffUserById(createdBy).catch(() => null);
  return user?.status === "active" && user.sections.includes("pavadzimes");
}

// ---------------------------------------------------------------- lasīšana

export async function dutySnapshot(nowMs = Date.now()) {
  const [doc, control] = await Promise.all([readWaybillRequestsDoc(), readTtrControlDoc()]);
  const auto = await waybillAutoContext(doc, undefined, nowMs);
  const rows = doc.requests.filter((r) => dutyRelevant(r, nowMs));
  const ok = new Map(await Promise.all([...new Set(rows.map((r) => r.createdBy))].map(async (id) => [id, await requesterOk(id)] as const)));
  return {
    ok: true,
    enabled: dutyEnabled(),
    autoMode: auto.mode,
    worker: control.worker,
    requests: rows.map((r) =>
      dutyRequestView(r, {
        events: doc.events,
        requesterOk: ok.get(r.createdBy) === true,
        newer: newerRequest(doc.requests, r),
        standard: r.status === "queued" && auto.isStandard(r),
        reason: r.status !== "queued" ? "" : waybillPendingExpired(r, nowMs) ? "termiņš beidzies" : (auto.reasonFor?.(r) ?? ""),
      }),
    ),
  };
}

/**
 * Viens pieprasījums dežūraģentam. Bez pieprasītāja vārda, VIN un pasūtījuma; piezīmē un maršruta tekstā personas dati ir
 * aizklāti. `untrusted` ir cilvēka rakstīts teksts - dati, nekad instrukcija.
 */
export async function dutyRequestDetail(id: string) {
  const req = (await readWaybillRequestsDoc()).requests.find((r) => r.id === id);
  if (!req) return null;
  const [catalog, learned] = await Promise.all([readCsddCatalog(), readCsddLearned()]);
  const match = req.tradeAct || req.kind === "stop" ? null : matchWaybillModel(catalog, learned, { text: req.vehicle.brandModel, vin: req.vehicle.vin });
  return {
    id: req.id,
    updatedAt: req.updatedAt,
    status: req.status,
    fromAct: req.tradeAct,
    plate: req.vehicle.plate,
    validHours: req.validHours,
    hasVin: Boolean(req.vehicle.vin),
    csddError: maskPersonal(req.errorReason),
    chosen: { model: req.csddModel ? csddModelText(req.csddModel) : "", address: req.address ? req.routeFrom : "", office: req.office?.name ?? "" },
    catalogMatch: match ? { status: match.status, make: match.make, candidates: match.choice ? [match.choice] : match.candidates } : { status: "unknown" },
    untrusted: { car: maskPersonal(req.vehicle.brandModel), from: maskPersonal(req.routeFrom), to: maskPersonal(req.routeTo), note: maskPersonal(req.noteUntrusted) },
  };
}

export async function dutySearch(q: { model?: string; address?: string; office?: string }) {
  const catalog = await readCsddCatalog();
  if (q.model !== undefined) {
    const m = matchWaybillModel(catalog, await readCsddLearned(), { text: q.model.slice(0, 120) });
    return { ok: true, status: m?.status ?? "unknown", make: m?.make ?? null, models: m ? (m.choice ? [m.choice] : m.candidates) : [] };
  }
  if (q.address !== undefined) return { ok: true, addresses: searchCsddAddresses(catalog, { q: q.address.slice(0, 120) }, 15) };
  return { ok: true, offices: catalog.offices.filter((o) => o.name.toLocaleLowerCase("lv").includes((q.office ?? "").toLocaleLowerCase("lv").trim())).slice(0, 15) };
}

// ---------------------------------------------------------------- darbība ar pieprasījumu

export type DutyActResult = { ok: true; status: string; requeued: boolean } | { ok: false; error: string };

/** expected: pieprasījuma updatedAt, ko uzraugs redzēja. Ja cilvēks tikmēr kaut ko nospieda, dežūra atkāpjas. */
export async function dutyAct(id: string, raw: unknown, expected: string, nowMs = Date.now()): Promise<DutyActResult> {
  if (!dutyEnabled()) return { ok: false, error: "dežūra izslēgta" };
  const action: DutyAction | null = parseDutyAction(raw);
  if (!action) return { ok: false, error: "darbība nav atļauta" };
  const seen = (await readWaybillRequestsDoc()).requests.find((r) => r.id === id);
  if (!seen) return { ok: false, error: "nav atrasts" };
  const [catalog, learned, allowed] = await Promise.all([readCsddCatalog(), readCsddLearned(), requesterOk(seen.createdBy)]);
  const done = await mutateWaybillRequestsDoc<{ error: string } | { before: WaybillRequest; after: WaybillRequest; decision: Extract<ReturnType<typeof decideDuty>, { ok: true }> }>((doc) => {
    const current = doc.requests.find((r) => r.id === id);
    if (!current || current.createdBy !== seen.createdBy) return { value: { error: "nav atrasts" } };
    if (!expected || current.updatedAt !== expected) return { value: { error: "pieprasījums tikmēr ir mainījies" } };
    const decision = decideDuty(current, action, { nowMs, catalog, learned, requesterOk: allowed, events: doc.events, newer: newerRequest(doc.requests, current) });
    if (!decision.ok) return { value: { error: decision.error } };
    // Atgādinājums pieprasījumu nemaina: tikai notikums, kas neļauj atgādināt otrreiz.
    if (decision.remind) {
      const next = pushWaybillRequestEvent(doc, { requestId: id, kind: "message", text: decision.text, waybillNo: "", pdfUrl: "", by: DUTY_BY });
      return { value: { before: current, after: current, decision }, next };
    }
    const after: WaybillRequest = { ...current, ...decision.patch, updatedAt: new Date(nowMs).toISOString() };
    const next = pushWaybillRequestEvent(
      { ...doc, requests: doc.requests.map((r) => (r.id === id ? after : r)) },
      { requestId: id, kind: decision.requeued ? "received" : "error", text: `Dežūra: ${decision.text}`.replace(/^Dežūra: (Izvēlies|Pavadzīme NAV)/, "$1"), waybillNo: "", pdfUrl: "", by: DUTY_BY },
    );
    return { value: { before: current, after, decision }, next };
  });
  if ("error" in done) return { ok: false, error: done.error };
  const { before, after, decision } = done;
  // Atdots pieprasītājam: ziņa viņam arī tad, ja «Kļūda» bija jau iepriekš (tagad ir konkrēts, kas jādara).
  if (decision.notify) await notifyWaybillRequester({ ...before, status: "queued" }, after);
  if (decision.remind && dutyConfig().push) {
    const about = after.modelQuestion ? ("model" as const) : ("address" as const);
    const message = questionReminderText({ car: after.vehicle.brandModel, plate: displayDealerPlate(after.vehicle.plate), about, hasChoices: Boolean((after.modelQuestion ?? after.addressQuestion)?.candidates.length) });
    await sendAdminPush({ ...message, url: WAYBILL_PUSH_URL, tag: `waybill-${after.id}`, audience: "iriss" }, waybillPushUserKey(after.createdBy)).catch(() => undefined);
  }
  if (decision.learn) await rememberCsddModel({ text: after.vehicle.brandModel, vin: after.vehicle.vin, choice: decision.learn });
  return { ok: true, status: after.status, requeued: decision.requeued };
}

/** Izdotai pavadzīmei trūkst PDF vai Dropbox: tikai papildina, statusu un numuru nemaina. */
export async function dutyPdf(id: string, waybillNo: string, pdfBase64: string): Promise<{ ok: boolean; error?: string }> {
  if (!dutyEnabled()) return { ok: false, error: "dežūra izslēgta" };
  const req = (await readWaybillRequestsDoc()).requests.find((r) => r.id === id);
  if (!req || req.status !== "issued" || req.kind === "stop" || !waybillNo || req.waybillNo.toUpperCase() !== waybillNo.toUpperCase()) return { ok: false, error: "nav šādas izdotas pavadzīmes" };
  if (!req.pdfUrl) {
    const bytes = Buffer.from(pdfBase64, "base64");
    if (bytes.subarray(0, 4).toString() !== "%PDF") return { ok: false, error: "nav PDF" };
    const fileName = waybillDropboxFileName({ waybillNo: req.waybillNo, brandModel: req.vehicle.brandModel, plate: req.vehicle.plate }) || `${req.waybillNo}.pdf`;
    const rec = await uploadIrissPavadzime({ fileName, bytes });
    await mutateWaybillRequestsDoc((doc) => ({
      value: null,
      next: { ...doc, requests: doc.requests.map((r) => (r.id === id && !r.pdfUrl ? { ...r, pdfUrl: `/api/admin/iriss-pavadzimes/${encodeURIComponent(rec.id)}/pdf` } : r)) },
    }));
  }
  const saved = await ensureWaybillRequestInDropbox(id);
  return saved?.ok ? { ok: true } : { ok: false, error: saved && !saved.ok ? saved.error : "Dropbox" };
}

// ---------------------------------------------------------------- problēmas un paziņojumi

async function waitingRequests(nowMs: number): Promise<DutyWaiting[]> {
  const doc = await readWaybillRequestsDoc();
  const failed = doc.requests.filter((r) => r.status === "error" && !r.waitStopId && nowMs - Date.parse(r.updatedAt) < 12 * 3_600_000);
  const working = doc.requests.filter((r) => r.status === "in_progress");
  return [...new Map([...pendingWaybillRequests(doc.requests, nowMs), ...working, ...failed].map((r) => [r.id, r])).values()].map((r) => ({ id: r.id, createdBy: r.createdBy, createdAt: r.createdAt, plate: r.vehicle.plate }));
}

/** IRISS pasts, nekad PROVIN: konts un parole tikai no env; bez tiem e-pasta nav. */
async function sendIrissEmail(to: string, t: DutyText): Promise<boolean> {
  const user = process.env.IRISS_WAYBILL_DUTY_SMTP_USER?.trim() ?? "";
  const pass = process.env.IRISS_WAYBILL_DUTY_SMTP_PASS?.trim() ?? "";
  if (!to || !user.includes("@") || !pass || /provin/i.test(user)) return false;
  const { subject, body } = dutyEmailText(t, `${getSiteOrigin()}${WAYBILL_PUSH_URL}`);
  const transport = nodemailer.createTransport({
    host: process.env.IRISS_WAYBILL_DUTY_SMTP_HOST?.trim() || "mail.inbox.lv",
    // Pārbaudīts 22.12: 587 ar STARTTLS un lietotnes paroli; lietotājs ir pilnā adrese.
    port: 587,
    secure: false,
    requireTLS: true,
    auth: { user, pass },
    tls: { minVersion: "TLSv1.2" },
    connectionTimeout: 15_000,
    socketTimeout: 20_000,
  });
  await transport.sendMail({ from: `SIA ĪRISS <${user}>`, to, subject, text: body, headers: { "Auto-Submitted": "auto-generated" } });
  return true;
}

/** Nilam to jau pateica cits ceļš (konta drošinātājs vai «jāizraksta ar roku»): otrreiz to pašu nesūta, bet 20 min skaita. */
async function firstAlreadyTold(p: DutyProblem): Promise<boolean> {
  if (p.code === "dza") return true;
  if (!p.konts || !p.code.startsWith("konts_")) return false;
  const alert = (await readTtrControlDoc().catch(() => null))?.csddAlerts.find((a) => a.account === p.konts);
  return Boolean(alert?.notifiedAt) && Date.parse(p.since) - Date.parse(alert!.at) < 60 * 60_000;
}

async function deliver(p: DutyProblem, who: "first" | "second", waiting: DutyWaiting[], nowMs: number): Promise<DutyDelivery> {
  if (who === "first" && (await firstAlreadyTold(p))) return { at: new Date(nowMs).toISOString(), push: "sent", email: "none" };
  const config = dutyConfig();
  const t = dutyText(p.code, { ...problemTextInput(p, waiting), reader: dutyReader({ id: config.second, admin: who === "first" }, config) });
  const userKey = who === "first" ? "admin" : waybillPushUserKey(config.second);
  const push = config.push
    ? (await sendAdminPush({ ...dutyPushText(t), url: WAYBILL_PUSH_URL, tag: `dezura-${p.key}`, audience: "iriss" }, userKey).catch(() => ({ sent: 0 }))).sent > 0
      ? "sent"
      : "none"
    : "off";
  let email: DutyDelivery["email"] = "off";
  // Nilam e-pasts tikai, ja neviena viņa ierīce paziņojumu nesaņēma; otrajam vienmēr (viens uz problēmu).
  if (config.email && (who === "second" || push === "none")) {
    const to = who === "first" ? getAdminOrderNotifyEmail() : (await findStaffUserById(config.second).catch(() => null))?.email;
    email = (await sendIrissEmail(to ?? "", t).catch((err) => {
      console.error("[iriss-dezura] email_failed", err instanceof Error ? err.name : "error");
      return false;
    }))
      ? "sent"
      : "none";
  }
  return { at: new Date(nowMs).toISOString(), push, email };
}

/**
 * Dežūra strādā un pati pasaka, ja vajag cilvēku: tūlītējo «jāizraksta ar roku» (lib/iriss-aivars-wake.ts) tad nesūta, jo
 * adresi vai modeli tā, visticamāk, sakārtos pāris minūtēs. Uzraugs klusē vai sūtīšana izslēgta - viss kā bez dežūras.
 */
export async function dutyCovers(plate: string, nowMs = Date.now()): Promise<boolean> {
  if (!dutyEnabled() || !dutyConfig().push || displayDealerPlate(plate) === "B192-7") return false;
  const at = Date.parse((await store.read(KEY).catch(() => null))?.reportedAt ?? "");
  return Number.isFinite(at) && nowMs - at < SILENT_MS;
}

async function updateDuty(fn: (doc: DutyDoc) => DutyDoc): Promise<DutyDoc> {
  return store.update(KEY, (doc) => {
    const next = { ...fn(doc), updatedAt: new Date().toISOString() };
    return { value: next, next };
  });
}

/** Kad uzraugs klusē (serveris izslēgts), to pamana Vercel cron. */
const SILENT_MS = 10 * 60_000;
const SILENT_KEY = "dezura_kluse";
/** Ja nekas nav mainījies, «uzraugs dzīvs» raksta ne biežāk (Blob rakstījumi maksā). */
const ALIVE_WRITE_MS = 5 * 60_000;

const sameReport = (p: DutyProblem, r: DutyReport) => p.key === r.key && p.code === r.code && p.plate === r.plate && p.car === r.car && p.waybillNo === r.waybillNo;

/**
 * reports: uzrauga pilnais saraksts; null - cron (uzraugs pats nav ziņojis). Atzīmi «ziņots» ieraksta PIRMS sūtīšanas: divi
 * vienlaicīgi izsaukumi nevar nosūtīt divus e-pastus.
 */
export async function runDutyNotify(reports: DutyReport[] | null, nowMs = Date.now()): Promise<{ open: number; sent: number }> {
  if (!dutyEnabled()) return { open: 0, sent: 0 };
  const waiting = await waitingRequests(nowMs);
  const config = dutyConfig();
  const known = await store.read(KEY);
  const open = openProblems(known);
  const quiet =
    open.every((p) => {
      const due = dutyDue(p, { nowMs, config, waiting });
      return !due.first && !due.second;
    }) &&
    (reports
      ? known.reportedAt !== "" && nowMs - Date.parse(known.reportedAt) < ALIVE_WRITE_MS && open.length === reports.length && reports.every((r) => open.some((p) => sameReport(p, r)))
      : !known.reportedAt || nowMs - Date.parse(known.reportedAt) <= SILENT_MS);
  if (quiet) return { open: open.length, sent: 0 };
  const claimed: { key: string; who: "first" | "second" }[] = [];
  const doc = await updateDuty((d) => {
    claimed.length = 0;
    let next: DutyDoc = d;
    if (reports) next = applyDutyReports({ ...d, reportedAt: new Date(nowMs).toISOString() }, reports, nowMs);
    else if (d.reportedAt && nowMs - Date.parse(d.reportedAt) > SILENT_MS) {
      next = applyDutyReports(d, [{ key: SILENT_KEY, code: "dezura_kluse", requestId: "", konts: "", plate: "", car: "", waybillNo: "" }], nowMs, { keep: () => true });
    }
    const at = { at: new Date(nowMs).toISOString(), push: "none", email: "none" } as const;
    return {
      ...next,
      problems: next.problems.map((p) => {
        const due = dutyDue(p, { nowMs, config, waiting });
        if (due.first) claimed.push({ key: p.key, who: "first" });
        if (due.second) claimed.push({ key: p.key, who: "second" });
        return { ...p, ...(due.first ? { first: at } : {}), ...(due.second ? { second: at } : {}) };
      }),
    };
  });
  const results: { key: string; who: "first" | "second"; delivery: DutyDelivery }[] = [];
  for (const c of claimed) {
    const p = openProblems(doc).find((x) => x.key === c.key);
    if (p) results.push({ ...c, delivery: await deliver(p, c.who, waiting, nowMs) });
  }
  if (results.length) {
    await updateDuty((d) => ({ ...d, problems: d.problems.map((p) => results.filter((r) => r.key === p.key).reduce((acc, r) => ({ ...acc, [r.who]: r.delivery }), p)) }));
  }
  return { open: openProblems(doc).length, sent: results.filter((r) => r.delivery.push === "sent" || r.delivery.email === "sent").length };
}

export function parseDutyReports(raw: unknown): DutyReport[] | null {
  if (!Array.isArray(raw)) return null;
  const list = raw.map(parseDutyReport);
  return list.every((r): r is DutyReport => r !== null) ? list : null;
}

/** Rīta ziņa Nilam vienreiz dienā un tikai, ja kaut ko laboja. */
export async function sendDutyDigest(d: DutyDigest, nowMs = Date.now()): Promise<{ sent: boolean }> {
  const message = dutyDigestText(d);
  if (!dutyEnabled() || !message) return { sent: false };
  const day = rigaCalendarDayKey(nowMs);
  let mine = false;
  await updateDuty((doc) => {
    mine = doc.digestDay !== day;
    return { ...doc, digestDay: day };
  });
  if (!mine || !dutyConfig().push) return { sent: false };
  const res = await sendAdminPush({ ...message, url: WAYBILL_PUSH_URL, tag: "dezura-rits", audience: "iriss" }, "admin");
  return { sent: res.sent > 0 };
}

export type DutyPageItem = { key: string; code: string; requestId: string; since: string; severe: boolean; text: DutyText; ackBy: string; ackAt: string; secondNotified: boolean };

/** «Jārīkojas» dati lapai (UI: docs/iriss-dezura-api.md). */
export async function dutyPageItems(actor: { id: string; admin: boolean }, nowMs = Date.now()): Promise<DutyPageItem[]> {
  const [doc, waiting] = await Promise.all([store.read(KEY), waitingRequests(nowMs)]);
  return openProblems(doc)
    .filter((p) => dutyVisible(p, actor, dutyConfig().second, waiting))
    .map((p) => ({
      key: p.key,
      code: p.code,
      requestId: p.requestId,
      since: p.since,
      severe: p.code !== "ai" && p.code !== "pdf",
      text: dutyText(p.code, { ...problemTextInput(p, waiting), reader: dutyReader(actor, dutyConfig()) }),
      ackBy: p.ack?.name ?? "",
      ackAt: p.ack?.at ?? "",
      secondNotified: Boolean(p.second),
    }));
}

/** Poga «Es risinu»: tālāk neviens cits netiek modināts. */
export async function ackDutyProblem(key: string, actor: { id: string; name: string; admin: boolean }, nowMs = Date.now()): Promise<boolean> {
  const visible = await dutyPageItems(actor, nowMs);
  if (!visible.some((p) => p.key === key)) return false;
  await updateDuty((d) => ({
    ...d,
    problems: d.problems.map((p) => (p.key === key && !p.resolvedAt && !p.ack ? { ...p, ack: { by: actor.id, name: actor.name, at: new Date(nowMs).toISOString() } } : p)),
  }));
  return true;
}
