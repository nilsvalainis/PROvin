import type { AuditResultColor } from "@/lib/admin-audit-result-color";

/** Saglabā rezultāta krāsu (tas pats maršruts kā AdminAuditResultColorControl). `false` - neizdevās. */
export async function postAuditResultColor(sessionId: string, color: AuditResultColor | null): Promise<boolean> {
  try {
    const res = await fetch("/api/admin/audit-result-color", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, color }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
