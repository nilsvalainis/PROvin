import "server-only";

import { extractCsddMakeModelFromWorkspace } from "@/lib/admin-csdd-make-model";
import { isSafeOrderDraftSessionId, readOrderDraft } from "@/lib/admin-order-draft-store";
import { mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import { readVendorAutoRaw, writeVendorAutoRaw } from "@/lib/carvertical-auto-store";
import { checkThisRegMakeFromBlocks } from "@/lib/checkthisreg";
import { normalizeCtrOrderRecord, type CtrOrderRecord } from "@/lib/checkthisreg-ingest-logic";
import { ctrTaskView, normalizeCtrTaskMark, type CtrTaskMark, type CtrTaskView } from "@/lib/checkthisreg-task";
import type { DealerDataJob } from "@/lib/dealer-data-job-types";

/**
 * CheckThisReg uzdevuma krātuve - tajā pašā CTR krātuvē, kur ievades ieraksts (`ctr_inbox/orders/{sessionId}.json`):
 *   ctr_inbox/tasks/{sessionId}.json - admina atzīme «Pasūtīts» / «Nav vajadzīgs» ({ state, at }); «clear» -> {}.
 * Atsevišķs fails, lai ievade (`recordForOrder`) un admina poga viena otru nepārrakstītu.
 */

const taskPath = (sessionId: string) => `ctr_inbox/tasks/${sessionId}.json`;
const recordPath = (sessionId: string) => `ctr_inbox/orders/${sessionId}.json`;

function json(bytes: Uint8Array | null): unknown {
  if (!bytes) return null;
  try {
    return JSON.parse(Buffer.from(bytes).toString("utf8"));
  } catch {
    return null;
  }
}

export async function readCtrTaskMark(sessionId: string): Promise<CtrTaskMark | null> {
  if (!isSafeOrderDraftSessionId(sessionId)) return null;
  return normalizeCtrTaskMark(json(await readVendorAutoRaw(taskPath(sessionId)).catch(() => null)));
}

export async function writeCtrTaskMark(sessionId: string, mark: CtrTaskMark | null): Promise<boolean> {
  if (!isSafeOrderDraftSessionId(sessionId)) return false;
  const r = await writeVendorAutoRaw(taskPath(sessionId), JSON.stringify(mark ?? {}), "application/json").catch(() => ({
    ok: false as const,
  }));
  return r.ok;
}

async function readRecord(sessionId: string): Promise<CtrOrderRecord | null> {
  return normalizeCtrOrderRecord(json(await readVendorAutoRaw(recordPath(sessionId)).catch(() => null)));
}

/** Marka (ar CSDD gadu) un «Marka, modelis» no pasūtījuma melnraksta - tā pati loģika kā dīlera blokā. */
async function makeFromDraft(sessionId: string, fallbackVin: string): Promise<{ make: string | null; makeModel: string | null }> {
  const draft = await readOrderDraft(sessionId).catch(() => null);
  const blocks = mergeSourceBlocksWithDefaults(draft?.workspace?.sourceBlocks ?? {});
  const vin = String(draft?.orderEdits?.vin ?? "").trim() || blocks.csdd.vin?.trim() || fallbackVin;
  return {
    make: checkThisRegMakeFromBlocks(blocks, vin),
    makeModel: extractCsddMakeModelFromWorkspace(draft?.workspace ?? null),
  };
}

/**
 * Uzdevuma skats vienam pasūtījumam. Melnrakstu lasa tikai, ja dīlera ielase ir «datu nav» vai ir «Pasūtīts» atzīme.
 */
export async function loadCtrTaskView(
  sessionId: string,
  job: Pick<DealerDataJob, "status" | "vin"> | null,
  opts: { nowMs?: number } = {},
): Promise<{ view: CtrTaskView | null; mark: CtrTaskMark | null }> {
  if (!isSafeOrderDraftSessionId(sessionId)) return { view: null, mark: null };
  const mark = await readCtrTaskMark(sessionId);
  if (mark?.state === "dismissed") return { view: null, mark };
  if (job?.status !== "no_data" && mark?.state !== "ordered") return { view: null, mark };
  const [record, car] = await Promise.all([readRecord(sessionId), makeFromDraft(sessionId, job?.vin ?? "")]);
  const view = ctrTaskView({
    jobStatus: job?.status,
    make: car.make,
    makeModel: car.makeModel,
    record,
    mark,
    nowMs: opts.nowMs,
  });
  return { view, mark };
}

