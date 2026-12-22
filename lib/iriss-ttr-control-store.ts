import "server-only";

import { sendAdminPush } from "@/lib/admin-push";
import { createJsonDocStore } from "@/lib/b2b-json-doc-store";
import { sendAdminAlertEmail } from "@/lib/email/send-transactional";
import { getAdminOrderNotifyEmail } from "@/lib/notify";
import { getSiteOrigin } from "@/lib/email/mail-config";
import {
  applyCsddAccountAlert,
  csddAccountAlertMessage,
  type CsddAccountAlert,
  applyWaybillPageSeen,
  waybillPageSeenNeedsWrite,
  applyTtrServerReport,
  applyTtrWorkerHeartbeat,
  workerHeartbeatNeedsWrite,
  emptyTtrControlDoc,
  parseTtrControlDoc,
  requestTtrVpnStop,
  type TtrControlDoc,
  type TtrServerReport,
} from "@/lib/iriss-ttr-control";

const DOC_KEY = "control";

const store = createJsonDocStore<TtrControlDoc>({
  blobPrefix: "iriss-ttr-control/",
  dirName: "iriss-ttr-control",
  isSafeKey: (key) => key === DOC_KEY,
  parse: parseTtrControlDoc,
  empty: emptyTtrControlDoc,
});

function stamp(doc: TtrControlDoc): TtrControlDoc {
  return { ...doc, updatedAt: new Date().toISOString() };
}

export async function readTtrControlDoc(): Promise<TtrControlDoc> {
  return store.read(DOC_KEY);
}

export async function requestTtrVpnStopStored(by: string): Promise<TtrControlDoc> {
  return store.update(DOC_KEY, (doc) => {
    const next = stamp(requestTtrVpnStop(doc, by));
    return { value: next, next };
  });
}

export async function saveTtrServerReport(report: TtrServerReport): Promise<TtrControlDoc> {
  return store.update(DOC_KEY, (doc) => {
    const next = stamp(applyTtrServerReport(doc, report));
    return { value: next, next };
  });
}

/**
 * CSDD konts apturēts -> Nilam push un e-pasts vienreiz uz apturēšanu. true, ja vismaz viens kanāls nosūtīja (vai jau bija
 * nosūtīts). false -> worker (ik minūti) un cron (ik 15 min) atkārto PAZIŅOJUMU; ar pieslēgšanos tam nav nekāda sakara.
 */
export async function deliverCsddAccountAlert(alert: CsddAccountAlert): Promise<boolean> {
  const save = (a: CsddAccountAlert) =>
    store.update(DOC_KEY, (doc) => {
      const next = stamp(applyCsddAccountAlert(doc, a));
      return { value: next, next };
    });
  const known = (await store.read(DOC_KEY)).csddAlerts.find((a) => a.account === alert.account && a.at === alert.at);
  if (known?.notifiedAt) return true;
  if (!known) await save({ ...alert, notifiedAt: "" });
  const { title, body } = csddAccountAlertMessage(alert);
  const url = "/admin/iriss/pavadzimes";
  const push = await sendAdminPush({ title, body, url, tag: `csdd-konts-${alert.account}`, audience: "iriss" }, "admin").catch(() => ({ sent: 0 }));
  const to = getAdminOrderNotifyEmail();
  const emailed = to
    ? await sendAdminAlertEmail({ to, subject: title, body, adminUrl: `${getSiteOrigin()}${url}` }).catch((err) => {
        console.error("[iriss-ttr] csdd_alert_email_failed", err instanceof Error ? err.message : "error");
        return false;
      })
    : false;
  if (!push.sent && !emailed) return false;
  await save({ ...alert, notifiedAt: new Date().toISOString() });
  return true;
}

/** Cron rezerve nenosūtītajām. Atgriež, cik nosūtīja. */
export async function retryCsddAccountAlerts(): Promise<number> {
  let sent = 0;
  for (const alert of (await store.read(DOC_KEY)).csddAlerts) if (!alert.notifiedAt && (await deliverCsddAccountAlert(alert))) sent += 1;
  return sent;
}

/** Pavadzīmju worker sirdspuksts (no `GET waybill-requests?scope=auto&live=0|1`). Kļūda neaptur worker poll. */
export async function noteWaybillWorkerHeartbeat(live: boolean, preloaded?: TtrControlDoc | null): Promise<void> {
  try {
    // 20.11: GET jau nolasīja dokumentu (pollMs aprēķinam) - otrreiz nelasa.
    const current = preloaded ?? (await store.read(DOC_KEY));
    if (!workerHeartbeatNeedsWrite(current, live)) return;
    await store.update(DOC_KEY, (doc) => {
      const next = stamp(applyTtrWorkerHeartbeat(doc, live));
      return { value: next, next };
    });
  } catch (err) {
    console.error("[iriss-ttr] worker_heartbeat_failed", err instanceof Error ? err.message : err);
  }
}

/**
 * Pavadzīmju lapa atvērta (admin GET): worker tad aptaujā ik 2 s. Raksta ne biežāk kā reizi 3 min; kļūda netraucē lapai.
 */
export async function noteWaybillPageSeen(): Promise<void> {
  try {
    const current = await store.read(DOC_KEY);
    if (!waybillPageSeenNeedsWrite(current)) return;
    await store.update(DOC_KEY, (doc) => {
      if (!waybillPageSeenNeedsWrite(doc)) return { value: doc };
      const next = stamp(applyWaybillPageSeen(doc));
      return { value: next, next };
    });
  } catch (err) {
    console.error("[iriss-ttr] page_seen_failed", err instanceof Error ? err.message : err);
  }
}
