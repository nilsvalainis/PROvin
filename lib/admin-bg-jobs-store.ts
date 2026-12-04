import "server-only";

import fs from "fs/promises";
import path from "path";
import { createHash } from "crypto";

import type { BgJobDoc, BgJobDocStore } from "@/lib/admin-bg-jobs-core";
import { isSafeAdminOrderId } from "@/lib/admin-source-pdf-blob-constants";
import { normalizeBlobEtag } from "@/lib/blob-etag";
import { putBlobBodyIfMatch } from "@/lib/blob-if-match-put";
import { isNodeNotFoundError, readPrivateBlobText } from "@/lib/blob-read";
import { ConditionalWriteConflict } from "@/lib/conditional-write";
import { logRouteError } from "@/lib/api-route-errors";

/**
 * Admin fona darbu krātuve: viens JSON katram pasūtījumam (privāts Blob ar `ifMatch`, lokāli - fails).
 * Tā pati shēma kā `dealer-data-job-store` (prefikss blakus pasūtījumu melnrakstiem).
 */

const DEFAULT_BLOB_SUBPREFIX = "admin-bg-jobs/";
const DEFAULT_RELATIVE_DIR = ".data/admin-bg-jobs";

function resolveBlob(): { token: string; prefix: string } | null {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
  if (!token) return null;
  const draftPrefix = (process.env.ADMIN_ORDER_DRAFT_BLOB_PREFIX ?? "").trim();
  if (!draftPrefix) return null;
  const base = draftPrefix.endsWith("/") ? draftPrefix : `${draftPrefix}/`;
  return { token, prefix: `${base}${DEFAULT_BLOB_SUBPREFIX}` };
}

function resolveDir(): string | null {
  if (process.env.VERCEL === "1") return null; // Vercel /tmp nav kopīgs starp instancēm - fona darbiem tikai Blob.
  const raw = process.env.ADMIN_BG_JOBS_DIR?.trim() ?? "";
  return raw ? path.resolve(raw) : path.join(process.cwd(), DEFAULT_RELATIVE_DIR);
}

/** Izslēgts ar `ADMIN_BG_JOBS=0` vai, ja nav krātuves - tad klients izmanto veco (sinhrono) ceļu. */
export function isAdminBgJobsEnabled(): boolean {
  const flag = (process.env.ADMIN_BG_JOBS ?? "").trim().toLowerCase();
  if (["0", "false", "off", "no"].includes(flag)) return false;
  return resolveBlob() !== null || resolveDir() !== null;
}

function hashBody(body: string): string {
  return createHash("sha256").update(body).digest("hex");
}

const fileLocks = new Map<string, Promise<unknown>>();
async function withFileLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = fileLocks.get(key) ?? Promise.resolve();
  const run = prev.catch(() => undefined).then(fn);
  fileLocks.set(key, run);
  try {
    return await run;
  } finally {
    if (fileLocks.get(key) === run) fileLocks.delete(key);
  }
}

export const adminBgJobStore: BgJobDocStore = {
  async read(sessionId) {
    if (!isSafeAdminOrderId(sessionId)) return { value: null, etag: null };
    const blob = resolveBlob();
    if (blob) {
      const snap = await readPrivateBlobText({ pathname: `${blob.prefix}${sessionId}.json`, token: blob.token });
      if (snap.state === "missing") return { value: null, etag: null };
      return { value: JSON.parse(snap.text) as BgJobDoc, etag: snap.etag };
    }
    const dir = resolveDir();
    if (!dir) return { value: null, etag: null };
    try {
      const text = await fs.readFile(path.join(dir, `${sessionId}.json`), "utf8");
      return { value: JSON.parse(text) as BgJobDoc, etag: hashBody(text) };
    } catch (err) {      logRouteError("admin-bg-jobs-store", err);

      if (isNodeNotFoundError(err)) return { value: null, etag: null };
      throw err;
    }
  },
  async write(sessionId, doc, etag) {
    if (!isSafeAdminOrderId(sessionId)) throw new Error("invalid_session_id");
    const body = JSON.stringify(doc);
    const blob = resolveBlob();
    if (blob) {
      await putBlobBodyIfMatch({
        pathname: `${blob.prefix}${sessionId}.json`,
        body,
        token: blob.token,
        etag: normalizeBlobEtag(etag),
        seen: etag != null,
      });
      return;
    }
    const dir = resolveDir();
    if (!dir) throw new Error("admin_bg_jobs_disabled");
    const fp = path.join(dir, `${sessionId}.json`);
    await withFileLock(fp, async () => {
      let current: string | null = null;
      try {
        current = hashBody(await fs.readFile(fp, "utf8"));
      } catch (err) {        logRouteError("admin-bg-jobs-store", err);

        if (!isNodeNotFoundError(err)) throw err;
      }
      if (current !== etag) throw new ConditionalWriteConflict();
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(fp, body, "utf8");
    });
  },
};

