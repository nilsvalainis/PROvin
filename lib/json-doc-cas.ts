import "server-only";

import fs from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";
import { blobIfMatchPutFields } from "@/lib/blob-etag";
import { BlobReadFailedError, isNodeNotFoundError, readPrivateBlobText } from "@/lib/blob-read";
import {
  compareAndSwap,
  ConditionalWriteConflict,
  isConditionalWriteConflict,
  type ConditionalSnapshot,
} from "@/lib/conditional-write";

/**
 * Viena JSON dokumenta droša lasīšana un maiņa krātuvēm, kurām jau ir savs ceļš (Blob un/vai lokālais fails).
 *
 * 23.12: daudzas krātuves jebkuru lasīšanas kļūdu (429, tīkls, bojāts JSON) uzskatīja par «tukšs», un nākamais
 * raksts pārrakstīja visus ierakstus. Šeit: `null` = objekta droši nav (404); viss cits = atkārtojumi, tad
 * `BlobReadFailedError`, un raksts nenotiek. Raksts ir compare-and-swap (`ifMatch`), tāpēc paralēli raksti
 * viens otru neizdzēš. Jaunam dokumentam `allowOverwrite: false` - ja «nav» bija kļūdains, raksts ir konflikts.
 */
export type JsonDocTarget = {
  blob: { pathname: string; token: string } | null;
  /** Lokālā kopija. Bez Blob - galvenā krātuve; ar Blob - rezerves lasījums (ja Blob objekta nav) un spogulis. */
  file: string | null;
};

const READ_ATTEMPTS = 2;
const READ_RETRY_MS = 500;
const CAS_ATTEMPTS = 8;

const fileLocks = new Map<string, Promise<unknown>>();

export function jsonDocShapeError(what: string): BlobReadFailedError {
  return new BlobReadFailedError(`json_shape:${what}`);
}

/** JSON saknei jābūt objektam vai masīvam. `null`, skaitlis vai teksts nav «tukšs dokuments». */
function parseRoot(text: string): unknown {
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch (err) {
    throw new BlobReadFailedError(err instanceof Error ? err.message : "json_parse_failed");
  }
  if (!raw || typeof raw !== "object") throw jsonDocShapeError("root");
  return raw;
}

async function readBlobSnapshot(blob: { pathname: string; token: string }): Promise<ConditionalSnapshot<unknown>> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const snap = await readPrivateBlobText(blob);
      return snap.state === "missing" ? { value: null, etag: null } : { value: parseRoot(snap.text), etag: snap.etag };
    } catch (err) {
      if (attempt >= READ_ATTEMPTS) throw err;
      await new Promise((r) => setTimeout(r, READ_RETRY_MS));
    }
  }
}

async function readFileDoc(file: string): Promise<unknown | null> {
  let text: string;
  try {
    text = await fs.readFile(file, "utf8");
  } catch (err) {
    if (isNodeNotFoundError(err)) return null;
    throw err;
  }
  return parseRoot(text);
}

async function writeFileDoc(file: string, body: string): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  await fs.writeFile(tmp, body, "utf8");
  await fs.rename(tmp, file);
}

async function snapshot(target: JsonDocTarget): Promise<ConditionalSnapshot<unknown>> {
  if (target.blob) {
    const snap = await readBlobSnapshot(target.blob);
    if (snap.value !== null || !target.file || process.env.VERCEL === "1") return snap;
  }
  return { value: target.file ? await readFileDoc(target.file) : null, etag: null };
}

/** `null` tikai tad, ja dokumenta droši nav. Lasīšanas kļūda vai bojāts JSON tiek mests. */
export async function readJsonDoc(target: JsonDocTarget): Promise<unknown | null> {
  return (await snapshot(target)).value;
}

type Decision<R> = { result: R; next?: unknown };

/** Lasīt-mainīt-rakstīt. `mutate` var tikt izsaukts vairākkārt (konflikts); bez `next` neko neraksta. */
export async function updateJsonDoc<R>(
  target: JsonDocTarget,
  mutate: (current: unknown | null) => Decision<R> | Promise<Decision<R>>,
): Promise<R> {
  const { blob, file } = target;
  if (blob) {
    let written: string | null = null;
    const result = await compareAndSwap<unknown, R>({
      read: () => snapshot(target),
      update: async (current) => {
        const d = await mutate(current);
        return d.next === undefined ? { result: d.result } : { next: d.next, result: d.result };
      },
      write: async (next, etag) => {
        const body = JSON.stringify(next);
        try {
          await put(blob.pathname, body, {
            access: "private",
            token: blob.token,
            addRandomSuffix: false,
            contentType: "application/json",
            ...blobIfMatchPutFields(etag),
          });
        } catch (err) {
          if (!isConditionalWriteConflict(err)) throw err;
          // Blob klients pēc pazudušas atbildes pats atkārto `put`, un otrais mēģinājums saņem 412 par savu pašu
          // rakstu. Ja krātuvē ir tieši šis saturs, raksts ir izdevies. (Kur divi raksti var būt vienādi un tas nav
          // viens un tas pats notikums, dokumentā jābūt unikālai atzīmei - sk. `invoice-counter`.)
          const stored = await readPrivateBlobText(blob).catch(() => null);
          if (stored?.state === "ok" && stored.text === body) {
            written = body;
            return;
          }
          // Īsa nejauša pauze, lai divi vienlaicīgi raksti nesaduras atkārtoti.
          await new Promise((r) => setTimeout(r, 20 + Math.random() * 80));
          throw new ConditionalWriteConflict();
        }
        written = body;
      },
      maxAttempts: CAS_ATTEMPTS,
    });
    if (written !== null && file && process.env.VERCEL !== "1") await writeFileDoc(file, written).catch(() => undefined);
    return result;
  }

  if (!file) throw new Error("store_disabled");
  const run = (fileLocks.get(file) ?? Promise.resolve())
    .catch(() => undefined)
    .then(async () => {
      const d = await mutate(await readFileDoc(file));
      if (d.next !== undefined) await writeFileDoc(file, JSON.stringify(d.next));
      return d.result;
    });
  fileLocks.set(file, run);
  void run
    .catch(() => undefined)
    .finally(() => {
      if (fileLocks.get(file) === run) fileLocks.delete(file);
    });
  return run;
}
