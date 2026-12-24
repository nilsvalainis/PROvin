import "server-only";

import { get, list } from "@vercel/blob";
import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";

import { createJsonDocStore } from "@/lib/b2b-json-doc-store";
import { readJsonDoc } from "@/lib/json-doc-cas";
import { DropboxApiError, getDropboxClient, type DropboxClient } from "@/lib/dropbox-client";
import {
  encryptOffsiteBackup,
  manifestSourceCounts,
  offsiteBackupDateFromName,
  offsiteBackupFileName,
  offsiteSidecarName,
  parseOffsiteKey,
  sumCounts,
  type OffsiteSidecar,
} from "@/lib/offsite-backup-format";
import {
  emptyOffsiteBackupState,
  isOffsiteBackupEnabled,
  OFFSITE_BACKUP_KEEP,
  OFFSITE_BACKUP_MAX_SNAPSHOT_AGE_MS,
  offsiteBackupConfigProblem,
  offsiteBackupDue,
  offsiteBackupFolder,
  offsiteBackupWarningLine,
  parseOffsiteBackupState,
  type OffsiteBackupState,
} from "@/lib/offsite-backup-status";

/** Kļūda ar stabilu kodu (`offsiteErrorLabel`). */
class OffsiteBackupError extends Error {}

const STATE_KEY = "state";
const stateStore = createJsonDocStore<OffsiteBackupState>({
  blobPrefix: "offsite-backup/",
  dirName: "offsite-backup",
  isSafeKey: (key) => key === STATE_KEY,
  parse: parseOffsiteBackupState,
  empty: emptyOffsiteBackupState,
});

export type OffsiteBackupResult =
  | { status: "disabled" | "fresh" | "in_progress" }
  | { status: "failed"; error: string }
  | { status: "ok"; file: string; snapshotDate: string; totalFiles: number; encryptedBytes: number; deleted: string[]; warnings: string[] };

/** Dienas kopijas `admin-daily-backups/<YYYY-MM-DD>.json`, jaunākā pirmā. */
type DailySnapshot = { pathname: string; date: string; size: number };

function dailyBackupPrefix(): string {
  const raw = process.env.ADMIN_DRAFT_DAILY_BACKUP_BLOB_PREFIX?.trim() || "admin-daily-backups/";
  return raw.endsWith("/") ? raw : `${raw}/`;
}

async function listSnapshots(token: string): Promise<DailySnapshot[]> {
  const prefix = dailyBackupPrefix();
  const found: DailySnapshot[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, token, cursor, limit: 1000 });
    for (const b of page.blobs) {
      const date = /^(\d{4}-\d{2}-\d{2})\.json$/.exec(b.pathname.slice(prefix.length))?.[1];
      if (date) found.push({ pathname: b.pathname, date, size: b.size });
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return found.sort((a, b) => b.date.localeCompare(a.date));
}

async function latestSnapshot(token: string): Promise<DailySnapshot> {
  const [best] = await listSnapshots(token);
  if (!best) throw new OffsiteBackupError("no_snapshot");
  return best;
}

/** Dienas kopija taisās 02:00 UTC; rīta kopsavilkums ir pēc tās, tāpēc šodienas failam jau jābūt. `null` = kārtībā. */
export function dailyBackupWarningLine(snapshots: readonly { date: string; size: number }[], nowMs: number): string | null {
  const [last, prev] = snapshots;
  if (!last) return "Rezerves kopija: nav nevienas dienas kopijas.";
  const now = new Date(nowMs);
  const expected = new Date(nowMs - (now.getUTCHours() < 3 ? 86_400_000 : 0)).toISOString().slice(0, 10);
  if (last.date < expected) return `Rezerves kopija: šonakt neizdevās, pēdējā ir ${last.date.split("-").reverse().join(".")}.`;
  if (prev && last.size < prev.size * 0.6) return "Rezerves kopija: šīs nakts kopija ir daudz mazāka par iepriekšējo - jāpārbauda.";
  return null;
}

