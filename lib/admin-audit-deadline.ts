/**
 * Sagatavošanas SLA no pasūtījuma laika (Stripe `created`, piepirkumam - apmaksas brīdis):
 * PROVIN AUDITS / MINI / Business 48 h, OFICIĀLĀ DĪLERA DATI 36 h (Nils 30.12), B2B dīlera dati 24 h (bez izmaiņām).
 */
import { isDealerHighlightAdminOrder } from "@/lib/admin-customer-identity";

/**
 * Pilnībā atmaksāts / zaudēts strīds (`fullyReversed`) un NAV apzināti atvērts no jauna (`reopened` = admins noņēmis
 * «Izpildīts»). Atvērts atmaksāts pasūtījums ir aktīvs; etiķete «Atmaksāts» un summas paliek.
 */
export function isReversedAndClosed(r: { fullyReversed?: boolean; reopened?: boolean }): boolean {
  return Boolean(r.fullyReversed && !r.reopened);
}

/**
 * Pasūtījums nav aktīvs (neskaitās «aktīvs» / «kavē»): «Izpildīts», B2B paka vai audits 20.11 -
 * pilnībā atmaksāts vai zaudēts strīds (`fullyReversed`), ja vien admins to nav atvēris no jauna (`reopened`).
 * Viena definīcija visiem skaitītājiem un sarakstiem. Automātiskā atmaksa to NElieto (tā skatās īsto maksājuma stāvokli).
 */
export function isAdminOrderInactive(r: {
  auditComplete?: boolean;
  isB2bPack?: boolean;
  fullyReversed?: boolean;
  reopened?: boolean;
}): boolean {
  return Boolean(r.auditComplete || r.isB2bPack || isReversedAndClosed(r));
}

export const AUDIT_PREPARATION_DEADLINE_MS = 48 * 60 * 60 * 1000;
/** Dīlera datu atskaite privātam klientam: līdz 36 h (Nils 30.12). */
export const DEALER_PREPARATION_DEADLINE_MS = 36 * 60 * 60 * 1000;
/** B2B partnera dīlera dati: līdz 24 h, kā solīts partneru platformā. */
export const DEALER_B2B_PREPARATION_DEADLINE_MS = 24 * 60 * 60 * 1000;
/** Pill + proaktīvais brīdinājums: atlikušas ≤ 3 h. */
export const AUDIT_PREPARATION_URGENT_MS = 3 * 60 * 60 * 1000;

export type AuditDeadlineStatus = "ok" | "urgent" | "overdue";

/** Pasūtījuma produkts, pēc kura izvēlas termiņa garumu. Piepirkumam - jau mērķa produkts (dīleris -> audits = 48 h). */
export type OrderDeadlineProduct = {
  checkoutLine?: string | null;
  amountTotalCents?: number | null;
  /** B2B partnera pasūtījums (`ptr_...`). */
  partnerId?: string | null;
};

/** Termiņa garums (ms): dīlera dati 36 h (B2B 24 h), pārējie 48 h. */
export function orderPreparationWindowMs(product?: OrderDeadlineProduct | null): number {
  if (!product) return AUDIT_PREPARATION_DEADLINE_MS;
  const line = (product.checkoutLine ?? "").trim().toLowerCase();
  const dealerMs = product.partnerId?.trim() ? DEALER_B2B_PREPARATION_DEADLINE_MS : DEALER_PREPARATION_DEADLINE_MS;
  if (line === "dealer") return dealerMs;
  // Skaidri cits produkts - cenai nav nozīmes (piem. akcijas cena zem dīlera griestiem).
  if (NON_DEALER_DEADLINE_LINES.has(line)) return AUDIT_PREPARATION_DEADLINE_MS;
  // Veci / «audit» līnijas pasūtījumi bez skaidra produkta: tāpat kā sarakstā - pēc summas.
  return isDealerHighlightAdminOrder(product) ? dealerMs : AUDIT_PREPARATION_DEADLINE_MS;
}

