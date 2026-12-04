import "server-only";

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { get, list, put } from "@vercel/blob";
import type { PkdCommissionInvoiceInput } from "@/lib/pkd-commission-invoice-pdf";

const STORE_RELATIVE_DIR = ".data/admin-pkd-commission-invoices";
const STORE_TMP_DIR = path.join(os.tmpdir(), "provin-admin-pkd-commission-invoices");
const BLOB_PREFIX = "admin-pkd-commission-invoices/";
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,120}$/;
const OFF_VALUES = ["0", "false", "no", "off", "disabled"];

export type PkdCommissionInvoiceDraft = PkdCommissionInvoiceInput & {
  id: string;
  createdAt: string;
  updatedAt: string;
};

function blobToken(): string | null {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
  return token || null;
}

function blobKey(id: string): string {
  return `${BLOB_PREFIX}${id}.json`;
}

function resolveStoreDir(): string {
  const explicit = process.env.ADMIN_PKD_INVOICE_DIR?.trim() ?? "";
  if (explicit) return path.resolve(explicit);

  const orderDraftDirRaw = process.env.ADMIN_ORDER_DRAFT_DIR?.trim() ?? "";
  if (orderDraftDirRaw && !OFF_VALUES.includes(orderDraftDirRaw.toLowerCase())) {
    const base = path.resolve(orderDraftDirRaw);
    return path.join(base, "..", "admin-pkd-commission-invoices");
  }

  return path.join(process.cwd(), STORE_RELATIVE_DIR);
}

function storeDirs(): string[] {
  const preferred = resolveStoreDir();
  if (preferred === STORE_TMP_DIR) return [STORE_TMP_DIR];
  return [preferred, STORE_TMP_DIR];
}

function draftPath(dir: string, id: string): string {
  return path.join(dir, `${id}.json`);
}

export function isSafePkdInvoiceId(id: string): boolean {
  return SAFE_ID_RE.test(id);
}

function isPkdInvoiceNumber(value: string): boolean {
  return /^PKD-\d{4}-\d{3,}$/.test(value.trim());
}

function formatInvoiceDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}.${month}.${year}.`;
}

function parseInvoiceNumberMeta(invoiceNumber: string): { year: number; seq: number } | null {
  const m = /^PKD-(\d{4})-(\d{3,})$/.exec(invoiceNumber.trim());
  if (!m) return null;
  const year = Number.parseInt(m[1], 10);
  const seq = Number.parseInt(m[2], 10);
  if (!Number.isFinite(year) || !Number.isFinite(seq)) return null;
  return { year, seq };
}

function parseDraftRecord(id: string, parsed: unknown): PkdCommissionInvoiceDraft | null {
  if (!parsed || typeof parsed !== "object") return null;
  const o = parsed as Record<string, unknown>;
  if (o.id !== id) return null;
  const must = [
    "invoiceNumber",
    "invoiceDate",
    "paymentDue",
    "serviceDescription",
    "amountEur",
    "supplierName",
    "supplierReg",
    "supplierAddress",
    "supplierBank",
    "supplierSwift",
    "supplierBankAccount",
    "supplierEmail",
    "supplierPhone",
    "recipientCompany",
    "recipientReg",
    "recipientAddress",
    "createdAt",
    "updatedAt",
  ] as const;
  for (const key of must) {
    if (typeof o[key] !== "string") return null;
  }
  return {
    id,
    invoiceNumber: o.invoiceNumber as string,
    invoiceDate: o.invoiceDate as string,
    paymentDue: o.paymentDue as string,
    serviceDescription: o.serviceDescription as string,
    amountEur: o.amountEur as string,
    supplierName: o.supplierName as string,
    supplierReg: o.supplierReg as string,
    supplierAddress: o.supplierAddress as string,
    supplierBank: o.supplierBank as string,
    supplierSwift: o.supplierSwift as string,
    supplierBankAccount: o.supplierBankAccount as string,
    supplierEmail: o.supplierEmail as string,
    supplierPhone: o.supplierPhone as string,
    recipientCompany: o.recipientCompany as string,
    recipientReg: o.recipientReg as string,
    recipientAddress: o.recipientAddress as string,
    createdAt: o.createdAt as string,
    updatedAt: o.updatedAt as string,
  };
}

async function readDraftFromBlob(id: string, token: string): Promise<PkdCommissionInvoiceDraft | null> {
  try {
    const res = await get(blobKey(id), { access: "private", token, useCache: false });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const text = await new Response(res.stream).text();
    return parseDraftRecord(id, JSON.parse(text) as unknown);
  } catch {
    return null;
  }
}

async function writeDraftToBlob(draft: PkdCommissionInvoiceDraft, token: string): Promise<boolean> {
  try {
    await put(blobKey(draft.id), JSON.stringify(draft), {
      access: "private",
      token,
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
    return true;
  } catch {
    return false;
  }
}

async function listBlobInvoiceIds(token: string): Promise<string[]> {
  const ids: string[] = [];
  try {
    let cursor: string | undefined;
    do {
      const res = await list({ prefix: BLOB_PREFIX, token, cursor, limit: 1000, mode: "expanded" });
      for (const b of res.blobs) {
        if (!b.pathname.endsWith(".json")) continue;
        const name = b.pathname.slice(BLOB_PREFIX.length, -".json".length);
        if (isSafePkdInvoiceId(name)) ids.push(name);
      }
      cursor = res.hasMore && res.cursor ? res.cursor : undefined;
    } while (cursor);
  } catch {
    /* blob listing unavailable (e.g. no token in local dev) */
  }
  return ids;
}

async function readDraftFromFilesystem(id: string): Promise<PkdCommissionInvoiceDraft | null> {
  for (const dir of storeDirs()) {
    try {
      const raw = await fs.readFile(draftPath(dir, id), "utf8");
      const draft = parseDraftRecord(id, JSON.parse(raw) as unknown);
      if (draft) return draft;
    } catch {
      /* try next storage dir */
    }
  }
  return null;
}

async function writeDraftToFilesystem(draft: PkdCommissionInvoiceDraft): Promise<boolean> {
  let ok = false;
  for (const dir of storeDirs()) {
    try {
      await fs.mkdir(dir, { recursive: true });
      const fp = draftPath(dir, draft.id);
      const tmp = `${fp}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(draft), "utf8");
      await fs.rename(tmp, fp);
      ok = true;
    } catch {
      /* try next storage dir */
    }
  }
  return ok;
}

