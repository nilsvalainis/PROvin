import "server-only";

import { sendAdminPush } from "@/lib/admin-push";
import { isCronNotifyStoreDurable, readCronNotifyEntries, writeCronNotifyEntries } from "@/lib/cron-notify-dedupe-store";
import { pruneCronNotifyEntries } from "@/lib/cron-notify-entries";
import { WAYBILL_HUMAN_SCOPE as HANDOFF_SCOPE, wakeAivars } from "@/lib/iriss-aivars-wake";
import { retryCsddAccountAlerts } from "@/lib/iriss-ttr-control-store";
import { dueWaybillAlertPushes } from "@/lib/iriss-waybill-alerts";
import { readWaybillPapers } from "@/lib/iriss-waybill-alerts-store";
import { dueWaybillReminders, dueWaybillStuckHandoffs } from "@/lib/iriss-waybill-push";
import { readWaybillRequestsDoc } from "@/lib/iriss-waybill-requests-store";
import { runDutyNotify } from "@/lib/iriss-waybill-duty-store";

const SCOPE = "iriss-waybill-reminders";
const KEEP_MS = 14 * 24 * 60 * 60 * 1000;
const PAPERS_SCOPE = "iriss-waybill-papers";
/** Slieksnis paliek pārsniegts, līdz pagarina: atslēgu tur ilgāk par gadu, citādi ziņa atkārtotos. */
const PAPERS_KEEP_MS = 800 * 24 * 60 * 60 * 1000;

/** «Jārīkojas» adminam telefonā, vienreiz uz katru slieksni. */
async function sendWaybillPaperAlerts(nowMs: number): Promise<number> {
  const sent = await readCronNotifyEntries(PAPERS_SCOPE);
  const due = dueWaybillAlertPushes(await readWaybillPapers(), sent, nowMs);
  if (!due.length) return 0;
  const next = pruneCronNotifyEntries(sent, nowMs, PAPERS_KEEP_MS);
  for (const d of due) {
    await sendAdminPush(d.message, "admin");
    next[d.key] = new Date(nowMs).toISOString();
  }
  await writeCronNotifyEntries(PAPERS_SCOPE, next);
  return due.length;
}

/** Pavadzīmju push atgādinājumi pieprasītājam (drīz beigsies / beigusies / ilgi gaida). Katru gadījumu sūta vienreiz. */
export async function runWaybillReminders(nowMs = Date.now()) {
  if (!isCronNotifyStoreDurable()) return { ok: true as const, due: 0, sent: 0, skipped: "store_not_durable" as const };
  const [doc, sentMap, handoffSentMap] = await Promise.all([
    readWaybillRequestsDoc(),
    readCronNotifyEntries(SCOPE),
    readCronNotifyEntries(HANDOFF_SCOPE),
  ]);
  const due = dueWaybillReminders(doc.requests, sentMap, nowMs);
  const next = pruneCronNotifyEntries(sentMap, nowMs, KEEP_MS);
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
    next[r.key] = new Date(nowMs).toISOString();
  }
  if (due.length || Object.keys(next).length !== Object.keys(sentMap).length) await writeCronNotifyEntries(SCOPE, next);

  // j31: "iestrēga gaidīšanā" droša rezerve - automātika standarta darbu nepaņēma (vai darbs nokrita darba vidū);
  // paziņo cilvēkam, lai pavadzīme nepaliek neizrakstīta. wakeAivars nekad nemet kļūdu.
  const handoffs = dueWaybillStuckHandoffs(doc.requests, handoffSentMap, nowMs);
  const nextHandoff = pruneCronNotifyEntries(handoffSentMap, nowMs, KEEP_MS);
  let woken = 0;
  let wakeFailed = 0;
  for (const h of handoffs) {
    const res = await wakeAivars(h.requestId, { stuck: true });
    // j47: neizdevies paziņojums netiek atzīmēts kā nosūtīts - nākamais cron mēģina vēlreiz.
    if (res.ok) nextHandoff[h.key] = new Date(nowMs).toISOString();
    if (res.ok) woken += 1;
    else {
      wakeFailed += 1;
      console.error("[iriss-waybill-reminders] needs_human_failed", h.requestId, res.reason);
    }
  }
  if (handoffs.length || Object.keys(nextHandoff).length !== Object.keys(handoffSentMap).length) {
    await writeCronNotifyEntries(HANDOFF_SCOPE, nextHandoff);
  }

  const papers = await sendWaybillPaperAlerts(nowMs).catch((err) => {
    console.error("[iriss-waybill-reminders] papers_failed", err instanceof Error ? err.message : err);
    return 0;
  });

  // Rezerve: apturēta CSDD konta ziņa, ko neizdevās nosūtīt, kad worker to paziņoja.
  const csddAlerts = await retryCsddAccountAlerts().catch(() => 0);

  // Dežūra: serveris klusē vai Nils 20 min nav reaģējis -> otrais cilvēks. Izslēgta dežūra - neko.
  await runDutyNotify(null, nowMs).catch((err) => console.error("[iriss-dezura] cron_failed", err instanceof Error ? err.message : "error"));

  return {
    ok: true as const,
    csddAlerts,
    papers,
    due: due.length,
    sent,
    items: due.map((r) => ({ id: r.requestId, kind: r.kind })),
    stuckHandoffs: handoffs.length,
    stuckWoken: woken,
    stuckWakeFailed: wakeFailed,
  };
}
