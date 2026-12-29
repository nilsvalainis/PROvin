import "server-only";


import { adminPushPeekSlaMessage } from "@/lib/admin-push-shared";
import { sendAdminPush } from "@/lib/admin-push";
import { isAuditSlaWarningStoreDurable, markAuditSlaWarned, readAuditSlaWarningMap } from "@/lib/admin-audit-sla-warning-store";
import { listListingPeeks } from "@/lib/listing-peek-store";
import { listingPeekSlaCandidates, listingPeekSlaKey } from "@/lib/listing-peek-sla-warning";

export async function runListingPeekSlaWarnings(nowMs = Date.now()): Promise<{ candidates: number; sent: number }> {
  if (!isAuditSlaWarningStoreDurable()) return { candidates: 0, sent: 0 };
  const peeks = await listListingPeeks(200).catch(() => []);
  const candidates = listingPeekSlaCandidates(peeks, nowMs);
  if (candidates.length === 0) return { candidates: 0, sent: 0 };
  const warned = await readAuditSlaWarningMap(candidates.map((c) => listingPeekSlaKey(c.id)));
  let sent = 0;
  for (const c of candidates) {
    const key = listingPeekSlaKey(c.id);
    if (warned.get(key)?.deadlineUnix === c.deadlineUnix) continue;
    try {
      await sendAdminPush(adminPushPeekSlaMessage({ id: c.id, remainingMs: c.remainingMs }));
      if ((await markAuditSlaWarned(key, c.deadlineUnix)).ok) sent += 1;
    } catch (e) {
      console.error("[peek-sla-warning] push failed", c.id.slice(0, 8), e instanceof Error ? e.message : e);
    }
  }
  return { candidates: candidates.length, sent };
}
