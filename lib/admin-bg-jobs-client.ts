"use client";

import { isBgJobActive, type BgJobView } from "@/lib/admin-bg-jobs-core";
import type { ReportSendContentFields, ReportSendJobInput } from "@/lib/admin-bg-jobs-report-send";
import { ReportRecipientMismatchError } from "@/lib/report-recipient-guard";
import { logRouteError } from "@/lib/api-route-errors";

/**
 * Admin fona darbi pārlūkā: izveide, statuss, darbības. Šajā pārlūkā sāktos darbus atceras localStorage,
 * lai paziņojums stūrī tos rāda jebkurā admin lapā (arī pēc pārlādes), līdz admins to aizver.
 */

const STORAGE_KEY = "provin-admin-bg-jobs-v1";
export const BG_JOBS_CHANGED_EVENT = "provin-admin-bg-jobs-changed";
const MAX_TRACKED = 20;

export type BgJobRef = { sessionId: string; id: string };

export function readTrackedBgJobs(): BgJobRef[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((r): r is BgJobRef => Boolean(r) && typeof r.sessionId === "string" && typeof r.id === "string")
      .slice(-MAX_TRACKED);
  } catch {
    return [];
  }
}

function writeTracked(refs: BgJobRef[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(refs.slice(-MAX_TRACKED)));
  } catch {
    /* privātais režīms - paziņojums redzams līdz pārlādei */
  }
  window.dispatchEvent(new Event(BG_JOBS_CHANGED_EVENT));
}

export function trackBgJob(ref: BgJobRef): void {
  const cur = readTrackedBgJobs().filter((r) => !(r.sessionId === ref.sessionId && r.id === ref.id));
  writeTracked([...cur, ref]);
}

export function untrackBgJobs(refs: BgJobRef[]): void {
  const drop = new Set(refs.map((r) => `${r.sessionId}~${r.id}`));
  writeTracked(readTrackedBgJobs().filter((r) => !drop.has(`${r.sessionId}~${r.id}`)));
}

/** Fona darbi nav pieejami (izslēgti / nav krātuves / tīkls) - izsaucējs izmanto veco ceļu. */
export class BgJobsUnavailableError extends Error {
  constructor(message = "bg_jobs_unavailable") {
    super(message);
    this.name = "BgJobsUnavailableError";
  }
}

/** Tieši tas pats saturs nesen jau nosūtīts. */
export class BgJobDuplicateError extends Error {
  constructor(public readonly job: BgJobView) {
    super("Šis pats saturs jau nosūtīts.");
    this.name = "BgJobDuplicateError";
  }
}

