import "server-only";

import { appendOperationalAlert } from "@/lib/admin-operational-alerts-store";
import type { InvoicePersistErrorShape } from "@/lib/invoice-persist-error";
import { ORDER_ADMIN_NOTE_INVOICE_PERSIST_FAILED, setOrderAdminNoteForSession } from "@/lib/order-admin-note-set";

export async function reportInvoicePersistFailure(sessionId: string, err: InvoicePersistErrorShape): Promise<void> {
  await Promise.allSettled([
    setOrderAdminNoteForSession(sessionId, ORDER_ADMIN_NOTE_INVOICE_PERSIST_FAILED),
    appendOperationalAlert({
      kind: "invoice_persist",
      code: err.code,
      message: err.message,
      sessionId,
    }),
  ]);
}