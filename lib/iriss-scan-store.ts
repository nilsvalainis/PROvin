import "server-only";

import { BlobNotFoundError, del, get, list, put } from "@vercel/blob";
import fs from "fs/promises";
import os from "node:os";
import path from "path";
import { deepSanitizeDraftStrings, sanitizeDraftTextForStorage } from "@/lib/admin-draft-sanitize";
import { normalizeIrissListingLinkList } from "@/lib/iriss-listing-link-lists";
import { IRISS_STALE_REVISION, parseExpectedIrissRevision, prepareIrissScanWrite } from "@/lib/iriss-scan-save-safety";
import { parseIrissCriteriaV1 } from "@/lib/iriss-criteria-types";
import { keepStoredIrissScanCriteria } from "@/lib/iriss-scan-save-safety";
import { emptyIrissScanRecord, type IrissScanListOrder, type IrissScanListRow, type IrissScanRecord } from "@/lib/iriss-scan-types";
import { isMarketplaceVehicleCategory } from "@/lib/marketplace/types";
import { logRouteError } from "@/lib/api-route-errors";

const DEFAULT_RELATIVE_DIR = ".data/iriss-scan";
const BLOB_PREFIX = "iriss-scan/";
export const IRISS_SCAN_BLOB_PREFIX = BLOB_PREFIX;
const LIST_ORDER_FILENAME = "_list-order.json";
const LIST_ROWS_FILENAME = "_list_rows.json";
const BLOB_LIST_CACHE_TTL_MS = Math.max(
  0,
  Number.parseInt(process.env.IRISS_SCAN_BLOB_LIST_CACHE_TTL_MS ?? "600000", 10) || 600_000,
);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let blobListRowsCache: { expiresAt: number; rows: IrissScanListRow[] } | null = null;

/** AWS/Netlify u.c. — `/var/task` parasti nav rakstāms; `/tmp` ir (tikai ne-Vercel serverless). */
function isNonVercelServerlessRuntime(): boolean {
  return Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY);
}

const VERCEL_FS_FORCE = ["1", "true", "yes", "on"].includes(
  (process.env.ADMIN_IRISS_SCAN_VERCEL_FS ?? "").trim().toLowerCase(),
);

/**
 * Vercel serverless: `process.cwd()/.data` bieži nav rakstāms.
 * Lokālais absolūtais ceļš no `.env.local` deploy vidē tiek ignorēts, lai izvēlētos Blob (kā IRISS pasūtījumi).
 * Opt-in: `ADMIN_IRISS_SCAN_VERCEL_FS=1`.
 */
function isFsPathAllowedOnVercel(resolvedDir: string): boolean {
  if (!process.env.VERCEL) return true;
  if (VERCEL_FS_FORCE) return true;
  const tmpRoot = path.resolve(os.tmpdir());
  const dir = path.resolve(resolvedDir);
  return dir === tmpRoot || dir.startsWith(`${tmpRoot}${path.sep}`);
}

type ResolvedStorage =
  | { kind: "disabled"; reason: "explicit_off" | "vercel_without_blob_token" }
  | { kind: "fs"; dir: string }
  | { kind: "blob"; token: string; prefix: string };

let resolvedMemo: ResolvedStorage | null = null;

function computeResolvedStorage(): ResolvedStorage {
  const raw = process.env.ADMIN_IRISS_SCAN_DIR?.trim() ?? "";
  const off = ["0", "false", "no", "off", "disabled"];
  if (off.includes(raw.toLowerCase())) {
    return { kind: "disabled", reason: "explicit_off" };
  }
  if (raw) {
    const abs = path.resolve(raw);
    if (isFsPathAllowedOnVercel(abs)) {
      return { kind: "fs", dir: abs };
    }
  }
  if (process.env.VERCEL) {
    const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
    if (!token) {
      return { kind: "disabled", reason: "vercel_without_blob_token" };
    }
    return { kind: "blob", token, prefix: BLOB_PREFIX };
  }
  if (isNonVercelServerlessRuntime()) {
    return { kind: "fs", dir: path.join(os.tmpdir(), "provin-iriss-scan") };
  }
  return { kind: "fs", dir: path.join(process.cwd(), DEFAULT_RELATIVE_DIR) };
}

function resolveStorage(): ResolvedStorage {
  if (!resolvedMemo) resolvedMemo = computeResolvedStorage();
  return resolvedMemo;
}

