import "server-only";

import { list } from "@vercel/blob";
import { getOrderDraftBlobConfig, isSafeOrderDraftSessionId } from "@/lib/admin-order-draft-store";
import { listPaidCheckoutSessions, type AdminOrderRow } from "@/lib/admin-orders";
import { isB2bWalletTopupFulfillment } from "@/lib/b2b-partner-orders";
import { readPrivateBlobText } from "@/lib/blob-read";
import { raisePrvInvoiceCounter, readPrvInvoiceCounter } from "@/lib/invoice-counter";
import { invoiceYearRiga, parsePrvInvoiceNumber } from "@/lib/invoice-number-format";
import {
  claimInRegistry,
  INVOICE_NUMBER_GRACE_SEC,
  mergeInvoiceRegistrySeed,
  parseInvoiceRegistry,
  type InvoiceNumberRegistry,
  type SeedResult,
  type SeedSnapshot,
} from "@/lib/invoice-number-registry-core";
import { mapWithConcurrency } from "@/lib/map-with-concurrency";
import { readOrderDraftJsonDoc, updateOrderDraftJsonDoc } from "@/lib/order-draft-json-doc";

const REGISTRY_REL = "_meta/invoice-number-registry.json";

/** Lasīšanas kļūda vai nepazīstama forma tiek mesta. */
export async function readInvoiceNumberRegistry(): Promise<InvoiceNumberRegistry> {
  return parseInvoiceRegistry(await readOrderDraftJsonDoc(REGISTRY_REL));
}

/**
 * Vienīgā vieta, kas piešķir PRV numuru. Viens CAS raksts: paralēli pieprasījumi nesaņem vienu numuru, viens
 * pasūtījums nesaņem divus. Ja numurs melnrakstā pazudis, atgriež reģistrā ierakstīto. Kļūda = numura nav.
 */
export async function claimPrvInvoiceNumber(
  sessionId: string,
  createdUnix: number,
  opts: { fromPayment?: boolean; nowMs?: number } = {},
): Promise<string> {
  const year = invoiceYearRiga(createdUnix);
  const counter = await readPrvInvoiceCounter(year);
  const claimed = await updateOrderDraftJsonDoc(REGISTRY_REL, (raw) => {
    const d = claimInRegistry(parseInvoiceRegistry(raw), {
      sessionId,
      year,
      createdUnix,
      nowUnix: Math.floor((opts.nowMs ?? Date.now()) / 1000),
      counter,
      fromPayment: opts.fromPayment === true,
      requireCounter: process.env.VERCEL === "1",
    });
    return { result: { number: d.number, seq: d.seq, isNew: d.next !== null }, ...(d.next ? { next: d.next } : {}) };
  });
  if (claimed.isNew) {
    // Reģistrs jau ir noteicošais; skaitītājs paliek līdzi, lai vecāka koda versija (atkāpšanās) nesāktu no zemāka numura.
    await raisePrvInvoiceCounter(year, claimed.seq).catch((err) =>
      console.error("[invoice-registry] counter sync failed", err instanceof Error ? err.message : err),
    );
  }
  return claimed.number;
}

/** Stripe pasūtījumi, kam pienākas PRV rēķins (maka papildināšanai ir sava IRS sērija). */
export function isPrvInvoiceOrder(row: Pick<AdminOrderRow, "id" | "paymentStatus" | "fulfillment" | "isDemo" | "isManual">): boolean {
  return (
    row.id.startsWith("cs_") &&
    row.paymentStatus === "paid" &&
    !row.isDemo &&
    !row.isManual &&
    !isB2bWalletTopupFulfillment(row.fulfillment)
  );
}

