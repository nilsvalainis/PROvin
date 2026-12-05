import "server-only";

import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { BLOB_CAS_ATTEMPTS, putBlobBodyIfMatch } from "@/lib/blob-if-match-put";
import { isNodeNotFoundError, readPrivateBlobText } from "@/lib/blob-read";
import { compareAndSwap, ConditionalWriteConflict } from "@/lib/conditional-write";

export type BlobJsonCasMutate<T, R> =
  | { result: R }
  | { next: T; result: R };

function hashBody(body: string): string {
  return createHash("sha256").update(body).digest("hex");
}

function uniqueTmpPath(fp: string): string {
  return `${fp}.${process.pid}.${Date.now()}.${randomUUID().slice(0, 8)}.tmp`;
}

const fsWriteLocks = new Map<string, Promise<unknown>>();

async function withFsWriteLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = fsWriteLocks.get(key) ?? Promise.resolve();
  const run = prev.catch(() => undefined).then(fn);
  fsWriteLocks.set(key, run);
  try {
    return await run;
  } finally {
    if (fsWriteLocks.get(key) === run) fsWriteLocks.delete(key);
  }
}

async function readFsWithEtag(fp: string): Promise<{ value: string | null; etag: string | null }> {
  try {
    const text = await fs.readFile(fp, "utf8");
    return { value: text, etag: hashBody(text) };
  } catch (err) {
    if (isNodeNotFoundError(err)) return { value: null, etag: null };
    throw err;
  }
}

function isNodeExistsError(err: unknown): boolean {
  return Boolean(err && typeof err === "object" && "code" in err && (err as { code: string }).code === "EEXIST");
}

async function writeFsMirrorAtomic(fp: string, body: string): Promise<void> {
  const tmp = uniqueTmpPath(fp);
  try {
    await fs.mkdir(path.dirname(fp), { recursive: true });
    await fs.writeFile(tmp, body, "utf8");
    await fs.rename(tmp, fp);
  } catch (err) {
    await fs.unlink(tmp).catch(() => undefined);
    console.warn("[blob-json-cas] fs mirror write failed", err instanceof Error ? err.message : String(err));
  }
}

async function writeFsConditional(fp: string, body: string, etag: string | null): Promise<void> {
  await withFsWriteLock(path.resolve(fp), async () => {
    await fs.mkdir(path.dirname(fp), { recursive: true });
    if (etag === null) {
      try {
        await fs.writeFile(fp, body, { flag: "wx" });
        return;
      } catch (err) {
        if (isNodeExistsError(err)) throw new ConditionalWriteConflict();
        throw err;
      }
    }
    const cur = await readFsWithEtag(fp);
    if (cur.etag !== etag) throw new ConditionalWriteConflict();
    const tmp = uniqueTmpPath(fp);
    await fs.writeFile(tmp, body, "utf8");
    const again = await readFsWithEtag(fp);
    if (again.etag !== etag) {
      await fs.unlink(tmp).catch(() => undefined);
      throw new ConditionalWriteConflict();
    }
    try {
      await fs.rename(tmp, fp);
    } catch (err) {
      await fs.unlink(tmp).catch(() => undefined);
      if (isNodeNotFoundError(err)) throw new ConditionalWriteConflict();
      throw err;
    }
  });
}

/**
 * Read-modify-write uz vienu JSON tekstu Blob (ifMatch) vai failā (satura hash).
 * `blobPathname` + `token` produkcijā; `filesystemPath` lokāli / kā spogulis.
 */
export async function mutateJsonDocument<T, R>(opts: {
  blobPathname: string | null;
  token: string | null;
  filesystemPath: string | null;
  parse: (text: string) => T;
  serialize: (value: T) => string;
  empty: () => T;
  mutate: (current: T) => BlobJsonCasMutate<T, R> | Promise<BlobJsonCasMutate<T, R>>;
  maxAttempts?: number;
}): Promise<R> {
  const run = async () =>
    compareAndSwap<T, R>({
      maxAttempts: opts.maxAttempts ?? BLOB_CAS_ATTEMPTS,
      read: async () => {
        if (opts.token && opts.blobPathname) {
          const snap = await readPrivateBlobText({ pathname: opts.blobPathname, token: opts.token });
          if (snap.state === "missing") return { value: null, etag: null };
          return { value: opts.parse(snap.text), etag: snap.etag };
        }
        if (opts.filesystemPath && process.env.VERCEL !== "1") {
          const fsSnap = await readFsWithEtag(opts.filesystemPath);
          if (fsSnap.value == null) return { value: null, etag: null };
          return { value: opts.parse(fsSnap.value), etag: fsSnap.etag };
        }
        return { value: null, etag: null };
      },
      write: async (next, etag) => {
        const body = opts.serialize(next);
        if (opts.token && opts.blobPathname) {
          await putBlobBodyIfMatch({
            pathname: opts.blobPathname,
            body,
            token: opts.token,
            etag,
            seen: true,
          });
          if (opts.filesystemPath && process.env.VERCEL !== "1") {
            // Blob ir autoritatīvais CAS avots; lokālais FS tiek atjaunināts kā spogulis bez ETag salīdzināšanas.
            await writeFsMirrorAtomic(opts.filesystemPath, body);
          }
          return;
        }
        if (opts.filesystemPath && process.env.VERCEL !== "1") {
          await writeFsConditional(opts.filesystemPath, body, etag);
        }
      },
      update: async (current) => {
        const base = current ?? opts.empty();
        const decision = await opts.mutate(base);
        if (!("next" in decision)) return decision;
        return decision;
      },
    });

  if (opts.token && opts.blobPathname) return run();

  if (opts.filesystemPath && process.env.VERCEL !== "1") return run();

  const decision = await opts.mutate(opts.empty());
  if ("next" in decision) return decision.result;
  return decision.result;
}