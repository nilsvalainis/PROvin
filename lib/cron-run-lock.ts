import "server-only";

import { randomUUID } from "node:crypto";
import path from "node:path";
import { getOrderDraftBlobConfig, getOrderDraftStorageDir } from "@/lib/admin-order-draft-store";
import { mutateJsonDocument } from "@/lib/blob-json-cas";
import { isConditionalWriteConflict } from "@/lib/conditional-write";

const SAFE_SCOPE = /^[a-z0-9-]{1,64}$/;
const META = "_meta/cron-locks";

type CronLockDoc = {
  holder: string;
  expiresAt: string;
};

function lockPaths(scope: string): { blob: string | null; token: string | null; fs: string | null } {
  if (!SAFE_SCOPE.test(scope)) throw new Error("invalid_cron_lock_scope");
  const blobCfg = getOrderDraftBlobConfig();
  const dir = getOrderDraftStorageDir();
  const rel = `${META}/${scope}.json`;
  return {
    blob: blobCfg ? `${blobCfg.prefix}${rel}` : null,
    token: blobCfg?.token ?? null,
    fs: dir && process.env.VERCEL !== "1" ? path.join(dir, rel) : null,
  };
}

function parseLock(text: string): CronLockDoc | null {
  try {
    const o = JSON.parse(text) as Partial<CronLockDoc>;
    if (!o || typeof o.holder !== "string" || typeof o.expiresAt !== "string") return null;
    return { holder: o.holder, expiresAt: o.expiresAt };
  } catch {
    return null;
  }
}

export type CronRunLease = {
  acquired: true;
  holder: string;
  scope: string;
};

export type CronRunLockBegin =
  | CronRunLease
  | { acquired: false; reason: "overlap" | "no_durable_store" | "lock_error" };

/** Mēģina ņemt īslaicīgu cron slēdzeni (tikai Blob/FS, kas jau order-draft krātuvē). */
export async function beginCronRunLock(scope: string, leaseMs: number, nowMs = Date.now()): Promise<CronRunLockBegin> {
  const paths = lockPaths(scope);
  if (!paths.token && !paths.fs) return { acquired: false, reason: "no_durable_store" };

  const holder = randomUUID();
  const expiresAt = new Date(nowMs + leaseMs).toISOString();

  try {
    const acquired = await mutateJsonDocument<CronLockDoc | null, boolean>({
      blobPathname: paths.blob,
      token: paths.token,
      filesystemPath: paths.fs,
      empty: () => null,
      parse: (t) => parseLock(t),
      serialize: (v) => JSON.stringify(v),
      mutate: (current) => {
        if (current) {
          const until = Date.parse(current.expiresAt);
          if (Number.isFinite(until) && until > nowMs && current.holder !== holder) {
            return { result: false };
          }
        }
        return { next: { holder, expiresAt }, result: true };
      },
    });
    if (!acquired) return { acquired: false, reason: "overlap" };
    return { acquired: true, holder, scope };
  } catch (err) {
    if (isConditionalWriteConflict(err)) {
      return { acquired: false, reason: "overlap" };
    }
    console.error("[cron-run-lock] begin failed", scope, err instanceof Error ? err.message : String(err));
    return { acquired: false, reason: "lock_error" };
  }
}

export async function endCronRunLock(lease: CronRunLease): Promise<void> {
  const paths = lockPaths(lease.scope);
  if (!paths.token && !paths.fs) return;
  try {
    await mutateJsonDocument<CronLockDoc | null, void>({
      blobPathname: paths.blob,
      token: paths.token,
      filesystemPath: paths.fs,
      empty: () => null,
      parse: (t) => parseLock(t),
      serialize: (v) => JSON.stringify(v),
      mutate: (current) => {
        if (!current || current.holder !== lease.holder) return { result: undefined };
        return { next: null, result: undefined };
      },
    });
  } catch {
    /* lock beigs pats pēc lease */
  }
}