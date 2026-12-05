import "server-only";

import fs from "fs/promises";
import path from "node:path";
import { get, put } from "@vercel/blob";
import { getOrderDraftBlobConfig, getOrderDraftStorageDir } from "@/lib/admin-order-draft-store";
import {
  emptyOrderVinIndexDoc,
  normalizeOrderVinIndexDoc,
  type OrderVinIndexDoc,
} from "@/lib/order-vin-index-core";

const INDEX_FILENAME = "order-vin-index.json";

function indexFsPath(dir: string): string {
  return path.join(dir, INDEX_FILENAME);
}

function indexBlobPath(prefix: string): string {
  return `${prefix}${INDEX_FILENAME}`;
}

async function readFromFs(dir: string): Promise<OrderVinIndexDoc | null> {
  try {
    const raw = JSON.parse(await fs.readFile(indexFsPath(dir), "utf8")) as unknown;
    return normalizeOrderVinIndexDoc(raw);
  } catch {
    return null;
  }
}

async function readFromBlob(blob: { token: string; prefix: string }): Promise<OrderVinIndexDoc | null> {
  try {
    const res = await get(indexBlobPath(blob.prefix), {
      access: "private",
      token: blob.token,
      useCache: false,
    });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const raw = JSON.parse(await new Response(res.stream).text()) as unknown;
    return normalizeOrderVinIndexDoc(raw);
  } catch {
    return null;
  }
}

function pickNewer(a: OrderVinIndexDoc | null, b: OrderVinIndexDoc | null): OrderVinIndexDoc | null {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(b.updatedAt) >= Date.parse(a.updatedAt) ? b : a;
}

export async function readOrderVinIndex(): Promise<OrderVinIndexDoc> {
  const dir = getOrderDraftStorageDir();
  const blob = getOrderDraftBlobConfig();
  const fromFs = dir ? await readFromFs(dir) : null;
  const fromBlob = blob ? await readFromBlob(blob) : null;
  return pickNewer(fromFs, fromBlob) ?? emptyOrderVinIndexDoc();
}

export async function writeOrderVinIndex(doc: OrderVinIndexDoc): Promise<void> {
  const dir = getOrderDraftStorageDir();
  const blob = getOrderDraftBlobConfig();
  if (!dir && !blob) return;

  const body = JSON.stringify(doc);

  if (dir) {
    try {
      await fs.mkdir(dir, { recursive: true });
      const fp = indexFsPath(dir);
      const tmp = `${fp}.tmp`;
      await fs.writeFile(tmp, body, "utf8");
      await fs.rename(tmp, fp);
    } catch {
      /* ignore */
    }
  }

  if (blob) {
    try {
      await put(indexBlobPath(blob.prefix), body, {
        access: "private",
        token: blob.token,
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json",
      });
    } catch {
      /* ignore */
    }
  }
}

/** Testiem: rakstīt tikai uz norādītu mock ceļu. */
export async function writeOrderVinIndexToFs(dir: string, doc: OrderVinIndexDoc): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
  const fp = indexFsPath(dir);
  const tmp = `${fp}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(doc), "utf8");
  await fs.rename(tmp, fp);
}

export async function readOrderVinIndexFromFs(dir: string): Promise<OrderVinIndexDoc | null> {
  return readFromFs(dir);
}