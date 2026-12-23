import "server-only";

/**
 * j70: Piedāvājumu krātuve. Tā pati IRISS JSON krātuve kā pasūtījumiem (Vercel Blob vai lokāla mape):
 *   piedavajumi/<id>.json        pilns ieraksts
 *   piedavajumi/_index.json      saraksta rindas (bez N lasījumiem)
 *   piedavajumi/tokens/<hash>.json   publiskās saites hash -> id
 *   piedavajumi/decisions/<id>.json  klienta lēmums (pirmais uzvar visās instancēs)
 * Migrācija nav vajadzīga: jauni faili, vecie dati netiek aiztikti.
 */

import { createHash, randomBytes } from "node:crypto";
import fs from "fs/promises";
import path from "path";
import { del, put } from "@vercel/blob";
import {
  getIrissPasutijumiBlobConfig,
  getIrissPasutijumiStorageDir,
  isIrissPasutijumiStoreEnabled,
} from "@/lib/iriss-pasutijumi-store";
import { readJsonDoc, updateJsonDoc, type JsonDocTarget } from "@/lib/json-doc-cas";
import {
  applyIrissPdExpiry,
  irissPdRowEffectiveStatus,
  irissPdToListRow,
  normalizeIrissPdListRow,
  normalizeIrissPiedavajums,
} from "@/lib/iriss-piedavajumi";
import { isSafeIrissPdId, isSafeIrissPdToken, type IrissPdListRow, type IrissPiedavajums } from "@/lib/iriss-piedavajumi-types";

const DIR = "piedavajumi/";
const INDEX_REL = `${DIR}_index.json`;

const writeLocks = new Map<string, Promise<unknown>>();

function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = writeLocks.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  writeLocks.set(key, next);
  void next.catch(() => undefined).finally(() => {
    if (writeLocks.get(key) === next) writeLocks.delete(key);
  });
  return next;
}

export function isIrissPdStoreEnabled(): boolean {
  return isIrissPasutijumiStoreEnabled();
}

function docTarget(rel: string): JsonDocTarget | null {
  const blob = getIrissPasutijumiBlobConfig();
  if (blob) return { blob: { pathname: `${blob.prefix}${rel}`, token: blob.token }, file: null };
  const dir = getIrissPasutijumiStorageDir();
  return dir ? { blob: null, file: path.join(dir, rel) } : null;
}

/** `null` = faila droši nav. Lasīšanas kļūda tiek mesta (tukšs indekss = pazuduši piedāvājumi un numurs no 1). */
async function readJson(rel: string): Promise<unknown | null> {
  const target = docTarget(rel);
  return target ? readJsonDoc(target) : null;
}

/** Saraksta rindas maina svaigākajā indeksā ar CAS. */
async function updateIndexRows(change: (rows: IrissPdListRow[]) => IrissPdListRow[]): Promise<boolean> {
  const target = isIrissPasutijumiStoreEnabled() ? docTarget(INDEX_REL) : null;
  if (!target) return false;
  return updateJsonDoc(target, (raw) => ({ result: true, next: { rows: change(parseIndexRows(raw)) } })).catch((e) => {
    console.error("[iriss-piedavajumi] index write failed", e instanceof Error ? e.message : e);
    return false;
  });
}