export async function loadDailyBackupWarningLine(nowMs: number): Promise<string | null> {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) return null;
  const snapshots = await listSnapshots(token);
  const status = await readJsonDoc({ blob: { pathname: `${dailyBackupPrefix()}_status.json`, token }, file: null }).catch(() => null);
  return dailyBackupWarningLine(snapshots, nowMs) ?? dailyBackupIncompleteLine(status, snapshots[0]?.date);
}

/** Kopija ir, bet daļu failu neizdevās nolasīt. */
export function dailyBackupIncompleteLine(status: unknown, lastDate: string | undefined): string | null {
  const st = status as { date?: unknown; failedFiles?: unknown } | null;
  if (!lastDate || st?.date !== lastDate || typeof st.failedFiles !== "number" || st.failedFiles <= 0) return null;
  return `Rezerves kopija: ${st.failedFiles} failus neizdevās nolasīt, tie šīs nakts kopijā nav.`;
}

/** Pasūtījumi ir kopijas jēga: bez tiem kopiju netaisa, lai rotācija neizdzēstu pilnās. */
function assertHasOrders(manifest: Record<string, unknown>): Record<string, number> {
  const counts = manifestSourceCounts(manifest);
  const orders = Object.entries(counts).reduce((n, [src, files]) => (src.startsWith("order-drafts") ? n + files : n), 0);
  if (orders === 0) throw new OffsiteBackupError("snapshot_without_orders");
  return counts;
}

/** Glabā jaunākās `OFFSITE_BACKUP_KEEP`; dzēš tikai savas mapes failus ar mūsu nosaukuma formātu. */
async function rotate(client: DropboxClient, folder: string): Promise<string[]> {
  const { entries } = await client.listAll(folder, { recursive: false });
  const files = new Set(entries.filter((e) => e.tag === "file").map((e) => e.name));
  const stale = [...files]
    .filter((name) => offsiteBackupDateFromName(name))
    .sort()
    .reverse()
    .slice(OFFSITE_BACKUP_KEEP);
  const deleted: string[] = [];
  for (const name of stale) {
    await client.deleteFile(`${folder}/${name}`);
    deleted.push(name);
    const sidecar = offsiteSidecarName(name);
    if (files.has(sidecar)) await client.deleteFile(`${folder}/${sidecar}`);
  }
  return deleted;
}

async function createOffsiteCopy(client: DropboxClient, nowMs: number): Promise<Extract<OffsiteBackupResult, { status: "ok" }>> {
  const token = process.env.BLOB_READ_WRITE_TOKEN!.trim();
  const key = parseOffsiteKey(process.env.OFFSITE_BACKUP_KEY)!;
  const folder = offsiteBackupFolder()!;

  const snapshot = await latestSnapshot(token);
  if (nowMs - Date.parse(`${snapshot.date}T00:00:00Z`) > OFFSITE_BACKUP_MAX_SNAPSHOT_AGE_MS) {
    throw new OffsiteBackupError("snapshot_stale");
  }
  const blob = await get(snapshot.pathname, { access: "private", token, useCache: false });
  if (!blob || blob.statusCode !== 200 || !blob.stream) throw new OffsiteBackupError("no_snapshot");

  await client.ensureFolder(folder);
  const upload = await client.uploadSession();
  let sources: Record<string, number> = {};
  const createdAt = new Date(nowMs).toISOString();
  const enc = await encryptOffsiteBackup({
    source: Readable.fromWeb(blob.stream as unknown as NodeReadableStream),
    key,
    snapshotDate: snapshot.date,
    createdAt,
    onManifest: (manifest) => {
      sources = assertHasOrders(manifest);
    },
    sink: (chunk) => upload.write(chunk),
  });
  // Pirms `finish` fails Dropbox vēl neeksistē, tāpēc nepilnīgu lasījumu var droši atmest.
  if (enc.plaintextBytes !== snapshot.size) throw new OffsiteBackupError("snapshot_truncated");

  const file = offsiteBackupFileName(snapshot.date);
  const entry = await upload.finish(`${folder}/${file}`, "overwrite");
  if (entry.size !== enc.encryptedBytes || entry.contentHash !== enc.dropboxContentHash) {
    throw new OffsiteBackupError("checksum_mismatch");
  }
  const sidecar: OffsiteSidecar = {
    version: 1,
    file,
    snapshotDate: snapshot.date,
    createdAt,
    keyId: enc.header.keyId,
    encryptedBytes: enc.encryptedBytes,
    encryptedSha256: enc.encryptedSha256,
    dropboxContentHash: enc.dropboxContentHash,
    plaintextBytes: enc.plaintextBytes,
    plaintextSha256: enc.plaintextSha256,
    sources,
    totalFiles: sumCounts(sources),
  };
  await client.upload(`${folder}/${offsiteSidecarName(file)}`, Buffer.from(`${JSON.stringify(sidecar, null, 2)}\n`), "overwrite");

  const warnings: string[] = [];
  let deleted: string[] = [];
  try {
    deleted = await rotate(client, folder);
  } catch (err) {
    // Kopija ir derīga; vecās paliks līdz nākamajai reizei.
    warnings.push("rotation_failed");
    console.error("[offsite-backup] rotation failed", err instanceof Error ? err.message : err);
  }
  return { status: "ok", file, snapshotDate: snapshot.date, totalFiles: sidecar.totalFiles, encryptedBytes: enc.encryptedBytes, deleted, warnings };
}

