import "server-only";

import { randomBytes } from "node:crypto";
import { createJsonDocStore } from "@/lib/b2b-json-doc-store";
import {
  claimCsddJob,
  currentCsddJob,
  decideCsddJob,
  emptyCsddJobDoc,
  finishCsddJob,
  parseCsddJobDoc,
  tryLoginAccounts,
  type CsddJob,
  type CsddJobDecision,
  type CsddJobDoc,
  type CsddJobKind,
} from "@/lib/iriss-csdd-job";
import { waybillWorkerLive } from "@/lib/iriss-ttr-control";
import { readTtrControlDoc } from "@/lib/iriss-ttr-control-store";
import { readCsddPlatesDocSafe } from "@/lib/iriss-waybill-csdd-plates-store";
import { appendStaffAudit } from "@/lib/staff-store";

const KEY = "job";
const store = createJsonDocStore<CsddJobDoc>({
  blobPrefix: "iriss-csdd-job/",
  dirName: "iriss-csdd-job",
  isSafeKey: (key) => key === KEY,
  parse: parseCsddJobDoc,
  empty: emptyCsddJobDoc,
});

export async function readCsddJob(nowMs = Date.now()): Promise<CsddJob | null> {
  return currentCsddJob(await store.read(KEY), nowMs);
}

export async function requestCsddJob(input: { kind: CsddJobKind; account: "IRISS" | "DZA"; by: string }): Promise<CsddJobDecision> {
  const [control, plates] = await Promise.all([readTtrControlDoc(), readCsddPlatesDocSafe()]);
  const nowMs = Date.now();
  const ctx = {
    ...input,
    id: `csj_${randomBytes(8).toString("hex")}`,
    nowMs,
    workerLive: waybillWorkerLive(control, nowMs),
    alerts: control.csddAlerts,
    plates: plates?.plates ?? [],
    allowedAccounts: tryLoginAccounts(),
  };
  // Atļauja bez audita ieraksta nedrīkst rasties: vispirms pierakstu, tad atļauju.
  if (input.kind === "login") {
    const preview = decideCsddJob(await store.read(KEY), ctx);
    if (!preview.ok || !preview.doc) return preview;
    await appendStaffAudit({ userId: input.by, action: "csdd_login_permit", target: ctx.id, meta: { account: input.account, expiresAt: preview.job.expiresAt } });
  }
  return store.update(KEY, (doc) => {
    const d = decideCsddJob(doc, ctx);
    return d.ok && d.doc ? { value: d, next: d.doc } : { value: d };
  });
}

export async function claimCsddJobStored(id: string): Promise<CsddJob | null> {
  return store.update<CsddJob | null>(KEY, (doc) => {
    const next = claimCsddJob(doc, id, Date.now());
    return next ? { value: next.job, next } : { value: null };
  });
}

export async function finishCsddJobStored(id: string, ok: boolean, error: string): Promise<boolean> {
  return store.update<boolean>(KEY, (doc) => {
    const next = finishCsddJob(doc, id, ok, error, Date.now());
    return next ? { value: true, next } : { value: false };
  });
}
