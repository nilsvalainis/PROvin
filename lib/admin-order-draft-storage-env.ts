import "server-only";

import os from "os";
import path from "path";

export type OrderDraftBlobConfig = { token: string; prefix: string };

const DEFAULT_RELATIVE_DIR = ".data/admin-order-drafts";

/** Blob lasīšanai/rakstīšanai (pasūtījumu JSON, operāciju žurnāls u.c.). */
export function resolveOrderDraftBlob(): OrderDraftBlobConfig | null {
  const rawPrefix = (process.env.ADMIN_ORDER_DRAFT_BLOB_PREFIX ?? "").trim();
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
  if (!rawPrefix || !token) return null;
  const prefix = rawPrefix.endsWith("/") ? rawPrefix : `${rawPrefix}/`;
  return { token, prefix };
}

export function getOrderDraftBlobConfig(): OrderDraftBlobConfig | null {
  return resolveOrderDraftBlob();
}

/** Lokālā diska sakne pasūtījumu JSON (vai `ADMIN_ORDER_DRAFT_DIR`). */
export function resolveDraftDir(): string | null {
  const raw = process.env.ADMIN_ORDER_DRAFT_DIR?.trim() ?? "";
  const off = ["0", "false", "no", "off", "disabled"];
  if (off.includes(raw.toLowerCase())) return null;
  if (raw) return path.resolve(raw);
  if (process.env.VERCEL === "1") {
    return path.join(os.tmpdir(), "provin-admin-order-drafts");
  }
  return path.join(process.cwd(), DEFAULT_RELATIVE_DIR);
}

export function getOrderDraftStorageDir(): string | null {
  return resolveDraftDir();
}