import "server-only";

import fs from "fs/promises";
import path from "node:path";
import { get } from "@vercel/blob";
import { parseAdminOrderAttribution } from "@/lib/ad-attribution";
import type { AdminOrderRow } from "@/lib/admin-orders";
import { getOrderDraftBlobConfig, getOrderDraftStorageDir } from "@/lib/admin-order-draft-store";
import { invalidateStripePaidListCache } from "@/lib/admin-stripe-cache";
import { mutateJsonDocument } from "@/lib/blob-json-cas";

const INDEX_FILENAME = "admin-stripe-paid-index.json";

const SOFT_TTL_MS = Math.max(
  60_000,
  Number.parseInt(process.env.ADMIN_STRIPE_INDEX_SOFT_TTL_MS ?? "300000", 10) || 300_000,
);
const HARD_TTL_MS = Math.max(
  SOFT_TTL_MS,
  Number.parseInt(process.env.ADMIN_STRIPE_INDEX_HARD_TTL_MS ?? "86400000", 10) || 86_400_000,
);

type StripePaidIndexDoc = {
  version: 1;
  updatedAt: string;
  rows: AdminOrderRow[];
};

function indexFsPath(dir: string): string {
  return path.join(dir, INDEX_FILENAME);
}

function indexBlobPath(prefix: string): string {
  return `${prefix}${INDEX_FILENAME}`;
}

function normalizeRow(raw: unknown): AdminOrderRow | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === "string" ? o.id : "";
  const created = typeof o.created === "number" && Number.isFinite(o.created) ? o.created : 0;
  if (!id || created <= 0) return null;
  return {
    id,
    created,
    amountTotal: typeof o.amountTotal === "number" ? o.amountTotal : null,
    currency: typeof o.currency === "string" ? o.currency : null,
    paymentStatus: (typeof o.paymentStatus === "string" ? o.paymentStatus : "paid") as AdminOrderRow["paymentStatus"],
    customerEmail: typeof o.customerEmail === "string" ? o.customerEmail : null,
    vin: typeof o.vin === "string" ? o.vin : null,
    checkoutLine: typeof o.checkoutLine === "string" ? (o.checkoutLine as AdminOrderRow["checkoutLine"]) : undefined,
    heardAbout: typeof o.heardAbout === "string" && o.heardAbout.trim() ? o.heardAbout.trim() : null,
    attribution: parseAdminOrderAttribution(o.attribution),
    isDemo: o.isDemo === true,
    isManual: o.isManual === true,
    fulfillment: typeof o.fulfillment === "string" && o.fulfillment.trim() ? o.fulfillment.trim() : null,
    partnerId: typeof o.partnerId === "string" && o.partnerId.trim() ? o.partnerId.trim() : null,
    partnerRef: typeof o.partnerRef === "string" && /^ptr_[a-f0-9]{16}$/.test(o.partnerRef.trim()) ? o.partnerRef.trim() : null,
    packQty: typeof o.packQty === "number" && Number.isFinite(o.packQty) && o.packQty > 0 ? Math.trunc(o.packQty) : null,
    companyName: typeof o.companyName === "string" && o.companyName.trim() ? o.companyName.trim() : null,
  };
}

function normalizeDoc(raw: unknown): StripePaidIndexDoc | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.rows)) return null;
  const rows: AdminOrderRow[] = [];
  for (const r of o.rows) {
    const row = normalizeRow(r);
    if (row) rows.push(row);
  }
  const updatedAt = typeof o.updatedAt === "string" ? o.updatedAt : new Date(0).toISOString();
  return { version: 1, updatedAt, rows: rows.sort((a, b) => b.created - a.created) };
}

async function readIndexFromFs(dir: string): Promise<StripePaidIndexDoc | null> {
  try {
    const raw = JSON.parse(await fs.readFile(indexFsPath(dir), "utf8")) as unknown;
    return normalizeDoc(raw);
  } catch {
    return null;
  }
}

async function readIndexFromBlob(blob: { token: string; prefix: string }): Promise<StripePaidIndexDoc | null> {
  try {
    const res = await get(indexBlobPath(blob.prefix), {
      access: "private",
      token: blob.token,
      useCache: false,
    });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const raw = JSON.parse(await new Response(res.stream).text()) as unknown;
    return normalizeDoc(raw);
  } catch {
    return null;
  }
}

function pickNewer(a: StripePaidIndexDoc | null, b: StripePaidIndexDoc | null): StripePaidIndexDoc | null {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(b.updatedAt) >= Date.parse(a.updatedAt) ? b : a;
}

export async function readStripePaidIndex(): Promise<StripePaidIndexDoc | null> {
  const dir = getOrderDraftStorageDir();
  const blob = getOrderDraftBlobConfig();
  const fromFs = dir ? await readIndexFromFs(dir) : null;
  const fromBlob = blob ? await readIndexFromBlob(blob) : null;
  return pickNewer(fromFs, fromBlob);
}

function stripePaidIndexPaths(): {
  blobPathname: string | null;
  token: string | null;
  filesystemPath: string | null;
} {
  const dir = getOrderDraftStorageDir();
  const blob = getOrderDraftBlobConfig();
  return {
    blobPathname: blob ? indexBlobPath(blob.prefix) : null,
    token: blob?.token ?? null,
    filesystemPath: dir ? indexFsPath(dir) : null,
  };
}

