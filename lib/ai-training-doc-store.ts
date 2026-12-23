import "server-only";

/**
 * Mazie JSON dokumenti AI apmācībai un kritiķa izmaksām blakus pasūtījumu melnrakstiem (privāts Blob, lokāli - fails).
 * - Lasīšanas kļūda vai bojāts JSON = izņēmums, nekad «tukšs» (citādi nākamais raksts izdzēstu visu bāzi).
 * - Raksts ir compare-and-swap (`ifMatch`): divi vienlaicīgi lēmumi viens otru nepārraksta.
 */

import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getOrderDraftBlobConfig, getOrderDraftStorageDir } from "@/lib/admin-order-draft-store";
import { putBlobBodyIfMatch } from "@/lib/blob-if-match-put";
import { BlobReadFailedError, isNodeNotFoundError, readPrivateBlobText } from "@/lib/blob-read";
import { compareAndSwap, ConditionalWriteConflict, type ConditionalSnapshot } from "@/lib/conditional-write";

function hashBody(body: string): string {
  return createHash("sha256").update(body).digest("hex");
}

function parseObject(text: string): Record<string, unknown> {
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    throw new BlobReadFailedError("json_parse_failed");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new BlobReadFailedError("json_not_object");
  return raw as Record<string, unknown>;
}

const locks = new Map<string, Promise<unknown>>();
async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const run = (locks.get(key) ?? Promise.resolve()).catch(() => undefined).then(fn);
  locks.set(key, run);
  try {
    return await run;
  } finally {
    if (locks.get(key) === run) locks.delete(key);
  }
}

/** Uz Vercel failsistēma nav kopīga - bez Blob krātuves nav. */
function localDir(): string | null {
  return process.env.VERCEL === "1" ? null : getOrderDraftStorageDir();
}

async function snapshot(name: string): Promise<ConditionalSnapshot<Record<string, unknown>>> {
  const blob = getOrderDraftBlobConfig();
  if (blob) {
    const snap = await readPrivateBlobText({ pathname: `${blob.prefix}${name}`, token: blob.token });
    return snap.state === "missing" ? { value: null, etag: null } : { value: parseObject(snap.text), etag: snap.etag };
  }
  const dir = localDir();
  if (!dir) return { value: null, etag: null };
  try {
    const text = await fs.readFile(path.join(dir, name), "utf8");
    return { value: parseObject(text), etag: hashBody(text) };
  } catch (e) {
    if (isNodeNotFoundError(e)) return { value: null, etag: null };
    throw e;
  }
}

async function write(name: string, value: unknown, etag: string | null): Promise<void> {
  const body = JSON.stringify(value);
  const blob = getOrderDraftBlobConfig();
  if (blob) {
    await putBlobBodyIfMatch({ pathname: `${blob.prefix}${name}`, body, token: blob.token, etag, seen: etag != null });
    return;
  }
  const dir = localDir();
  if (!dir) throw new Error("store_not_durable");
  const fp = path.join(dir, name);
  await withLock(fp, async () => {
    let current: string | null = null;
    try {
      current = hashBody(await fs.readFile(fp, "utf8"));
    } catch (e) {
      if (!isNodeNotFoundError(e)) throw e;
    }
    if (current !== etag) throw new ConditionalWriteConflict();
    await fs.mkdir(path.dirname(fp), { recursive: true });
    await fs.writeFile(`${fp}.tmp`, body, "utf8");
    await fs.rename(`${fp}.tmp`, fp);
  });
}

/** `null` - dokumenta vēl nav. Lasīšanas kļūda tiek izmesta. */
export async function readTrainingDoc(name: string): Promise<Record<string, unknown> | null> {
  return (await snapshot(name)).value;
}

/** `mutate` atgriež `next` tikai tad, ja jāraksta. Konflikta gadījumā to izsauc vēlreiz ar jaunāko saturu. */
export async function updateTrainingDoc<R>(
  name: string,
  mutate: (current: Record<string, unknown> | null) => { next: unknown; result: R } | { result: R },
): Promise<R> {
  return compareAndSwap<Record<string, unknown>, R>({
    read: () => snapshot(name),
    write: (next, etag) => write(name, next, etag),
    update: (current) => mutate(current) as { next: Record<string, unknown>; result: R } | { result: R },
    maxAttempts: 8,
  });
}
