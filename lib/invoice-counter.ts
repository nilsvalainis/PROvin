import "server-only";

import fs from "fs/promises";
import path from "path";
import { get, put } from "@vercel/blob";
import { getOrderDraftBlobConfig, getOrderDraftStorageDir } from "@/lib/admin-order-draft-store";
import { mutateJsonDocument } from "@/lib/blob-json-cas";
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

function parseCounterJson(raw: string): CounterData {
  try {
    const p = JSON.parse(raw) as unknown;
    if (!p || typeof p !== "object") return {};
    const out: CounterData = {};
    for (const [k, v] of Object.entries(p as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v) && v >= 0) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

async function readCounterFromBlob(prefix: string, token: string, filename = COUNTER_FILENAME): Promise<CounterData> {
  try {
    const res = await get(counterBlobPathname(prefix, filename), {
      access: "private",
      token,
      useCache: false,
    });
    if (!res || res.statusCode !== 200 || !res.stream) return {};
    const text = await new Response(res.stream).text();
    return parseCounterJson(text);
  } catch {
    return {};
  }
}

async function writeCounterToBlob(
  prefix: string,
  token: string,
  data: CounterData,
  filename = COUNTER_FILENAME,
): Promise<void> {
  await put(counterBlobPathname(prefix, filename), JSON.stringify(data), {
    access: "private",
    token,
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
  });
}

async function readRepairFlagFromBlob(prefix: string, token: string): Promise<boolean> {
  try {
    const res = await get(repairFlagBlobPathname(prefix), {
      access: "private",
      token,
      useCache: false,
    });
    return Boolean(res && res.statusCode === 200);
  } catch {
    return false;
  }
}

async function writeRepairFlagToBlob(prefix: string, token: string): Promise<void> {
  await put(repairFlagBlobPathname(prefix), JSON.stringify({ repairedAt: new Date().toISOString() }), {
    access: "private",
    token,
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
  });
}

async function readCounterFromFilesystem(base: string): Promise<CounterData> {
  try {
    const raw = await fs.readFile(counterFilesystemPath(base), "utf8");
    return parseCounterJson(raw);
  } catch {
    return {};
  }
}

async function writeCounterToFilesystem(base: string, data: CounterData): Promise<void> {
  const fp = counterFilesystemPath(base);
  await fs.mkdir(path.dirname(fp), { recursive: true });
  const tmp = `${fp}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data), "utf8");
  await fs.rename(tmp, fp);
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
 * Produkcijā skaitītājs glabājas Vercel Blob (`_meta/invoice-year-sequence.json`), nevis /tmp.
 */
function counterStoragePaths(filename: string): {
  blobPathname: string | null;
  token: string | null;
  filesystemPath: string | null;
} {
  const blob = getOrderDraftBlobConfig();
  const base = getOrderDraftStorageDir();
  return {
    blobPathname: blob ? counterBlobPathname(blob.prefix, filename) : null,
    token: blob?.token ?? null,
    filesystemPath: base ? counterFilesystemPath(base, filename) : null,
  };
}

export async function nextInvoiceSequenceForYear(
  year: number,
  filename = COUNTER_FILENAME,
): Promise<number> {
  const paths = counterStoragePaths(filename);
  if (!paths.token && !paths.filesystemPath) {
    throw new Error("invoice_counter_no_storage");
  }

  const key = String(year);
  return mutateJsonDocument<CounterData, number>({
    blobPathname: paths.blobPathname,
    token: paths.token,
    filesystemPath: paths.filesystemPath,
    empty: () => ({}),
    parse: parseCounterJson,
    serialize: (data) => JSON.stringify(data),
    mutate: (data) => {
      const next = (data[key] ?? 0) + 1;
      return { next: { ...data, [key]: next }, result: next };
    },
  });
}