export type IrissScanStorageState =
  | { enabled: false; reason: "explicit_off" | "vercel_blob_token_missing" }
  | { enabled: true; persistence: "filesystem"; path: string }
  | { enabled: true; persistence: "vercel_blob" };

export function getIrissScanStorageDir(): string | null {
  const r = resolveStorage();
  return r.kind === "fs" ? r.dir : null;
}

export function getIrissScanStorageState(): IrissScanStorageState {
  const r = resolveStorage();
  if (r.kind === "disabled") {
    return {
      enabled: false,
      reason: r.reason === "vercel_without_blob_token" ? "vercel_blob_token_missing" : "explicit_off",
    };
  }
  if (r.kind === "blob") {
    return { enabled: true, persistence: "vercel_blob" };
  }
  return { enabled: true, persistence: "filesystem", path: r.dir };
}

export function isIrissScanStoreEnabled(): boolean {
  return resolveStorage().kind !== "disabled";
}

function filePath(dir: string, id: string): string {
  return path.join(dir, `${id}.json`);
}

function listOrderPath(dir: string): string {
  return path.join(dir, LIST_ORDER_FILENAME);
}

function blobRecordPathname(prefix: string, id: string): string {
  return `${prefix}${id}.json`;
}

function listOrderBlobPathname(prefix: string): string {
  return `${prefix}${LIST_ORDER_FILENAME}`;
}

function listRowsFsPath(dir: string): string {
  return path.join(dir, LIST_ROWS_FILENAME);
}

function listRowsBlobPathname(prefix: string): string {
  return `${prefix}${LIST_ROWS_FILENAME}`;
}

function sortRowsByUpdatedDesc(rows: IrissScanListRow[]): IrissScanListRow[] {
  return [...rows].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
}

function invalidateScanListCache(): void {
  blobListRowsCache = null;
}

function parseListRows(raw: unknown): IrissScanListRow[] | null {
  if (!Array.isArray(raw)) return null;
  const out: IrissScanListRow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const id = typeof o.id === "string" ? o.id : "";
    if (!isSafeIrissScanId(id)) continue;
    const normalized = normalizeRecord(item, id);
    if (normalized) out.push(normalized);
  }
  return out.length > 0 ? out : null;
}

async function streamToUtf8(stream: ReadableStream<Uint8Array>): Promise<string> {
  return new Response(stream).text();
}

async function readJsonFromBlob(pathname: string, token: string): Promise<unknown | null> {
  const res = await get(pathname, { access: "private", token, useCache: false });
  if (!res || res.statusCode !== 200 || !res.stream) return null;
  try {
    return JSON.parse(await streamToUtf8(res.stream)) as unknown;
  } catch {
    return null;
  }
}

async function listBlobRecordIds(prefix: string, token: string): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, token, cursor, limit: 1000, mode: "expanded" });
    for (const b of page.blobs) {
      if (!b.pathname.endsWith(".json")) continue;
      if (!b.pathname.startsWith(prefix)) continue;
      const relative = b.pathname.slice(prefix.length);
      if (relative === LIST_ORDER_FILENAME || relative === LIST_ROWS_FILENAME) continue;
      if (!relative.endsWith(".json") || relative.includes("/")) continue;
      const id = relative.slice(0, -".json".length);
      if (isSafeIrissScanId(id)) ids.push(id);
    }
    if (page.hasMore && !page.cursor) break;
    cursor = page.hasMore && page.cursor ? page.cursor : undefined;
  } while (cursor);
  return ids;
}

/** Vecais formāts (viena virkne avotā) → masīvs; jaunais masīvs paliek. */
function normalizeLinks(raw: unknown): string[] {
  return normalizeIrissListingLinkList(raw, (s) => sanitizeDraftTextForStorage(s, 2048));
}