function emptyStripePaidIndex(): StripePaidIndexDoc {
  return { version: 1, updatedAt: new Date(0).toISOString(), rows: [] };
}

async function mutateStripePaidIndex(
  mutate: (doc: StripePaidIndexDoc) => StripePaidIndexDoc,
): Promise<void> {
  const paths = stripePaidIndexPaths();
  if (!paths.token && !paths.filesystemPath) return;
  await mutateJsonDocument<StripePaidIndexDoc, void>({
    blobPathname: paths.blobPathname,
    token: paths.token,
    filesystemPath: paths.filesystemPath,
    empty: emptyStripePaidIndex,
    parse: (t) => normalizeDoc(JSON.parse(t) as unknown) ?? emptyStripePaidIndex(),
    serialize: (doc) => JSON.stringify(doc),
    mutate: (cur) => ({ next: mutate(cur), result: undefined }),
  });
  invalidateStripePaidListCache();
}

export async function writeStripePaidIndex(rows: AdminOrderRow[]): Promise<void> {
  const sorted = [...rows].sort((a, b) => b.created - a.created);
  await mutateStripePaidIndex(() => ({
    version: 1,
    updatedAt: new Date().toISOString(),
    rows: sorted,
  }));
}

/**
 * Atomiski apvieno pilno Stripe sarakstu ar pašreizējo indeksu CAS cikla iekšpusē,
 * lai vienlaicīgi ienākušie webhook upsert ieraksti netiktu pārrakstīti.
 */
export async function mergeAndWriteStripePaidIndex(
  fromStripe: AdminOrderRow[],
  nowUnix?: number,
): Promise<AdminOrderRow[]> {
  const paths = stripePaidIndexPaths();
  const sortedFromStripe = [...fromStripe].sort((a, b) => b.created - a.created);
  if (!paths.token && !paths.filesystemPath) {
    return sortedFromStripe;
  }
  const merged = await mutateJsonDocument<StripePaidIndexDoc, AdminOrderRow[]>({
    blobPathname: paths.blobPathname,
    token: paths.token,
    filesystemPath: paths.filesystemPath,
    empty: emptyStripePaidIndex,
    parse: (t) => normalizeDoc(JSON.parse(t) as unknown) ?? emptyStripePaidIndex(),
    serialize: (doc) => JSON.stringify(doc),
    mutate: (prev) => {
      const nextRows = mergePaidIndexAfterStripeRefresh(fromStripe, prev.rows, nowUnix);
      return {
        next: {
          version: 1,
          updatedAt: new Date().toISOString(),
          rows: nextRows,
        },
        result: nextRows,
      };
    },
  });
  invalidateStripePaidListCache();
  return merged;
}

export async function upsertStripePaidIndexRow(row: AdminOrderRow): Promise<void> {
  await mutateStripePaidIndex((prev) => {
    const next = prev.rows.filter((r) => r.id !== row.id);
    next.push(row);
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      rows: next.sort((a, b) => b.created - a.created),
    };
  });
}

/** Pēc CSDD VIN atrisināšanas no numurzīmes — admin saraksta VIN kolonna. */
export async function patchStripePaidIndexVin(sessionId: string, vin: string): Promise<void> {
  const trimmed = vin.trim();
  if (!trimmed) return;
  await mutateStripePaidIndex((prev) => {
    const idx = prev.rows.findIndex((r) => r.id === sessionId);
    if (idx < 0) return prev;
    const row = prev.rows[idx]!;
    if (row.vin === trimmed) return prev;
    const rows = [...prev.rows];
    rows[idx] = { ...row, vin: trimmed };
    return { version: 1, updatedAt: new Date().toISOString(), rows };
  });
}

/** Jauns webhook upsert, kas ienāca Stripe skenēšanas laikā, paliek indeksā. */
const KEEP_INDEX_ONLY_ROWS_MAX_AGE_SEC = 2 * 60 * 60;

export function mergePaidIndexAfterStripeRefresh(
  fromStripe: AdminOrderRow[],
  fromIndex: AdminOrderRow[],
  nowUnix = Math.floor(Date.now() / 1000),
): AdminOrderRow[] {
  const byId = new Map<string, AdminOrderRow>();
  for (const row of fromStripe) byId.set(row.id, row);
  for (const row of fromIndex) {
    if (byId.has(row.id)) continue;
    if (nowUnix - row.created <= KEEP_INDEX_ONLY_ROWS_MAX_AGE_SEC) {
      byId.set(row.id, row);
    }
  }
  return [...byId.values()].sort((a, b) => b.created - a.created);
}

export function stripePaidIndexAgeMs(doc: StripePaidIndexDoc | null): number {
  if (!doc) return Number.POSITIVE_INFINITY;
  const ts = Date.parse(doc.updatedAt);
  return Number.isFinite(ts) ? Date.now() - ts : Number.POSITIVE_INFINITY;
}

export function shouldRefreshStripePaidIndexSync(doc: StripePaidIndexDoc | null): boolean {
  if (!doc || doc.rows.length === 0) return true;
  return stripePaidIndexAgeMs(doc) >= HARD_TTL_MS;
}

export function shouldRefreshStripePaidIndexInBackground(doc: StripePaidIndexDoc | null): boolean {
  if (!doc || doc.rows.length === 0) return false;
  const age = stripePaidIndexAgeMs(doc);
  return age >= SOFT_TTL_MS && age < HARD_TTL_MS;
}

export { SOFT_TTL_MS, HARD_TTL_MS };
