/**
 * Serveris pats ieraksta rezultātu pasūtījuma melnrakstā (fona darbi, Nils 02.12).
 *
 * Drošība (tas pats princips kā `ai-extract` un CheckThisReg ielasē):
 * - lasa svaigu melnrakstu un raksta ar `expectedWorkspaceRevision` (optimistiskā vienlaicība);
 * - maina TIKAI vienu avota bloku (`mutate` saņem šī bloka pašreizējo vērtību) - pārējie bloki,
 *   teksti un admina paralēlie labojumi paliek tādi, kādi ir serverī;
 * - `stale_revision` (admins vai cits darbs saglabāja pa vidu) -> lasa no jauna un mēģina vēlreiz;
 * - `mutate` atgriež `null` -> neko neraksta (piem. dati jau ir).
 * Atvērtā lapa jauno revīziju saņem caur esošo trīspusējo apvienošanu (409 -> serveris + šīs cilnes izmaiņas).
 *
 * Šis fails ir tīrs (bez servera atkarībām) - testējams.
 */

import {
  createDefaultSourceBlocks,
  mergeSourceBlocksWithDefaults,
  type SourceBlockKey,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import type { OrderDraftWorkspaceBody } from "@/lib/admin-order-draft-types";

export type DraftBlockWriteDeps = {
  read: (sessionId: string) => Promise<{ workspace: OrderDraftWorkspaceBody | null; workspaceRevision?: number } | null>;
  patch: (
    sessionId: string,
    workspace: OrderDraftWorkspaceBody,
    expectedWorkspaceRevision: number,
  ) => Promise<{ ok: true; workspaceRevision: number } | { ok: false; error: string; currentRevision?: number }>;
  /** Pauze starp konflikta mēģinājumiem (testos 0). */
  sleep?: (ms: number) => Promise<void>;
};

export type DraftBlockWriteResult =
  | { ok: true; written: true; workspaceRevision: number; attempts: number }
  | { ok: true; written: false; attempts: number }
  | { ok: false; error: string; attempts: number };

export const DRAFT_BLOCK_WRITE_MAX_ATTEMPTS = 6;

export function emptyOrderDraftWorkspace(): OrderDraftWorkspaceBody {
  return {
    sourceBlocks: createDefaultSourceBlocks(),
    iriss: "",
    apskatesPlāns: "",
    tehniskoRiskuAnalize: "",
    cenasAtbilstiba: "",
    previewConfirmed: false,
  };
}

/** Tīri: jaunā darba zona, kurā mainīts tikai `key` bloks (vai `null`, ja `mutate` neko nemaina). */
export function workspaceWithBlock<K extends SourceBlockKey>(
  workspace: OrderDraftWorkspaceBody | null,
  key: K,
  mutate: (current: WorkspaceSourceBlocks[K], blocks: WorkspaceSourceBlocks) => WorkspaceSourceBlocks[K] | null,
): OrderDraftWorkspaceBody | null {
  const base = workspace ?? emptyOrderDraftWorkspace();
  const blocks = mergeSourceBlocksWithDefaults(base.sourceBlocks);
  const next = mutate(blocks[key], blocks);
  if (next == null) return null;
  return { ...base, sourceBlocks: { ...blocks, [key]: next } };
}

/**
 * Vispārīgs serveris-raksta-melnrakstā (fona darbi): `mutate` saņem svaigu darba zonu un atgriež jauno
 * (vai `null` - neko nemaina). Tā pati revīzijas pārbaude un konflikta atkārtošana kā blokam.
 */
export async function writeOrderDraftWorkspaceWith(
  deps: DraftBlockWriteDeps,
  sessionId: string,
  mutate: (workspace: OrderDraftWorkspaceBody) => OrderDraftWorkspaceBody | null,
  maxAttempts: number = DRAFT_BLOCK_WRITE_MAX_ATTEMPTS,
): Promise<DraftBlockWriteResult> {
  let lastError = "stale_revision";
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const cur = await deps.read(sessionId);
    const base = cur?.workspace ?? emptyOrderDraftWorkspace();
    const nextWs = mutate({ ...base, sourceBlocks: mergeSourceBlocksWithDefaults(base.sourceBlocks) });
    if (!nextWs) return { ok: true, written: false, attempts: attempt };
    const res = await deps.patch(sessionId, nextWs, cur?.workspaceRevision ?? 0);
    if (res.ok) return { ok: true, written: true, workspaceRevision: res.workspaceRevision, attempts: attempt };
    lastError = res.error;
    // Tikai vienlaicības konflikts ir atkārtojams; pārējais (krātuve izslēgta u.c.) - uzreiz kļūda.
    if (res.error !== "stale_revision") return { ok: false, error: res.error, attempts: attempt };
    if (deps.sleep) await deps.sleep(150 * attempt + Math.floor(Math.random() * 150));
  }
  return { ok: false, error: lastError, attempts: maxAttempts };
}

export async function writeOrderDraftBlockWith<K extends SourceBlockKey>(
  deps: DraftBlockWriteDeps,
  sessionId: string,
  key: K,
  mutate: (current: WorkspaceSourceBlocks[K], blocks: WorkspaceSourceBlocks) => WorkspaceSourceBlocks[K] | null,
  maxAttempts: number = DRAFT_BLOCK_WRITE_MAX_ATTEMPTS,
): Promise<DraftBlockWriteResult> {
  return writeOrderDraftWorkspaceWith(deps, sessionId, (ws) => workspaceWithBlock(ws, key, mutate), maxAttempts);
}

/**
 * Atvērtā cilne pēc fona darba: apvienošanas rezultātā fona darba rakstītie bloki ņemti no servera
 * (citādi cilnes nesaglabātā produktu atzīme «uzvarētu» un pārrakstītu nopirktos datus). Pārējais - kā apvienots.
 */
export function preferServerBlocks<T extends { sourceBlocks?: unknown }>(merged: T, server: { sourceBlocks?: unknown } | null, keys: readonly string[]): T {
  if (!server || keys.length === 0) return merged;
  const m = mergeSourceBlocksWithDefaults(merged.sourceBlocks) as unknown as Record<string, unknown>;
  const s = mergeSourceBlocksWithDefaults(server.sourceBlocks) as unknown as Record<string, unknown>;
  const next = { ...m };
  for (const k of keys) if (k in s) next[k] = s[k];
  return { ...merged, sourceBlocks: next };
}
