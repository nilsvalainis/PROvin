import "server-only";

import fs from "fs/promises";
import path from "path";
import { get, put } from "@vercel/blob";
import {
  getOrderDraftBlobConfig,
  getOrderDraftStorageDir,
  isSafeOrderDraftSessionId,
  upsertOrderDraftInvoiceFields,
} from "@/lib/admin-order-draft-store";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { isB2bWalletTopupFulfillment } from "@/lib/b2b-partner-orders";
import { getOrCreateB2bTopupInvoiceNumber } from "@/lib/b2b-topup-invoice-number";
import { buildInvoicePdfBytes } from "@/lib/invoice-pdf";
import { toInvoiceOrderPayload } from "@/lib/generate-invoice-html";
import { getOrCreateInvoiceNumber } from "@/lib/invoice-number";
import { InvoicePersistError } from "@/lib/invoice-persist-error";

export function resolveInvoiceDir(): string | null {
  const base = getOrderDraftStorageDir();
  if (!base) return null;
  return path.join(base, "invoices");
}

function invoicePdfBlobPathname(prefix: string, sessionId: string): string {
  const p = prefix.endsWith("/") ? prefix : `${prefix}/`;
  return `${p}invoices/${sessionId}.pdf`;
}

export function invoicePdfFilePath(sessionId: string): string | null {
  const dir = resolveInvoiceDir();
  if (!dir || !isSafeOrderDraftSessionId(sessionId)) return null;
  return path.join(dir, `${sessionId}.pdf`);
}

