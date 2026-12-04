import "server-only";

import { isSafeOrderDraftSessionId, patchOrderDraft } from "@/lib/admin-order-draft-store";
import { ORDER_ADMIN_NOTE_MAX_LEN, type OrderAdminNote, type OrderAdminNoteColor } from "@/lib/order-admin-note";

export const ORDER_ADMIN_NOTE_INVOICE_PERSIST_FAILED = "Rēķina saglabāšana neizdevās";

export async function setOrderAdminNoteForSession(
  sessionId: string,
  text: string,
  color: OrderAdminNoteColor = "red",
): Promise<boolean> {
  if (!isSafeOrderDraftSessionId(sessionId)) return false;
  const cleaned = text.replace(/\u0000/g, " ").trim().slice(0, ORDER_ADMIN_NOTE_MAX_LEN);
  if (!cleaned) return false;
  const note: OrderAdminNote = {
    text: cleaned,
    color,
    resolved: false,
    updatedAt: new Date().toISOString(),
  };
  const patched = await patchOrderDraft(sessionId, { orderEdits: { adminNote: note } }, { force: true });
  return patched.ok;
}