import "server-only";

import { sendAdminPush } from "@/lib/admin-push";
import { isCronNotifyStoreDurable, readCronNotifyEntries, updateCronNotifyEntries } from "@/lib/cron-notify-dedupe-store";
import { pruneCronNotifyEntries } from "@/lib/cron-notify-entries";
import { wakeAivars } from "@/lib/iriss-aivars-wake";
import { dueWaybillReminders, dueWaybillStuckHandoffs } from "@/lib/iriss-waybill-push";
import { readWaybillRequestsDoc } from "@/lib/iriss-waybill-requests-store";

const SCOPE = "iriss-waybill-reminders";
const HANDOFF_SCOPE = "iriss-waybill-aivars-handoff";
const KEEP_MS = 14 * 24 * 60 * 60 * 1000;

/** Pavadzīmju push atgādinājumi pieprasītājam (drīz beigsies / beigusies / ilgi gaida). Katru gadījumu sūta vienreiz. */
export async function runWaybillReminders(nowMs = Date.now()) {
  if (!isCronNotifyStoreDurable()) return { ok: true as const, due: 0, sent: 0, skipped: "store_not_durable" as const };
  const [doc, sentMap, handoffSentMap] = await Promise.all([
    readWaybillRequestsDoc(),
    readCronNotifyEntries(SCOPE),
    readCronNotifyEntries(HANDOFF_SCOPE),
  ]);
  const due = dueWaybillReminders(doc.requests, sentMap, nowMs);
  const prunedSent = pruneCronNotifyEntries(sentMap, nowMs, KEEP_MS);
  const addedSent: Record<string, string> = {};
  let sent = 0;
  for (const r of due) {
    try {
      const res = await sendAdminPush(r.message, r.userKey);
      sent += res.sent > 0 ? 1 : 0;
    } catch (err) {
      console.error("[iriss-waybill-reminders] push_failed", err instanceof Error ? err.message : err);
      continue;
    }
    // Atzīmē arī, ja ierīču nav: vēlāk pieslēgts telefons nesaņem vecu atgādinājumu.
    addedSent[r.key] = new Date(nowMs).toISOString();
  }
  if (Object.keys(addedSent).length > 0 || Object.keys(prunedSent).length !== Object.keys(sentMap).length) {
    await updateCronNotifyEntries(SCOPE, (cur) => ({
      ...pruneCronNotifyEntries(cur, nowMs, KEEP_MS),
      ...addedSent,
    }));
  }

  // j31: "iestrēga gaidīšanā" droša rezerve - automātika standarta darbu nepaņēma (vai darbs nokrita darba vidū);
  // pamodina Aivaru ar roku, lai pavadzīme nepaliek neizrakstīta. wakeAivars nekad nemet kļūdu.
  const handoffs = dueWaybillStuckHandoffs(doc.requests, handoffSentMap, nowMs);
  const prunedHandoff = pruneCronNotifyEntries(handoffSentMap, nowMs, KEEP_MS);
  const addedHandoff: Record<string, string> = {};
  let woken = 0;
  let wakeFailed = 0;
  for (const h of handoffs) {
    const res = await wakeAivars(h.requestId);
    // j47: neizdevusies pamodināšana (HTTP/tīkls) netiek atzīmēta kā nosūtīta - nākamais cron mēģina vēlreiz.
    // Nekonfigurēts / nederīgs URL ir pastāvīgs - atzīmē (citādi katru reizi tas pats), bet skaļi žurnālā.
    if (res.ok || !wakeRetryable(res.reason)) addedHandoff[h.key] = new Date(nowMs).toISOString();
    if (res.ok) woken += 1;
    else {
      wakeFailed += 1;
      console.error("[iriss-waybill-reminders] aivars_wake_failed", h.requestId, res.reason, res.status ?? "");
    }
  }
  if (Object.keys(addedHandoff).length > 0 || Object.keys(prunedHandoff).length !== Object.keys(handoffSentMap).length) {
    await updateCronNotifyEntries(HANDOFF_SCOPE, (cur) => ({
      ...pruneCronNotifyEntries(cur, nowMs, KEEP_MS),
      ...addedHandoff,
    }));
  }

  return {
    ok: true as const,
    due: due.length,
    sent,
    items: due.map((r) => ({ id: r.requestId, kind: r.kind })),
    stuckHandoffs: handoffs.length,
    stuckWoken: woken,
    stuckWakeFailed: wakeFailed,
  };
}

function wakeRetryable(reason: "not_configured" | "invalid_url" | "invalid_job_id" | "http_error" | "network_error"): boolean {
  return reason === "http_error" || reason === "network_error";
}
