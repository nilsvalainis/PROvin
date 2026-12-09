import "server-only";

import { createHash } from "node:crypto";
import fs from "fs/promises";
import path from "path";
import { getOrderDraftBlobConfig, getOrderDraftStorageDir } from "@/lib/admin-order-draft-store";
import { normalizeBlobEtag } from "@/lib/blob-etag";
import { putBlobBodyIfMatch } from "@/lib/blob-if-match-put";
import { isNodeNotFoundError, readPrivateBlobText } from "@/lib/blob-read";
import { parseJsonDocObject } from "@/lib/b2b-json-doc-store";
import {
  compareAndSwap,
  ConditionalWriteConflict,
  type ConditionalSnapshot,
} from "@/lib/conditional-write";
import { repairPaidOrderInvoiceNumbers } from "@/lib/invoice-sequence-repair";

const COUNTER_FILENAME = "invoice-year-sequence.json";
const REPAIR_FLAG_FILENAME = "invoice-sequence-repaired-v1.json";
const META_DIRNAME = "_meta";

type CounterData = Record<string, number>;

function counterBlobPathname(prefix: string, filename = COUNTER_FILENAME): string {
  const p = prefix.endsWith("/") ? prefix : `${prefix}/`;
  return `${p}${META_DIRNAME}/${filename}`;
}

function repairFlagBlobPathname(prefix: string): string {
  const p = prefix.endsWith("/") ? prefix : `${prefix}/`;
  return `${p}${META_DIRNAME}/${REPAIR_FLAG_FILENAME}`;
}

function counterFilesystemPath(base: string, filename = COUNTER_FILENAME): string {
  return path.join(base, META_DIRNAME, filename);
}

function repairFlagFilesystemPath(base: string): string {
  return path.join(base, META_DIRNAME, REPAIR_FLAG_FILENAME);
}

function parseCounterObject(raw: unknown): CounterData {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: CounterData = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) out[k] = v;
  }
  return out;
}

function parseCounterJson(raw: string): CounterData {
  try {
    return parseCounterObject(parseJsonDocObject(raw));
  } catch {
    return {};
  }
}

function hashBody(body: string): string {
  return createHash("sha256").update(body).digest("hex");
}

async function readCounterSnapshotBlob(
  prefix: string,
  token: string,
  filename = COUNTER_FILENAME,
): Promise<ConditionalSnapshot<CounterData>> {
  const snap = await readPrivateBlobText({ pathname: counterBlobPathname(prefix, filename), token });
  if (snap.state === "missing") return { value: null, etag: null };
  return { value: parseCounterJson(snap.text), etag: normalizeBlobEtag(snap.etag) };
}

async function writeCounterSnapshotBlob(
  prefix: string,
  token: string,
  data: CounterData,
  etag: string | null,
  filename = COUNTER_FILENAME,
): Promise<void> {
  const pathname = counterBlobPathname(prefix, filename);
  const fresh = await readPrivateBlobText({ pathname, token });
  const freshEtag = fresh.state === "missing" ? null : normalizeBlobEtag(fresh.etag);
  if (freshEtag !== normalizeBlobEtag(etag)) {
    throw new ConditionalWriteConflict();
  }
  await putBlobBodyIfMatch({
    pathname,
    body: JSON.stringify(data),
    token,
    etag: freshEtag,
    seen: fresh.state !== "missing",
    contentType: "application/json",
  });
}

async function readCounterFromBlob(prefix: string, token: string, filename = COUNTER_FILENAME): Promise<CounterData> {
  const snap = await readCounterSnapshotBlob(prefix, token, filename);
  return snap.value ?? {};
}

async function writeCounterToBlob(
  prefix: string,
  token: string,
  data: CounterData,
  filename = COUNTER_FILENAME,
): Promise<void> {
  await compareAndSwap<CounterData, void>({
    read: () => readCounterSnapshotBlob(prefix, token, filename),
    write: (next, etag) => writeCounterSnapshotBlob(prefix, token, next, etag, filename),
    update: () => ({ next: data, result: undefined }),
  });
}

async function readRepairFlagFromBlob(prefix: string, token: string): Promise<boolean> {
  const snap = await readPrivateBlobText({ pathname: repairFlagBlobPathname(prefix), token });
  return snap.state !== "missing";
}

async function writeRepairFlagToBlob(prefix: string, token: string): Promise<void> {
  const pathname = repairFlagBlobPathname(prefix);
  const snap = await readPrivateBlobText({ pathname, token });
  await putBlobBodyIfMatch({
    pathname,
    body: JSON.stringify({ repairedAt: new Date().toISOString() }),
    token,
    etag: snap.state === "missing" ? null : normalizeBlobEtag(snap.etag),
    seen: snap.state !== "missing",
    contentType: "application/json",
  });
}

async function readCounterSnapshotFs(base: string, filename = COUNTER_FILENAME): Promise<ConditionalSnapshot<CounterData>> {
  const fp = counterFilesystemPath(base, filename);
  try {
    const raw = await fs.readFile(fp, "utf8");
    return { value: parseCounterJson(raw), etag: hashBody(raw) };
  } catch (err) {
    if (isNodeNotFoundError(err)) return { value: null, etag: null };
    throw err;
  }
}

