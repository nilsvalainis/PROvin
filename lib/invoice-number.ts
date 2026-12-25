import "server-only";

import {
  assignOrderDraftInvoiceNumber,
  isOrderDraftStorageDurable,
  readOrderDraft,
} from "@/lib/admin-order-draft-store";
import { formatPrvInvoiceNumber, invoiceYearRiga } from "@/lib/invoice-number-format";
import { claimPrvInvoiceNumber } from "@/lib/invoice-number-registry";

/** Deterministisks numurs, ja nav JSON glabātuves (Vercel u.c.). */
export function fallbackInvoiceNumber(sessionId: string, created: number): string {
  let h = 2166136261;
  for (let i = 0; i < sessionId.length; i++) {
    h ^= sessionId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return formatPrvInvoiceNumber(invoiceYearRiga(created), (h >>> 0) % 10000);
}

/**
 * Pasūtījuma PRV numurs: melnrakstā -> reģistrā -> jauns. Numuru piešķir tikai reģistrs, vienreiz.
 * Krātuves vai reģistra kļūda un atteikums (vecs pasūtījums bez numura) tiek mesti - rēķinu neizsniedz
 * (webhook 500 -> Stripe atkārto). Deterministisks numurs tikai videi bez krātuves.
 */
export async function getOrCreateInvoiceNumber(
  sessionId: string,
  created: number,
  opts: { fromPayment?: boolean } = {},
): Promise<string> {
  const draft = await readOrderDraft(sessionId);
  if (draft?.invoiceNumber) return draft.invoiceNumber;

  if (!isOrderDraftStorageDurable()) {
    // Produkcijā bez krātuves (konfigurācijas kļūda) nejaušs numurs nonāktu klienta PDF.
    if (process.env.VERCEL === "1") throw new Error("invoice_number_no_storage");
    return fallbackInvoiceNumber(sessionId, created);
  }

  return assignOrderDraftInvoiceNumber(sessionId, await claimPrvInvoiceNumber(sessionId, created, opts));
}
