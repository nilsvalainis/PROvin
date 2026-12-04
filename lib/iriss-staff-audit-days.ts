/** Lietotāju darbību žurnāls pa dienām: bez datuma vakardienas 21:45 sajaucās ar šodienas (audits 27.10). */

import { formatAdminChangeWhen } from "@/lib/admin-change-history";

export type AuditDayGroup<T> = { key: string; label: string; rows: T[] };

const RIGA = "Europe/Riga";

function dayKeyRiga(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: RIGA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function auditDayLabel(d: Date, now: Date): string {
  const today = dayKeyRiga(now);
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  const k = dayKeyRiga(d);
  if (k === today) return "Šodien";
  if (k === dayKeyRiga(y)) return "Vakar";
  const parts = new Intl.DateTimeFormat("lv-LV", {
    timeZone: RIGA,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(d);
  const dd = parts.find((p) => p.type === "day")?.value ?? "01";
  const mm = parts.find((p) => p.type === "month")?.value ?? "01";
  const yyyy = parts.find((p) => p.type === "year")?.value ?? "1970";
  return `${dd}.${mm}.${yyyy}`;
}

/** Saglabā ierakstu secību; nederīgs datums - grupā "Bez datuma". */
export function groupAuditByDay<T extends { createdAt: string | null }>(rows: T[], now = new Date()): AuditDayGroup<T>[] {
  const groups: AuditDayGroup<T>[] = [];
  for (const row of rows) {
    const d = row.createdAt ? new Date(row.createdAt) : null;
    const valid = d && !Number.isNaN(d.getTime());
    const key = valid ? dayKeyRiga(d) : "none";
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.rows.push(row);
    else groups.push({ key, label: valid ? auditDayLabel(d, now) : "Bez datuma", rows: [row] });
  }
  return groups;
}

export function auditTime(iso: string | null): string {
  if (!iso) return "-";
  const full = formatAdminChangeWhen(iso);
  if (!full) return "-";
  const parts = full.trim().split(/\s+/);
  return parts[parts.length - 1] ?? "-";
}