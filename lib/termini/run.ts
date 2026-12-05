import "server-only";

import { sendAdminPush } from "@/lib/admin-push";
import { isCronNotifyStoreDurable, readCronNotifyEntries, updateCronNotifyEntries } from "@/lib/cron-notify-dedupe-store";
import { pruneCronNotifyEntries } from "@/lib/cron-notify-entries";
import kalendars from "@/data/termini-kalendars.json";
import { adminPushTerminsMessage, dueTerminiReminders, type TerminiKalendars } from "@/lib/termini/kalendars";

const SCOPE = "termini";
const KEEP_MS = 60 * 24 * 60 * 60 * 1000;

export async function runTerminiReminders(nowMs = Date.now(), cal: TerminiKalendars = kalendars as TerminiKalendars) {
  if (!isCronNotifyStoreDurable()) return { ok: true as const, due: 0, sent: 0, skipped: "store_not_durable" as const };
  const sentMap = await readCronNotifyEntries(SCOPE);
  const due = dueTerminiReminders(cal, sentMap, nowMs);
  const pruned = pruneCronNotifyEntries(sentMap, nowMs, KEEP_MS);
  const added: Record<string, string> = {};
  let sent = 0;
  for (const r of due) {
    const res = await sendAdminPush(adminPushTerminsMessage(r));
    if (res.sent > 0) {
      added[r.key] = new Date(nowMs).toISOString();
      sent++;
    }
  }
  if (sent > 0 || Object.keys(pruned).length !== Object.keys(sentMap).length) {
    await updateCronNotifyEntries(SCOPE, (cur) => ({
      ...pruneCronNotifyEntries(cur, nowMs, KEEP_MS),
      ...added,
    }));
  }
  return { ok: true as const, due: due.length, sent, items: due.map((r) => ({ id: r.id, date: r.date, daysLeft: r.daysLeft })) };
}
