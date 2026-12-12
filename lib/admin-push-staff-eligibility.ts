import "server-only";

import type { AdminPushSubscriptionRecord } from "@/lib/admin-push-shared";
import { removeAdminPushSubscriptions } from "@/lib/admin-push-store";
import { readStaffAccessDoc } from "@/lib/staff-store";

/** Atstāj tikai aktīvu darbinieku push; atsauktos noņem no krātuves. */
export async function filterActiveStaffPushSubscriptions(
  subs: readonly AdminPushSubscriptionRecord[],
): Promise<AdminPushSubscriptionRecord[]> {
  const staffSubs = subs.filter((s) => s.userKey.startsWith("staff:"));
  if (staffSubs.length === 0) return [...subs];
  let doc;
  try {
    doc = await readStaffAccessDoc();
  } catch {
    return [...subs];
  }
  const active = new Set(doc.users.filter((u) => u.status === "active").map((u) => `staff:${u.id}`));
  const stale: string[] = [];
  const kept = subs.filter((s) => {
    if (!s.userKey.startsWith("staff:")) return true;
    if (active.has(s.userKey)) return true;
    stale.push(s.endpoint);
    return false;
  });
  if (stale.length) await removeAdminPushSubscriptions(stale).catch(() => undefined);
  return kept;
}