async function readDraftFile(id: string): Promise<PkdCommissionInvoiceDraft | null> {
  const token = blobToken();
  const [fromBlob, fromFs] = await Promise.all([
    token ? readDraftFromBlob(id, token) : Promise.resolve(null),
    readDraftFromFilesystem(id),
  ]);
  if (fromBlob && fromFs) {
    return fromBlob.updatedAt >= fromFs.updatedAt ? fromBlob : fromFs;
  }
  return fromBlob ?? fromFs;
}

/** Persist to Vercel Blob (production-durable) AND local filesystem (dev cache). */
async function writeDraftFile(draft: PkdCommissionInvoiceDraft): Promise<void> {
  const token = blobToken();
  const [blobOk, fsOk] = await Promise.all([
    token ? writeDraftToBlob(draft, token) : Promise.resolve(false),
    writeDraftToFilesystem(draft),
  ]);
  if (!blobOk && !fsOk) {
    throw new Error("write_failed");
  }
}

export async function listPkdCommissionInvoiceDrafts(): Promise<PkdCommissionInvoiceDraft[]> {
  try {
    const idSet = new Set<string>();

    const token = blobToken();
    if (token) {
      for (const id of await listBlobInvoiceIds(token)) idSet.add(id);
    }

    for (const dir of storeDirs()) {
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const e of entries) {
          if (!e.isFile() || !e.name.endsWith(".json")) continue;
          const id = e.name.slice(0, -5);
          if (isSafePkdInvoiceId(id)) idSet.add(id);
        }
      } catch {
        /* this dir might not exist yet */
      }
    }

    const ids = [...idSet];
    const drafts = await Promise.all(ids.map((id) => readDraftFile(id)));
    return drafts
      .filter((d): d is PkdCommissionInvoiceDraft => d != null)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function getPkdCommissionInvoiceDraft(id: string): Promise<PkdCommissionInvoiceDraft | null> {
  if (!isSafePkdInvoiceId(id)) return null;
  return readDraftFile(id);
}

/**
 * Izdevēja (SDV) rekvizīti nāk no servera env (Vercel, Sensitive), nevis no koda - repo ir publisks.
 * Ja env nav iestatīts, lauks paliek tukšs un admins redz kļūdu «nav iestatīts».
 */
export const PKD_ISSUER_ENV = {
  regNo: "PKD_ISSUER_REG_NO",
  address: "PKD_ISSUER_ADDRESS",
  iban: "PKD_ISSUER_IBAN",
  phone: "PKD_ISSUER_PHONE",
} as const;

export type PkdIssuerFromEnv = { regNo: string; address: string; iban: string; phone: string };

