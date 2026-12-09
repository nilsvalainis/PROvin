import type { StaffAuditEntry } from "@/lib/staff-types";

const FORBIDDEN_META_KEY = /password|passwd|secret|token|totpsecret|inviteurl|passwordhash/i;
const FORBIDDEN_META_VALUE =
  /(?:^|[\s"'`])(?:sk_(?:live|test)_[a-z0-9]+|scrypt\$[a-z0-9+/=:$-]+|eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+)/i;

function walkStrings(value: unknown, out: string[]): void {
  if (typeof value === "string") {
    out.push(value);
    return;
  }
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) walkStrings(item, out);
    return;
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_META_KEY.test(k)) out.push(String(v));
    walkStrings(v, out);
  }
}

/** Pārbauda, vai audita ieraksta meta nesatur paroles, pilnus tokenus vai hash. */
export function staffAuditMetaLooksSafe(meta: Record<string, unknown>): boolean {
  for (const key of Object.keys(meta)) {
    if (FORBIDDEN_META_KEY.test(key)) return false;
  }
  const strings: string[] = [];
  walkStrings(meta, strings);
  return !strings.some((s) => FORBIDDEN_META_VALUE.test(s));
}

export function staffAuditEntryLooksSafe(entry: StaffAuditEntry): boolean {
  return staffAuditMetaLooksSafe(entry.meta);
}