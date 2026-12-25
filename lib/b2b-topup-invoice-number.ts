import "server-only";

import {
  assignOrderDraftInvoiceNumber,
  isOrderDraftStorageDurable,
  readOrderDraft,
} from "@/lib/admin-order-draft-store";
import { fallbackB2bTopupInvoiceNumber, formatIrsInvoiceNumber } from "@/lib/b2b-topup-invoice";
import { nextInvoiceSequenceForYear } from "@/lib/invoice-counter";
import { invoiceYearRiga } from "@/lib/invoice-number-format";

export const B2B_TOPUP_INVOICE_COUNTER_FILENAME = "b2b-topup-invoice-year-sequence.json";

/**
 * Vienreiz piešķir IRS-YYYY-XXXX (vai patur jau saglabāto numuru). Kļūda tiek mesta, sk. `getOrCreateInvoiceNumber`.
 */
export async function getOrCreateB2bTopupInvoiceNumber(sessionId: string, created: number): Promise<string> {
  const draft = await readOrderDraft(sessionId);
  if (draft?.invoiceNumber) return draft.invoiceNumber;

  if (!isOrderDraftStorageDurable()) {
    return fallbackB2bTopupInvoiceNumber(sessionId, created);
  }

  const year = invoiceYearRiga(created);
  const seq = await nextInvoiceSequenceForYear(year, B2B_TOPUP_INVOICE_COUNTER_FILENAME);
  return assignOrderDraftInvoiceNumber(sessionId, formatIrsInvoiceNumber(year, seq));
}