export function pkdIssuerFromEnv(env: NodeJS.ProcessEnv = process.env): PkdIssuerFromEnv {
  const v = (k: string) => (env[k] ?? "").trim();
  return {
    regNo: v(PKD_ISSUER_ENV.regNo),
    address: v(PKD_ISSUER_ENV.address),
    iban: v(PKD_ISSUER_ENV.iban),
    phone: v(PKD_ISSUER_ENV.phone),
  };
}

/** Env nosaukumi, kuru vērtība melnrakstā ir tukša un env arī nav iestatīts. */
export function missingPkdIssuerFields(
  draft: Pick<PkdCommissionInvoiceInput, "supplierReg" | "supplierAddress" | "supplierBankAccount" | "supplierPhone">,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const issuer = pkdIssuerFromEnv(env);
  const out: string[] = [];
  if (!draft.supplierReg.trim() && !issuer.regNo) out.push(PKD_ISSUER_ENV.regNo);
  if (!draft.supplierAddress.trim() && !issuer.address) out.push(PKD_ISSUER_ENV.address);
  if (!draft.supplierBankAccount.trim() && !issuer.iban) out.push(PKD_ISSUER_ENV.iban);
  if (!draft.supplierPhone.trim() && !issuer.phone) out.push(PKD_ISSUER_ENV.phone);
  return out;
}

function defaultDraft(now: Date, invoiceNumber: string): PkdCommissionInvoiceInput {
  const issuer = pkdIssuerFromEnv();
  return {
    invoiceNumber,
    invoiceDate: formatInvoiceDate(now),
    paymentDue: "14 dienas no rēķina datuma",
    serviceDescription:
      "Komisijas pakalpojumi par februārī sniegtajiem pakalpojumiem.\nAfilio numurs: 0220725002.\nKonts: info@provin.lv",
    amountEur: "96.09",
    supplierName: "Nils Valainis",
    supplierReg: issuer.regNo,
    supplierAddress: issuer.address,
    supplierBank: "A/S Industra Bank",
    supplierSwift: "MULTLV2X",
    supplierBankAccount: issuer.iban,
    supplierEmail: "info@provin.lv",
    supplierPhone: issuer.phone,
    recipientCompany: "AUTODNA Sp. z o.o.",
    recipientReg: "5492391545",
    recipientAddress: "Obywatelska 128/152, 94-104 Łódź, Polija",
  };
}

export function fallbackPkdCommissionInvoiceDraft(id: string): PkdCommissionInvoiceDraft | null {
  if (!isSafePkdInvoiceId(id)) return null;
  if (!isPkdInvoiceNumber(id)) return null;
  const now = new Date();
  const nowIso = now.toISOString();
  return {
    id,
    createdAt: nowIso,
    updatedAt: nowIso,
    ...defaultDraft(now, id),
  };
}

export async function createNextPkdCommissionInvoiceDraft(): Promise<PkdCommissionInvoiceDraft> {
  const now = new Date();
  const existing = await listPkdCommissionInvoiceDrafts();
  const metas = existing
    .map((d) => parseInvoiceNumberMeta(d.invoiceNumber))
    .filter((m): m is { year: number; seq: number } => m != null);
  const year = metas.length > 0 ? Math.max(...metas.map((m) => m.year)) : 2026;
  const seqs = metas.filter((m) => m.year === year).map((m) => m.seq);
  const seededLastSeq = year === 2026 ? 4 : 0;
  const maxSeq = Math.max(seededLastSeq, ...seqs, 0);
  const nextSeq = maxSeq + 1;
  const invoiceNumber = `PKD-${year}-${String(nextSeq).padStart(3, "0")}`;
  const id = invoiceNumber;
  const nowIso = now.toISOString();
  const draft: PkdCommissionInvoiceDraft = {
    id,
    createdAt: nowIso,
    updatedAt: nowIso,
    ...defaultDraft(now, invoiceNumber),
  };
  await writeDraftFile(draft);
  return draft;
}

export async function updatePkdCommissionInvoiceDraft(
  id: string,
  input: PkdCommissionInvoiceInput,
): Promise<PkdCommissionInvoiceDraft | null> {
  if (!isSafePkdInvoiceId(id)) return null;
  const prev = await readDraftFile(id);
  const fallback = fallbackPkdCommissionInvoiceDraft(id);
  if (!prev && !fallback) return null;
  const base = prev ?? fallback!;
  const draft: PkdCommissionInvoiceDraft = {
    ...base,
    ...input,
    updatedAt: new Date().toISOString(),
  };
  await writeDraftFile(draft);
  return draft;
}