async function readInvoicePdfFromBlob(sessionId: string): Promise<Uint8Array | null> {
  const blob = getOrderDraftBlobConfig();
  if (!blob || !isSafeOrderDraftSessionId(sessionId)) return null;
  try {
    const res = await get(invoicePdfBlobPathname(blob.prefix, sessionId), {
      access: "private",
      token: blob.token,
      useCache: false,
    });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const buf = await new Response(res.stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function writeInvoicePdfToBlob(sessionId: string, bytes: Uint8Array): Promise<boolean> {
  const blob = getOrderDraftBlobConfig();
  if (!blob || !isSafeOrderDraftSessionId(sessionId)) return false;
  try {
    await put(invoicePdfBlobPathname(blob.prefix, sessionId), Buffer.from(bytes), {
      access: "private",
      token: blob.token,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/pdf",
    });
    return true;
  } catch (err) {
    const detail = err instanceof Error ? err.message.slice(0, 160) : "blob_put_failed";
    throw new InvoicePersistError("blob_write_failed", detail);
  }
}

/** @deprecated Lietot `readInvoicePdfCached`. */
export async function readInvoicePdfFromDisk(sessionId: string): Promise<Uint8Array | null> {
  const fp = invoicePdfFilePath(sessionId);
  if (!fp) return null;
  try {
    const buf = await fs.readFile(fp);
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

/** Blob (produkcija) vai lokālais disks. */
export async function readInvoicePdfCached(sessionId: string): Promise<Uint8Array | null> {
  const fromBlob = await readInvoicePdfFromBlob(sessionId);
  if (fromBlob) return fromBlob;
  return readInvoicePdfFromDisk(sessionId);
}

/** @deprecated Lietot `writeInvoicePdfCached`. */
export async function writeInvoicePdfToDisk(sessionId: string, bytes: Uint8Array): Promise<boolean> {
  const dir = resolveInvoiceDir();
  if (!dir || !isSafeOrderDraftSessionId(sessionId)) return false;
  try {
    await fs.mkdir(dir, { recursive: true });
    const fp = path.join(dir, `${sessionId}.pdf`);
    const tmp = `${fp}.tmp`;
    await fs.writeFile(tmp, bytes);
    await fs.rename(tmp, fp);
    return true;
  } catch (err) {
    if (err instanceof InvoicePersistError) throw err;
    const detail = err instanceof Error ? err.message.slice(0, 160) : "disk_write_failed";
    throw new InvoicePersistError("disk_write_failed", detail);
  }
}

export async function writeInvoicePdfCached(sessionId: string, bytes: Uint8Array): Promise<void> {
  let blobOk = false;
  let diskOk = false;
  let blobErr: InvoicePersistError | null = null;
  let diskErr: InvoicePersistError | null = null;
  await Promise.all([
    writeInvoicePdfToBlob(sessionId, bytes)
      .then((ok) => {
        blobOk = ok;
      })
      .catch((err) => {
        blobErr = err instanceof InvoicePersistError ? err : new InvoicePersistError("blob_write_failed", "blob_write_failed");
      }),
    writeInvoicePdfToDisk(sessionId, bytes)
      .then((ok) => {
        diskOk = ok;
      })
      .catch((err) => {
        diskErr = err instanceof InvoicePersistError ? err : new InvoicePersistError("disk_write_failed", "disk_write_failed");
      }),
  ]);
  if (blobOk || diskOk) return;
  throw blobErr ?? diskErr ?? new InvoicePersistError("storage_write_failed", "storage_write_failed");
}

export type InvoicePdfPayload = {
  bytes: Uint8Array;
  invoiceNumber: string;
};

/** Kešots PDF vai ģenerē uz vietas — bez pilnas Stripe/Blob „labošanas” bloķēšanas. */
export async function getOrBuildInvoicePdfForSession(
  sessionId: string,
): Promise<InvoicePdfPayload | null> {
  const order = await getCheckoutSessionDetail(sessionId);
  if (!order || order.paymentStatus !== "paid" || order.amountTotal == null) return null;

  const topup = isB2bWalletTopupFulfillment(order.fulfillment);
  const invoiceNumber = topup
    ? await getOrCreateB2bTopupInvoiceNumber(sessionId, order.created)
    : await getOrCreateInvoiceNumber(sessionId, order.created);
  const cached = await readInvoicePdfCached(sessionId);
  if (cached) return { bytes: cached, invoiceNumber };

  const bytes = await buildInvoicePdfBytes(toInvoiceOrderPayload(order, invoiceNumber, topup ? "b2b_topup" : undefined));

  await writeInvoicePdfCached(sessionId, bytes);
  void upsertOrderDraftInvoiceFields(sessionId, {
    invoicePdfUrl: `/api/admin/invoice/${encodeURIComponent(sessionId)}/pdf`,
    invoicePdfGeneratedAt: new Date().toISOString(),
  });

  return { bytes, invoiceNumber };
}

/**
 * Pēc apmaksas (Stripe webhook): piešķir numuru un kešo PDF Blob + disk.
 */
export async function persistPaidOrderInvoice(sessionId: string): Promise<{ invoiceNumber: string } | null> {
  try {
    const cachedNumber = (await readInvoicePdfCached(sessionId))
      ? (await getOrBuildInvoicePdfForSession(sessionId))?.invoiceNumber
      : null;
    if (cachedNumber) return { invoiceNumber: cachedNumber };
    const built = await getOrBuildInvoicePdfForSession(sessionId);
    if (!built) return null;

    const meta = await upsertOrderDraftInvoiceFields(sessionId, {
      invoicePdfUrl: `/api/admin/invoice/${encodeURIComponent(sessionId)}/pdf`,
      invoicePdfGeneratedAt: new Date().toISOString(),
    });
    if (!meta.ok) {
      throw new InvoicePersistError("draft_upsert_failed", meta.error ?? "draft_upsert_failed");
    }
    return { invoiceNumber: built.invoiceNumber };
  } catch (error) {
    const shaped = error instanceof InvoicePersistError ? error : new InvoicePersistError("unknown", error instanceof Error ? error.message.slice(0, 200) : "unknown");
    console.error("[invoice-storage] persist failed", { code: shaped.code, message: shaped.message });
    throw shaped;
  }
}

/** @deprecated Lietot `persistPaidOrderInvoice`. */
export async function ensureInvoicePdfPersisted(sessionId: string): Promise<void> {
  await persistPaidOrderInvoice(sessionId);
}