async function writeJson(rel: string, doc: unknown, opts: { once?: boolean } = {}): Promise<"ok" | "exists" | "failed"> {
  if (!isIrissPasutijumiStoreEnabled()) return "failed";
  const raw = JSON.stringify(doc);
  const blob = getIrissPasutijumiBlobConfig();
  if (blob) {
    try {
      await put(`${blob.prefix}${rel}`, raw, {
        access: "private",
        token: blob.token,
        addRandomSuffix: false,
        allowOverwrite: !opts.once,
        contentType: "application/json",
      });
      return "ok";
    } catch {
      if (opts.once && (await readJson(rel)) != null) return "exists";
      return "failed";
    }
  }
  const dir = getIrissPasutijumiStorageDir();
  if (!dir) return "failed";
  const dest = path.join(dir, rel);
  try {
    await fs.mkdir(path.dirname(dest), { recursive: true });
    if (opts.once) {
      await fs.writeFile(dest, raw, { encoding: "utf8", flag: "wx" });
      return "ok";
    }
    const tmp = `${dest}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
    await fs.writeFile(tmp, raw, "utf8");
    await fs.rename(tmp, dest);
    return "ok";
  } catch {
    if (opts.once && (await readJson(rel)) != null) return "exists";
    return "failed";
  }
}

function recordRel(id: string): string {
  return `${DIR}${id}.json`;
}

async function deleteJson(rel: string): Promise<void> {
  const blob = getIrissPasutijumiBlobConfig();
  if (blob) {
    await del(`${blob.prefix}${rel}`, { token: blob.token }).catch(() => undefined);
    return;
  }
  const dir = getIrissPasutijumiStorageDir();
  if (!dir) return;
  await fs.unlink(path.join(dir, rel)).catch(() => undefined);
}

export function hashIrissPdToken(token: string): string {
  return createHash("sha256").update(token.trim(), "utf8").digest("hex");
}

export function newIrissPdToken(): string {
  return randomBytes(18).toString("base64url");
}

async function readIndex(): Promise<IrissPdListRow[]> {
  return parseIndexRows(await readJson(INDEX_REL));
}

function parseIndexRows(raw: unknown | null): IrissPdListRow[] {
  const rows = raw && typeof raw === "object" && Array.isArray((raw as { rows?: unknown }).rows) ? (raw as { rows: unknown[] }).rows : [];
  return rows.map(normalizeIrissPdListRow).filter((r): r is IrissPdListRow => Boolean(r));
}

export async function listIrissPdRows(): Promise<IrissPdListRow[]> {
  if (!isIrissPdStoreEnabled()) return [];
  return readIndex();
}

export async function readIrissPd(id: string): Promise<IrissPiedavajums | null> {
  if (!isSafeIrissPdId(id) || !isIrissPdStoreEnabled()) return null;
  return normalizeIrissPiedavajums(await readJson(recordRel(id)));
}

/** Ieraksts + indeksa rinda (vienā slēdzenē, lai paralēlas saglabāšanas nepazaudē rindas). */
export async function writeIrissPd(rec: IrissPiedavajums): Promise<boolean> {
  if (!isSafeIrissPdId(rec.id)) return false;
  return withLock("index", async () => {
    if ((await writeJson(recordRel(rec.id), rec)) !== "ok") return false;
    const row = irissPdToListRow(rec);
    if (rec.linkToken) {
      await writeJson(`${DIR}tokens/${hashIrissPdToken(rec.linkToken)}.json`, { id: rec.id }, { once: true });
    }
    return updateIndexRows((rows) =>
      rows.some((r) => r.id === rec.id) ? rows.map((r) => (r.id === rec.id ? row : r)) : [...rows, row],
    );
  });
}

/** Jauns ieraksts ar nākamo numuru (PD-0001...). `build` saņem numuru. */
export async function createIrissPd(
  build: (number: number) => IrissPiedavajums,
): Promise<{ ok: true; record: IrissPiedavajums } | { ok: false; error: string }> {
  if (!isIrissPdStoreEnabled()) return { ok: false, error: "store_disabled" };
  const number = await withLock("number", async () => {
    const rows = await readIndex();
    return rows.reduce((m, r) => Math.max(m, r.number), 0) + 1;
  });
  const rec = build(number);
  const ok = await writeIrissPd(rec);
  return ok ? { ok: true, record: rec } : { ok: false, error: "write_failed" };
}

/** Dzēš ierakstu, indeksu, tokena karti un lēmumu. Publiskā saite pēc tam nesatur saturu. */
export async function deleteIrissPd(id: string): Promise<boolean> {
  if (!isSafeIrissPdId(id) || !isIrissPdStoreEnabled()) return false;
  return withLock("index", async () => {
    const rec = await readIrissPd(id);
    const rows = await readIndex();
    if (rec?.linkToken) await deleteJson(`${DIR}tokens/${hashIrissPdToken(rec.linkToken)}.json`);
    await deleteJson(`${DIR}decisions/${id}.json`);
    await deleteJson(`${DIR}views/${id}.json`);
    await deleteJson(recordRel(id));
    if (!rows.some((r) => r.id === id) && !rec) return false;
    return updateIndexRows((cur) => cur.filter((r) => r.id !== id));
  });
}

export async function readIrissPdByToken(token: string): Promise<IrissPiedavajums | null> {
  if (!isSafeIrissPdToken(token) || !isIrissPdStoreEnabled()) return null;
  const raw = await readJson(`${DIR}tokens/${hashIrissPdToken(token)}.json`);
  const id = raw && typeof raw === "object" ? (raw as { id?: unknown }).id : null;
  if (!isSafeIrissPdId(id)) return null;
  const rec = await readIrissPd(id);
  // Tokens jāsakrīt ar pašreizējo (ja kādreiz tiktu nomainīts, vecā saite vairs nedarbojas).
  return rec && rec.linkToken === token ? rec : null;
}

export type IrissPdClaimedDecision = { decision: "approve" | "decline"; decidedAt: string; contactName: string; contactPhone: string };

/** Pirmais lēmums (apstiprināt vai noraidīt) uzvar (Blob allowOverwrite: false / lokāli "wx"). */
export async function claimIrissPdDecision(
  id: string,
  doc: IrissPdClaimedDecision,
): Promise<{ won: boolean } | null> {
  if (!isSafeIrissPdId(id)) return null;
  const res = await writeJson(`${DIR}decisions/${id}.json`, doc, { once: true });
  if (res === "ok") return { won: true };
  if (res === "exists") return { won: false };
  return null;
}

/**
 * Nils 20.11 (audits 4): pirmā klienta atvēršana - atsevišķs fails (raksta tikai vienreiz), lai publiskās lapas
 * ielāde nekad nepārraksta PD ierakstu paralēli admina saglabāšanai.
 */
export async function recordIrissPdFirstView(id: string, at: string): Promise<void> {
  if (!isSafeIrissPdId(id) || !isIrissPdStoreEnabled()) return;
  if (await readIrissPdFirstView(id)) return;
  await writeJson(`${DIR}views/${id}.json`, { at }, { once: true });
}

export async function readIrissPdFirstView(id: string): Promise<string> {
  if (!isSafeIrissPdId(id) || !isIrissPdStoreEnabled()) return "";
  const raw = await readJson(`${DIR}views/${id}.json`);
  const at = raw && typeof raw === "object" ? (raw as { at?: unknown }).at : null;
  return typeof at === "string" && Number.isFinite(Date.parse(at)) ? at : "";
}

/** Kurš lēmums uzvarēja (null - nav vai nevar nolasīt). */
export async function readIrissPdDecision(id: string): Promise<"approve" | "decline" | null> {
  if (!isSafeIrissPdId(id)) return null;
  const raw = await readJson(`${DIR}decisions/${id}.json`);
  const d = raw && typeof raw === "object" ? (raw as { decision?: unknown }).decision : null;
  return d === "approve" || d === "decline" ? d : null;
}

/** Admins atjauno noraidīto: lēmuma fails jānoņem, lai klients atkal var atbildēt. */
export async function clearIrissPdDecision(id: string): Promise<void> {
  if (!isSafeIrissPdId(id)) return;
  await deleteJson(`${DIR}decisions/${id}.json`);
}

/**
 * Automātiska «Beidzies termiņš» pāreja: pārraksta tikai tos ierakstus, kam termiņš jau pagājis.
 * Sauc saraksta ielādē (lēti - pārbauda indeksu, lasa tikai mainītos).
 */
export async function refreshIrissPdExpiries(nowMs: number): Promise<number> {
  const rows = await listIrissPdRows();
  let changed = 0;
  for (const row of rows) {
    if (irissPdRowEffectiveStatus(row, nowMs) !== "expired" || row.status === "expired") continue;
    const rec = await readIrissPd(row.id);
    const next = rec ? applyIrissPdExpiry(rec, nowMs) : null;
    if (next && (await writeIrissPd(next))) changed += 1;
  }
  return changed;
}

/** Viena ieraksta lasīšana ar termiņa pārbaudi (detaļa, publiskā saite). */
export async function readIrissPdFresh(id: string, nowMs: number): Promise<IrissPiedavajums | null> {
  const rec = await readIrissPd(id);
  if (!rec) return null;
  const next = applyIrissPdExpiry(rec, nowMs);
  if (!next) return rec;
  await writeIrissPd(next);
  return next;
}

/** Piedāvājumi, kas piesaistīti šim pasūtījumam (klients vai izveidotais pasūtījums). */
export async function listIrissPdRowsForOrder(orderId: string): Promise<IrissPdListRow[]> {
  if (!isSafeIrissPdId(orderId)) return [];
  const rows = await listIrissPdRows();
  return rows.filter((r) => r.clientOrderId === orderId || r.approvedOrderId === orderId);
}
