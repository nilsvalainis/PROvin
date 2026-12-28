import "server-only";

import { sendAdminPush } from "@/lib/admin-push";
import { isCronNotifyStoreDurable, readCronNotifyEntries, writeCronNotifyEntries } from "@/lib/cron-notify-dedupe-store";
import { sendAdminAlertEmail } from "@/lib/email/send-transactional";
import { waybillAutoContext } from "@/lib/iriss-waybill-auto-server";
import { WAYBILL_PUSH_URL, waybillNeedsHumanEmailLines, waybillNeedsHumanKey, waybillNeedsHumanMessage, waybillPushRecipients } from "@/lib/iriss-waybill-push";
import { dutyCovers } from "@/lib/iriss-waybill-duty-store";
import { readWaybillRequestsDoc } from "@/lib/iriss-waybill-requests-store";
import { getAdminOrderNotifyEmail } from "@/lib/notify";
import { getSiteOrigin } from "@/lib/email/mail-config";

/** Dedupe joma, kopīga ar cron (lib/iriss-waybill-reminders.ts). */
export const WAYBILL_HUMAN_SCOPE = "iriss-waybill-aivars-handoff";

export type AivarsWakeResult = { ok: true; notified: boolean } | { ok: false; reason: "not_sent" | "error" };

/**
 * Pieprasījums, ko automātika neņems -> paziņojums cilvēkam (pieprasītājam un Nilam; ja neviena ierīce nesaņem - Nilam e-pasts).
 * Līdz 22.12 šeit tika modināts Aivars (Grok webhook); viņš pavadzīmes vairs neraksta, un ārējs webhook vairs netiek saukts.
 * Nosaukums palicis izsaucējiem. Ja darbu paņems automātika, neko nesūta (`stuck`: cron konstatēja, ka tā nepaņēma).
 * Nekad nemet kļūdu.
 */
export async function wakeAivars(jobId: string, opts: { stuck?: boolean } = {}): Promise<AivarsWakeResult> {
  try {
    const doc = await readWaybillRequestsDoc();
    const request = doc.requests.find((r) => r.id === jobId);
    if (!request || (request.status !== "queued" && !(opts.stuck && request.status === "in_progress"))) return { ok: true, notified: false };
    const auto = await waybillAutoContext(doc);
    const standard = auto.isStandard(request);
    if (auto.mode === "live" && standard && !opts.stuck) return { ok: true, notified: false };
    if (await dutyCovers(request.vehicle.plate)) return { ok: true, notified: false };
    const reason =
      request.status === "in_progress"
        ? "darbs apstājās, vispirms pārbaudi, vai CSDD pavadzīme jau nav"
        : auto.mode !== "live"
          ? "automātika nestrādā"
          : auto.reasonFor?.(request) || "automātika darbu nepaņēma";
    const message = waybillNeedsHumanMessage(request, reason);
    let sent = 0;
    for (const userKey of waybillPushRecipients(request.createdBy, true)) sent += (await sendAdminPush(message, userKey)).sent;
    const to = sent ? null : getAdminOrderNotifyEmail();
    const emailed = to ? await sendAdminAlertEmail({ to, subject: `IRISS: ${message.title}`, body: message.body, lines: waybillNeedsHumanEmailLines(request, reason), adminUrl: `${getSiteOrigin()}${WAYBILL_PUSH_URL}` }) : false;
    if (!sent && !emailed) {
      console.error("[iriss-waybill] needs_human_not_sent", jobId);
      return { ok: false, reason: "not_sent" };
    }
    if (isCronNotifyStoreDurable()) {
      const entries = await readCronNotifyEntries(WAYBILL_HUMAN_SCOPE);
      await writeCronNotifyEntries(WAYBILL_HUMAN_SCOPE, { ...entries, [waybillNeedsHumanKey(request)]: new Date().toISOString() });
    }
    return { ok: true, notified: true };
  } catch (err) {
    console.error("[iriss-waybill] needs_human_failed", err instanceof Error ? err.message : "error");
    return { ok: false, reason: "error" };
  }
}
