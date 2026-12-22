/**
 * Portāla lūgums serverim par CSDD: «Pārbaudīt CSDD» (check) un «Mēģināt vienu reizi» (login). Viens vienlaikus.
 * Portāls CSDD neaiztiek: worker darbu paņem (claim, tikai vienreiz) un ziņo rezultātu. login ir vienreizēja atļauja apturētam
 * kontam ar derīgumu - to rada tikai administratora spiediens, un neizmantota tā beidzas pati. Tīra loģika.
 */

import { openCsddAccount, type CsddAccountAlert } from "@/lib/iriss-ttr-control";

export type CsddJobKind = "check" | "login";
export type CsddJobStatus = "queued" | "running" | "done" | "failed";
export type CsddJob = {
  id: string;
  kind: CsddJobKind;
  account: "IRISS" | "DZA";
  status: CsddJobStatus;
  requestedAt: string;
  requestedBy: string;
  /** Līdz kuram brīdim worker drīkst paņemt. */
  expiresAt: string;
  startedAt: string;
  finishedAt: string;
  error: string;
};
export type CsddJobDoc = { version: 1; job: CsddJob | null; lastCheckRequestedAt: string };

export const CSDD_CHECK_COOLDOWN_MS = 2 * 60_000;
export const CSDD_CHECK_TTL_MS = 5 * 60_000;
export const CSDD_LOGIN_PERMIT_MS = 10 * 60_000;
/** Paņemts, bet worker nav ziņojis: garākais CSDD solis ir 3 min. */
export const CSDD_JOB_RUNNING_MAX_MS = 6 * 60_000;

const ID_RE = /^csj_[a-z0-9]{8,40}$/;

export const emptyCsddJobDoc = (): CsddJobDoc => ({ version: 1, job: null, lastCheckRequestedAt: "" });

const iso = (v: unknown) => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : "");
const oneOf = <T extends string>(v: unknown, list: readonly T[]): T | null => (list as readonly unknown[]).includes(v) ? (v as T) : null;

export function parseCsddJobDoc(raw: unknown): CsddJobDoc {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const j = (o.job && typeof o.job === "object" ? o.job : {}) as Record<string, unknown>;
  const kind = oneOf(j.kind, ["check", "login"] as const);
  const account = oneOf(j.account, ["IRISS", "DZA"] as const);
  const status = oneOf(j.status, ["queued", "running", "done", "failed"] as const);
  const expiresAt = iso(j.expiresAt);
  const job =
    kind && account && status && expiresAt && typeof j.id === "string" && ID_RE.test(j.id)
      ? {
          id: j.id,
          kind,
          account,
          status,
          requestedAt: iso(j.requestedAt),
          requestedBy: String(j.requestedBy ?? "").slice(0, 80),
          expiresAt,
          startedAt: iso(j.startedAt),
          finishedAt: iso(j.finishedAt),
          error: String(j.error ?? "").slice(0, 300),
        }
      : null;
  return { version: 1, job, lastCheckRequestedAt: iso(o.lastCheckRequestedAt) };
}

/** Nepaņemts laikā vai worker apklusis -> neizdevies (dati mainās tikai lasot; nākamais lūgums to aizstāj). */
export function currentCsddJob(doc: CsddJobDoc, nowMs: number): CsddJob | null {
  const j = doc.job;
  if (!j) return null;
  if (j.status === "queued" && nowMs >= Date.parse(j.expiresAt)) {
    return { ...j, status: "failed", finishedAt: j.expiresAt, error: "Serveris to laikā nepaņēma. CSDD nav aiztikts." };
  }
  if (j.status === "running" && nowMs - Date.parse(j.startedAt) >= CSDD_JOB_RUNNING_MAX_MS) {
    return { ...j, status: "failed", finishedAt: new Date(nowMs).toISOString(), error: "Serveris nav ziņojis rezultātu." };
  }
  return j;
}

/** Konti, kuriem portālā drīkst dot vienu mēģinājumu. Noklusējums tikai ĪRISS; DZA līdz Nila parolei izslēgts. */
export const CSDD_TRY_LOGIN_ACCOUNTS_ENV = "IRISS_CSDD_TRY_LOGIN_ACCOUNTS";
export function tryLoginAccounts(env: Record<string, string | undefined> = process.env): string[] {
  const raw = env[CSDD_TRY_LOGIN_ACCOUNTS_ENV];
  return (raw === undefined ? "IRISS" : raw).split(",").map((s) => s.trim().toUpperCase()).filter((s) => s === "IRISS" || s === "DZA");
}

