import "server-only";

import { list } from "@vercel/blob";

import { getOrderDraftBlobConfig, isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { readVendorAutoRaw } from "@/lib/carvertical-auto-store";
import { readCtrOrderRecord } from "@/lib/checkthisreg-ingest";
import { ctrFilesAutoAttach, isSafeCtrFileName } from "@/lib/ctr-order-files-logic";

export type CtrOrderFile = { name: string; size: number };

/** Pasūtījumam saņemtās dīlera izdrukas (PDF), ko `checkthisreg-ingest` glabā mapē `ctr/{sessionId}/`. */
export async function listCtrOrderFiles(sessionId: string): Promise<{ files: CtrOrderFile[]; autoAttach: boolean }> {
  const blob = getOrderDraftBlobConfig();
  if (!blob || !isSafeOrderDraftSessionId(sessionId)) return { files: [], autoAttach: false };
  const record = await readCtrOrderRecord(sessionId).catch(() => null);
  if (!record || record.docCount === 0) return { files: [], autoAttach: false };
  const prefix = `${blob.prefix}ctr/${sessionId}/`;
  const { blobs } = await list({ prefix, token: blob.token, limit: 100 });
  const files = blobs
    .map((b) => ({ name: b.pathname.slice(prefix.length), size: b.size }))
    .filter((f) => isSafeCtrFileName(f.name))
    .sort((a, b) => b.name.localeCompare(a.name));
  return { files, autoAttach: ctrFilesAutoAttach(record.formats) };
}

export async function readCtrOrderFile(sessionId: string, name: string): Promise<Uint8Array | null> {
  if (!isSafeOrderDraftSessionId(sessionId) || !isSafeCtrFileName(name)) return null;
  return readVendorAutoRaw(`ctr/${sessionId}/${name}`);
}