async function writeCounterSnapshotFs(base: string, data: CounterData, etag: string | null, filename = COUNTER_FILENAME): Promise<void> {
  const fp = counterFilesystemPath(base, filename);
  let current: string | null = null;
  try {
    current = hashBody(await fs.readFile(fp, "utf8"));
  } catch (err) {
    if (!isNodeNotFoundError(err)) throw err;
    current = null;
  }
  if (current !== etag) throw new ConditionalWriteConflict();
  await fs.mkdir(path.dirname(fp), { recursive: true });
  const tmp = `${fp}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data), "utf8");
  let again: string | null = null;
  try {
    again = hashBody(await fs.readFile(fp, "utf8"));
  } catch (err) {
    if (!isNodeNotFoundError(err)) throw err;
    again = null;
  }
  if (again !== etag) {
    await fs.unlink(tmp).catch(() => undefined);
    throw new ConditionalWriteConflict();
  }
  await fs.rename(tmp, fp);
}

async function readCounterFromFilesystem(base: string): Promise<CounterData> {
  const snap = await readCounterSnapshotFs(base);
  return snap.value ?? {};
}

async function writeCounterToFilesystem(base: string, data: CounterData): Promise<void> {
  await compareAndSwap<CounterData, void>({
    read: () => readCounterSnapshotFs(base),
    write: (next, etag) => writeCounterSnapshotFs(base, next, etag),
    update: () => ({ next: data, result: undefined }),
  });
}

async function readRepairFlagFromFilesystem(base: string): Promise<boolean> {
  try {
    await fs.access(repairFlagFilesystemPath(base));
    return true;
  } catch {
    return false;
  }
}

async function writeRepairFlagToFilesystem(base: string): Promise<void> {
  const fp = repairFlagFilesystemPath(base);
  await fs.mkdir(path.dirname(fp), { recursive: true });
  await fs.writeFile(fp, JSON.stringify({ repairedAt: new Date().toISOString() }), "utf8");
}

const counterPathLocks = new Map<string, Promise<unknown>>();

async function withCounterPathLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = counterPathLocks.get(key) ?? Promise.resolve();
  const run = prev.catch(() => undefined).then(fn);
  counterPathLocks.set(key, run);
  try {
    return await run;
  } finally {
    if (counterPathLocks.get(key) === run) counterPathLocks.delete(key);
  }
}

let repairOncePromise: Promise<CounterData> | null = null;

/** Vienreiz salabo vēsturiskos dublikātus un sinhronizē skaitītāju (Stripe apmaksātie pēc datuma). */
async function ensureInvoiceSequenceRepairedOnce(): Promise<CounterData> {
  if (!repairOncePromise) {
    repairOncePromise = (async () => {
      const blob = getOrderDraftBlobConfig();
      const base = getOrderDraftStorageDir();
      const alreadyRepaired =
        blob ?
          await readRepairFlagFromBlob(blob.prefix, blob.token)
        : base ?
          await readRepairFlagFromFilesystem(base)
        : true;
      if (alreadyRepaired) {
        if (blob) return readCounterFromBlob(blob.prefix, blob.token);
        if (base) return readCounterFromFilesystem(base);
        return {};
      }

      const counter = await repairPaidOrderInvoiceNumbers();
      if (blob) {
        await writeCounterToBlob(blob.prefix, blob.token, counter);
        await writeRepairFlagToBlob(blob.prefix, blob.token);
      } else if (base) {
        await writeCounterToFilesystem(base, counter);
        await writeRepairFlagToFilesystem(base);
      }
      console.info("[invoice-counter] repaired invoice sequence", counter);
      return counter;
    })().catch((e) => {
      repairOncePromise = null;
      throw e;
    });
  }
  return repairOncePromise;
}

/** Admin / webhook fons — nebloķē klienta rēķina lejupielādi. */
export function triggerInvoiceSequenceRepairInBackground(): void {
  void ensureInvoiceSequenceRepairedOnce().catch((e) => {
    console.error("[invoice-counter] background repair failed", e);
  });
}

/**
 * Atomiski palielina gada secības skaitītāju un atgriež nākamo numuru (1…).
 * Blob: compare-and-swap ar `ifMatch`. FS: hash nosacījums.
 */
export async function nextInvoiceSequenceForYear(
  year: number,
  filename = COUNTER_FILENAME,
): Promise<number> {
  const blob = getOrderDraftBlobConfig();
  const key = String(year);
  const base = getOrderDraftStorageDir();
  const lockKey =
    blob ? `${blob.prefix}${filename}:${year}` : base ? `${base}:${filename}:${year}` : `none:${year}`;
  if (!blob && !base) {
    throw new Error("invoice_counter_no_storage");
  }

  return withCounterPathLock(lockKey, () => {
    if (blob) {
      return compareAndSwap<CounterData, number>({
        read: () => readCounterSnapshotBlob(blob.prefix, blob.token, filename),
        write: (next, etag) => writeCounterSnapshotBlob(blob.prefix, blob.token, next, etag, filename),
        update: (current) => {
          const data = { ...(current ?? {}) };
          const next = (data[key] ?? 0) + 1;
          data[key] = next;
          return { next: data, result: next };
        },
      });
    }

    return compareAndSwap<CounterData, number>({
      read: () => readCounterSnapshotFs(base!, filename),
      write: (next, etag) => writeCounterSnapshotFs(base!, next, etag, filename),
      update: (current) => {
        const data = { ...(current ?? {}) };
        const next = (data[key] ?? 0) + 1;
        data[key] = next;
        return { next: data, result: next };
      },
    });
  });
}