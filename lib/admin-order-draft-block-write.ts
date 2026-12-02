import "server-only";

import { patchOrderDraft, readOrderDraftUncached } from "@/lib/admin-order-draft-store";
import {
  writeOrderDraftBlockWith,
  writeOrderDraftOrderEditsWith,
  writeOrderDraftWorkspaceWith,
  type DraftBlockWriteDeps,
  type DraftBlockWriteResult,
} from "@/lib/admin-order-draft-block-write-core";
import type { OrderDraftOrderEdits, OrderDraftWorkspaceBody } from "@/lib/admin-order-draft-types";
import { mergeSourceBlocksWithDefaults, type SourceBlockKey, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";

/**
 * Serveris ieraksta viena avota bloka rezultātu pasūtījuma melnrakstā (atomiski, ar revīzijas pārbaudi un
 * konflikta atkārtošanu). Sk. `admin-order-draft-block-write-core.ts`.
 */
const serverDeps: DraftBlockWriteDeps = {
  read: (sid) => readOrderDraftUncached(sid),
  patch: async (sid, workspace, expected) => {
    const r = await patchOrderDraft(sid, { workspace }, { expectedWorkspaceRevision: expected });
    return r.ok ? { ok: true, workspaceRevision: r.workspaceRevision } : { ok: false, error: r.error, currentRevision: r.currentRevision };
  },
  sleep: (ms) => new Promise((res) => setTimeout(res, ms)),
};

export function writeOrderDraftBlock<K extends SourceBlockKey>(
  sessionId: string,
  key: K,
  mutate: (current: WorkspaceSourceBlocks[K], blocks: WorkspaceSourceBlocks) => WorkspaceSourceBlocks[K] | null,
): Promise<DraftBlockWriteResult> {
  return writeOrderDraftBlockWith(serverDeps, sessionId, key, mutate);
}

/** Vairāki bloki / teksta lauki vienā ierakstā (piem. PDF parsēšana maina arī `tirgus`, AI - tekstu + zīmogu). */
export function writeOrderDraftWorkspace(
  sessionId: string,
  mutate: (workspace: OrderDraftWorkspaceBody) => OrderDraftWorkspaceBody | null,
): Promise<DraftBlockWriteResult> {
  return writeOrderDraftWorkspaceWith(serverDeps, sessionId, mutate);
}

/** Visi avotu bloki (fona darba ievadei: PDF parsēšanas konteksts). */
export async function readOrderDraftSourceBlocks(sessionId: string): Promise<WorkspaceSourceBlocks> {
  const cur = await readOrderDraftUncached(sessionId);
  return mergeSourceBlocksWithDefaults(cur?.workspace?.sourceBlocks);
}

/** Melnraksta bloka pašreizējā vērtība (ievadei, piem. ASV `prev`). */
export async function readOrderDraftBlock<K extends SourceBlockKey>(sessionId: string, key: K): Promise<WorkspaceSourceBlocks[K]> {
  const cur = await readOrderDraftUncached(sessionId);
  return mergeSourceBlocksWithDefaults(cur?.workspace?.sourceBlocks)[key];
}

/**
 * 02.12: `orderEdits` lauki (negadījumu kopsavilkums, nobraukuma komentārs, avotu salīdzinājums) ar etag pārbaudi -
 * maina tikai `mutate` atgrieztos laukus. Sk. `writeOrderDraftOrderEditsWith`.
 */
export function writeOrderDraftOrderEdits(
  sessionId: string,
  mutate: (orderEdits: OrderDraftOrderEdits) => OrderDraftOrderEdits | null,
): Promise<DraftBlockWriteResult> {
  return writeOrderDraftOrderEditsWith(
    {
      read: (sid) => readOrderDraftUncached(sid),
      patch: async (sid, orderEdits, expectedEtag) => {
        const r = await patchOrderDraft(sid, { orderEdits }, { expectedOrderEditsEtag: expectedEtag });
        return r.ok ? { ok: true } : { ok: false, error: r.error };
      },
      sleep: (ms) => new Promise((res) => setTimeout(res, ms)),
    },
    sessionId,
    mutate,
  );
}
