import "server-only";

import { patchOrderDraft, readOrderDraftUncached } from "@/lib/admin-order-draft-store";
import {
  writeOrderDraftBlockWith,
  type DraftBlockWriteResult,
} from "@/lib/admin-order-draft-block-write-core";
import { mergeSourceBlocksWithDefaults, type SourceBlockKey, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";

/**
 * Serveris ieraksta viena avota bloka rezultātu pasūtījuma melnrakstā (atomiski, ar revīzijas pārbaudi un
 * konflikta atkārtošanu). Sk. `admin-order-draft-block-write-core.ts`.
 */
export function writeOrderDraftBlock<K extends SourceBlockKey>(
  sessionId: string,
  key: K,
  mutate: (current: WorkspaceSourceBlocks[K], blocks: WorkspaceSourceBlocks) => WorkspaceSourceBlocks[K] | null,
): Promise<DraftBlockWriteResult> {
  return writeOrderDraftBlockWith(
    {
      read: (sid) => readOrderDraftUncached(sid),
      patch: async (sid, workspace, expected) => {
        const r = await patchOrderDraft(sid, { workspace }, { expectedWorkspaceRevision: expected });
        return r.ok ? { ok: true, workspaceRevision: r.workspaceRevision } : { ok: false, error: r.error, currentRevision: r.currentRevision };
      },
      sleep: (ms) => new Promise((res) => setTimeout(res, ms)),
    },
    sessionId,
    key,
    mutate,
  );
}

/** Melnraksta bloka pašreizējā vērtība (ievadei, piem. ASV `prev`). */
export async function readOrderDraftBlock<K extends SourceBlockKey>(sessionId: string, key: K): Promise<WorkspaceSourceBlocks[K]> {
  const cur = await readOrderDraftUncached(sessionId);
  return mergeSourceBlocksWithDefaults(cur?.workspace?.sourceBlocks)[key];
}