function normalizeRecord(raw: unknown, id: string): IrissScanRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const o = deepSanitizeDraftStrings(raw) as Record<string, unknown>;
  const str = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : "");
  if (str("id") !== id) return null;
  const base = emptyIrissScanRecord(id, new Date().toISOString());
  return {
    ...base,
    id,
    createdAt: str("createdAt") || base.createdAt,
    updatedAt: str("updatedAt") || base.updatedAt,
    pinnedAt: sanitizeDraftTextForStorage(str("pinnedAt"), 64),
    workspaceRevision: parseExpectedIrissRevision(o.workspaceRevision) ?? 0,
    brandModel: sanitizeDraftTextForStorage(str("brandModel"), 400),
    vin: sanitizeDraftTextForStorage(str("vin"), 32),
    productionYears: sanitizeDraftTextForStorage(str("productionYears"), 64),
    engineType: sanitizeDraftTextForStorage(str("engineType"), 200),
    transmission: sanitizeDraftTextForStorage(str("transmission"), 80),
    bodyType: sanitizeDraftTextForStorage(str("bodyType"), 80),
    vehicleCategory: (() => {
      const category = str("vehicleCategory");
      return isMarketplaceVehicleCategory(category) ? category : "";
    })(),
    apifyMobiledeEnabled: o.apifyMobiledeEnabled === true,
    apifyAutoscout24Enabled: o.apifyAutoscout24Enabled === true,
    listingLinkMobile: normalizeLinks(o.listingLinkMobile),
    listingLinkAutobid: normalizeLinks(o.listingLinkAutobid),
    listingLinkOpenline: normalizeLinks(o.listingLinkOpenline),
    listingLinkAuto1: normalizeLinks(o.listingLinkAuto1),
    listingLinkEcarstrade: normalizeLinks(o.listingLinkEcarstrade),
    listingLinksOther: normalizeLinks(o.listingLinksOther),
    ...(o.ecarstradeLinksManual === true ? { ecarstradeLinksManual: true } : {}),
    ...(o.nameManual === true ? { nameManual: true } : {}),
    ...(() => {
      const criteria = parseIrissCriteriaV1(o.criteria);
      return criteria ? { criteria } : {};
    })(),
  };
}

export function isSafeIrissScanId(id: string): boolean {
  return typeof id === "string" && id.length <= 64 && UUID_RE.test(id);
}

async function readListRowsIndex(r: Extract<ResolvedStorage, { kind: "blob" | "fs" }>): Promise<IrissScanListRow[] | null> {
  if (r.kind === "blob") {
    const raw = await readJsonFromBlob(listRowsBlobPathname(r.prefix), r.token);
    const parsed = parseListRows(raw);
    return parsed ? sortRowsByUpdatedDesc(parsed) : null;
  }
  try {
    const txt = await fs.readFile(listRowsFsPath(r.dir), "utf8");
    const parsed = parseListRows(JSON.parse(txt) as unknown);
    return parsed ? sortRowsByUpdatedDesc(parsed) : null;
  } catch {
    return null;
  }
}

