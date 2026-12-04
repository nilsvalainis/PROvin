/**
 * CheckThisReg uzdevums adminā (Nila «jā» 28.11.2026, makets C - indigo-violeta pāreja).
 * Sistēma pati izlemj, kad rādīt «Jāpasūta CheckThisReg» (piezīme nav jāraksta):
 *   dīlera ielase «datu nav» + marka/gads no CHECKTHISREG_STRONG_MAKES (`checkThisRegHighlighted`)
 *   UN vēl nav saņemts CheckThisReg ieraksts (PDF / «nav datu» atbilde)
 *   UN admins nav nospiedis «Nav vajadzīgs».
 * «Pasūtīts» -> kompakta «Gaida CheckThisReg datus»; pēc PDF ar datiem - zaļa «CheckThisReg · dati ievadīti DD.MM.»
 * (CTR_TASK_RECEIVED_SHOW_MS), tad pazūd. Abas atzīmes var atcelt (26.10 LAW).
 * Tīra loģika (bez server-only) - lieto gan API, gan pasūtījumu saraksts, gan testi.
 */

import { auditDeadlineMs } from "@/lib/admin-audit-deadline";
import { checkThisRegHighlighted } from "@/lib/checkthisreg";

export type CtrTaskState = "ordered" | "dismissed";

/** Admina atzīme: `ctr_inbox/tasks/{sessionId}.json`. */
export type CtrTaskMark = { state: CtrTaskState; at: string };

/** CheckThisReg ievades ieraksta minimums (`CtrOrderRecord`). */
export type CtrTaskRecordLike = { status: "data" | "no_data" | "manual_needed"; at: string } | null | undefined;

export type CtrTaskView =
  | { kind: "todo"; car: string }
  | { kind: "waiting"; car: string; orderedAt: string }
  | { kind: "received"; car: string; at: string; label: string };

/** Pārlūka notikums: uzdevuma atzīme mainīta citā komponentā (dīlera bloka «atjaunot») - kartīte pārlādē. */
export const CTR_TASK_CHANGED_EVENT = "provin:ctr-task-changed";

/** Zaļā «dati ievadīti» rinda redzama 3 dienas pēc ievades, tad pazūd. */
export const CTR_TASK_RECEIVED_SHOW_MS = 3 * 24 * 60 * 60_000;

export function normalizeCtrTaskMark(raw: unknown): CtrTaskMark | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const state = o.state === "ordered" || o.state === "dismissed" ? o.state : null;
  const at = typeof o.at === "string" ? o.at.slice(0, 40) : "";
  if (!state || !Number.isFinite(Date.parse(at))) return null;
  return { state, at };
}

/** API darbība -> jaunā atzīme (null = atzīmi noņem). */
export function ctrTaskMarkFromAction(action: unknown, now: Date = new Date()): CtrTaskMark | null | "invalid" {
  if (action === "ordered" || action === "dismissed") return { state: action, at: now.toISOString() };
  if (action === "clear") return null;
  return "invalid";
}