async function postJobs(body: Record<string, unknown>): Promise<{ res: Response; data: Record<string, unknown> }> {
  let res: Response;
  try {
    res = await fetch("/api/admin/bg-jobs", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new BgJobsUnavailableError("network");
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { res, data };
}

function throwForResponse(res: Response, data: Record<string, unknown>): never {
  if (res.status === 409 && data.error === "recipient_mismatch") {
    throw new ReportRecipientMismatchError(
      typeof data.message === "string" ? data.message : "Saņēmējs atšķiras no pasūtījumā saglabātā.",
      typeof data.stored === "string" ? data.stored : "",
      typeof data.requested === "string" ? data.requested : "",
    );
  }
  if (res.status === 409 && data.error === "duplicate" && data.job) throw new BgJobDuplicateError(data.job as BgJobView);
  const msg = [data.message, data.detail].filter((x) => typeof x === "string" && x).join(" - ");
  throw new Error(msg || (typeof data.error === "string" ? data.error : `HTTP ${res.status}`));
}

/**
 * Pirms jebkādas augšupielādes: vai fona darbi strādā, vai saņēmējs derīgs, vai tas pats jau nenotiek / nav nosūtīts.
 * `existing` - darbs jau notiek (otrs klikšķis rāda to pašu darbu).
 */
export async function preflightReportSendJob(args: {
  sessionId: string;
  content: ReportSendContentFields & { confirmRecipientOverride?: boolean };
  allowRepeat: boolean;
}): Promise<{ existing: BgJobView | null }> {
  const { res, data } = await postJobs({ op: "preflight", type: "report_send", ...args });
  if (res.status === 503 || res.status === 404 || (res.status >= 500 && !data.error)) throw new BgJobsUnavailableError(String(data.error ?? res.status));
  if (!res.ok) throwForResponse(res, data);
  return { existing: (data.existing as BgJobView | undefined) ?? null };
}

export async function createReportSendJob(args: {
  sessionId: string;
  label: string;
  input: ReportSendJobInput;
  allowRepeat: boolean;
}): Promise<{ job: BgJobView; existing: boolean }> {
  const { res, data } = await postJobs({ op: "create", type: "report_send", ...args });
  if (!res.ok || !data.job) throwForResponse(res, data);
  const job = data.job as BgJobView;
  trackBgJob({ sessionId: job.sessionId, id: job.id });
  return { job, existing: data.existing === true };
}

export async function bgJobAction(
  ref: BgJobRef,
  op: "cancel" | "retry" | "dismiss",
  opts: { confirmUncertain?: boolean } = {},
): Promise<{ ok: true; job: BgJobView } | { ok: false; error: string; message: string }> {
  try {
    const { res, data } = await postJobs({ op, sessionId: ref.sessionId, id: ref.id, ...opts });
    if (res.ok && data.job) {
      window.dispatchEvent(new Event(BG_JOBS_CHANGED_EVENT));
      return { ok: true, job: data.job as BgJobView };
    }
    return { ok: false, error: String(data.error ?? res.status), message: typeof data.message === "string" ? data.message : "Neizdevās." };
  } catch {
    return { ok: false, error: "network", message: "Nav savienojuma ar serveri." };
  }
}

export async function fetchBgJobs(refs: BgJobRef[]): Promise<{ jobs: BgJobView[]; missing: string[] } | null> {
  if (refs.length === 0) return { jobs: [], missing: [] };
  const q = refs.map((r) => `${r.sessionId}~${r.id}`).join(",");
  try {
    const res = await fetch(`/api/admin/bg-jobs?refs=${encodeURIComponent(q)}`, { credentials: "include", cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as { jobs?: BgJobView[]; missing?: string[] };
    return { jobs: data.jobs ?? [], missing: data.missing ?? [] };
  } catch {
    return null;
  }
}

export async function fetchOrderBgJobs(sessionId: string): Promise<BgJobView[] | null> {
  try {
    const res = await fetch(`/api/admin/bg-jobs?sessionId=${encodeURIComponent(sessionId)}`, { credentials: "include", cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as { jobs?: BgJobView[] };
    return data.jobs ?? [];
  } catch {
    return null;
  }
}

export function adminOrderHref(sessionId: string): string {
  return `/admin/orders/${encodeURIComponent(sessionId)}`;
}

/**
 * Fona sūtīšana ar tiem pašiem apstiprinājumiem kā līdz šim: cits saņēmējs (409) un - jauns - tas pats saturs
 * nesen jau nosūtīts. `"stopped"` - admins atteicās; `null` - fona darbi nav pieejami (vecais ceļš).
 */
export async function runBgSendWithConfirms<T>(
  send: (over: { confirmRecipientOverride?: boolean; allowRepeat?: boolean }) => Promise<T | null>,
  confirm: (message: string) => boolean = (m) => window.confirm(m),
): Promise<T | null | "stopped"> {
  const over: { confirmRecipientOverride?: boolean; allowRepeat?: boolean } = {};
  for (let i = 0; i < 3; i++) {
    try {
      return await send({ ...over });
    } catch (e) {
    logRouteError("admin-bg-jobs-client", e);

      if (e instanceof ReportRecipientMismatchError && !over.confirmRecipientOverride) {
        if (!confirm(`${e.message}\n\nSaglabātais: ${e.stored || "-"}\nSūtīt uz ${e.requested}?`)) return "stopped";
        over.confirmRecipientOverride = true;
        continue;
      }
      if (e instanceof BgJobDuplicateError && !over.allowRepeat) {
        const at = e.job.finishedAt ? new Date(e.job.finishedAt).toLocaleTimeString("lv-LV", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Riga" }) : "";
        if (!confirm(`Šis pats saturs jau nosūtīts${at ? ` ${at}` : ""}. Sūtīt vēlreiz?`)) return "stopped";
        over.allowRepeat = true;
        continue;
      }
      throw e;
    }
  }
  return "stopped";
}

// ---------------------------------------------------------------------------------------------
// Avota ielāde fonā (OneAuto / ASV / Speckr): serveris pats ieraksta melnrakstā.
// ---------------------------------------------------------------------------------------------

/** Serveris ierakstīja pasūtījuma melnrakstā - atvērtā pasūtījuma lapa ielādē un apvieno servera versiju. */
export const ORDER_DRAFT_SERVER_UPDATED_EVENT = "provin-admin-order-draft-server-updated";
export type OrderDraftServerUpdatedDetail = { sessionId: string; jobId: string; blocks: string[] };

const draftNotified = new Set<string>();

/** Vienreiz katram darbam (paziņojums un josla abi to var izsaukt). */
export function notifyDraftUpdatedOnce(job: Pick<BgJobView, "sessionId" | "id" | "status" | "result">): void {
  if (job.status !== "done" || job.result?.draftUpdated !== true) return;
  const key = `${job.sessionId}~${job.id}`;
  if (draftNotified.has(key)) return;
  draftNotified.add(key);
  window.dispatchEvent(
    new CustomEvent<OrderDraftServerUpdatedDetail>(ORDER_DRAFT_SERVER_UPDATED_EVENT, {
      detail: {
        sessionId: job.sessionId,
        jobId: job.id,
        blocks: Array.isArray(job.result?.draftBlocks) ? job.result.draftBlocks.filter((b): b is string => typeof b === "string") : [],
      },
    }),
  );
}

/**
 * Serveris ierakstīja melnrakstā (piem. FlashMax ķēdes solis) - atvērtā lapa ielādē un apvieno servera versiju.
 * Vienreiz katrai atslēgai.
 */
export function notifyOrderDraftServerUpdated(sessionId: string, key: string): void {
  const k = `${sessionId}~${key}`;
  if (draftNotified.has(k)) return;
  draftNotified.add(k);
  window.dispatchEvent(
    new CustomEvent<OrderDraftServerUpdatedDetail>(ORDER_DRAFT_SERVER_UPDATED_EVENT, { detail: { sessionId, jobId: key, blocks: [] } }),
  );
}

/** Jau redzēts pabeigts (piem. pēc pārlādes) - neizsauc apvienošanu velti. */
export function markDraftUpdateSeen(job: Pick<BgJobView, "sessionId" | "id">): void {
  draftNotified.add(`${job.sessionId}~${job.id}`);
}

export async function createSourceIngestJob(args: {
  type: string;
  sessionId: string;
  label?: string;
  input: Record<string, unknown>;
  allowRepeat: boolean;
}): Promise<{ job: BgJobView; existing: boolean }> {
  const { res, data } = await postJobs({ op: "create", ...args });
  if (res.status === 503 || res.status === 404 || (res.status >= 500 && !data.error)) throw new BgJobsUnavailableError(String(data.error ?? res.status));
  if (!res.ok || !data.job) throwForResponse(res, data);
  const job = data.job as BgJobView;
  trackBgJob({ sessionId: job.sessionId, id: job.id });
  return { job, existing: data.existing === true };
}

/**
 * Gaida, līdz darbs beidzas (josla rāda «ielasa…»). Atgriež `null`, ja komponents atvienots (`isAlive`) -
 * darbs turpinās serverī, paziņojums stūrī to rāda.
 */
export async function waitForBgJob(
  ref: BgJobRef,
  opts: { isAlive: () => boolean; intervalMs?: number; timeoutMs?: number } ,
): Promise<BgJobView | null> {
  const interval = opts.intervalMs ?? 3_000;
  const deadline = Date.now() + (opts.timeoutMs ?? 6 * 60_000);
  while (opts.isAlive() && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, interval));
    if (!opts.isAlive()) return null;
    const r = await fetchBgJobs([ref]);
    const job = r?.jobs.find((j) => j.id === ref.id);
    if (job && !isBgJobActive(job.status)) {
      notifyDraftUpdatedOnce(job);
      return job;
    }
  }
  return null;
}

/**
 * Avota ielāde fonā ar dublikāta apstiprinājumu. `null` - fona darbi nav pieejami (izsaucējs izmanto veco ceļu);
 * `"stopped"` - admins atteicās no atkārtošanas.
 */
export async function startSourceIngestJob(
  args: { type: string; sessionId: string; label?: string; input: Record<string, unknown>; allowRepeat: boolean },
  confirm: (message: string) => boolean = (m) => window.confirm(m),
): Promise<{ job: BgJobView; existing: boolean } | null | "stopped"> {
  try {
    return await createSourceIngestJob(args);
  } catch (e) {
    logRouteError("admin-bg-jobs-client", e);

    if (e instanceof BgJobsUnavailableError) return null;
    if (e instanceof BgJobDuplicateError && !args.allowRepeat) {
      const at = e.job.finishedAt
        ? new Date(e.job.finishedAt).toLocaleString("lv-LV", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Riga" })
        : "";
      if (!confirm(`Šie paši dati šim VIN jau ielasīti${at ? ` ${at}` : ""}. Ielādēt vēlreiz? Tas var atkārtoti maksāt.`)) return "stopped";
      return createSourceIngestJob({ ...args, allowRepeat: true });
    }
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------
// Pasūtījuma uzdevumi fonā (PDF parsēšana, CSDD, VIN SCAN bildes, AI komentāri) - Nils 02.12.
// ---------------------------------------------------------------------------------------------

/**
 * Sāk pasūtījuma uzdevumu serverī. `null` - fona darbi nav pieejami (izslēgti, nav krātuves, nav admina sesijas,
 * tīkls) - izsaucējs izmanto veco ceļu. `existing: true` - tas pats uzdevums šim blokam/laukam jau notiek.
 */
export async function startOrderTaskJob(args: {
  type: string;
  sessionId: string;
  label?: string;
  input: Record<string, unknown>;
}): Promise<{ job: BgJobView; existing: boolean } | null> {
  if (!args.sessionId) return null;
  let r: { res: Response; data: Record<string, unknown> };
  try {
    r = await postJobs({ op: "create", ...args });
  } catch {
    return null;
  }
  const { res, data } = r;
  if (res.status === 503 || res.status === 404 || res.status === 401 || res.status === 403 || (res.status >= 500 && !data.error)) return null;
  if (!res.ok || !data.job) throwForResponse(res, data);
  const job = data.job as BgJobView;
  trackBgJob({ sessionId: job.sessionId, id: job.id });
  return { job, existing: data.existing === true };
}

/**
 * Sāk un gaida (poga rāda «lasa…»). `"unavailable"` - vecais ceļš; `null` - komponents atvienots vai gaidīšana
 * beidzās (darbs turpinās serverī, paziņojums stūrī to rāda); citādi - pabeigtais darbs.
 */
export async function runOrderTaskJob(
  args: { type: string; sessionId: string; label?: string; input: Record<string, unknown> },
  opts: { isAlive: () => boolean; intervalMs?: number },
): Promise<"unavailable" | { job: BgJobView | null; existing: boolean }> {
  const started = await startOrderTaskJob(args);
  if (!started) return "unavailable";
  if (!isBgJobActive(started.job.status)) {
    notifyDraftUpdatedOnce(started.job);
    return { job: started.job, existing: started.existing };
  }
  const job = await waitForBgJob({ sessionId: started.job.sessionId, id: started.job.id }, { isAlive: opts.isAlive, intervalMs: opts.intervalMs });
  return { job, existing: started.existing };
}