async function writeListRowsIndex(
  r: Extract<ResolvedStorage, { kind: "blob" | "fs" }>,
  rows: IrissScanListRow[],
): Promise<void> {
  const body = JSON.stringify(sortRowsByUpdatedDesc(rows), null, 2);
  if (r.kind === "blob") {
    await put(listRowsBlobPathname(r.prefix), body, {
      access: "private",
      token: r.token,
      contentType: "application/json; charset=utf-8",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return;
  }
  await fs.mkdir(r.dir, { recursive: true });
  const fp = listRowsFsPath(r.dir);
  const tmp = `${fp}.tmp`;
  await fs.writeFile(tmp, body, "utf8");
  await fs.rename(tmp, fp);
}

async function upsertListRowsIndex(
  r: Extract<ResolvedStorage, { kind: "blob" | "fs" }>,
  row: IrissScanListRow,
): Promise<void> {
  const existing = (await readListRowsIndex(r)) ?? [];
  const next = existing.filter((x) => x.id !== row.id);
  next.push(row);
  await writeListRowsIndex(r, next);
  invalidateScanListCache();
}

async function removeFromListRowsIndex(
  r: Extract<ResolvedStorage, { kind: "blob" | "fs" }>,
  id: string,
): Promise<void> {
  const existing = await readListRowsIndex(r);
  if (!existing) return;
  const next = existing.filter((x) => x.id !== id);
  await writeListRowsIndex(r, next);
  invalidateScanListCache();
}

async function listRecordIds(r: Extract<ResolvedStorage, { kind: "blob" | "fs" }>): Promise<string[]> {
  if (r.kind === "blob") return listBlobRecordIds(r.prefix, r.token);
  let names: string[] = [];
  try {
    names = await fs.readdir(r.dir);
  } catch {
    return [];
  }
  const ids: string[] = [];
  for (const name of names) {
    if (!name.endsWith(".json") || name === LIST_ORDER_FILENAME || name === LIST_ROWS_FILENAME) continue;
    const id = name.slice(0, -".json".length);
    if (isSafeIrissScanId(id)) ids.push(id);
  }
  return ids;
}

async function mergeMissingScanRows(
  indexed: readonly IrissScanListRow[],
  ids: readonly string[],
): Promise<{ rows: IrissScanListRow[]; changed: boolean }> {
  const byId = new Map(indexed.map((row) => [row.id, row]));
  let changed = false;
  for (const id of ids) {
    if (byId.has(id)) continue;
    const rec = await readIrissScan(id);
    if (!rec) continue;
    byId.set(id, rec);
    changed = true;
  }
  return { rows: sortRowsByUpdatedDesc([...byId.values()]), changed };
}

async function rebuildListRowsFromRecords(r: Extract<ResolvedStorage, { kind: "blob" | "fs" }>): Promise<IrissScanListRow[]> {
  const ids = await listRecordIds(r);
  const rows: IrissScanListRow[] = [];
  for (const id of ids) {
    const rec = await readIrissScan(id);
    if (rec) rows.push(rec);
  }
  return sortRowsByUpdatedDesc(rows);
}

async function persistScanRecordIndex(
  r: Extract<ResolvedStorage, { kind: "blob" | "fs" }>,
  row: IrissScanListRow,
): Promise<void> {
  try {
    await upsertListRowsIndex(r, row);
  } catch {
    invalidateScanListCache();
    const rebuilt = await rebuildListRowsFromRecords(r);
    if (!rebuilt.some((x) => x.id === row.id)) rebuilt.push(row);
    await writeListRowsIndex(r, rebuilt).catch(() => {});
    invalidateScanListCache();
  }
}

export async function listIrissScan(): Promise<IrissScanListRow[]> {
  const r = resolveStorage();
  if (r.kind === "disabled") return [];

  const ids = await listRecordIds(r);
  const indexed = (await readListRowsIndex(r)) ?? [];
  const merged = await mergeMissingScanRows(indexed, ids);
  if (merged.changed || (indexed.length === 0 && merged.rows.length > 0)) {
    await writeListRowsIndex(r, merged.rows).catch(() => {});
  }
  blobListRowsCache = { expiresAt: Date.now() + Math.max(BLOB_LIST_CACHE_TTL_MS, 0), rows: merged.rows };
  return merged.rows;
}

export async function readIrissScanWithRetry(
  id: string,
  opts?: { attempts?: number; delayMs?: number },
): Promise<IrissScanRecord | null> {
  const attempts = Math.max(1, Math.min(5, opts?.attempts ?? 4));
  const delayMs = Math.max(0, Math.min(500, opts?.delayMs ?? 80));
  for (let i = 0; i < attempts; i++) {
    const rec = await readIrissScan(id);
    if (rec) return rec;
    if (i < attempts - 1 && delayMs) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  return null;
}

export async function readIrissScan(id: string): Promise<IrissScanRecord | null> {
  const r = resolveStorage();
  if (r.kind === "disabled" || !isSafeIrissScanId(id)) return null;

  if (r.kind === "blob") {
    const raw = await readJsonFromBlob(blobRecordPathname(r.prefix, id), r.token);
    return normalizeRecord(raw, id);
  }

  try {
    const raw = JSON.parse(await fs.readFile(filePath(r.dir, id), "utf8")) as unknown;
    return normalizeRecord(raw, id);
  } catch {
    return null;
  }
}

export type WriteIrissScanResult =
  | { ok: true; record: IrissScanRecord }
  | { ok: false; error: string; stale?: boolean; record?: IrissScanRecord };

export async function writeIrissScan(
  record: IrissScanRecord,
  opts?: { expectedWorkspaceRevision?: number | null },
): Promise<WriteIrissScanResult> {
  const r = resolveStorage();
  if (r.kind === "disabled") return { ok: false, error: "store_disabled" };
  if (!isSafeIrissScanId(record.id)) return { ok: false, error: "invalid_id" };
  const normalized = normalizeRecord(record, record.id);
  if (!normalized) return { ok: false, error: "invalid_record" };
  const existing = await readIrissScan(record.id);
  // Vecs klients (bez `criteria`) nedrīkst izdzēst operatora saglabātos kritērijus.
  const incoming = keepStoredIrissScanCriteria(existing, normalized);
  const prepared = prepareIrissScanWrite(
    existing,
    incoming,
    opts?.expectedWorkspaceRevision ?? null,
    new Date().toISOString(),
  );
  if (!prepared.ok) return { ok: false, error: prepared.error, stale: true, record: prepared.record };
  const out = prepared.record;

  if (r.kind === "blob") {
    try {
      await put(blobRecordPathname(r.prefix, out.id), JSON.stringify(out, null, 2), {
        access: "private",
        token: r.token,
        contentType: "application/json; charset=utf-8",
        addRandomSuffix: false,
        allowOverwrite: true,
      });
      await persistScanRecordIndex(r, out);
      return { ok: true, record: out };
    } catch (e) {
    logRouteError("iriss-scan-store", e);

      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  try {
    await fs.mkdir(r.dir, { recursive: true });
    const fp = filePath(r.dir, out.id);
    const tmp = `${fp}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(out, null, 2), "utf8");
    await fs.rename(tmp, fp);
    await persistScanRecordIndex(r, out);
    return { ok: true, record: out };
  } catch (e) {
    logRouteError("iriss-scan-store", e);

    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function createIrissScan(
  seed?: Partial<IrissScanRecord> & { id?: string },
): Promise<{ ok: true; id: string; record: IrissScanRecord } | { ok: false; error: string }> {
  const r = resolveStorage();
  if (r.kind === "disabled") return { ok: false, error: "store_disabled" };
  const id = seed?.id && isSafeIrissScanId(seed.id) ? seed.id : crypto.randomUUID();
  const now = new Date().toISOString();
  const rec = { ...emptyIrissScanRecord(id, now), ...seed, id, createdAt: now, updatedAt: now };
  const w = await writeIrissScan(rec, { expectedWorkspaceRevision: null });
  if (!w.ok) return { ok: false, error: w.error };
  return { ok: true, id, record: w.record };
}

export async function deleteIrissScan(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = resolveStorage();
  if (r.kind === "disabled") return { ok: false, error: "store_disabled" };
  if (!isSafeIrissScanId(id)) return { ok: false, error: "invalid_id" };

  if (r.kind === "blob") {
    try {
      await del(blobRecordPathname(r.prefix, id), { token: r.token });
    } catch (e) {
    logRouteError("iriss-scan-store", e);

      if (!(e instanceof BlobNotFoundError)) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    }
    await removeFromListRowsIndex(r, id).catch(() => {});
    invalidateScanListCache();
    return { ok: true };
  }

  try {
    await fs.unlink(filePath(r.dir, id)).catch(() => undefined);
    await removeFromListRowsIndex(r, id).catch(() => {});
    invalidateScanListCache();
    return { ok: true };
  } catch (e) {
    logRouteError("iriss-scan-store", e);

    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

function normalizeListOrderIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of raw) {
    if (typeof x !== "string" || !isSafeIrissScanId(x) || seen.has(x)) continue;
    seen.add(x);
    out.push(x);
  }
  return out;
}

export async function readIrissScanListOrder(): Promise<IrissScanListOrder | null> {
  const r = resolveStorage();
  if (r.kind === "disabled") return null;

  if (r.kind === "blob") {
    const raw = await readJsonFromBlob(listOrderBlobPathname(r.prefix), r.token);
    if (!raw || typeof raw !== "object") return null;
    const o = raw as Record<string, unknown>;
    return {
      pinnedOrder: normalizeListOrderIds(o.pinnedOrder),
      unpinnedOrder: normalizeListOrderIds(o.unpinnedOrder),
    };
  }

  try {
    const raw = JSON.parse(await fs.readFile(listOrderPath(r.dir), "utf8")) as Record<string, unknown>;
    return {
      pinnedOrder: normalizeListOrderIds(raw.pinnedOrder),
      unpinnedOrder: normalizeListOrderIds(raw.unpinnedOrder),
    };
  } catch {
    return null;
  }
}

export async function writeIrissScanListOrder(order: IrissScanListOrder): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = resolveStorage();
  if (r.kind === "disabled") return { ok: false, error: "store_disabled" };
  const body = JSON.stringify(
    {
      version: 1,
      pinnedOrder: normalizeListOrderIds(order.pinnedOrder),
      unpinnedOrder: normalizeListOrderIds(order.unpinnedOrder),
    },
    null,
    2,
  );

  if (r.kind === "blob") {
    try {
      await put(listOrderBlobPathname(r.prefix), body, {
        access: "private",
        token: r.token,
        contentType: "application/json; charset=utf-8",
        addRandomSuffix: false,
        allowOverwrite: true,
      });
      return { ok: true };
    } catch (e) {
    logRouteError("iriss-scan-store", e);

      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  try {
    await fs.mkdir(r.dir, { recursive: true });
    const fp = listOrderPath(r.dir);
    const tmp = `${fp}.tmp`;
    await fs.writeFile(tmp, body, "utf8");
    await fs.rename(tmp, fp);
    return { ok: true };
  } catch (e) {
    logRouteError("iriss-scan-store", e);

    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