function dmyRiga(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("lv-LV", { timeZone: "Europe/Riga", day: "2-digit", month: "2-digit" }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}.${get("month")}.`;
}

export function ctrTaskReceivedLabel(at: string): string {
  return `CheckThisReg · dati ievadīti ${dmyRiga(at)}`;
}

const MAKE_WORDS = new Set([
  "RENAULT", "DACIA", "BMW", "MINI", "JAGUAR", "MERCEDES", "BENZ", "MERCEDES-BENZ", "SMART", "LAND", "ROVER",
  "LANDROVER", "AUDI", "SKODA", "VOLKSWAGEN", "VW", "SEAT", "CUPRA", "HONDA", "ROLLS", "ROYCE", "ROLLS-ROYCE",
]);

function normWord(w: string): string {
  return w.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.,]/g, "");
}

function titleWord(w: string): string {
  if (/\d/.test(w) || w.length <= 2) return w;
  return w
    .split("-")
    .map((p) => (p.length <= 1 ? p : p[0] + p.slice(1).toLowerCase()))
    .join("-");
}

/**
 * «Volkswagen Amarok» no markas nosaukuma («Volkswagen») un CSDD «Marka, modelis» («VOLKSWAGEN AMAROK»).
 * Modeļa vārdi ar cipariem paliek kā ir («530D», «X5»); lielo burtu vārdi -> «Amarok», «T-Roc».
 */
export function ctrCarLabel(make: string, makeModel: string | null | undefined): string {
  const words = (makeModel ?? "").trim().split(/\s+/).filter(Boolean);
  // Noņem markas vārdus sākumā (VW, MERCEDES-BENZ, LAND ROVER...).
  let i = 0;
  while (i < words.length && i < 3 && MAKE_WORDS.has(normWord(words[i]))) i++;
  const model = words
    .slice(i)
    .map((w) => (w === w.toUpperCase() ? titleWord(w) : w))
    .join(" ");
  return model ? `${make} ${model}` : make;
}

/** Īsais nosaukums sarakstā («VW Golf»). */
export function ctrCarShort(car: string): string {
  return car.replace(/^Volkswagen\b/, "VW").replace(/^Mercedes-Benz\b/, "Mercedes");
}

export type CtrTaskInput = {
  /** Dīlera ielases statuss (`DealerDataJob.status`). */
  jobStatus: string | null | undefined;
  /** `checkThisRegMakeFromBlocks` rezultāts (markas nosaukums vai null). */
  make: string | null | undefined;
  /** CSDD «Marka, modelis». */
  makeModel?: string | null;
  record: CtrTaskRecordLike;
  mark: CtrTaskMark | null | undefined;
  nowMs?: number;
};

export function ctrTaskView(input: CtrTaskInput): CtrTaskView | null {
  const { record, mark } = input;
  if (mark?.state === "dismissed") return null;
  const highlighted = checkThisRegHighlighted(input.jobStatus, input.make);
  if (!highlighted && mark?.state !== "ordered") return null;
  const car = input.make ? ctrCarLabel(input.make, input.makeModel) : (input.makeModel ?? "").trim() || "Auto";
  if (record) {
    if (record.status !== "data") return null;
    const atMs = Date.parse(record.at);
    const nowMs = input.nowMs ?? Date.now();
    if (!Number.isFinite(atMs) || nowMs - atMs > CTR_TASK_RECEIVED_SHOW_MS) return null;
    return { kind: "received", car, at: record.at, label: ctrTaskReceivedLabel(record.at) };
  }
  if (mark?.state === "ordered") return { kind: "waiting", car, orderedAt: mark.at };
  return { kind: "todo", car };
}

/** Saraksta rindas dati (tikai «Jāpasūta»). */
export type CtrTodoRow = { car: string };

export function parseCtrTodoRow(raw: unknown): CtrTodoRow | null {
  if (!raw || typeof raw !== "object") return null;
  const car = (raw as { car?: unknown }).car;
  return typeof car === "string" && car.trim() ? { car: car.trim().slice(0, 80) } : null;
}

/** Saraksta augšējā josla: «Jāpasūta CheckThisReg N». */
export function ctrTodoListItems<T extends { id: string; ctrTodo?: CtrTodoRow | null }>(rows: readonly T[]): T[] {
  return rows.filter((r) => Boolean(r.ctrTodo));
}

/** Atlikušais laiks līdz termiņam (noklusējums 48 h; dīlera pasūtījumam padod 24 h): «44 h» / «kavē 3 h». */
export function ctrTimeLeftLabel(deadlineFromUnixSec: number, nowMs: number, windowMs?: number): string {
  const remainingMs = auditDeadlineMs(deadlineFromUnixSec, windowMs) - nowMs;
  const h = Math.max(1, Math.round(Math.abs(remainingMs) / (60 * 60_000)));
  return remainingMs > 0 ? `${h} h` : `kavē ${h} h`;
}

/**
 * Saraksta josla: rindas ar atvērtu «Jāpasūta» uzdevumu, kas nav atzīmētas «Izpildīts» (arī lokāli pēc vilkšanas).
 * Kārtība - steidzamākais (mazāk atlicis) pirmais.
 */
export function ctrTaskBarRows<
  T extends { id: string; created: number; deadlineFromUnix?: number; auditComplete?: boolean; ctrTodo?: CtrTodoRow | null },
>(rows: readonly T[], completeOverride: Readonly<Record<string, boolean>> = {}): T[] {
  return ctrTodoListItems(rows)
    .filter((r) => !(r.id in completeOverride ? completeOverride[r.id] : r.auditComplete))
    .sort((a, b) => (a.deadlineFromUnix ?? a.created) - (b.deadlineFromUnix ?? b.created));
}
