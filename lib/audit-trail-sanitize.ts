/**
 * Admin žurnālu PII maskēšana (tikai jaunie ieraksti; esošos nepārraksta).
 * Tīras funkcijas - drīkst importēt pārlūkā un serverī.
 */
import { maskEmail } from "@/lib/report-recipient-guard";

export type AuditTrailFieldDiff = { field: string; before: string; after: string };

const TOKENISH_RE = /(?:sk_|pk_|Bearer\s|whsec_|xox[baprs]-|eyJ[A-Za-z0-9_-]{10,})/i;

/** "+371 2000-1234" -> "***1234" */
export function maskAuditTrailPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 4) return "***";
  return `***${digits.slice(-4)}`;
}

/** Pilnam VIN saglabā tikai pēdējās 6 zīmes (kā relejos). */
export function maskAuditTrailVin(value: string): string {
  const v = value.trim().toUpperCase();
  if (!v) return "";
  if (v.length <= 6) return v;
  return `***${v.slice(-6)}`;
}

export function looksLikeAuditTrailSecret(value: string): boolean {
  return TOKENISH_RE.test(value.trim());
}

export function maskAuditTrailFieldValue(field: string, value: string): string {
  const v = value ?? "";
  if (!v.trim()) return v;
  const base = field.includes(".") ? field.slice(field.lastIndexOf(".") + 1) : field;
  if (base === "email") return maskEmail(v);
  if (base === "phone") return maskAuditTrailPhone(v);
  if (base === "vin" || base === "tameVin") return maskAuditTrailVin(v);
  if (looksLikeAuditTrailSecret(v)) return "***";
  return v;
}

export function maskAdminChangeFieldDiffs(fields: readonly AuditTrailFieldDiff[]): AuditTrailFieldDiff[] {
  return fields.map((row) => ({
    field: row.field,
    before: maskAuditTrailFieldValue(row.field, row.before),
    after: maskAuditTrailFieldValue(row.field, row.after),
  }));
}

export function sanitizeStaffAuditMeta(meta: Record<string, unknown>): Record<string, unknown> {
  const out = { ...meta };
  if (typeof out.email === "string") out.email = maskEmail(out.email);
  return out;
}

/** Pavadzīmes rezultāta izpildītājs žurnālam (ne mainīt userId uz pieprasītāju). */
export function waybillAuditExecutor(by: string | undefined): string {
  const b = (by ?? "").trim().toLowerCase();
  if (!b || b === "system") return "cron";
  if (b.includes("aivars") || b === "relay" || b === "agent") return "agent";
  return b.slice(0, 80);
}