function errorCode(err: unknown): string {
  if (err instanceof OffsiteBackupError || err instanceof DropboxApiError) return err.message.slice(0, 200);
  if (err instanceof Error && err.message === "snapshot_manifest_missing") return err.message;
  return "unknown";
}

/** Nedēļas ārējā kopija. `force` - neskatoties uz pēdējās kopijas vecumu. */
export async function runOffsiteBackup(opts: { force?: boolean; nowMs?: number } = {}): Promise<OffsiteBackupResult> {
  if (!isOffsiteBackupEnabled()) return { status: "disabled" };
  const nowMs = opts.nowMs ?? Date.now();
  const startedAt = new Date(nowMs).toISOString();

  const problem = offsiteBackupConfigProblem();
  if (problem) {
    console.error(`[offsite-backup] NOT CREATED: ${problem}`);
    return { status: "failed", error: problem };
  }

  const due = await stateStore.update(STATE_KEY, (state) => {
    const d = offsiteBackupDue(state, nowMs);
    if (d === "in_progress" || (d === "fresh" && !opts.force)) return { value: d };
    return { value: "due" as const, next: { ...state, lastAttempt: { startedAt, finishedAt: null, ok: null, error: null } } };
  });
  if (due !== "due") return { status: due };

  const finish = (result: OffsiteBackupResult) =>
    stateStore.update(STATE_KEY, (state) => {
      const finishedAt = new Date().toISOString();
      const ok = result.status === "ok";
      return {
        value: undefined,
        next: {
          ...state,
          lastAttempt: { startedAt, finishedAt, ok, error: result.status === "failed" ? result.error : null },
          lastSuccess: ok
            ? {
                at: startedAt,
                file: result.file,
                snapshotDate: result.snapshotDate,
                totalFiles: result.totalFiles,
                encryptedBytes: result.encryptedBytes,
              }
            : state.lastSuccess,
        },
      };
    });

  let result: OffsiteBackupResult;
  try {
    const client = getDropboxClient();
    if (!client) throw new OffsiteBackupError("dropbox_not_configured");
    result = await createOffsiteCopy(client, nowMs);
  } catch (err) {
    console.error("[offsite-backup] failed", err instanceof Error ? err.message : err);
    result = { status: "failed", error: errorCode(err) };
  }
  await finish(result);
  return result;
}

/** Rīta kopsavilkumam; izslēgtai kopijai Blob netiek lasīts. */
export async function loadOffsiteBackupWarningLine(nowMs: number): Promise<string | null> {
  if (!isOffsiteBackupEnabled()) return null;
  const state = await stateStore.read(STATE_KEY).catch(() => null);
  return offsiteBackupWarningLine({ enabled: true, configProblem: offsiteBackupConfigProblem(), state, nowMs });
}
