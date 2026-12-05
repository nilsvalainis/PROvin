/**
 * Kopīgs admin operācijas brīdinājumu formāts (rīta kopsavilkums). Bez personas datiem.
 */

export const OPERATIONAL_ALERT_MAX = 120;
export const OPERATIONAL_ALERT_MAX_AGE_MS = 48 * 60 * 60 * 1000;
export const OPERATIONAL_ALERT_MORNING_WINDOW_MS = 24 * 60 * 60 * 1000;

export const OPERATIONAL_ALERT_KINDS = ["invoice_persist", "b2b_notify", "report_dropbox", "cron_http"] as const;
export type OperationalAlertKind = (typeof OPERATIONAL_ALERT_KINDS)[number];

export type OperationalAlertRecord = {
  kind: OperationalAlertKind;
  /** Īss kods žurnālam un e-pastam. */
  code: string;
  message: string;
  at: string;
  /** Tikai drošs Stripe session id (cs_…). */
  sessionId?: string;
  /** Cron ceļš bez query. */
  route?: string;
};

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const VIN_RE = /\b[A-HJ-NPR-Z0-9]{11,17}\b/gi;

export function isOperationalAlertKind(v: unknown): v is OperationalAlertKind {
  return typeof v === "string" && (OPERATIONAL_ALERT_KINDS as readonly string[]).includes(v);
}

/** Noņem e-pastus, VIN un garumus pirms glabāšanas / logos. */
export function sanitizeOperationalAlertMessage(raw: string): string {
  let s = raw.replace(/\u0000/g, " ").replace(/\s+/g, " ").trim();
  s = s.replace(EMAIL_RE, "[email]").replace(VIN_RE, "ZZ999-9");
  if (s.length > 240) s = `${s.slice(0, 237)}...`;
  return s;
}

export function parseOperationalAlertRecord(v: unknown): OperationalAlertRecord | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (!isOperationalAlertKind(o.kind)) return null;
  if (typeof o.code !== "string" || !o.code.trim()) return null;
  if (typeof o.at !== "string" || !Number.isFinite(Date.parse(o.at))) return null;
  const message = sanitizeOperationalAlertMessage(typeof o.message === "string" ? o.message : o.code);
  if (!message) return null;
  const sessionId =
    typeof o.sessionId === "string" && /^cs_[a-zA-Z0-9_]{8,120}$/.test(o.sessionId) ? o.sessionId : undefined;
  const route =
    typeof o.route === "string" && /^[a-z0-9/_-]{1,80}$/i.test(o.route) ? o.route.slice(0, 80) : undefined;
  return {
    kind: o.kind,
    code: o.code.trim().slice(0, 64),
    message,
    at: o.at,
    sessionId,
    route,
  };
}

export function pruneOperationalAlerts(
  rows: readonly OperationalAlertRecord[],
  nowMs: number,
  max = OPERATIONAL_ALERT_MAX,
): OperationalAlertRecord[] {
  const minAt = nowMs - OPERATIONAL_ALERT_MAX_AGE_MS;
  const kept = rows.filter((r) => Date.parse(r.at) >= minAt);
  kept.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return kept.slice(0, max);
}

const KIND_LABEL: Record<OperationalAlertKind, string> = {
  invoice_persist: "Rēķins",
  b2b_notify: "B2B paziņojums",
  report_dropbox: "Atskaites Dropbox",
  cron_http: "Cron",
};

export function operationalAlertMorningLine(row: OperationalAlertRecord): string {
  const label = KIND_LABEL[row.kind];
  const tail = row.sessionId ? ` · pasūtījums …${row.sessionId.slice(-8)}` : row.route ? ` · ${row.route}` : "";
  return `${label} (${row.code}): ${row.message}${tail}`;
}

export function operationalAlertsForMorning(
  rows: readonly OperationalAlertRecord[],
  nowMs: number,
  cap = 8,
): string[] {
  const minAt = nowMs - OPERATIONAL_ALERT_MORNING_WINDOW_MS;
  return rows
    .filter((r) => Date.parse(r.at) >= minAt)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, cap)
    .map(operationalAlertMorningLine);
}