const NON_DEALER_DEADLINE_LINES = new Set([
  "provin_select",
  "consultation",
  "mini",
  "listing_filter",
  "plus",
  "premium",
  "audits",
  "business",
  "koreausa",
]);

/** Kolonnas virsraksts / žetoni: «24 h», «36 h» vai «48 h». */
export function orderPreparationWindowLabel(product?: OrderDeadlineProduct | null): string {
  return `${Math.round(orderPreparationWindowMs(product) / (60 * 60 * 1000))} h`;
}

export function auditDeadlineMs(createdUnixSec: number, windowMs: number = AUDIT_PREPARATION_DEADLINE_MS): number {
  return createdUnixSec * 1000 + windowMs;
}

export function auditDeadlineUnix(createdUnixSec: number, windowMs: number = AUDIT_PREPARATION_DEADLINE_MS): number {
  return Math.floor(auditDeadlineMs(createdUnixSec, windowMs) / 1000);
}

/** Viens brīdinājums uz konkrētu termiņu. Ja piepirkums pārbīda termiņu, sūta vēlreiz. */
export function shouldSendAuditSlaWarning(
  alreadyWarnedDeadlineUnix: number | null | undefined,
  deadlineUnix: number,
): boolean {
  return alreadyWarnedDeadlineUnix !== deadlineUnix;
}

/** «Nokavēts 5 h», no 48 h - dienās. Viens formulējums sarakstam, telefonam, kopsavilkumam un e-pastam. */
export function formatOverdueLabel(overdueMs: number): string {
  const h = Math.max(1, Math.ceil(overdueMs / (60 * 60 * 1000)));
  return h >= 48 ? `Nokavēts ${Math.floor(h / 24)} d` : `Nokavēts ${h} h`;
}

/**
 * Pasūtījuma termiņa sākums un garums. «Steidzami» - solītais brīdis (garums 0), citādi pasūtījums / piepirkuma
 * apmaksa + produkta termiņš.
 */
export function orderDeadlineAnchor(
  o: { created: number; deadlineFromUnix?: number | null; urgentDeadlineIso?: string | null } & OrderDeadlineProduct,
): { startUnix: number; windowMs: number } {
  const urgentMs = o.urgentDeadlineIso ? Date.parse(o.urgentDeadlineIso) : NaN;
  if (Number.isFinite(urgentMs)) return { startUnix: Math.floor(urgentMs / 1000), windowMs: 0 };
  return { startUnix: o.deadlineFromUnix ?? o.created, windowMs: orderPreparationWindowMs(o) };
}

export function formatAuditDeadlineRemaining(
  createdUnixSec: number,
  nowMs = Date.now(),
  windowMs: number = AUDIT_PREPARATION_DEADLINE_MS,
): { label: string; status: AuditDeadlineStatus } {
  const remainingMs = auditDeadlineMs(createdUnixSec, windowMs) - nowMs;
  if (remainingMs <= 0) {
    return { label: formatOverdueLabel(-remainingMs), status: "overdue" };
  }
  const totalMin = Math.floor(remainingMs / 60_000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  const label = h > 0 ? `${h} h ${m} min` : `${m} min`;
  return {
    label,
    status: remainingMs <= AUDIT_PREPARATION_URGENT_MS ? "urgent" : "ok",
  };
}

export function collectAuditSlaWarningCandidates<
  T extends {
    id: string;
    created: number;
    deadlineFromUnix?: number | null;
    urgentDeadlineIso?: string | null;
    auditComplete?: boolean;
    isB2bPack?: boolean;
    fullyReversed?: boolean;
    reopened?: boolean;
  } & OrderDeadlineProduct,
>(rows: T[], nowMs: number): T[] {
  const out: T[] = [];
  for (const r of rows) {
    if (isAdminOrderInactive(r)) continue;
    const { startUnix, windowMs } = orderDeadlineAnchor(r);
    const { status } = formatAuditDeadlineRemaining(startUnix, nowMs, windowMs);
    if (status === "urgent") out.push(r);
  }
  return out;
}