export type CsddJobDecision =
  | { ok: true; job: CsddJob; doc: CsddJobDoc | null }
  | { ok: false; status: 403 | 409 | 429 | 503; error: string; retryAfterSec?: number };

const refuse = (status: 403 | 409 | 429 | 503, error: string, retryAfterSec?: number): CsddJobDecision => ({ ok: false, status, error, ...(retryAfterSec ? { retryAfterSec } : {}) });

export function decideCsddJob(
  doc: CsddJobDoc,
  input: {
    kind: CsddJobKind;
    account: "IRISS" | "DZA";
    by: string;
    id: string;
    nowMs: number;
    workerLive: boolean;
    alerts: readonly CsddAccountAlert[];
    plates: readonly { plate: string; ok: boolean; checkedAt: string }[];
    allowedAccounts: readonly string[];
  },
): CsddJobDecision {
  const { kind, account, nowMs } = input;
  const stopped = openCsddAccount(input.alerts, input.plates, account);
  if (kind === "login" && !input.allowedAccounts.includes(account)) return refuse(403, `${account === "DZA" ? "SIA Dzintarzeme Auto" : "Šim"} kontam pagaidām izslēgts.`);
  if (kind === "login" && !stopped) return refuse(409, "CSDD konts nav apturēts, atļauja nav vajadzīga.");
  if (kind === "check" && stopped) return refuse(409, `CSDD konts ir apturēts: ${stopped.reason}. Pārbaudīt nevar.`);
  if (!input.workerLive) return refuse(503, "Pavadzīmju serviss serverī nestrādā. CSDD nav aiztikts.");

  const active = currentCsddJob(doc, nowMs);
  if (active && (active.status === "queued" || active.status === "running")) {
    // Otrs klikšķis vai otra ierīce: tas pats darbs.
    if (active.kind === kind && active.account === account) return { ok: true, job: active, doc: null };
    return refuse(409, "CSDD darbs jau notiek. Pagaidi, kamēr tas beidzas.");
  }
  if (kind === "check") {
    const left = Date.parse(doc.lastCheckRequestedAt) + CSDD_CHECK_COOLDOWN_MS - nowMs;
    if (left > 0) return refuse(429, "CSDD nupat pārbaudīts. Pamēģini pēc brīža.", Math.ceil(left / 1000));
  }
  const at = new Date(nowMs).toISOString();
  const job: CsddJob = {
    id: input.id,
    kind,
    account,
    status: "queued",
    requestedAt: at,
    requestedBy: input.by.slice(0, 80),
    expiresAt: new Date(nowMs + (kind === "login" ? CSDD_LOGIN_PERMIT_MS : CSDD_CHECK_TTL_MS)).toISOString(),
    startedAt: "",
    finishedAt: "",
    error: "",
  };
  return { ok: true, job, doc: { version: 1, job, lastCheckRequestedAt: kind === "check" ? at : doc.lastCheckRequestedAt } };
}

/** Worker paņem darbu. Otrreiz to pašu id paņemt nevar - tāpēc atļauja der tieši vienam mēģinājumam. */
export function claimCsddJob(doc: CsddJobDoc, id: string, nowMs: number): CsddJobDoc | null {
  const j = currentCsddJob(doc, nowMs);
  if (!j || j.id !== id || j.status !== "queued") return null;
  return { ...doc, job: { ...j, status: "running", startedAt: new Date(nowMs).toISOString() } };
}

export function finishCsddJob(doc: CsddJobDoc, id: string, ok: boolean, error: string, nowMs: number): CsddJobDoc | null {
  const j = doc.job;
  if (!j || j.id !== id || j.status !== "running") return null;
  return { ...doc, job: { ...j, status: ok ? "done" : "failed", finishedAt: new Date(nowMs).toISOString(), error: ok ? "" : (error || "Neizdevās.").slice(0, 300) } };
}

/** UI: bez pieprasītāja. */
export function publicCsddJob(j: CsddJob | null) {
  return j ? { id: j.id, kind: j.kind, status: j.status, requestedAt: j.requestedAt, finishedAt: j.finishedAt, error: j.error } : null;
}

/** «Pēdējā CSDD pārbaude»: vecākais veiksmīgais ĪRISS numuru nolasījums (B192-7 automātika nelasa, tas neskaitās). */
export function lastIrissCheckAt(plates: readonly { plate: string; ok: boolean; checkedAt: string }[]): string {
  const at = ["B193-7", "B762-7"].map((p) => plates.find((x) => x.plate === p)?.checkedAt ?? "");
  return at.every(Boolean) ? at.sort()[0]! : "";
}