/** Visi melnraksti krātuvē. Ja kaut vienu nevar nolasīt, met kļūdu - citādi tā numurs izskatītos pēc cauruma. */
async function readAllDraftInvoiceNumbers(): Promise<SeedSnapshot["drafts"]> {
  const blob = getOrderDraftBlobConfig();
  if (!blob) throw new Error("invoice_registry_no_blob");
  const ids: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: blob.prefix, token: blob.token, cursor, limit: 1000 });
    for (const b of page.blobs) {
      const rel = b.pathname.slice(blob.prefix.length);
      const id = rel.endsWith(".json") ? rel.slice(0, -".json".length) : "";
      if (id && !rel.includes("/") && isSafeOrderDraftSessionId(id)) ids.push(id);
    }
    if (page.hasMore && !page.cursor) throw new Error("invoice_registry_list_incomplete");
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  const found = await mapWithConcurrency(ids, 12, async (id) => {
    const snap = await readPrivateBlobText({ pathname: `${blob.prefix}${id}.json`, token: blob.token });
    if (snap.state === "missing") throw new Error("invoice_registry_draft_vanished");
    const doc = JSON.parse(snap.text) as { sessionId?: unknown; invoiceNumber?: unknown } | null;
    const number = typeof doc?.invoiceNumber === "string" ? doc.invoiceNumber.trim() : "";
    return doc?.sessionId === id && parsePrvInvoiceNumber(number) ? { sessionId: id, number } : null;
  });
  return found.filter((x) => x !== null);
}

async function loadSeedSnapshot(nowMs: number): Promise<SeedSnapshot> {
  const [drafts, paid] = await Promise.all([readAllDraftInvoiceNumbers(), listPaidCheckoutSessions()]);
  if (drafts.length === 0 || paid.length === 0) throw new Error("invoice_registry_empty_source");
  // Numurs virs skaitītāja (piem. vecs rezerves numurs) radītu tūkstošiem viltus caurumu - tad vispirms jāizskata.
  for (const year of new Set(drafts.map((d) => parsePrvInvoiceNumber(d.number)!.year))) {
    const counter = await readPrvInvoiceCounter(year);
    if (counter === null) throw new Error("invoice_registry_counter_missing");
    const above = drafts.some((d) => {
      const p = parsePrvInvoiceNumber(d.number)!;
      return p.year === year && p.seq > counter;
    });
    if (above) throw new Error(`invoice_registry_number_above_counter:${year}`);
  }
  const limit = nowMs / 1000 - INVOICE_NUMBER_GRACE_SEC;
  return { drafts, oldPaidIds: paid.filter((r) => isPrvInvoiceOrder(r) && r.created < limit).map((r) => r.id) };
}

export type SeedExpectation = { duplicates: number; gaps: number; withoutNumber: number };

export class SeedExpectationError extends Error {
  constructor(readonly result: SeedResult) {
    super("invoice_registry_expectation_mismatch");
    this.name = "SeedExpectationError";
  }
}

/** Izmēģinājums: neko neraksta. */
export async function previewInvoiceRegistrySeed(nowMs = Date.now()): Promise<SeedResult> {
  const snap = await loadSeedSnapshot(nowMs);
  return mergeInvoiceRegistrySeed(await readInvoiceNumberRegistry(), snap, new Date(nowMs).toISOString());
}

/** Raksta tikai reģistru un tikai tad, ja skaitļi sakrīt ar cilvēka apstiprinātajiem no izmēģinājuma. */
export async function applyInvoiceRegistrySeed(expect: SeedExpectation, nowMs = Date.now()): Promise<SeedResult> {
  const snap = await loadSeedSnapshot(nowMs);
  return updateOrderDraftJsonDoc(REGISTRY_REL, (raw) => {
    const r = mergeInvoiceRegistrySeed(parseInvoiceRegistry(raw), snap, new Date(nowMs).toISOString());
    if (
      r.duplicates.length !== expect.duplicates ||
      r.gaps.length !== expect.gaps ||
      r.withoutNumber !== expect.withoutNumber
    ) {
      throw new SeedExpectationError(r);
    }
    return { result: r, ...(r.changed ? { next: r.next } : {}) };
  });
}
